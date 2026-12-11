"""SMILES genetic algorithm: de novo and seeded molecule generation.

A pragmatic population-based optimiser in the GuacaMol / LEADD tradition,
CPU-friendly and deterministic given ``seed``:

* **genome** = canonical SMILES string (character level);
* **mutation** = random character substitution / insertion / deletion,
  followed by RDKit sanitisation and re-canonicalisation (invalid mutants
  are discarded) -- OR, in ``mutation="scaffold"`` mode, a
  scaffold-preserving decoration resampling (see :func:`_scaffold_mutate`)
  -- OR, in ``mutation="topology"`` mode, a ring-size move drawn from
  :func:`~pharmaml.generative.ring_topology_mutate` (ring contraction /
  expansion, the single-parent medchem counterpart of the scaffold-hop
  crossover's ring-topology geometry) -- OR, in ``mutation="bioisostere"``
  mode, a single-atom heteroatom exchange drawn from
  :func:`~pharmaml.generative.bioisostere_mutate` (the third single-parent
  medchem axis: an ester O for an amide N, an ether O for a thioether S,
  a ring CH2 for an N/O/S -- every mutant re-sanitised and
  re-canonicalised; ``None`` draws fall back to the character mutation
  so evolution never stalls);
* **crossover** = single-point splice of two parents, sanitised the same
  way -- OR, with ``crossover="scaffold_hop"``, a BREED-style
  homologous-cut recombination (see
  :func:`~pharmaml.generative.scaffold_hop_crossover`): both parents are
  cut at a pair of matching single acyclic bonds and the fragments
  recombined cross-wise, or at matching single ring bonds (rings merged,
  or a two-ended linker -- a single atom or a short acyclic path of up
  to four atoms -- transplanted into the cut: ring homologation by a
  whole linker alphabet -- ring topology recombines too), or a whole
  ring excised from one parent between its two single anchor bonds and
  spliced across the other's opened ring bond (fused / bridged
  bicyclics -- ring-*system* topology recombines too), or a whole ring
  spliced INTO the other's cut acyclic bond (the ring becomes the
  spacer -- ring-as-linker), or each parent's bounded acyclic middle
  exchanged for the other's homologous middle (two-point segment
  swap -- the linker / bioisostere exchange: an ester O for an amide
  N), so
  ring systems survive by construction and
  the offspring can hop scaffolds.  The character splice is not used in
  ``mutation="scaffold"`` mode (it routinely destroys ring systems,
  defeating scaffold preservation); the structural scaffold-hop
  crossover IS available there;
* **selection** = tournament of ``tournament_k`` molecules;
* **elitism** = the top ``elitism`` molecules survive a generation
  verbatim, so the best score is monotone across generations;
* **operator selection** = fixed-rate by default
  (``operator_selection="uniform"``: the ``crossover_rate`` Bernoulli,
  the flat candidate-pool draw inside the scaffold-hop crossover, the
  mutation mode's structural if-chain -- bit-identical to the
  historical optimizer) **or adaptive** (``operator_selection=
  "adaptive"``): three levels of operator choice bias themselves by
  per-operator credit instead of staying fixed -- level 1 (crossover vs
  clone), the scaffold-hop geometry (the seven buckets, renormalised
  over the geometries present in each pair's candidate pool; the splice
  crossover degenerates to the single "splice" operator) and the
  mutation family (the mode's primary mutation vs the character
  mutation).  A drawn operator earns ``(valid offspring ? score : 0.0)
  - mid-parent`` on a sliding ``aos_window``-attempt window (a drawn
  operator whose own product was discarded earns the null reward
  ``0.0 - mid-parent``); selection is a softmax over the windowed
  credit at ``aos_temperature`` with an exploration floor of
  ``1/(k*5)`` -- exactly one ``rng.random()`` per selection, so an
  adaptive run is just as deterministic as a uniform one.  Adaptive
  runs gain ``"operator_selection"``, the per-level ``"operator_stats"``
  tables and ``"operator_trajectory"`` -- one record per generation
  (index-aligned with ``history``) holding the full-precision operator
  mix in force at that generation's start, so record 0 is the fair prior
  and the final record is the closing mix (``trajectory[-1][level][op]``
  equals ``operator_stats[level][op]["final_probability"]`` up to that
  stat's 4-decimal rounding, i.e. within 5e-5); uniform runs' metadata
  is unchanged.

Two initialisation modes:

* **de novo** (``seed_smiles=None``): the population is sampled from
  ``corpus`` (default: :data:`~pharmaml.generative.DEFAULT_CORPUS`);
* **seeded** (``seed_smiles=[...]``): the user's molecules anchor
  generation 0 and corpus molecules pad the population up to
  ``population_size`` (pass ``corpus=seed_smiles`` too for a strictly
  seed-isolated run), so the search explores the seeds' neighbourhood
  alongside the corpus's diversity -- the "with some sample molecules"
  mode.

Example
-------
>>> from pharmaml.generative import GeneticOptimizer, QedObjective
>>> result = GeneticOptimizer(QedObjective(), population_size=32,
...                           generations=5, seed=42).optimize()
>>> result.best_score >= 0.5
True
>>> # adaptive operator selection: the GA learns which operators pay off
>>> adaptive = GeneticOptimizer(QedObjective(), population_size=16,
...                             generations=4, seed=42,
...                             operator_selection="adaptive").optimize()
>>> adaptive.metadata["operator_selection"]
'adaptive'
>>> stats = adaptive.metadata["operator_stats"]
>>> sorted(stats)
['geometry', 'level1', 'mutation']
>>> sorted(stats["level1"])
['clone', 'crossover']
>>> stats["level1"]["clone"]["draws"] > 0 and stats["mutation"]["character"]["draws"] > 0
True
>>> traj = adaptive.metadata["operator_trajectory"]
>>> len(traj) == adaptive.metadata["iterations"] == len(adaptive.history)
True
>>> round(traj[0]["level1"]["crossover"], 1)   # record 0: the fair prior
0.5
>>> traj[0]["mutation"] == {"character": 1.0}   # default mutation: 1-operator family
True

(The r474 split: the scaffold half -- the labelled-Murcko split, the
decoration pool, the scaffold mutation, the adaptive operator book --
now lives in :mod:`pharmaml.generative._genetic_scaffold`, the
optimizer half -- _validated_score, the GeneticOptimizer class, the
one-call wrapper -- in :mod:`pharmaml.generative._genetic_optimizer`;
this hub re-exports both so the public surface above is unchanged,
the r469 tuner / r470 xai / r471 explain / r472 molgraph / r473 rsm
precedent.)
"""

from __future__ import annotations

from pharmaml.generative._genetic_optimizer import (  # every name rides __all__ -- no F401 fires
    GeneticOptimizer,
    run_genetic_optimization,
)
from pharmaml.generative._genetic_scaffold import (  # noqa: F401 -- the four probed privates (tests/test_generative.py)
    _build_decoration_pool,
    _OperatorBook,
    _scaffold_mutate,
    _scaffold_split,
)

__all__ = ["GeneticOptimizer", "run_genetic_optimization"]
