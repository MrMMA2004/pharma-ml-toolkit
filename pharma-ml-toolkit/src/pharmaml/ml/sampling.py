"""Survey-grade sampling designs, separated from model splits (part25
Phase 14).

:mod:`pharmaml.ml.splits` divides a dataset into TRAINING and TEST
parts so a model can be scored honestly.  This module does something
else: it draws a SAMPLE from a POPULATION so that quantities measured
on the sample can be stated about the whole -- and when they cannot
(there are no inclusion probabilities), it says so instead of
implying representativeness.

**The five probability designs** -- every selected row carries its
inclusion probability and its design weight (``1 / pi``):

* ``simple_random`` -- ``n`` of ``N`` uniform without replacement
  (``pi = n/N``).
* ``systematic`` -- every ``k``-th row from a seeded random start
  (``pi = 1/k`` for every row; the realized count is reported, since
  ``N`` is not always a multiple of ``k``).
* ``stratified`` -- proportional allocation over a stratum column
  (largest-remainder so the strata sum to ``n`` exactly), then a
  seeded SRS within each stratum (``pi = n_h / N_h``).
* ``cluster`` -- a seeded SRS over the CLUSTERS ( wards, sites,
  plates), every row of a selected cluster enters (``pi = c/C``).
* ``multistage`` -- clusters first, then ``per_cluster`` rows by SRS
  within each selected cluster (``pi = (c/C) * (m_h/N_h)``) --
  the two-stage design real surveys use.

**The four non-probability designs** -- honest by construction:

* ``convenience`` -- the first ``n`` rows (or caller positions), in
  the order given.  No inclusion probabilities exist.
* ``snowball`` -- seed positions expanded through a caller-supplied
  link map for ``waves`` rounds (the network sample: whoever the
  seeds name, and whoever they name).
* ``quota`` -- fill per-stratum quotas in frame order until each is
  met; unfilled quotas are REPORTED, never silently ignored.
* ``purposive`` -- caller-specified positions (the criterion is the
  caller's; the module records it, it does not invent one).

A non-probability sample is NEVER reported as representative: the
result's ``representative`` flag is false, its inclusion probabilities
are ``None`` (they do not exist), and its statement says why.  A
probability design's weights are exactly ``1/pi`` for every selected
row -- ready for weighted estimation.

**Sampling is not splitting.**  A sample answers "what does this
population look like?"; a split answers "how do I score a model
without leakage?".  The group/scaffold/temporal-aware MODEL splits
live in :mod:`pharmaml.ml.splits` (``SPLIT_STRATEGIES``) -- never
here.

Examples
--------
>>> import pandas as pd
>>> from pharmaml.ml.sampling import draw_sample, list_sampling_designs

>>> pop = pd.DataFrame({
...     "ward": ["A", "A", "B", "B", "C", "C"],
...     "value": [1.0, 2.0, 3.0, 4.0, 5.0, 6.0],
... })

A stratified draw over the ward column -- every selected row carries
its inclusion probability and weight:

>>> result = draw_sample(pop, "stratified", stratum="ward",
...                      n=4, seed=42)
>>> result.probability, result.representative
(True, True)
>>> len(result.sample)
4
>>> result.inclusion_prob    # allocation A:2 B:1 C:1 -> 2/2, 2/2, 1/2, 1/2
[1.0, 1.0, 0.5, 0.5]
>>> result.weight
[1.0, 1.0, 2.0, 2.0]

The convenience design is honest about what it is:

>>> conv = draw_sample(pop, "convenience", n=2)
>>> (conv.probability, conv.representative)
(False, False)
>>> conv.inclusion_prob is None    # they do not exist
True
>>> "not representative" in conv.statement
True

Every draw is seeded-reproducible:

>>> again = draw_sample(pop, "stratified", stratum="ward", n=4, seed=42)
>>> again.sample["value"].tolist() == result.sample["value"].tolist()
True
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

import numpy as np
import pandas as pd

from pharmaml.exceptions import DataValidationError
from pharmaml.logger import get_logger

_LOG = get_logger(__name__)

__all__ = [
    "NONPROBABILITY_DESIGNS",
    "PROBABILITY_DESIGNS",
    "SAMPLING_VS_SPLITS_NOTE",
    "SamplingResult",
    "draw_sample",
    "list_sampling_designs",
]

#: The five probability designs.
PROBABILITY_DESIGNS: tuple[str, ...] = (
    "simple_random", "systematic", "stratified", "cluster", "multistage",
)

#: The four non-probability designs.
NONPROBABILITY_DESIGNS: tuple[str, ...] = (
    "convenience", "snowball", "quota", "purposive",
)

#: The honesty note that rides every response: sampling (describing a
#: population) is a different act from model splitting (scoring a
#: model without leakage), and the leakage-aware splits live elsewhere.
SAMPLING_VS_SPLITS_NOTE: str = (
    "Sampling describes a population; a model split scores a model "
    "without leakage. The patient/site/time/clone/scaffold-aware model "
    "splits live in pharmaml.ml.splits (SPLIT_STRATEGIES: random, "
    "stratified, scaffold, group, kennard_stone, temporal) -- never in "
    "the sampling module."
)

_NON_REPRESENTATIVE_STATEMENT: str = (
    "A non-probability sample: the selection depended on convenience, "
    "network position, quota filling or a caller criterion -- not on "
    "known inclusion probabilities. It is not representative of the "
    "population, and no design-weighted estimation is valid on it."
)


@dataclass
class SamplingResult:
    """One drawn sample with its design metadata.

    ``inclusion_prob``/``weight`` are per SELECTED row (parallel to
    ``sample``); both are ``None`` for non-probability designs -- they
    do not exist, and pretending they do is the error this field
    exists to prevent.
    """

    sample: pd.DataFrame
    design: str
    probability: bool
    representative: bool
    statement: str
    inclusion_prob: list[float] | None
    weight: list[float] | None
    seed: int | None
    n_population: int
    report: dict[str, Any] = field(default_factory=dict)

    def summary(self) -> dict[str, Any]:
        """The JSON-safe summary (the API surface)."""
        return {
            "design": self.design,
            "probability": self.probability,
            "representative": self.representative,
            "statement": self.statement,
            "seed": self.seed,
            "n_population": self.n_population,
            "n_sample": int(self.sample.shape[0]),
            "inclusion_prob": self.inclusion_prob,
            "weight": self.weight,
            "report": self.report,
        }


# ---------------------------------------------------------------------------
# Validation helpers
# ---------------------------------------------------------------------------


def _require_n(n: Any, n_population: int, *, allow_none: bool = False) -> None:
    if n is None:
        if allow_none:
            return
        raise DataValidationError("n is required for this design")
    if not isinstance(n, int) or isinstance(n, bool):
        raise DataValidationError(f"n must be an int, got {type(n).__name__}")
    if n < 1:
        raise DataValidationError(f"n must be >= 1, got {n}")
    if n > n_population:
        raise DataValidationError(
            f"n={n} exceeds the population ({n_population} rows)"
        )


def _require_seed(seed: Any) -> int:
    if seed is None:
        raise DataValidationError(
            "seed is required for a probability design (a reproducible "
            "draw is part of the contract); pass seed=0 for an "
            "arbitrary-but-recorded draw"
        )
    if not isinstance(seed, int) or isinstance(seed, bool) or seed < 0:
        raise DataValidationError(f"seed must be a non-negative int, got {seed!r}")
    return seed


def _require_column(frame: pd.DataFrame, column: Any, design: str) -> None:
    if not isinstance(column, str) or column not in frame.columns:
        raise DataValidationError(
            f"{design}: stratum/cluster column {column!r} not in frame "
            f"({sorted(map(str, frame.columns))})"
        )


def _positions_from(positions: Any, n_population: int, design: str) -> list[int]:
    if not isinstance(positions, (list, tuple)) or not positions:
        raise DataValidationError(
            f"{design}: positions must be a non-empty list of row numbers"
        )
    out: list[int] = []
    for p in positions:
        if not isinstance(p, int) or isinstance(p, bool):
            raise DataValidationError(
                f"{design}: positions must be ints, got {p!r}"
            )
        if not 0 <= p < n_population:
            raise DataValidationError(
                f"{design}: position {p} outside the population "
                f"[0, {n_population})"
            )
        out.append(p)
    if len(set(out)) != len(out):
        raise DataValidationError(f"{design}: duplicate positions given")
    return out


def _largest_remainder_allocation(
    sizes: Mapping[str, int], total: int,
) -> dict[str, int]:
    """Proportional allocation summing to ``total`` exactly.

    Each unit gets its floor, the remainder is distributed to the
    largest fractional parts (ties by stratum name for determinism).
    """
    population = sum(sizes.values())
    if population == 0 or total <= 0:
        return {k: 0 for k in sizes}
    exact = {k: total * s / population for k, s in sizes.items()}
    floors = {k: int(v) for k, v in exact.items()}
    remainder = total - sum(floors.values())
    order = sorted(
        sizes, key=lambda k: (-(exact[k] - floors[k]), k)
    )
    for k in order[:remainder]:
        floors[k] += 1
    return floors


def _sorted_unique(frame: pd.DataFrame, column: str) -> list[Any]:
    """Deterministic cluster/stratum key order (sorted, NaN-free)."""
    keys = [k for k in frame[column].tolist() if not pd.isna(k)]
    return sorted(set(keys), key=lambda k: (str(type(k)), str(k)))


# ---------------------------------------------------------------------------
# The five probability designs
# ---------------------------------------------------------------------------


def _simple_random(frame: pd.DataFrame, n: Any, seed: Any,
                   ) -> tuple[list[int], dict[str, Any], list[float]]:
    _require_n(n, len(frame))
    rng = np.random.default_rng(_require_seed(seed))
    chosen = sorted(int(i) for i in rng.choice(len(frame), size=n, replace=False))
    pi = [n / len(frame)] * len(chosen)
    return chosen, {"n": n, "N": len(frame)}, pi


def _systematic(frame: pd.DataFrame, n: Any, seed: Any,
                ) -> tuple[list[int], dict[str, Any], list[float]]:
    _require_n(n, len(frame))
    seed = _require_seed(seed)
    interval = len(frame) // n
    if interval < 1:
        raise DataValidationError(
            f"systematic: n={n} too large for interval 1 (population {len(frame)})"
        )
    rng = np.random.default_rng(seed)
    start = int(rng.integers(0, interval))
    chosen = list(range(start, len(frame), interval))
    pi = [1.0 / interval] * len(chosen)
    return chosen, {
        "n": n, "interval": interval, "start": start,
        "realized_n": len(chosen),
        "note": (
            f"every {interval}-th row from seeded start {start}; the realized "
            f"count is {len(chosen)} (N={len(frame)} is not a multiple of "
            f"the interval) -- reported, never silently rounded"
        ) if len(chosen) != n else f"every {interval}-th row from start {start}",
    }, pi


def _stratified(frame: pd.DataFrame, stratum: Any, n: Any, seed: Any,
                ) -> tuple[list[int], dict[str, Any], list[float]]:
    _require_column(frame, stratum, "stratified")
    _require_n(n, len(frame))
    rng = np.random.default_rng(_require_seed(seed))
    sizes = {
        str(k): int((frame[stratum] == k).sum())
        for k in _sorted_unique(frame, stratum)
    }
    allocation = _largest_remainder_allocation(sizes, n)
    chosen: list[int] = []
    pi: list[float] = []
    per_stratum: dict[str, dict[str, int]] = {}
    for key, n_h in allocation.items():
        members = np.flatnonzero(
            (frame[stratum].astype(str) == key).to_numpy()
        )
        per_stratum[key] = {
            "population": len(members), "target": n_h,
            "selected": min(n_h, len(members)),
        }
        if n_h == 0 or len(members) == 0:
            continue
        take = min(n_h, len(members))
        picked = sorted(
            int(i) for i in rng.choice(members, size=take, replace=False)
        )
        chosen.extend(picked)
        pi.extend([take / len(members)] * take)
    chosen_sorted = sorted(chosen)
    order = {pos: i for i, pos in enumerate(chosen)}
    pi_sorted = [pi[order[pos]] for pos in chosen_sorted]
    report = {
        "stratum_column": stratum, "allocation": "proportional "
        "(largest remainder)", "per_stratum": per_stratum,
    }
    return chosen_sorted, report, pi_sorted


def _cluster_keys(frame: pd.DataFrame, column: str) -> dict[Any, np.ndarray]:
    return {
        k: np.flatnonzero((frame[column] == k).to_numpy())
        for k in _sorted_unique(frame, column)
    }


def _cluster(frame: pd.DataFrame, column: Any, n_clusters: Any, seed: Any,
             ) -> tuple[list[int], dict[str, Any], list[float]]:
    _require_column(frame, column, "cluster")
    if not isinstance(n_clusters, int) or isinstance(n_clusters, bool) or n_clusters < 1:
        raise DataValidationError(
            f"cluster: n_clusters must be a positive int, got {n_clusters!r}"
        )
    rng = np.random.default_rng(_require_seed(seed))
    groups = _cluster_keys(frame, column)
    keys = list(groups)
    if n_clusters > len(keys):
        raise DataValidationError(
            f"cluster: n_clusters={n_clusters} exceeds the {len(keys)} clusters"
        )
    picked = sorted(int(i) for i in rng.choice(len(keys), size=n_clusters, replace=False))
    chosen: list[int] = []
    per_cluster: dict[str, dict[str, int]] = {}
    for i in picked:
        key = keys[i]
        members = groups[key]
        per_cluster[str(key)] = {
            "population": len(members), "selected": len(members),
        }
        chosen.extend(int(m) for m in members)
    chosen.sort()
    pi = [n_clusters / len(keys)] * len(chosen)
    report = {
        "cluster_column": column, "n_clusters": n_clusters,
        "n_clusters_total": len(keys), "per_cluster": per_cluster,
    }
    return chosen, report, pi


def _multistage(frame: pd.DataFrame, column: Any, n_clusters: Any,
                per_cluster: Any, seed: Any,
                ) -> tuple[list[int], dict[str, Any], list[float]]:
    _require_column(frame, column, "multistage")
    if not isinstance(n_clusters, int) or isinstance(n_clusters, bool) or n_clusters < 1:
        raise DataValidationError(
            f"multistage: n_clusters must be a positive int, got {n_clusters!r}"
        )
    if not isinstance(per_cluster, int) or isinstance(per_cluster, bool) or per_cluster < 1:
        raise DataValidationError(
            f"multistage: per_cluster must be a positive int, got {per_cluster!r}"
        )
    rng = np.random.default_rng(_require_seed(seed))
    groups = _cluster_keys(frame, column)
    keys = list(groups)
    if n_clusters > len(keys):
        raise DataValidationError(
            f"multistage: n_clusters={n_clusters} exceeds the {len(keys)} clusters"
        )
    picked = sorted(int(i) for i in rng.choice(len(keys), size=n_clusters, replace=False))
    chosen: list[int] = []
    pi: list[float] = []
    per_stage: dict[str, dict[str, int]] = {}
    cluster_share = n_clusters / len(keys)
    for i in picked:
        key = keys[i]
        members = groups[key]
        take = min(per_cluster, len(members))
        per_stage[str(key)] = {
            "population": len(members), "selected": take,
        }
        if take == 0:
            continue
        sel = sorted(int(m) for m in rng.choice(members, size=take, replace=False))
        chosen.extend(sel)
        pi.extend([cluster_share * (take / len(members))] * take)
    chosen_sorted = sorted(chosen)
    order = {pos: i for i, pos in enumerate(chosen)}
    pi_sorted = [pi[order[pos]] for pos in chosen_sorted]
    report = {
        "cluster_column": column, "n_clusters": n_clusters,
        "per_cluster_target": per_cluster, "n_clusters_total": len(keys),
        "per_cluster_realized": per_stage,
        "design": "two-stage (clusters by SRS, rows by SRS within)",
    }
    return chosen_sorted, report, pi_sorted


# ---------------------------------------------------------------------------
# The four non-probability designs
# ---------------------------------------------------------------------------


def _convenience(frame: pd.DataFrame, n: Any, positions: Any,
                 ) -> tuple[list[int], dict[str, Any]]:
    if positions is not None:
        chosen = _positions_from(positions, len(frame), "convenience")
        note = "caller-specified positions, kept in the given order"
        return chosen, {"n": len(chosen), "note": note}
    _require_n(n, len(frame))
    chosen = list(range(n))
    return chosen, {
        "n": n,
        "note": "the first n rows as given -- order-of-arrival, not randomness",
    }


def _snowball(frame: pd.DataFrame, seeds: Any, links: Any, waves: Any,
              ) -> tuple[list[int], dict[str, Any]]:
    chosen = _positions_from(seeds, len(frame), "snowball")
    if not isinstance(links, Mapping):
        raise DataValidationError(
            "snowball: links must be a dict of position -> [positions]"
        )
    if not isinstance(waves, int) or isinstance(waves, bool) or waves < 0:
        raise DataValidationError(f"snowball: waves must be >= 0, got {waves!r}")
    known = set(chosen)
    frontier = list(chosen)
    wave_report: list[dict[str, int]] = []
    for wave in range(waves):
        named: list[int] = []
        for src in frontier:
            targets = links.get(src, [])
            if not isinstance(targets, (list, tuple)):
                raise DataValidationError(
                    f"snowball: links[{src!r}] must be a list of positions"
                )
            for t in targets:
                if not isinstance(t, int) or isinstance(t, bool) or not 0 <= t < len(frame):
                    raise DataValidationError(
                        f"snowball: link target {t!r} outside the population"
                    )
                if t not in known:
                    named.append(t)
        added = sorted(set(named))
        wave_report.append(
            {"wave": wave + 1, "added": len(added)}
        )
        known.update(added)
        frontier = added
        if not frontier:
            break
    chosen = sorted(known)
    return chosen, {
        "seeds": len(seeds), "waves": waves, "per_wave": wave_report,
        "note": "network expansion through the caller's link map",
    }


def _quota(frame: pd.DataFrame, stratum: Any, quotas: Any,
           ) -> tuple[list[int], dict[str, Any]]:
    _require_column(frame, stratum, "quota")
    if not isinstance(quotas, Mapping) or not quotas:
        raise DataValidationError(
            "quota: quotas must be a non-empty dict of stratum -> count"
        )
    keys = {str(k) for k in _sorted_unique(frame, stratum)}
    for k in quotas:
        if str(k) not in keys:
            raise DataValidationError(
                f"quota: stratum {k!r} not present in column {stratum!r}"
            )
        if not isinstance(quotas[k], int) or isinstance(quotas[k], bool) or quotas[k] < 0:
            raise DataValidationError(
                f"quota: quota for {k!r} must be a non-negative int, got {quotas[k]!r}"
            )
    remaining = {str(k): int(v) for k, v in quotas.items()}
    chosen: list[int] = []
    for pos in range(len(frame)):
        key = str(frame[stratum].iloc[pos])
        if remaining.get(key, 0) > 0:
            chosen.append(pos)
            remaining[key] -= 1
    unfilled = {k: v for k, v in remaining.items() if v > 0}
    report = {
        "stratum_column": stratum,
        "quotas": {str(k): int(v) for k, v in quotas.items()},
        "filled": {str(k): int(v) - remaining[str(k)] for k, v in quotas.items()},
    }
    if unfilled:
        report["unfilled"] = unfilled
        report["note"] = (
            f"unfilled quotas {unfilled} -- the population ran out before "
            "the quotas were met; reported, never silently padded"
        )
    return chosen, report


def _purposive(frame: pd.DataFrame, positions: Any,
               ) -> tuple[list[int], dict[str, Any]]:
    chosen = _positions_from(positions, len(frame), "purposive")
    return chosen, {
        "n": len(chosen),
        "note": "caller-specified criterion (positions chosen by the caller)",
    }


# ---------------------------------------------------------------------------
# The entry point
# ---------------------------------------------------------------------------


def draw_sample(
    frame: pd.DataFrame,
    design: str,
    *,
    n: int | None = None,
    seed: int | None = None,
    stratum: str | None = None,
    cluster: str | None = None,
    n_clusters: int | None = None,
    per_cluster: int | None = None,
    quotas: Mapping[str, int] | None = None,
    positions: Sequence[int] | None = None,
    seeds: Sequence[int] | None = None,
    links: Mapping[int, Sequence[int]] | None = None,
    waves: int = 1,
) -> SamplingResult:
    """Draw one sample under a named design.

    Every probability design is seeded and reproducible; every
    non-probability design is flagged ``representative=False`` with an
    explicit statement (no inclusion probabilities exist to weight
    with).  The result frame keeps the stratum/cluster columns -- they
    ride along as data.
    """
    if design not in PROBABILITY_DESIGNS + NONPROBABILITY_DESIGNS:
        raise DataValidationError(
            f"unknown sampling design {design!r} "
            f"(probability: {list(PROBABILITY_DESIGNS)}, "
            f"non-probability: {list(NONPROBABILITY_DESIGNS)})"
        )
    population = frame.reset_index(drop=True)
    n_pop = len(population)
    if n_pop == 0:
        raise DataValidationError("the population frame is empty")

    if design == "simple_random":
        chosen, report, pi = _simple_random(population, n, seed)
    elif design == "systematic":
        chosen, report, pi = _systematic(population, n, seed)
    elif design == "stratified":
        chosen, report, pi = _stratified(population, stratum, n, seed)
    elif design == "cluster":
        chosen, report, pi = _cluster(population, cluster, n_clusters, seed)
    elif design == "multistage":
        chosen, report, pi = _multistage(
            population, cluster, n_clusters, per_cluster, seed
        )
    elif design == "convenience":
        chosen, report = _convenience(population, n, positions)
        pi = None
    elif design == "snowball":
        chosen, report = _snowball(population, seeds, links, waves)
        pi = None
    elif design == "quota":
        chosen, report = _quota(population, stratum, quotas)
        pi = None
    else:  # purposive
        chosen, report = _purposive(population, positions)
        pi = None

    sample = population.iloc[chosen].reset_index(drop=True)
    is_probability = design in PROBABILITY_DESIGNS
    statement = (
        f"A probability sample under the {design} design; every selected "
        "row carries its inclusion probability and design weight 1/pi."
        if is_probability else _NON_REPRESENTATIVE_STATEMENT
    )
    report = dict(report)
    report["splits_note"] = SAMPLING_VS_SPLITS_NOTE
    return SamplingResult(
        sample=sample,
        design=design,
        probability=is_probability,
        representative=is_probability,
        statement=statement,
        inclusion_prob=pi,
        weight=[1.0 / p for p in pi] if pi is not None else None,
        seed=seed if is_probability else None,
        n_population=n_pop,
        report=report,
    )


def list_sampling_designs() -> dict[str, Any]:
    """The nine designs with their parameters and honesty rules.

    Examples
    --------
    >>> from pharmaml.ml.sampling import list_sampling_designs
    >>> catalog = list_sampling_designs()
    >>> catalog["probability"]
    ['simple_random', 'systematic', 'stratified', 'cluster', 'multistage']
    >>> catalog["non_probability"]
    ['convenience', 'snowball', 'quota', 'purposive']
    >>> catalog["designs"]["quota"]["representative"]
    False
    """
    designs: dict[str, Any] = {
        "simple_random": {
            "probability": True, "representative": True,
            "params": {"n": "int (required)", "seed": "int (required)"},
            "inclusion": "pi = n/N for every row; weight = N/n",
        },
        "systematic": {
            "probability": True, "representative": True,
            "params": {"n": "int (required)", "seed": "int (required)"},
            "inclusion": "pi = 1/interval; the realized count is reported",
        },
        "stratified": {
            "probability": True, "representative": True,
            "params": {
                "stratum": "str (required)", "n": "int (required)",
                "seed": "int (required)",
            },
            "inclusion": "pi = n_h/N_h within stratum h (proportional allocation)",
        },
        "cluster": {
            "probability": True, "representative": True,
            "params": {
                "cluster": "str (required)", "n_clusters": "int (required)",
                "seed": "int (required)",
            },
            "inclusion": "pi = c/C; whole clusters enter together",
        },
        "multistage": {
            "probability": True, "representative": True,
            "params": {
                "cluster": "str (required)", "n_clusters": "int (required)",
                "per_cluster": "int (required)", "seed": "int (required)",
            },
            "inclusion": "pi = (c/C) * (m_h/N_h) -- the two-stage product",
        },
        "convenience": {
            "probability": False, "representative": False,
            "params": {"n": "int", "positions": "list[int]"},
            "inclusion": "none exist -- order-of-arrival, not randomness",
        },
        "snowball": {
            "probability": False, "representative": False,
            "params": {
                "seeds": "list[int] (required)", "links": "dict[int, list[int]]",
                "waves": "int >= 0",
            },
            "inclusion": "none exist -- network expansion",
        },
        "quota": {
            "probability": False, "representative": False,
            "params": {
                "stratum": "str (required)", "quotas": "dict[str, int] (required)",
            },
            "inclusion": "none exist -- quota filling in frame order",
        },
        "purposive": {
            "probability": False, "representative": False,
            "params": {"positions": "list[int] (required)"},
            "inclusion": "none exist -- the caller's criterion",
        },
    }
    return {
        "probability": list(PROBABILITY_DESIGNS),
        "non_probability": list(NONPROBABILITY_DESIGNS),
        "designs": designs,
        "splits_note": SAMPLING_VS_SPLITS_NOTE,
        "honesty_rule": (
            "a non-probability sample is never reported representative; "
            "its inclusion probabilities are null because they do not exist"
        ),
    }
