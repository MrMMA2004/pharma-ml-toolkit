"""The genetic scaffold machinery -- the labelled-Murcko split, the
scaffold mutation, the adaptive operator book (the r474 split).

The scaffold half of :mod:`pharmaml.generative.genetic` -- the cached
``_scaffold_split`` (a SMILES parsed into its labelled Murcko core +
decoration fragments), the dummy-label stripping, the corpus-backed
decoration pool, the scaffold-preserving mutation with its drop
probability, and the ``_OperatorBook`` adaptive operator selection with
its starvation-floor margin -- moved VERBATIM when ``genetic`` split
along the ``class GeneticOptimizer`` boundary (the r469 tuner / r470 xai
/ r471 explain / r472 molgraph / r473 rsm precedent); the hub re-exports
both halves so every caller and the module ``__all__`` keep resolving
identically.  This module never imports the optimizer -- the dependency
is one-directional, no cycle.
"""
from __future__ import annotations

import math
import random
from collections import deque
from collections.abc import Sequence
from functools import lru_cache
from typing import Any

from pharmaml.generative._utils import require_rdkit

#: Probability that a resampled decoration slot is dropped entirely (rather
#: than replaced with a corpus decoration) by the scaffold mutation.
_DROP_PROBABILITY = 0.25

#: Exploration-floor margin for the adaptive operator selection: every
#: operator keeps at least ``1 / (k * margin)`` of its level's draw
#: probability (``k`` = operators at the level), so a consistently failing
#: operator starves towards the floor but can never be fully abandoned --
#: the starvation pathology guard (credits stay finite, selection never
#: degenerates into a NaN or a division by zero).
_AOS_FLOOR_MARGIN = 5.0




# ---------------------------------------------------------------------------
# Scaffold-preserving mutation machinery
# ---------------------------------------------------------------------------
@lru_cache(maxsize=4096)
def _scaffold_split(smiles: str) -> tuple[str, tuple[str, ...]] | None:
    """Split ``smiles`` into its (labelled) Murcko core + decorations.

    Returns ``(core_smiles, decoration_smiles)`` where the core carries
    ``[*:k]`` dummy atoms at every attachment point (labelled 1..k in a
    deterministic order) and each decoration fragment carries the matching
    label -- so ``Chem.molzip(core, decorations)`` rebuilds exactly the
    parent molecule.  ``None`` when there is nothing to split (acyclic
    molecule, bare ring system without decorations, unparseable input, or
    any RDKit failure -- robustness first).
    """
    Chem = require_rdkit()
# rdkit-stubs does not re-export DisableLog/EnableLog on rdkit.RDLogger,
    # but rdBase (their defining module) is fully typed.
    from rdkit.Chem.Scaffolds import MurckoScaffold
    from rdkit.rdBase import DisableLog, EnableLog

    if not isinstance(smiles, str) or not smiles.strip():
        return None
    DisableLog("rdApp.error")
    try:
        mol = Chem.MolFromSmiles(smiles)
    except Exception:  # noqa: BLE001 - RDKit can raise on hostile input
        return None
    finally:
        EnableLog("rdApp.error")
    if mol is None:
        return None

    scaffold = MurckoScaffold.GetScaffoldForMol(mol)
    if scaffold.GetNumAtoms() == 0:
        return None  # acyclic parent: no framework to preserve
    match = mol.GetSubstructMatch(scaffold)
    if not match:
        return None
    in_scaffold = set(match)
    # attachment pairs (scaffold atom position, outside neighbour), ranked
    # deterministically: label k = k-th attachment in sorted pair order.
    pairs = sorted(
        (j, neighbour.GetIdx())
        for j, atom_idx in enumerate(match)
        for neighbour in mol.GetAtomWithIdx(atom_idx).GetNeighbors()
        if neighbour.GetIdx() not in in_scaffold
    )
    if not pairs:
        return None  # bare scaffold: no decorations to resample
    ranks_by_j: dict[int, list[int]] = {}
    for rank, (j, _neighbour) in enumerate(pairs, start=1):
        ranks_by_j.setdefault(j, []).append(rank)

    core = Chem.ReplaceSidechains(mol, scaffold)
    if core is None:
        return None
    core_match = core.GetSubstructMatch(scaffold)
    if not core_match:
        return None
    dummies_by_j: dict[int, list[int]] = {}
    for atom in core.GetAtoms():
        if atom.GetAtomicNum() != 0:
            continue
        neighbours = atom.GetNeighbors()
        if len(neighbours) != 1:
            return None
        j = core_match.index(neighbours[0].GetIdx())
        dummies_by_j.setdefault(j, []).append(atom.GetIdx())
    rw_core = Chem.RWMol(core)
    for j, dummy_ids in dummies_by_j.items():
        ranks = ranks_by_j.get(j, [])
        if len(dummy_ids) != len(ranks):
            return None
        for dummy_id, rank in zip(sorted(dummy_ids), ranks):
            atom = rw_core.GetAtomWithIdx(dummy_id)
            atom.SetAtomMapNum(rank)
            atom.SetIsotope(0)
    core_smiles = Chem.MolToSmiles(rw_core.GetMol())

    # ReplaceCore(labelByIndex=True) labels each decoration dummy with the
    # scaffold-atom position it was attached to -- relabel to the ranks.
    side = Chem.ReplaceCore(mol, scaffold, labelByIndex=True)
    if side is None:
        return None
    rank_queues = {j: list(ranks) for j, ranks in ranks_by_j.items()}
    decoration_smiles: list[str] = []
    for fragment in Chem.GetMolFrags(side, asMols=True):
        rw_fragment = Chem.RWMol(fragment)
        saw_dummy = False
        for atom in rw_fragment.GetAtoms():
            if atom.GetAtomicNum() != 0:
                continue
            queue = rank_queues.get(atom.GetIsotope())
            if not queue:
                return None
            atom.SetAtomMapNum(queue.pop(0))
            atom.SetIsotope(0)
            saw_dummy = True
        if not saw_dummy:
            return None  # untracked fragment: refuse rather than lose atoms
        decoration_smiles.append(Chem.MolToSmiles(rw_fragment.GetMol()))
    return core_smiles, tuple(decoration_smiles)


def _strip_dummy_label(fragment_smiles: str) -> str:
    """Remove the attachment label from a single-dummy decoration SMILES."""
    Chem = require_rdkit()
    fragment = Chem.MolFromSmiles(fragment_smiles)
    if fragment is None:  # pragma: no cover - split output always parses
        return fragment_smiles
    rw = Chem.RWMol(fragment)
    for atom in rw.GetAtoms():
        if atom.GetAtomicNum() == 0:
            atom.SetAtomMapNum(0)
            atom.SetIsotope(0)
    return Chem.MolToSmiles(rw.GetMol())


@lru_cache(maxsize=8)
def _decoration_pool(corpus_key: tuple[str, ...]) -> tuple[str, ...]:
    """Corpus-derived decoration vocabulary (memoised on the corpus tuple)."""
    pool: list[str] = []
    for smiles in corpus_key:
        split = _scaffold_split(smiles)
        if split is None:
            continue
        for fragment_smiles in split[1]:
            if fragment_smiles.count("[*") != 1:
                continue  # only single-attachment decorations are reusable
            pool.append(fragment_smiles)
    return tuple(dict.fromkeys(_strip_dummy_label(s) for s in pool))


def _build_decoration_pool(corpus: Sequence[str]) -> list[str]:
    """Decoration vocabulary derived from ``corpus`` (deterministic order).

    Every corpus molecule is decomposed once into Murcko scaffold +
    decorations (see :func:`_scaffold_split`); the single-attachment
    decorations, label-stripped and de-duplicated, form the vocabulary the
    scaffold mutation samples from.  Murcko decorations are always acyclic
    (any ring would be part of the framework), which is what makes scaffold
    preservation structural rather than lucky.
    """
    return list(_decoration_pool(tuple(corpus)))


def _scaffold_mutate(
    smiles: str,
    pool: Sequence[str],
    rng: random.Random,
    max_smiles_length: int,
) -> str | None:
    """Decoration-resampling mutation that preserves the Murcko scaffold.

    Keeps the parent's Murcko framework verbatim and replaces a random
    non-empty subset of its decorations with entries sampled from the
    corpus-derived ``pool`` (or drops them).  Returns the canonical mutant
    SMILES, or ``None`` when the parent has no scaffold / no decorations,
    the pool is unusable for it, the mutant would exceed
    ``max_smiles_length``, or RDKit raises anywhere in the pipeline -- the
    caller then falls back to the standard character mutation
    (robustness first: never crash, never emit a dummy-bearing or empty
    molecule).
    """
    Chem = require_rdkit()
    from rdkit.rdBase import DisableLog, EnableLog

    # Occasional chemically invalid re-attachments are EXPECTED (they fall
    # back to the character mutation); RDKit logs the sanitisation failures
    # to stderr before the exception surfaces -- keep the loop quiet (the
    # canonical_smiles guard-family precedent).
    DisableLog("rdApp.error")
    try:
        split = _scaffold_split(smiles)
        if split is None:
            return None
        core_smiles, fragment_smiles = split
        # only single-attachment decorations can be replaced/dropped;
        # bridging multi-dummy fragments are always kept as-is
        replaceable = [
            index for index, fragment in enumerate(fragment_smiles)
            if fragment.count("[*") == 1
        ]
        if not replaceable:
            return None
        n_change = rng.randint(1, len(replaceable))
        chosen = set(rng.sample(replaceable, n_change))

        rw_core = Chem.RWMol(Chem.MolFromSmiles(core_smiles))
        kept: list[str] = []
        for index, fragment in enumerate(fragment_smiles):
            if index not in chosen:
                kept.append(fragment)
                continue
            parsed = Chem.MolFromSmiles(fragment)
            if parsed is None:  # pragma: no cover - split output always parses
                return None
            label = next(
                atom.GetAtomMapNum()
                for atom in parsed.GetAtoms()
                if atom.GetAtomicNum() == 0
            )
            if rng.random() < _DROP_PROBABILITY:
                # Drop the decoration by turning its core dummy into an
                # explicit hydrogen (plain RemoveAtom would leave e.g. an
                # aromatic N without its H -> "Can't kekulize" on sanitise;
                # an unmatched dummy would leak [*:k] into the offspring).
                # RemoveHs below collapses the graph-H back to implicit.
                for dummy_id in (
                    atom.GetIdx()
                    for atom in rw_core.GetAtoms()
                    if atom.GetAtomicNum() == 0 and atom.GetAtomMapNum() == label
                ):
                    hydrogen = rw_core.GetAtomWithIdx(dummy_id)
                    hydrogen.SetAtomicNum(1)
                    hydrogen.SetAtomMapNum(0)
                    hydrogen.SetIsotope(0)
                    hydrogen.SetFormalCharge(0)
                    hydrogen.SetNumExplicitHs(0)
                    hydrogen.SetNoImplicit(True)
            else:
                replacement = Chem.MolFromSmiles(pool[rng.randrange(len(pool))])
                if replacement is None:  # pragma: no cover - pool always parses
                    return None
                rw_replacement = Chem.RWMol(replacement)
                for atom in rw_replacement.GetAtoms():
                    if atom.GetAtomicNum() == 0:
                        atom.SetAtomMapNum(label)
                kept.append(Chem.MolToSmiles(rw_replacement.GetMol()))

        core = rw_core.GetMol()
        Chem.SanitizeMol(core)
        if kept:
            side = Chem.MolFromSmiles(".".join(kept))
            if side is None:  # pragma: no cover - kept fragments always parse
                return None
            product = Chem.molzip(core, side)
        else:
            product = core  # every decoration dropped: the bare framework
        Chem.SanitizeMol(product)
        product = Chem.RemoveHs(product)  # graph-H drops -> implicit / [nH]
        mutant = Chem.MolToSmiles(product)
        if not mutant or len(mutant) > max_smiles_length:
            return None
        return mutant
    except Exception:  # noqa: BLE001 - robustness-first fallback contract
        return None
    finally:
        EnableLog("rdApp.error")


class _OperatorBook:
    """Sliding-window credit book + softmax-with-floor selection (one level).

    The adaptive operator selection's bookkeeping for ONE biasable level
    of the GA loop: level 1 (crossover vs clone), the recombination
    geometry (the seven scaffold-hop buckets, or the single ``"splice"``
    bucket in splice mode) or the mutation family (the mode's primary
    mutation vs the character mutation).  Each drawn operator earns one
    reward per attempt,

    ``reward = (valid offspring ? score(offspring) : 0.0) - mid_parent``,

    pushed into a sliding window of the last ``window`` attempts.  The
    null-reward convention: a drawn operator whose own product was
    discarded (its call returned ``None`` / fell back) takes ``0.0 -
    mid_parent`` -- failed operators are charged, not forgiven.  Credit
    is the window mean (an empty window reads as the neutral ``0.0``,
    never NaN); selection is

    ``p_i = floor + (1 - k * floor) * softmax(credit_i / temperature)``

    with ``floor = 1 / (k * _AOS_FLOOR_MARGIN)`` -- exactly one
    ``rng.random()`` per selection, resolved by cumulative-sum inversion
    over the book's fixed operator order.
    """

    def __init__(
        self, operators: Sequence[str], window: int, temperature: float
    ) -> None:
        self.operators: list[str] = list(operators)
        self.window = window
        self.temperature = temperature
        self.rewards: dict[str, deque[float]] = {
            op: deque(maxlen=window) for op in self.operators
        }
        self.draws: dict[str, int] = {op: 0 for op in self.operators}
        self.successes: dict[str, int] = {op: 0 for op in self.operators}
        self.best: dict[str, tuple[float, str]] = {}

    def credit(self, op: str) -> float:
        """Mean of ``op``'s reward window (0.0 when the window is empty)."""
        window = self.rewards[op]
        if not window:
            return 0.0  # empty window -> neutral prior, never NaN
        return sum(window) / len(window)

    def probabilities(
        self, present: Sequence[str] | None = None
    ) -> dict[str, float]:
        """Selection probabilities over ``present`` (default: all operators).

        The floor keeps every operator a minimum ``1 / (k * margin)``
        share of the draws, so a starving operator is demoted, never
        abandoned; the softmax rest carries the credit signal.
        """
        ops = [op for op in self.operators if present is None or op in present]
        if not ops:
            return {}
        if len(ops) == 1:
            return {ops[0]: 1.0}
        k = len(ops)
        floor = 1.0 / (k * _AOS_FLOOR_MARGIN)
        credits = [self.credit(op) for op in ops]
        top = max(credits)
        exps = [math.exp((value - top) / self.temperature) for value in credits]
        total = sum(exps)
        return {
            op: floor + (1.0 - k * floor) * (weight / total)
            for op, weight in zip(ops, exps)
        }

    def draw(self, rng: random.Random, present: Sequence[str] | None = None) -> str:
        """Draw one operator: a single ``rng.random()`` via cumsum inversion.

        Raises ``ValueError`` when ``present`` names no operator of this
        book (an empty draw is a caller bug, not a float-tail case).
        """
        probabilities = self.probabilities(present)
        operators = list(probabilities)
        if not operators:
            raise ValueError(
                f"no operator of this book is present in {present!r}"
            )
        pick = rng.random()
        cumulative = 0.0
        for op in operators:
            cumulative += probabilities[op]
            if pick < cumulative:
                return op
        return operators[-1]  # float-tail guard (deterministic)

    def push(
        self,
        op: str,
        reward: float,
        success: bool,
        child: str | None,
        child_score: float | None,
    ) -> None:
        """Record one attempt: reward into the window, tallies, best offspring."""
        self.rewards[op].append(reward)
        self.draws[op] += 1
        if success:
            self.successes[op] += 1
            if (
                child is not None
                and child_score is not None
                and (op not in self.best or child_score > self.best[op][0])
            ):
                self.best[op] = (child_score, child)

    def snapshot(self) -> dict[str, dict[str, Any]]:
        """The metadata artifact: operator -> tallies / credit / probability.

        ``credit``, ``final_probability`` and ``best_offspring_score``
        are rounded to 4 decimal places (a display artifact -- a
        level's rounded probabilities can sum to 1 with an error of
        up to ~5e-4; see :meth:`GeneticOptimizer.optimize`'s Returns
        notes).  The live, unrounded probabilities are
        :meth:`probabilities` -- the GA itself draws from those.
        """
        probabilities = self.probabilities()
        table: dict[str, dict[str, Any]] = {}
        for op in self.operators:
            best_score, best_child = self.best.get(op, (0.0, None))
            table[op] = {
                "draws": self.draws[op],
                "successes": self.successes[op],
                "credit": round(self.credit(op), 4),
                "final_probability": round(probabilities.get(op, 0.0), 4),
                "best_offspring": best_child,
                "best_offspring_score": round(best_score, 4),
            }
        return table
