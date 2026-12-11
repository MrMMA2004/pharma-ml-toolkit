"""The genetic optimizer -- the tournament-selection GA class and the
one-call wrapper (the r474 split).

The optimizer half of :mod:`pharmaml.generative.genetic` -- the
``_validated_score`` objective contract (scores coerced into [0, 1],
the typed non-numeric refusal), the 1,429-line ``GeneticOptimizer``
class itself (tournament selection over canonical SMILES, the
representation switch between the SMILES grammar and the SELFIES
genome, the resumable generation loop with its checkpointing and
operator statistics, the lead-optimisation / scaffold-hop /
adaptive-operator modes), and the ``run_genetic_optimization``
one-call wrapper -- moved VERBATIM when ``genetic`` split along the
``class GeneticOptimizer`` boundary (the r469 tuner / r470 xai / r471
explain / r472 molgraph / r473 rsm precedent); the hub re-exports both
halves so every caller and the module ``__all__`` keep resolving
identically.  The three scaffold names (``_scaffold_mutate`` /
``_OperatorBook`` / ``_build_decoration_pool``) import from
:mod:`pharmaml.generative._genetic_scaffold` -- the single
optimizer-to-scaffold dependency, one-directional (the scaffold never
imports this module), no cycle.  This module carries its own ``_LOG``
(the r469 engine idiom -- the original module-level logger is used
only inside the class).
"""
from __future__ import annotations

import math
import os
import random
import sys
import time
from collections import deque
from collections.abc import Callable as AnyCallable
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Any

from pharmaml.chem.selfies_codec import (
    selfies_available,
    selfies_to_smiles,
    selfies_tokens,
    semantic_robust_alphabet,
)
from pharmaml.exceptions import DataValidationError
from pharmaml.generative._genetic_scaffold import (
    _build_decoration_pool,
    _OperatorBook,
    _scaffold_mutate,
)
from pharmaml.generative._utils import canonical_smiles, smiles_alphabet
from pharmaml.generative.bioisostere import bioisostere_mutate
from pharmaml.generative.corpus import DEFAULT_CORPUS
from pharmaml.generative.result import GenerationResult
from pharmaml.generative.scaffold_hop import (
    GEOMETRY_ORDER,
    _checked_min_heavy_atoms,
    _scaffold_hop_core,
    scaffold_hop_crossover,
)
from pharmaml.generative.topology import ring_topology_mutate
from pharmaml.logger import get_logger

_LOG = get_logger(__name__)


def _validated_score(objective: Any, smiles: str) -> float:
    """Score ``smiles``, coercing stray values into ``[0, 1]``.

    A non-numeric return value raises the same typed error as
    :class:`~pharmaml.generative.MultiObjective` -- the objective contract
    (``score(smiles) -> float``) is enforced consistently everywhere.
    """
    try:
        value = float(objective.score(smiles))
    except (TypeError, ValueError) as exc:
        raise DataValidationError(
            f"objective {getattr(objective, 'name', objective)!r} returned a "
            f"non-numeric score for {smiles!r} -- objectives must map SMILES "
            "to floats"
        ) from exc
    if not math.isfinite(value):
        return 0.0
    return min(max(value, 0.0), 1.0)



class GeneticOptimizer:
    """Tournament-selection genetic algorithm over canonical SMILES.

    Parameters
    ----------
    objective:
        Anything with ``score(smiles) -> float`` (any
        :class:`~pharmaml.generative.ScoringObjective`).
    population_size:
        Molecules per generation (default 64).
    generations:
        Number of generations (default 20).
    mutation_rate:
        Expected fraction of characters mutated per offspring (default
        0.08; at least one character whenever mutation fires).
    crossover_rate:
        Probability an offspring is a splice of two parents instead of a
        clone of the first (default 0.7).  Ignored in ``scaffold`` mutation
        mode (see ``mutation``) and in adaptive operator selection (the
        crossover-vs-clone choice becomes a credit-driven draw -- see
        ``operator_selection``).
    elitism:
        Top molecules copied verbatim into the next generation (default
        4; guarantees a monotone best score).
    tournament_k:
        Molecules compared per selection tournament (default 3).
    max_smiles_length:
        Hard length cap on every genome -- offspring that exceed it are
        rejected (default 120).
    min_heavy_atoms:
        Opt-in minimum heavy-atom sanity gate threaded into the
        ``"scaffold_hop"`` crossover (default 1 = gate off, every
        historical trajectory byte-identical).  Motivating comic: at
        certain draw states the BREED cut breeds ``'OO'`` (hydrogen
        peroxide) or ``'CC'`` (ethane) children -- contract-conformant
        but with no medchem meaning; ``min_heavy_atoms=3`` rejects
        exactly that class.  Scope: the gate polices the *crossover*
        offspring; the character-mutation fallback can still mint short
        strings by deletion (selection pressure handles those).  Plain
        and numpy integers are accepted; bools and values below 1 raise
        :class:`~pharmaml.exceptions.DataValidationError`.
    mutation:
        ``"uniform"`` (default) -- the classic character-level
        substitution / insertion / deletion.  ``"scaffold"`` --
        **scaffold-preserving decoration resampling**: the offspring keeps
        the parent's Murcko framework verbatim while a random subset of
        its decorations is replaced with entries sampled from a
        decoration vocabulary derived from the corpus (or dropped).  This
        is a pragmatic lead-optimisation operator in the spirit of
        LEADD's scaffold decoration: it explores the decoration space of
        one fixed framework.  It is **not** a full scaffold-decorator
        generative model like REINVENT 2.0 (no attachment-point
        generative grammar, no learned decoration distribution -- just
        corpus-derived resampling with ``Chem.molzip`` re-assembly).
        Parents without a Murcko scaffold (acyclic molecules) or without
        decorations (bare ring systems) fall back to the uniform
        mutation -- never an error.  ``"topology"`` --
        **ring-size mutation**: each offspring undergoes one ring
        contraction (an atom removed from a saturated ring, its ring
        neighbours rejoined) or expansion (a methylene inserted into a
        saturated single ring bond), drawn from
        :func:`~pharmaml.generative.ring_topology_moves` (only fully
        saturated single-bond rings are touched; fused/spiro atoms and
        shared bonds stay put; the ring-size window is 5..8 by
        default).  Acyclic or aromatic-only parents fall back to the
        uniform mutation -- never an error.  Pair with
        ``crossover="scaffold_hop"`` for the full structural move set:
        recombination plus ring-size mutation.
    crossover:
        ``"splice"`` (default) -- the classic single-point character
        splice.  ``"scaffold_hop"`` -- **BREED-style structural
        recombination** via
        :func:`~pharmaml.generative.scaffold_hop_crossover`: both parents
        are cut at a pair of homologous bonds (matching
        atomic number / degree / aromaticity / formal charge at the
        join) and recombined with ``Chem.molzip`` -- either a pair of
        single acyclic bonds (fragments swapped cross-wise) or single
        ring bonds (rings merged into one combined ring, or a two-ended
        linker -- a single atom or a contiguous acyclic path of up to
        four atoms -- transplanted into a cut ring bond: ring
        homologation by one atom or a whole linker chain -- or a whole
        ring excised from one parent between its two single anchor
        bonds and spliced across the other's opened ring bond: a fused
        / bridged bicyclic child holding one ring from each parent, the
        full Nicolaou move set -- or a whole ring spliced INTO the
        other's cut acyclic bond, so both bridge halves re-join
        *through* it: the ring becomes the spacer, the ring-as-linker
        move -- or a two-point segment swap: each parent's bounded
        acyclic middle (a single atom or a contiguous path of up to
        four atoms) excised from the flank parent and replaced by the
        other's homologous middle, the only size-conserving geometry
        and the medchem linker / bioisostere exchange -- an ester O for
        an amide N, an ether O for a thioether S).  Every
        fragment arrives intact, so ring systems
        survive by construction, and whenever the parents' frameworks
        span different fragments (biaryls, diaryl ethers, sulfonyl
        bridges) the offspring's framework differs from BOTH parents --
        the scaffold-hopping operator.  Parents without a viable cut
        fall back to ``parent_a`` -- never an error.  The character
        splice is bypassed in ``mutation="scaffold"`` mode (it destroys
        ring systems); the structural scaffold-hop crossover is NOT --
        ``mutation="scaffold", crossover="scaffold_hop"`` is the full
        structural mode (framework recombination + decoration
        resampling).
    seed:
        Seed for the dedicated ``random.Random`` instance (default 42).
        Two runs with the same seed produce identical results -- in
        uniform AND adaptive operator-selection mode.
    operator_selection:
        ``"uniform"`` (default) -- the historical fixed-rate operator
        draws: the ``crossover_rate`` Bernoulli, the flat candidate-pool
        draw inside the scaffold-hop crossover, the mutation mode's
        structural if-chain.  The run is bit-identical to the optimizer
        without this parameter.  ``"adaptive"`` -- **adaptive operator
        selection**: three levels of operator choice bias themselves by
        per-operator credit -- level 1 (crossover vs clone per
        offspring), the recombination geometry (per scaffold-hop
        crossover: the seven buckets of
        :data:`~pharmaml.generative.scaffold_hop.GEOMETRY_ORDER`,
        renormalised over the geometries present in the pair's candidate
        pool; the splice crossover degenerates to the single
        ``"splice"`` operator) and the mutation family (per offspring:
        the mode's primary mutation -- topology moves or scaffold
        decoration resampling -- vs the character mutation; uniform
        mutation mode has no family choice, so no draw is spent).  A
        drawn operator earns ``(valid offspring ? score : 0.0) -
        mid-parent`` on a sliding ``aos_window``-attempt window (its
        product discarded -- ``None`` return / fallback -- the null
        reward ``0.0 - mid_parent``); selection is a softmax over the
        windowed credit at ``aos_temperature`` with an exploration
        floor of ``1 / (k * 5)``, one ``rng.random()`` per selection.
        Adaptive runs add ``"operator_selection": "adaptive"`` and
        ``"operator_stats"`` (per level: ``{operator: {draws,
        successes, credit, final_probability, best_offspring,
        best_offspring_score}}``) to the result metadata; uniform runs'
        metadata is unchanged.  See :meth:`optimize`'s Returns notes for
        the 4-decimal-place rounding of the stat values, the
        scaffold+splice level-1 bypass and the geometry-draw shortfall
        on no-candidate pairs.
    aos_window:
        Adaptive mode: the sliding credit window per operator (default
        20 -- the last 20 attempts of each operator decide its credit).
    aos_temperature:
        Adaptive mode: the softmax temperature over credits (default
        0.1 -- credit differences of about 0.1 already swing the draw
        probabilities decisively; higher flattens the selection, lower
        hardens it).

    Raises
    ------
    DataValidationError
        On out-of-range hyperparameters.

    Example
    -------
    >>> from pharmaml.generative import GeneticOptimizer, QedObjective
    >>> # lead-optimisation mode: keep aspirin's framework, vary decorations
    >>> result = GeneticOptimizer(
    ...     QedObjective(), population_size=16, generations=3, seed=42,
    ...     mutation="scaffold",
    ... ).optimize(seed_smiles=["CC(=O)Oc1ccccc1C(=O)O"],
    ...              corpus=["CC(=O)Oc1ccccc1C(=O)O"])
    >>> len(result) > 0
    True
    >>> # scaffold-hop mode: BREED-style homologous-cut recombination
    >>> hopped = GeneticOptimizer(
    ...     QedObjective(), population_size=16, generations=3, seed=42,
    ...     crossover="scaffold_hop",
    ... ).optimize()
    >>> hopped.metadata["crossover"]
    'scaffold_hop'
    >>> # adaptive mode: operator draws follow per-operator credit
    >>> tuned = GeneticOptimizer(
    ...     QedObjective(), population_size=16, generations=3, seed=42,
    ...     crossover="scaffold_hop", operator_selection="adaptive",
    ... ).optimize()
    >>> tuned.metadata["operator_selection"]
    'adaptive'
    >>> "geometry" in tuned.metadata["operator_stats"]
    True
    """

    def __init__(
        self,
        objective: Any,
        *,
        population_size: int = 64,
        generations: int = 20,
        mutation_rate: float = 0.08,
        crossover_rate: float = 0.7,
        elitism: int = 4,
        tournament_k: int = 3,
        max_smiles_length: int = 120,
        mutation: str = "uniform",
        crossover: str = "splice",
        operator_selection: str = "uniform",
        aos_window: int = 20,
        aos_temperature: float = 0.1,
        seed: int = 42,
        min_heavy_atoms: int = 1,
        representation: str = "smiles",
    ) -> None:
        if not callable(getattr(objective, "score", None)):
            raise DataValidationError(
                "objective must expose a callable score(smiles) method"
            )
        if population_size < 4:
            raise DataValidationError(
                f"population_size must be >= 4, got {population_size}"
            )
        if generations < 1:
            raise DataValidationError(f"generations must be >= 1, got {generations}")
        if not 0.0 < mutation_rate <= 1.0:
            raise DataValidationError(
                f"mutation_rate must be in (0, 1], got {mutation_rate}"
            )
        if not 0.0 <= crossover_rate <= 1.0:
            raise DataValidationError(
                f"crossover_rate must be in [0, 1], got {crossover_rate}"
            )
        if not 0 <= elitism < population_size:
            raise DataValidationError(
                f"elitism must be in [0, population_size), got {elitism} "
                f"with population_size={population_size}"
            )
        if tournament_k < 2:
            raise DataValidationError(f"tournament_k must be >= 2, got {tournament_k}")
        if max_smiles_length < 20:
            raise DataValidationError(
                f"max_smiles_length must be >= 20, got {max_smiles_length}"
            )
        if mutation not in ("uniform", "scaffold", "topology", "bioisostere"):
            raise DataValidationError(
                f"mutation must be 'uniform', 'scaffold', 'topology' or "
                f"'bioisostere', got {mutation!r}"
            )
        if crossover not in ("splice", "scaffold_hop"):
            raise DataValidationError(
                f"crossover must be 'splice' or 'scaffold_hop', got {crossover!r}"
            )
        if operator_selection not in ("uniform", "adaptive"):
            raise DataValidationError(
                f"operator_selection must be 'uniform' or 'adaptive', "
                f"got {operator_selection!r}"
            )
        # GEN-5 (the roadmap's SELFIES representation): the genome
        # vocabulary the evolution runs over.  "smiles" keeps every
        # historical trajectory byte-identical; "selfies" swaps the
        # canonicalisation / scoring / mutation / crossover internals
        # for the codec's own symbol-level counterparts (below).
        if representation not in ("smiles", "selfies"):
            raise DataValidationError(
                f"representation must be 'smiles' or 'selfies', "
                f"got {representation!r}"
            )
        if representation == "selfies":
            if not selfies_available():
                raise DataValidationError(
                    "the SELFIES representation needs the optional "
                    "selfies wheel (the codec's own probe answers the "
                    "pip hint -- see /api/v1/system/diagnostics)"
                )
            if mutation != "uniform" or crossover != "splice":
                raise DataValidationError(
                    "the SELFIES representation rides the symbol-level "
                    "uniform mutation + the token splice crossover -- the "
                    "structural operators (scaffold / topology / "
                    "bioisostere / scaffold_hop) need the SMILES grammar"
                )
            if operator_selection != "uniform":
                raise DataValidationError(
                    "the SELFIES representation rides the uniform "
                    "operator selection -- the adaptive credit books "
                    "track the SMILES-grammar operator geometries"
                )
        if aos_window < 1:
            raise DataValidationError(f"aos_window must be >= 1, got {aos_window}")
        if not math.isfinite(aos_temperature) or aos_temperature <= 0.0:
            raise DataValidationError(
                f"aos_temperature must be a finite positive number, "
                f"got {aos_temperature}"
            )
        try:
            self.min_heavy_atoms = _checked_min_heavy_atoms(min_heavy_atoms)
        except ValueError as exc:
            raise DataValidationError(str(exc)) from exc
        self.objective = objective
        self.population_size = population_size
        self.generations = generations
        self.mutation_rate = mutation_rate
        self.crossover_rate = crossover_rate
        self.elitism = elitism
        self.tournament_k = tournament_k
        self.max_smiles_length = max_smiles_length
        self.mutation = mutation
        self.crossover = crossover
        self.operator_selection = operator_selection
        self.aos_window = aos_window
        self.aos_temperature = aos_temperature
        self.seed = seed
        self.representation = representation

    # -- internals -------------------------------------------------------
    def _decode_genome(self, genome: str) -> str | None:
        """Decode a SELFIES genome to its canonical working-set SMILES.

        ``None`` = the genome does not decode, or decodes to a molecule
        RDKit refuses to sanitise.  The SELFIES grammar is robust, but
        its default semantic constraints admit valence states RDKit's
        model rejects (pentavalent phosphorus, some sulfur aromatics) --
        so RDKit stays the final arbiter, exactly like the
        ``canonical_smiles`` admission it replaces in smiles mode.  The
        honest validity accounting rides the difference: genomes the
        grammar admits but RDKit refuses are counted as rejected, never
        silently scored or shipped.
        """
        try:
            decoded = selfies_to_smiles(genome)
        except DataValidationError:
            return None
        return canonical_smiles(decoded)

    def _canonical(self, candidate: str) -> str | None:
        """The population form of a candidate genome (``None`` = invalid).

        SMILES mode: the RDKit canonical spelling -- the historical
        behaviour, byte-identical.  SELFIES mode: the genome itself,
        admitted only when it decodes to an RDKit-sanitisable molecule
        (the admission check above -- an undecodable genome is honestly
        dropped, never guessed at).
        """
        if self.representation == "selfies":
            return candidate if self._decode_genome(candidate) is not None else None
        return canonical_smiles(candidate)

    def _candidate_smiles(self, candidate: str) -> str | None:
        """The SMILES a genome scores as (``None`` = undecodable)."""
        if self.representation == "selfies":
            return self._decode_genome(candidate)
        return candidate

    def _score(self, candidate: str) -> float:
        """Score a genome through the ONE objective authority.

        SMILES mode: the historical :func:`_validated_score` call,
        unchanged.  SELFIES mode: decode first (the objective
        vocabulary is defined over SMILES), then the same validated
        scoring -- an undecodable genome scores 0.0 (honestly
        unscoreable, never a crash).
        """
        if self.representation == "selfies":
            decoded = self._decode_genome(candidate)
            if decoded is None:
                return 0.0
            return _validated_score(self.objective, decoded)
        return _validated_score(self.objective, candidate)

    def _working(self, genome: str) -> str:
        """The working-set SMILES for a produced genome.

        SMILES mode: the genome, unchanged.  SELFIES mode: decoded and
        canonicalised -- the working set the roadmap's "samples decoded
        for the working set" clause names (what the Validate stage and
        the metrics card consume).
        """
        if self.representation == "selfies":
            decoded = self._decode_genome(genome)
            if decoded is None:  # pragma: no cover - the admission check guarantees decode
                return genome
            return decoded
        return genome

    def _selfies_symbol_mutate(self, genome: str, rng: random.Random) -> str:
        """Symbol-level SELFIES mutation (the codec's own robustness move).

        Mirrors the character mutator's rate semantics at the symbol
        level: at least one symbol substituted / inserted / deleted,
        drawn from the semantic-robust alphabet -- the
        :func:`~pharmaml.chem.selfies_codec.selfies_mutants` STONED
        recipe, so every product that decodes is a valid molecule by
        construction (the guarantee this representation exists to
        deliver).
        """
        tokens = selfies_tokens(genome)
        if not tokens:
            return genome
        alphabet = semantic_robust_alphabet()
        n_mutations = max(1, round(len(tokens) * self.mutation_rate))
        for _ in range(n_mutations):
            if not tokens:
                break
            position = rng.randrange(len(tokens))
            draw = rng.random()
            if draw < 0.45:  # substitute
                tokens[position] = alphabet[rng.randrange(len(alphabet))]
            elif draw < 0.8:  # insert
                tokens.insert(position, alphabet[rng.randrange(len(alphabet))])
            else:  # delete
                del tokens[position]
        return "".join(tokens)

    def _selfies_token_splice(
        self, parent_a: str, parent_b: str, rng: random.Random
    ) -> str:
        """Token-level splice crossover over SELFIES symbol lists.

        The string-level splice of :meth:`_crossover` would cut
        bracketed symbols in half (``[C`` + ``O]`` -- an undecodable
        chimera); the token splice cuts at symbol boundaries so the
        child stays inside the SELFIES grammar.
        """
        a = selfies_tokens(parent_a)
        b = selfies_tokens(parent_b)
        if len(a) < 2 or len(b) < 2:
            return parent_a
        cut_a = rng.randrange(1, len(a))
        cut_b = rng.randrange(1, len(b))
        child = a[:cut_a] + b[cut_b:]
        joined = "".join(child)
        if len(joined) > self.max_smiles_length:
            return parent_a
        return joined

    def _mutation_alphabet(self, corpus: list[str]) -> list[str]:
        """Characters the mutator draws from (the corpus alphabet)."""
        alphabet = smiles_alphabet(corpus)
        return alphabet or list("CCcO()=")

    def _mutate(
        self,
        smiles: str,
        alphabet: list[str],
        rng: random.Random,
        decoration_pool: Sequence[str] = (),
    ) -> str:
        """Mutate ``smiles``: ring-size move, decoration resampling or character edits.

        In ``topology`` mode a ring contraction / expansion is drawn
        first (``None`` returns -- acyclic parent, aromatic-only rings,
        over-length mutant -- fall through).  In ``scaffold`` mode (with
        a non-empty decoration pool) the scaffold-preserving operator
        fires next; ``None`` returns (acyclic parent, RDKit failure,
        over-length mutant) fall through to the classic character-level
        mutation so evolution never stalls.  In ``bioisostere`` mode a
        single-atom heteroatom exchange is drawn (``None`` returns --
        unparseable parent, every exchange fenced or sanitisation-
        rejected, over-length mutant -- fall through) via
        :func:`~pharmaml.generative.bioisostere.bioisostere_mutate`.
        """
        if self.representation == "selfies":
            return self._selfies_symbol_mutate(smiles, rng)
        if self.mutation == "topology":
            mutant = ring_topology_mutate(
                smiles, rng, max_smiles_length=self.max_smiles_length
            )
            if mutant is not None:
                return mutant
        if self.mutation == "bioisostere":
            mutant = bioisostere_mutate(
                smiles, rng, max_smiles_length=self.max_smiles_length
            )
            if mutant is not None:
                return mutant
        if decoration_pool:
            mutant = _scaffold_mutate(smiles, decoration_pool, rng, self.max_smiles_length)
            if mutant is not None:
                return mutant
        return self._character_mutate(smiles, alphabet, rng)

    def _character_mutate(
        self, smiles: str, alphabet: list[str], rng: random.Random
    ) -> str:
        """Character-level substitution / insertion / deletion mutation.

        The classic uniform mutation and the universal fallback: at
        least one character is substituted, inserted or deleted, drawn
        from the corpus alphabet.  Extracted verbatim from ``_mutate``
        (round 100x-38) so the adaptive mutation-family stage can draw
        it directly with identical rng behaviour.
        """
        chars = list(smiles)
        n_mutations = max(1, round(len(chars) * self.mutation_rate))
        for _ in range(n_mutations):
            if not chars:
                break
            position = rng.randrange(len(chars))
            draw = rng.random()
            if draw < 0.45:  # substitute
                chars[position] = alphabet[rng.randrange(len(alphabet))]
            elif draw < 0.8:  # insert
                chars.insert(position, alphabet[rng.randrange(len(alphabet))])
            else:  # delete
                del chars[position]
        return "".join(chars)

    def _crossover(self, parent_a: str, parent_b: str, rng: random.Random) -> str:
        """Recombine two parents: splice or scaffold-hop BREED cut.

        Both operators fall back to ``parent_a`` when they cannot
        produce a viable child (short genomes for the splice; no
        homologous cut or both recombinations unsanitisable / over-length
        for the scaffold hop).
        """
        if self.representation == "selfies":
            return self._selfies_token_splice(parent_a, parent_b, rng)
        if self.crossover == "scaffold_hop":
            child = scaffold_hop_crossover(
                parent_a,
                parent_b,
                rng,
                max_smiles_length=self.max_smiles_length,
                min_heavy_atoms=self.min_heavy_atoms,
            )
            return child if child is not None else parent_a
        if len(parent_a) < 2 or len(parent_b) < 2:
            return parent_a
        cut_a = rng.randrange(1, len(parent_a))
        cut_b = rng.randrange(1, len(parent_b))
        child = parent_a[:cut_a] + parent_b[cut_b:]
        if len(child) > self.max_smiles_length:
            return parent_a
        return child

    def _recombine(
        self,
        parent_a: str,
        parent_b: str,
        rng: random.Random,
        geometry_weights: Mapping[str, float],
    ) -> tuple[str, bool, str | None]:
        """Adaptive-mode recombination with an operator trace.

        Returns ``(child, recombined, geometry)``: ``child`` is the
        product (``parent_a`` whenever the crossover operator fell
        back), ``recombined`` tells whether the drawn crossover
        operator's own product survived into the child (``False`` on
        every fallback -- the null-reward case), and ``geometry`` is the
        drawn geometry for the level-2 credit (``None`` only when the
        scaffold-hop scan found no candidate at all).  The level-2
        weights flow into :func:`_scaffold_hop_core`, which renormalises
        them over the geometries present in the pair's pool.  The splice
        branch mirrors :meth:`_crossover` line for line -- deliberately
        not shared with it, so the uniform-mode path stays
        byte-identical.
        """
        if self.crossover == "scaffold_hop":
            child, geometry = _scaffold_hop_core(
                parent_a,
                parent_b,
                rng,
                max_smiles_length=self.max_smiles_length,
                geometry_weights=geometry_weights,
                min_heavy_atoms=self.min_heavy_atoms,
            )
            if child is not None:
                return child, True, geometry
            return parent_a, False, geometry
        # splice crossover: the geometry level degenerates to the single
        # "splice" operator -- no draw, no rng consumption
        if len(parent_a) < 2 or len(parent_b) < 2:
            return parent_a, False, "splice"
        cut_a = rng.randrange(1, len(parent_a))
        cut_b = rng.randrange(1, len(parent_b))
        child = parent_a[:cut_a] + parent_b[cut_b:]
        if len(child) > self.max_smiles_length:
            return parent_a, False, "splice"
        return child, True, "splice"

    def _tournament(
        self, population: list[str], fitness: dict[str, float], rng: random.Random
    ) -> str:
        """Pick the fittest of ``tournament_k`` random molecules."""
        best = population[rng.randrange(len(population))]
        for _ in range(self.tournament_k - 1):
            candidate = population[rng.randrange(len(population))]
            if fitness[candidate] > fitness[best]:
                best = candidate
        return best

    def _initial_population(
        self, seed_smiles: Sequence[str] | None, canonical_pool: list[str], rng: random.Random
    ) -> tuple[list[str], list[str]]:
        """Build the generation-0 population (seeds first, corpus padding).

        Returns ``(population, canonical_seeds_used)``.
        """
        initial: list[str] = []
        kept: list[str] = []
        if seed_smiles is not None:
            for smiles in list(seed_smiles):  # caller's sequence stays untouched
                canonical = (
                    self._canonical(smiles) if isinstance(smiles, str) else None
                )
                if canonical is None:
                    _LOG.warning("dropping invalid seed SMILES %r", smiles)
                elif len(canonical) > self.max_smiles_length:
                    _LOG.warning(
                        "dropping seed SMILES %r -- longer than max_smiles_length=%d",
                        smiles,
                        self.max_smiles_length,
                    )
                else:
                    kept.append(canonical)
            if not kept:
                raise DataValidationError(
                    "no valid seed molecule(s) provided -- invalid entries were "
                    "dropped with a warning, but at least one must survive"
                )
            _LOG.info(
                "seeded mode: %d user molecule(s) anchor the population", len(kept)
            )
            initial.extend(kept)
        while len(initial) < self.population_size:
            initial.append(canonical_pool[rng.randrange(len(canonical_pool))])
        # de-duplicate while preserving order (seeds come first)
        seen: set[str] = set()
        population: list[str] = []
        for smiles in initial:
            if smiles not in seen:
                seen.add(smiles)
                population.append(smiles)
        # top up with *unique* corpus molecules where the pool allows it...
        attempts = 0
        while (
            len(population) < self.population_size
            and attempts < 10 * self.population_size
        ):
            attempts += 1
            candidate = canonical_pool[rng.randrange(len(canonical_pool))]
            if candidate not in seen:
                seen.add(candidate)
                population.append(candidate)
        if len(population) < self.population_size:
            # ... and with duplicated members when the corpus holds fewer
            # unique molecules than population_size (a tiny user corpus must
            # not hang the run: evolution still works on repeated genomes).
            _LOG.warning(
                "corpus holds only %d unique molecule(s) -- duplicating members "
                "to reach population_size=%d",
                len(population),
                self.population_size,
            )
            base = list(population)
            index = 0
            while len(population) < self.population_size:
                population.append(base[index % len(base)])
                index += 1
        return population, kept

    # -- (round 9, §13) the cooperative-stop partial result --------------
    def _partial_result(
        self,
        *,
        produced: dict[str, float],
        history: list[dict[str, Any]],
        population: list[str],
        accepted_total: int,
        operator_trajectory: list[dict[str, Any]],
        level1_book: Any,
        geometry_book: Any,
        mutation_book: Any,
    ) -> GenerationResult:
        """The §13 partial result: everything produced so far, ranked.

        Mirrors the closing block of :meth:`optimize` (same sort, same
        metadata shape) minus the fields only a finished run can know
        (``elapsed_s`` is still wall-clock; ``iterations`` reports the
        generations actually completed).
        """
        ranked_all = sorted(produced.items(), key=lambda kv: (-kv[1], kv[0]))
        smiles_list = [self._working(smiles) for smiles, _ in ranked_all]
        score_list = [score for _, score in ranked_all]
        breakdown: list[dict[str, float]] = []
        score_with_breakdown = getattr(
            self.objective, "score_with_breakdown", None
        )
        for smiles in smiles_list:
            if callable(score_with_breakdown):
                breakdown.append(score_with_breakdown(smiles)[1])
            else:
                breakdown.append({})
        metadata: dict[str, Any] = {
            "method": "genetic_algorithm",
            "seed": self.seed,
            "iterations": len(history),
            "elapsed_s": 0.0,
            "valid_generated": accepted_total + len(population),
            "unique_generated": len(smiles_list),
            "population_size": self.population_size,
            "mutation": self.mutation,
            "crossover": self.crossover,
            "partial": True,
        }
        if self.representation == "selfies":
            metadata["representation"] = self.representation
        if level1_book is not None and geometry_book is not None and mutation_book is not None:
            metadata["operator_selection"] = "adaptive"
            metadata["operator_stats"] = {
                "level1": level1_book.snapshot(),
                "geometry": geometry_book.snapshot(),
                "mutation": mutation_book.snapshot(),
            }
            metadata["operator_trajectory"] = operator_trajectory
        return GenerationResult(
            smiles=smiles_list,
            scores=score_list,
            breakdown=breakdown,
            best=smiles_list[0] if smiles_list else "",
            best_score=score_list[0] if score_list else 0.0,
            history=history,
            metadata=metadata,
        )

    # -- public API ------------------------------------------------------
    def optimize(
        self,
        seed_smiles: Sequence[str] | None = None,
        corpus: Sequence[str] | None = None,
        *,
        progress: AnyCallable | None = None,
        checkpoint_dir: str | os.PathLike[str] | None = None,
        checkpoint_every: int = 1,
        checkpoint_resume: bool = True,
    ) -> GenerationResult:
        """Run the evolution and return the ranked :class:`GenerationResult`.

        Parameters
        ----------
        seed_smiles:
            Seeded mode: molecules the population is initialised from.
            Invalid entries are warned about and dropped (an error is
            raised only when *no* seed survives).  The caller's list is
            never mutated.  When MORE valid seeds arrive than
            ``population_size``, generation 0 scores them all and the
            population contracts to ``population_size`` from the next
            generation (user molecules are never silently discarded).
        corpus:
            De novo mode: sampling pool for the initial population
            (default: :data:`~pharmaml.generative.DEFAULT_CORPUS`, an
            immutable tuple).  A pool with fewer unique valid molecules
            than ``population_size`` is tolerated: members are
            duplicated (with a warning) rather than hanging the run.

        Returns
        -------
        GenerationResult
            The ranked run.  On adaptive runs the ``metadata`` carries
            ``"operator_selection": "adaptive"``, the per-level
            ``"operator_stats"`` tables (see ``operator_selection``) and
            ``"operator_trajectory"`` -- one full-precision record per
            generation, index-aligned with ``history`` (record 0 is the
            fair prior, the final record the closing mix).
            Notes for ``operator_stats`` consumers:

            * ``credit``, ``final_probability`` and
              ``best_offspring_score`` are rounded to 4 decimal places
              for display, so a level's rounded probabilities can sum
              to 1 with an error of up to ~5e-4 (the seven-operator
              geometry level; the unrounded selection probabilities sum
              to 1 within 1e-12) -- renormalise loosely or not at all,
              never at a tight tolerance;
            * with ``mutation="scaffold"`` and ``crossover="splice"``
              the character splice is bypassed, so the level-1 book is
              never drawn yet still reported with draws 0/0 and the
              neutral 0.5/0.5 probabilities (the geometry book
              likewise reports zero draws);
            * geometry-level draws can fall short of the level-1
              crossover draws whenever a pair offers no viable cut
              candidate at all (the pair falls back to ``parent_a``
              without a geometry draw -- not an operator failure).

        Raises
        ------
        DataValidationError
            If ``seed_smiles`` / ``corpus`` is a bare string (it would
            otherwise be iterated as single-atom CHARACTERS), every
            provided seed molecule is invalid, or the corpus is empty
            after validity / length filtering.  Invalid corpus entries
            are dropped with a warning, never silently.

        Notes
        -----
        (part5-continuation round 9, §13) With ``checkpoint_dir`` the
        evolution is a resumable §13 operation: at every generation
        boundary (thinned by ``checkpoint_every``) an envelope-carrying
        checkpoint captures the COMPLETE state -- the population, the
        produced-molecules book, the per-generation history, the
        sampler's RNG state (the round-8 lesson: the history alone is
        not the state; every tournament / mutation / crossover draw
        advances the rng) and, on adaptive runs, the three operator
        credit books + trajectory. Checkpointing supports only selected
        deterministic built-in objectives; custom/stateful objectives must run
        without a checkpoint directory. Matching configuration, corpus, source
        and runtime metadata are required. Invalid, old or mismatched files
        raise PersistenceError without a silent fallback; use a new directory
        for a fresh run. Do not share the directory between concurrent writers.
        Exact restoration is tested in the same environment, not guaranteed
        across platforms or dependency builds. A cooperative stop
        (``progress`` returning ``False``) raises
        :class:`~pharmaml.exceptions.JobCancelled` with the partial
        :class:`GenerationResult` on ``partial_results`` -- in BOTH the
        checkpointed and the checkpoint-less mode (the partial is
        computable from the loop state alone).
        """
        started = time.perf_counter()
        rng = random.Random(self.seed)

        # A bare string would silently iterate as CHARACTERS ("CCO" ->
        # ['C', 'C', 'O'] single-atom molecules) -- the exact trap
        # NoveltyObjective guards against for its corpus, so the same
        # typed DataValidationError fires here.
        if seed_smiles is not None and isinstance(seed_smiles, str):
            raise DataValidationError(
                "seed_smiles must be a sequence of SMILES strings, not a "
                f"single string (got {seed_smiles!r} of length "
                f"{len(seed_smiles)})"
            )
        if corpus is not None and isinstance(corpus, str):
            raise DataValidationError(
                "corpus must be a sequence of SMILES strings, not a single "
                f"string (got {corpus!r} of length {len(corpus)})"
            )

        # An explicitly passed *empty* corpus must raise (not silently fall
        # back to the default corpus), so truthiness tricks are off limits.
        pool = list(DEFAULT_CORPUS if corpus is None else corpus)
        n_non_string = sum(1 for s in pool if not isinstance(s, str))
        if n_non_string:
            # silent data loss is the failure mode this package refuses:
            # invalid SEEDS warn, so must non-string corpus entries
            # (the NoveltyObjective warning, sibling-style).
            _LOG.warning(
                "dropping %d non-string corpus entr(ies) -- corpus entries "
                "must be SMILES strings",
                n_non_string,
            )
        pool = [s for s in pool if isinstance(s, str)]
        if not pool:
            raise DataValidationError(
                "corpus is empty (or holds no string entries) -- pass a "
                "non-empty list of SMILES strings"
                + (f" ({n_non_string} non-string entr(ies) dropped)" if n_non_string else "")
            )
        canonical_pool = []
        for smiles in pool:
            canonical = self._canonical(smiles)
            if canonical is not None and len(canonical) <= self.max_smiles_length:
                canonical_pool.append(canonical)
        n_dropped = len(pool) - len(canonical_pool)
        if n_dropped:
            # same sibling-style warning the optimizer already gives for
            # invalid seeds: dropped entries must not vanish silently
            _LOG.warning(
                "dropping %d invalid/unparseable corpus entr(ies) (or over "
                "the max_smiles_length cap) -- the initial population is "
                "drawn from the remaining %d valid molecule(s)",
                n_dropped,
                len(canonical_pool),
            )
        # de-duplicate while preserving order: duplicate spellings of the
        # same molecule (e.g. "CCO" and "OCC") must not skew the initial
        # sampling, and a pool with fewer UNIQUE molecules than
        # population_size must not hang the unique-fill loop below.
        canonical_pool = list(dict.fromkeys(canonical_pool))
        if not canonical_pool:
            raise DataValidationError(
                "corpus holds no valid SMILES under the length cap -- nothing "
                "to initialise the population from"
            )
        alphabet = self._mutation_alphabet(canonical_pool)
        population, kept_seeds = self._initial_population(seed_smiles, canonical_pool, rng)
        decoration_pool: list[str] = []
        if self.mutation == "scaffold":
            decoration_pool = _build_decoration_pool(canonical_pool)
            if not decoration_pool:
                _LOG.warning(
                    "corpus yields no scaffold decorations -- scaffold "
                    "mutations fall back to character mutation"
                )

        # Adaptive operator selection: one credit book per biasable level
        # (level 1 crossover-vs-clone; the recombination geometry -- the
        # seven scaffold-hop buckets, or the single "splice" bucket in
        # splice mode; the mutation family -- the mode's primary operator
        # vs the character mutation, character alone when the mode has no
        # second operator).  Constructing the books is side-effect-free,
        # so the uniform path is untouched.
        adaptive = self.operator_selection == "adaptive"
        level1_book = _OperatorBook(
            ("crossover", "clone"), self.aos_window, self.aos_temperature
        )
        geometry_operators: tuple[str, ...] = (
            ("splice",) if self.crossover == "splice" else GEOMETRY_ORDER
        )
        geometry_book = _OperatorBook(
            geometry_operators, self.aos_window, self.aos_temperature
        )
        if self.mutation == "topology":
            family_operators: tuple[str, ...] = ("topology", "character")
        elif self.mutation == "bioisostere":
            family_operators = ("bioisostere", "character")
        elif self.mutation == "scaffold" and decoration_pool:
            family_operators = ("scaffold", "character")
        else:
            family_operators = ("character",)
        mutation_book = _OperatorBook(
            family_operators, self.aos_window, self.aos_temperature
        )

        produced: dict[str, float] = {}
        history: list[dict[str, Any]] = []
        operator_trajectory: list[dict[str, Any]] = []
        accepted_total = 0
        attempts_total = 0
        last_fraction = 1.0

        # -- (round 9, §13) the resumable generation loop -----------------
        #
        # The complete state at a generation boundary: population,
        # produced, history, the rng state (round-8 lesson -- the
        # history alone is NOT enough: every draw advances the rng and
        # a naive replay proposes different offspring), the three
        # operator credit books + trajectory (adaptive runs), and the
        # two attempt counters.  Everything is JSON-safe (the Mersenne
        # state rides as a list; the books' reward deques as lists).
        if (
            not isinstance(checkpoint_every, int)
            or isinstance(checkpoint_every, bool)
            or checkpoint_every < 1
        ):
            raise ValueError(
                f"checkpoint_every must be a positive int, got {checkpoint_every!r}"
            )

        def _book_state(book: _OperatorBook) -> dict[str, Any]:
            return {
                "rewards": {op: list(win) for op, win in book.rewards.items()},
                "draws": dict(book.draws),
                "successes": dict(book.successes),
                "best": {
                    op: [score, child]
                    for op, (score, child) in book.best.items()
                },
            }

        def _restore_book(book: _OperatorBook, st: Any) -> None:
            if not isinstance(st, dict):
                raise TypeError("invalid operator book")
            operators = set(book.operators)
            for key in ("rewards", "draws", "successes"):
                if not isinstance(st[key], dict) or set(st[key]) != operators:
                    raise ValueError("invalid operator book keys")
            if not isinstance(st["best"], dict) or not set(st["best"]) <= operators:
                raise ValueError("invalid operator book best entries")
            for op in book.operators:
                rewards = st["rewards"][op]
                draws, successes = st["draws"][op], st["successes"][op]
                if (not isinstance(rewards, list) or len(rewards) > book.window
                        or any(type(v) not in (int, float) or not math.isfinite(v) for v in rewards)
                        or type(draws) is not int or type(successes) is not int
                        or not 0 <= successes <= draws):
                    raise ValueError("invalid operator book counts or rewards")
            for pair in st["best"].values():
                if (not isinstance(pair, list) or len(pair) != 2
                        or type(pair[0]) not in (int, float) or not math.isfinite(pair[0])
                        or not isinstance(pair[1], str)):
                    raise ValueError("invalid operator book best entry")
            book.rewards = {
                op: deque(win, maxlen=book.window)
                for op, win in st["rewards"].items()
            }
            book.draws = {op: int(n) for op, n in st["draws"].items()}
            book.successes = {op: int(n) for op, n in st["successes"].items()}
            book.best = {
                op: (float(score), child)
                for op, (score, child) in st["best"].items()
            }

        manager: Any = None
        spec: Any = None
        config_fp = ""

        # -- (round 9, §13) where the generation loop starts.  0 is the
        # fresh start; a successful checkpoint resume raises it to the
        # number of completed generations.
        start_generation = 0
        if checkpoint_dir is not None:
            from pharmaml import __version__
            from pharmaml.exceptions import PersistenceError
            from pharmaml.generative.checkpoint_identity import genetic_config_fingerprint
            from pharmaml.utils.checkpoint_schema import (
                OperationSpec,
                implementation_fingerprint,
                validate_checkpoint,
            )
            from pharmaml.utils.checkpoints import CheckpointManager

            def current_config_fp() -> str:
                return genetic_config_fingerprint(
                    objective=self.objective,
                    config={
                        "population_size": self.population_size,
                        "generations": self.generations,
                        "mutation_rate": self.mutation_rate,
                        "crossover_rate": self.crossover_rate,
                        "mutation": self.mutation,
                        "crossover": self.crossover,
                        "elitism": self.elitism,
                        "tournament_k": self.tournament_k,
                        "max_smiles_length": self.max_smiles_length,
                        "min_heavy_atoms": self.min_heavy_atoms,
                        "operator_selection": self.operator_selection,
                        "aos_window": self.aos_window,
                        "aos_temperature": self.aos_temperature,
                        "seed": self.seed,
                        "representation": self.representation,
                    },
                    canonical_pool=canonical_pool,
                    kept_seeds=kept_seeds,
                )

            config_fp = current_config_fp()
            manager = CheckpointManager(checkpoint_dir, name="generative-search")
            spec = OperationSpec(operation_type="generative_search", operation_id=f"ga-{self.seed}")
            home = Path(checkpoint_dir)
            if home.exists() and not home.is_dir():
                raise PersistenceError("genetic checkpoint directory is not a directory")
            # Do not let the manager quarantine or silently fall back to older
            # files: preserve every checkpoint until the user has investigated.
            try:
                files = sorted(home.glob("generative-search.step-*.json*")) if home.exists() else []
            except OSError as exc:
                raise PersistenceError(f"cannot inspect genetic checkpoints: {exc}") from exc
            if any(not path.name.endswith(".json") for path in files):
                raise PersistenceError("genetic checkpoint remnants found; preserve and inspect them")
            if files and not checkpoint_resume:
                raise PersistenceError("genetic checkpoints already exist; choose a new directory for a fresh run")
            if files:
                records = []
                for path in files:
                    if path.is_symlink():
                        raise PersistenceError("genetic checkpoint symlinks are not supported")
                    checked = validate_checkpoint(path, manager_name="generative-search")
                    if not checked.ok or checked.record is None or checked.envelope is None:
                        raise PersistenceError(f"invalid genetic checkpoint {path.name}; preserve and inspect it")
                    record, envelope = checked.record, checked.envelope
                    operation = envelope["operation"]
                    if (operation.get("type") != "generative_search"
                            or operation.get("id") != f"ga-{self.seed}"
                            or envelope.get("toolkit_version") != __version__
                            or envelope.get("implementation_fingerprint") != implementation_fingerprint(sys.modules[__name__])
                            or not isinstance(record.get("state"), dict)
                            or record["state"].get("config_fp") != config_fp
                            or type(record.get("step")) is not int
                            or not 0 < record["step"] < self.generations
                            or record.get("total") != self.generations
                            or path.name != f"generative-search.step-{record['step']:06d}.json"):
                        raise PersistenceError("genetic checkpoint identity or version mismatch; "
                                               "preserve it and choose a new directory")
                    records.append(record)
                latest = max(records, key=lambda record: record["step"])
                st = latest["state"]
                try:
                    if (not isinstance(st["population"], list) or not st["population"]
                            or any(not isinstance(s, str) or not s for s in st["population"])
                            or not isinstance(st["produced"], dict)
                            or any(not isinstance(k, str) or not k or type(v) not in (int, float)
                                   or not math.isfinite(v) or not 0 <= v <= 1 for k, v in st["produced"].items())
                            or not isinstance(st["history"], list)
                            or len(st["history"]) != latest["step"]
                            or any(not isinstance(rec, dict) or rec.get("generation") != i
                                   for i, rec in enumerate(st["history"]))):
                        raise ValueError("invalid population, scores or history")
                    population = list(st["population"])
                    produced = {k: float(v) for k, v in st["produced"].items()}
                    history = [
                        {
                            "generation": int(rec["generation"]),
                            "best_score": float(rec["best_score"]),
                            "mean_score": float(rec["mean_score"]),
                            "best_smiles": str(rec["best_smiles"]),
                            "n_unique": int(rec["n_unique"]),
                            "valid_offspring_fraction": float(rec["valid_offspring_fraction"]),
                        }
                        for rec in st["history"]
                    ]
                    operator_trajectory = [dict(rec) for rec in st.get("trajectory", [])]
                    accepted_total = int(st["accepted_total"])
                    attempts_total = int(st["attempts_total"])
                    last_fraction = float(st["last_fraction"])
                    version, internal, gauss = st["rng_state"]
                    rng.setstate((int(version), tuple(int(x) for x in internal),
                                  None if gauss is None else float(gauss)))
                    if adaptive:
                        _restore_book(level1_book, st["level1_book"])
                        _restore_book(geometry_book, st["geometry_book"])
                        _restore_book(mutation_book, st["mutation_book"])
                    start_generation = len(history)
                except (KeyError, TypeError, ValueError, OverflowError) as exc:
                    raise PersistenceError("invalid genetic checkpoint state; preserve and inspect it") from exc
                _LOG.info("genetic search resumed after %d generations", start_generation)

        boundaries_since_save = 0
        for generation in range(start_generation, self.generations):
            fitness = {
                smiles: self._score(smiles)
                for smiles in population
            }
            for smiles, score in fitness.items():
                produced[smiles] = max(produced.get(smiles, 0.0), score)
            ranked = sorted(population, key=lambda s: (-fitness[s], s))
            history.append(
                {
                    "generation": generation,
                    "best_score": fitness[ranked[0]],
                    "mean_score": sum(fitness.values()) / len(fitness),
                    "best_smiles": self._working(ranked[0]),
                    "n_unique": len(set(population)),
                    "valid_offspring_fraction": last_fraction,
                }
            )
            if adaptive:
                # the operator mix in force at the start of this generation
                # (full precision; the final record doubles as the closing
                # mix -- the last generation produces no offspring).
                # probabilities() is pure and consumes no rng, so the
                # molecule streams are bit-identical either way.
                operator_trajectory.append(
                    {
                        "generation": generation,
                        "level1": level1_book.probabilities(),
                        "geometry": geometry_book.probabilities(),
                        "mutation": mutation_book.probabilities(),
                    }
                )
            if generation == self.generations - 1:
                break

            next_population = ranked[: self.elitism]
            attempts = 0
            while len(next_population) < self.population_size:
                attempts += 1
                if attempts > 50 * self.population_size:  # pragma: no cover
                    _LOG.warning(
                        "mutation/crossover yield collapsed in generation %d "
                        "-- padding the population with corpus molecules",
                        generation,
                    )
                    while len(next_population) < self.population_size:
                        next_population.append(
                            canonical_pool[rng.randrange(len(canonical_pool))]
                        )
                    break
                parent_a = self._tournament(population, fitness, rng)
                drawn_l1: str | None = None
                drawn_geometry: str | None = None
                drawn_family: str | None = None
                recombined = False
                family_survived = False
                mid_parent = 0.0
                if self.mutation == "scaffold" and self.crossover == "splice":
                    # The character-level splice destroys ring systems and
                    # would defeat scaffold preservation, so it is bypassed
                    # in scaffold mode (crossover_rate does not apply).
                    # The structural scaffold-hop crossover is NOT bypassed
                    # -- it is the mode's natural partner.
                    child = parent_a
                else:
                    parent_b = self._tournament(population, fitness, rng)
                    mid_parent = (fitness[parent_a] + fitness[parent_b]) / 2.0
                    if adaptive:
                        # level 1: the crossover-vs-clone Bernoulli becomes a
                        # credit-driven draw (uniform mode: the exact
                        # historical rng.random() comparison, unchanged)
                        drawn_l1 = level1_book.draw(rng)
                        use_cross = drawn_l1 == "crossover"
                    else:
                        use_cross = rng.random() < self.crossover_rate
                    if use_cross:
                        if adaptive:
                            (
                                child,
                                recombined,
                                drawn_geometry,
                            ) = self._recombine(
                                parent_a,
                                parent_b,
                                rng,
                                geometry_book.probabilities(),
                            )
                        else:
                            child = self._crossover(parent_a, parent_b, rng)
                    else:
                        child = parent_a
                if not adaptive:
                    child = self._mutate(child, alphabet, rng, decoration_pool)
                elif len(family_operators) == 2:
                    # level 3: the mutation family's structural if-chain
                    # becomes a weighted draw with identical fallback
                    # semantics (a failed primary mutation falls back to
                    # the character mutation -- the surviving operator
                    # earns the reward, the failed one the null reward)
                    drawn_family = mutation_book.draw(rng)
                    if drawn_family == family_operators[0]:
                        if self.mutation == "topology":
                            mutant = ring_topology_mutate(
                                child, rng, max_smiles_length=self.max_smiles_length
                            )
                        elif self.mutation == "bioisostere":
                            mutant = bioisostere_mutate(
                                child, rng, max_smiles_length=self.max_smiles_length
                            )
                        else:
                            mutant = _scaffold_mutate(
                                child, decoration_pool, rng, self.max_smiles_length
                            )
                        if mutant is not None:
                            child = mutant
                            family_survived = True
                        else:
                            child = self._character_mutate(child, alphabet, rng)
                    else:
                        child = self._character_mutate(child, alphabet, rng)
                        family_survived = True
                else:
                    # single-operator family (uniform mutation, or a scaffold
                    # corpus without decorations): no draw, no rng spent --
                    # the character mutation is the only operator
                    child = self._character_mutate(child, alphabet, rng)
                    drawn_family = family_operators[0]
                    family_survived = True
                # validity gates -- the uniform path's two `continue`s,
                # restructured so the adaptive credit assignment also sees
                # the failed attempts (identical call order and appends)
                valid = False
                child_canonical: str | None = None
                score_child: float | None = None
                if child and len(child) <= self.max_smiles_length:
                    child_canonical = self._canonical(child)
                    if (
                        child_canonical is not None
                        and len(child_canonical) <= self.max_smiles_length
                    ):
                        valid = True
                        if adaptive:
                            score_child = self._score(child_canonical)
                        if child_canonical not in next_population:
                            next_population.append(child_canonical)
                if adaptive:
                    # credit assignment: the end-to-end reward vs the null
                    # reward for a drawn operator whose product was
                    # discarded (mid_parent = 0.0 in the scaffold+splice
                    # bypass, where no second parent exists)
                    end_to_end = (score_child if score_child is not None else 0.0) - (
                        mid_parent
                    )
                    null_reward = -mid_parent
                    if drawn_l1 is not None:
                        level1_book.push(
                            drawn_l1,
                            end_to_end
                            if (drawn_l1 == "clone" or recombined)
                            else null_reward,
                            valid,
                            child_canonical if valid else None,
                            score_child,
                        )
                    if drawn_geometry is not None:
                        geometry_book.push(
                            drawn_geometry,
                            end_to_end if recombined else null_reward,
                            valid and recombined,
                            child_canonical if valid else None,
                            score_child,
                        )
                    if drawn_family is not None:
                        mutation_book.push(
                            drawn_family,
                            end_to_end if family_survived else null_reward,
                            valid and family_survived,
                            child_canonical if valid else None,
                            score_child,
                        )
            accepted = self.population_size - self.elitism
            attempts_total += attempts
            accepted_total += accepted
            if attempts:
                last_fraction = accepted / attempts
            history[-1]["valid_offspring_fraction"] = last_fraction
            population = next_population

            # -- (round 9, §13) the generation boundary: save + stop ------
            boundaries_since_save += 1
            if (
                manager is not None
                and spec is not None
                and (
                    generation >= self.generations - 2
                    or boundaries_since_save >= checkpoint_every
                )
            ):
                from pharmaml.exceptions import PersistenceError  # local: the save guard holds

                boundaries_since_save = 0
                if current_config_fp() != config_fp:
                    raise PersistenceError("genetic checkpoint setup changed during the run; "
                                           "preserve earlier checkpoints")
                rng_state = rng.getstate()
                try:
                    manager.save(
                        step=generation + 1,
                        total=self.generations,
                        state={
                            "config_fp": config_fp,
                            "population": list(population),
                            "produced": dict(produced),
                            "history": [
                                {
                                    "generation": rec["generation"],
                                    "best_score": rec["best_score"],
                                    "mean_score": rec["mean_score"],
                                    "best_smiles": rec["best_smiles"],
                                    "n_unique": rec["n_unique"],
                                    "valid_offspring_fraction": rec[
                                        "valid_offspring_fraction"
                                    ],
                                }
                                for rec in history
                            ],
                            "trajectory": operator_trajectory,
                            "accepted_total": accepted_total,
                            "attempts_total": attempts_total,
                            "last_fraction": last_fraction,
                            "rng_state": [
                                rng_state[0],
                                list(rng_state[1]),
                                rng_state[2],
                            ],
                            "level1_book": _book_state(level1_book),
                            "geometry_book": _book_state(geometry_book),
                            "mutation_book": _book_state(mutation_book),
                        },
                        note=f"generative search {generation + 1}/"
                        f"{self.generations} generations",
                        operation=spec,
                    )
                except (
                    PersistenceError,
                    OSError,
                    TypeError,
                    ValueError,
                ) as exc:
                    raise PersistenceError(
                        f"genetic checkpoint write failed at generation {generation + 1}; "
                        "preserve and inspect existing files"
                    ) from exc
            if (
                progress is not None
                and progress(
                    generation + 1, self.generations, "generative search"
                )
                is False
            ):
                from pharmaml.exceptions import JobCancelled

                raise JobCancelled(
                    f"generative search cancelled after generation "
                    f"{generation + 1}/{self.generations} -- stopped at a "
                    "checkpoint by the caller",
                    partial_results=self._partial_result(
                        produced=produced,
                        history=history,
                        population=population,
                        accepted_total=accepted_total,
                        operator_trajectory=operator_trajectory,
                        level1_book=level1_book if adaptive else None,
                        geometry_book=geometry_book if adaptive else None,
                        mutation_book=mutation_book if adaptive else None,
                    ),
                )

        ranked_all = sorted(produced.items(), key=lambda kv: (-kv[1], kv[0]))
        smiles_list = [self._working(smiles) for smiles, _ in ranked_all]
        score_list = [score for _, score in ranked_all]
        breakdown: list[dict[str, float]] = []
        score_with_breakdown = getattr(self.objective, "score_with_breakdown", None)
        for smiles in smiles_list:
            if callable(score_with_breakdown):
                breakdown.append(score_with_breakdown(smiles)[1])
            else:
                breakdown.append({})
        elapsed = time.perf_counter() - started
        metadata: dict[str, Any] = {
            "method": "genetic_algorithm",
            "seed": self.seed,
            "iterations": self.generations,
            "elapsed_s": elapsed,
            "valid_generated": accepted_total + len(population),
            "unique_generated": len(smiles_list),
            "population_size": self.population_size,
            "mutation": self.mutation,
            "crossover": self.crossover,
            "seed_molecules": [self._working(s) for s in kept_seeds],
        }
        if self.representation == "selfies":
            # SELFIES runs ONLY -- smiles-run metadata stays byte-
            # identical (no new keys, no reordered values)
            metadata["representation"] = self.representation
        if adaptive:
            # adaptive runs ONLY -- uniform-run metadata stays byte-
            # identical (no new keys, no reordered values)
            metadata["operator_selection"] = "adaptive"
            metadata["operator_stats"] = {
                "level1": level1_book.snapshot(),
                "geometry": geometry_book.snapshot(),
                "mutation": mutation_book.snapshot(),
            }
            # a SEPARATE top-level key (never nested inside operator_stats:
            # the per-operator stat tables keep their exact pinned shape)
            metadata["operator_trajectory"] = operator_trajectory
        return GenerationResult(
            smiles=smiles_list,
            scores=score_list,
            breakdown=breakdown,
            best=smiles_list[0] if smiles_list else "",
            best_score=score_list[0] if score_list else 0.0,
            history=history,
            metadata=metadata,
        )


def run_genetic_optimization(
    objective: Any,
    seed_smiles: Sequence[str] | None = None,
    corpus: Sequence[str] | None = None,
    **kwargs: Any,
) -> GenerationResult:
    """One-call genetic optimisation (thin :class:`GeneticOptimizer` wrapper).

    Example
    -------
    >>> from pharmaml.generative import QedObjective, run_genetic_optimization
    >>> result = run_genetic_optimization(QedObjective(), generations=5, seed=7)
    >>> len(result) > 0
    True
    """
    optimizer = GeneticOptimizer(objective, **kwargs)
    return optimizer.optimize(seed_smiles=seed_smiles, corpus=corpus)
