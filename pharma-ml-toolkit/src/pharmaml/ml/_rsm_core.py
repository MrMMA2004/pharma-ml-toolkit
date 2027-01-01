"""The rsm core -- the bounds, the factors, the designs, the terms, the
fit machinery, the bundle, the prediction (the r473 split).

The core half of :mod:`pharmaml.ml.rsm` -- the stated bounds (enforced
everywhere, never silently clamped), ``FactorSpec`` with the factor
validation and the coded/alpha helpers, the design generators (central
composite with the rotatable/faced/custom alpha, Box-Behnken, the full
2^k factorial), the second-order term registry with its coded model
matrix, the honest least-squares fit (the ANOVA partition, the alias
disclosure, the full diagnostics block), the
``ResponseSurfaceBundle`` persistence carrier with the environment
metadata, and the prediction lane with its zone vocabulary -- moved
VERBATIM when ``rsm`` split along its own ``# 6.5 the contour / surface
grids`` banner (the r469 tuner / r470 xai / r471 explain / r472 molgraph
precedent); the hub re-exports both halves so every caller and the module
``__all__`` keep resolving identically.  This module never imports the
desirability family -- the dependency is one-directional, no cycle.
"""
from __future__ import annotations

import platform
import time
from dataclasses import dataclass, field
from typing import Any

import numpy as np
import pandas as pd
import scipy
from numpy.linalg import matrix_rank
from scipy import stats as sps
from scipy.linalg import qr as _qr_pivot

# ---------------------------------------------------------------------------
# bounds -- stated once, enforced everywhere, never silently clamped
# ---------------------------------------------------------------------------

MIN_FACTORS = 2
MAX_FACTORS = 10
MIN_GRID_POINTS = 5
MAX_GRID_POINTS = 60
MAX_DESIGN_RUNS = 512
MAX_RESPONSES = 8
MAX_CONSTRAINTS = 16

DESIGN_TYPES = ("ccd", "box_behnken", "full_factorial")
ALPHA_TYPES = ("rotatable", "faced", "custom")
GOALS = ("maximize", "minimize", "target", "range")
_MAX_SEED = 2147483647


# ---------------------------------------------------------------------------
# factors / coding
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class FactorSpec:
    """One declared factor: name, range, optional unit.

    The coded transform is the classic ``x = (actual - center) /
    half_range`` so the design lives in ``[-1, +1]`` per factor.
    """

    name: str
    low: float
    high: float
    unit: str | None = None

    @property
    def center(self) -> float:
        return (self.low + self.high) / 2.0

    @property
    def half_range(self) -> float:
        return (self.high - self.low) / 2.0

    def code(self, actual: float) -> float:
        return (float(actual) - self.center) / self.half_range

    def decode(self, coded: float) -> float:
        return self.center + self.half_range * float(coded)

    def view(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "low": self.low,
            "high": self.high,
            "unit": self.unit,
            "center": self.center,
            "half_range": self.half_range,
        }


def _validate_factors(factors: list[FactorSpec]) -> None:
    """The typed factor contract: 2..10, unique names, low < high."""
    if not (MIN_FACTORS <= len(factors) <= MAX_FACTORS):
        raise ValueError(
            f"an RSM design needs {MIN_FACTORS}..{MAX_FACTORS} factors "
            f"({len(factors)} given)"
        )
    names = [f.name for f in factors]
    if len(set(names)) != len(names):
        dupes = sorted({n for n in names if names.count(n) > 1})
        raise ValueError(f"factor names must be unique (duplicates: {dupes})")
    for f in factors:
        if not (np.isfinite(f.low) and np.isfinite(f.high)):
            raise ValueError(f"factor {f.name!r} needs finite low/high bounds")
        if f.low >= f.high:
            raise ValueError(
                f"factor {f.name!r} needs low < high ({f.low} >= {f.high})"
            )


def _ccd_alpha(n_factors: int, alpha_type: str, alpha: float | None) -> float:
    """The CCD axial distance: rotatable (2k)**(1/4), faced = 1, custom."""
    if alpha_type == "rotatable":
        return float((2.0**n_factors) ** 0.25)
    if alpha_type == "faced":
        return 1.0
    if alpha is None:
        raise ValueError("a custom alpha needs the alpha value itself")
    if not (0.5 < alpha <= 4.0):
        raise ValueError(f"the custom alpha must lie in (0.5, 4.0] ({alpha})")
    return float(alpha)


# ---------------------------------------------------------------------------
# §6.3 -- the design generators
# ---------------------------------------------------------------------------


def _factorial_rows(n_factors: int) -> list[np.ndarray]:
    """The 2^k corner rows in coded space (all +/-1 combinations)."""
    rows: list[np.ndarray] = []
    for code in range(2**n_factors):
        rows.append(
            np.array(
                [-1.0 if (code >> i) & 1 == 0 else 1.0 for i in range(n_factors)]
            )
        )
    return rows


def _box_behnken_rows(n_factors: int) -> list[np.ndarray]:
    """The Box-Behnken rows: each factor PAIR at its 2^2 corners with
    every other factor held at the center -- all levels inside [-1, 1]
    (the design never leaves the declared factor ranges)."""
    rows: list[np.ndarray] = []
    for i in range(n_factors):
        for j in range(i + 1, n_factors):
            for si in (-1.0, 1.0):
                for sj in (-1.0, 1.0):
                    row = np.zeros(n_factors)
                    row[i] = si
                    row[j] = sj
                    rows.append(row)
    return rows


def _design_rows(
    n_factors: int, design: str, alpha: float
) -> tuple[list[np.ndarray], list[str]]:
    """The un-replicated coded rows with their run types."""
    rows: list[np.ndarray] = []
    kinds: list[str] = []
    if design == "ccd":
        for row in _factorial_rows(n_factors):
            rows.append(row)
            kinds.append("factorial")
        for i in range(n_factors):
            for s in (-alpha, alpha):
                row = np.zeros(n_factors)
                row[i] = s
                rows.append(row)
                kinds.append("axial")
    elif design == "box_behnken":
        for row in _box_behnken_rows(n_factors):
            rows.append(row)
            kinds.append("pair")
    elif design == "full_factorial":
        for row in _factorial_rows(n_factors):
            rows.append(row)
            kinds.append("factorial")
    else:  # pragma: no cover - registry guard
        raise ValueError(
            f"unknown design {design!r} (choose from {list(DESIGN_TYPES)})"
        )
    return rows, kinds


def build_design(
    factors: list[FactorSpec],
    design: str,
    *,
    alpha_type: str = "rotatable",
    alpha: float | None = None,
    center_points: int = 3,
    replicates: int = 1,
    randomize: bool = True,
    seed: int = 42,
    blocks: bool = False,
) -> dict[str, Any]:
    """Generate one design of experiments (§6.3).

    Returns the run table (coded AND actual levels, run order, block,
    run type), the design metadata, the run-type census, and the honest
    assumptions.  Randomisation shuffles the run order WITHIN each
    block (the block order itself stays fixed -- the time order of
    blocks is an experimental-protocol decision, stated, not randomised).
    """
    _validate_factors(factors)
    if design not in DESIGN_TYPES:
        raise ValueError(
            f"unknown design {design!r} (choose from {list(DESIGN_TYPES)})"
        )
    if design == "box_behnken" and len(factors) < 3:
        raise ValueError(
            f"a Box-Behnken design needs at least 3 factors ({len(factors)} given)"
        )
    if design == "full_factorial" and len(factors) > 8:
        raise ValueError(
            f"the full factorial design is capped at 8 factors "
            f"({len(factors)} given -- 2^{len(factors)} corners would "
            "exceed the 512-run bound; choose ccd or box_behnken)"
        )
    if not (0 <= center_points <= 50):
        raise ValueError(f"center_points must lie in 0..50 ({center_points})")
    if not (1 <= replicates <= 20):
        raise ValueError(f"replicates must lie in 1..20 ({replicates})")
    if not (0 <= seed <= _MAX_SEED):
        raise ValueError(f"the seed must lie in 0..{_MAX_SEED} ({seed})")
    if blocks and design != "ccd":
        raise ValueError(
            "blocking is supported for the CCD two-block split only "
            "(the Box-Behnken / full-factorial block structures are "
            "honestly refused, never faked)"
        )
    if blocks and replicates > 1:
        raise ValueError(
            "blocking rides the un-replicated two-block split only "
            "(set replicates=1 or blocks=false)"
        )

    k = len(factors)
    alpha_value = _ccd_alpha(k, alpha_type, alpha) if design == "ccd" else None
    base_rows, base_kinds = _design_rows(k, design, alpha_value or 1.0)

    rows: list[np.ndarray] = []
    kinds: list[str] = []
    for _ in range(replicates):
        rows.extend(base_rows)
        kinds.extend(base_kinds)
    for _ in range(center_points):
        rows.append(np.zeros(k))
        kinds.append("center")

    n_runs = len(rows)
    if n_runs > MAX_DESIGN_RUNS:
        raise ValueError(
            f"the design would need {n_runs} runs (> {MAX_DESIGN_RUNS}) "
            "-- reduce factors, replicates, or center points"
        )

    # the two-block CCD split: the factorial block carries ceil(centers/2)
    # center points, the axial block carries the rest
    centers_first = (center_points + 1) // 2 if blocks else center_points
    block_of: list[int] = []
    center_seen = 0
    for kind in kinds:
        if blocks:
            if kind == "factorial":
                block_of.append(1)
            elif kind == "axial":
                block_of.append(2)
            else:
                center_seen += 1
                block_of.append(1 if center_seen <= centers_first else 2)
        else:
            block_of.append(1)

    order = list(range(n_runs))
    if randomize:
        rng = np.random.default_rng(seed)
        if blocks:
            for block in (1, 2):
                idx = [i for i in range(n_runs) if block_of[i] == block]
                shuffled = rng.permutation(idx).tolist()
                pos = 0
                for i in range(n_runs):
                    if block_of[i] == block:
                        order[i] = int(shuffled[pos])
                        pos += 1
        else:
            order = rng.permutation(order).tolist()

    runs: list[dict[str, Any]] = []
    for rank_pos, row_index in enumerate(order, start=1):
        coded = rows[row_index]
        actual = {
            f.name: round(f.decode(v), 6) for f, v in zip(factors, coded)
        }
        runs.append(
            {
                "run_id": f"r{row_index + 1:03d}",
                "run_order": rank_pos,
                "block": block_of[row_index],
                "run_type": kinds[row_index],
                "coded": {f.name: round(float(v), 6) for f, v in zip(factors, coded)},
                "actual": actual,
            }
        )

    counts: dict[str, int] = {}
    for kind in kinds:
        counts[kind] = counts.get(kind, 0) + 1

    assumptions: list[str] = []
    if (
        design == "ccd"
        and alpha_type == "rotatable"
        and alpha_value is not None
        and alpha_value > 1.0
    ):
        assumptions.append(
            f"the rotatable alpha ({alpha_value:.3f} = (2*{k})**(1/4)) places "
            "the axial runs OUTSIDE the declared factor ranges "
            f"(coded +/-{alpha_value:.3f}); the ranges themselves stay the "
            "box the optimiser is confined to -- the axial region is "
            "disclosed here so it is never silently extrapolated"
        )
    if center_points == 0:
        assumptions.append(
            "zero center points: in a 2-level design the quadratic "
            "terms alias with the intercept -- the fit reports the "
            "aliasing honestly instead of inventing curvature estimates"
        )
    if replicates == 1 and center_points < 2:
        assumptions.append(
            "no replicated design points: pure error and the "
            "lack-of-fit F test are NOT computable (the fit reports "
            "nulls, never invented values)"
        )
    assumptions.append(
        "the coded levels are exact transforms of the declared ranges "
        "(center = (low+high)/2, unit = (high-low)/2); the run table "
        "carries BOTH coded and actual levels so the experiment sheet "
        "never needs re-derivation"
    )

    return {
        "factors": [f.view() for f in factors],
        "design": {
            "type": design,
            "alpha": alpha_value,
            "alpha_type": alpha_type if design == "ccd" else None,
            "n_factors": k,
            "runs": n_runs,
            "center_points": center_points,
            "replicates": replicates,
            "randomized": randomize,
            "seed": seed,
            "blocks": blocks,
        },
        "runs": runs,
        "run_type_counts": counts,
        "assumptions": assumptions,
    }


# ---------------------------------------------------------------------------
# §6.4 -- the second-order term registry and model matrix
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Term:
    """One model term: its registry key, kind, and human label."""

    key: str
    kind: str  # intercept | linear | interaction | quadratic
    label: str


def build_terms(factors: list[FactorSpec]) -> list[Term]:
    """The second-order term registry: 1 + k linear + C(k,2) interaction
    + k quadratic terms, in a STABLE order (the bundle's coefficient
    vectors ride this order)."""
    k = len(factors)
    terms = [Term("intercept", "intercept", "Intercept")]
    for i, f in enumerate(factors, start=1):
        terms.append(Term(f"x{i}", "linear", f"{f.name} (linear)"))
    for i in range(1, k + 1):
        for j in range(i + 1, k + 1):
            terms.append(
                Term(
                    f"x{i}x{j}",
                    "interaction",
                    f"{factors[i - 1].name}*{factors[j - 1].name}",
                )
            )
    for i, f in enumerate(factors, start=1):
        terms.append(Term(f"x{i}_sq", "quadratic", f"{f.name}^2"))
    return terms


def model_matrix(coded: np.ndarray, terms: list[Term]) -> np.ndarray:
    """The coded model matrix: one column per registry term.

    ``coded`` is (n, k) in coded units; the result is (n, p) with the
    intercept column first, then linear, interaction, quadratic.
    """
    coded = np.atleast_2d(np.asarray(coded, dtype=float))
    cols: list[np.ndarray] = []
    for term in terms:
        if term.kind == "intercept":
            cols.append(np.ones(coded.shape[0]))
        elif term.kind == "linear":
            cols.append(coded[:, int(term.key[1:]) - 1])
        elif term.kind == "interaction":
            i, j = int(term.key[1]), int(term.key[3])
            cols.append(coded[:, i - 1] * coded[:, j - 1])
        elif term.kind == "quadratic":
            cols.append(coded[:, int(term.key[1]) - 1] ** 2)
        else:  # pragma: no cover - registry guard
            raise ValueError(f"unknown term kind {term.kind!r}")
    return np.column_stack(cols)


# ---------------------------------------------------------------------------
# the fit
# ---------------------------------------------------------------------------


def _alias_disclosure(X: np.ndarray, terms: list[Term]) -> dict[str, Any] | None:
    """The rank/aliasing disclosure: QR with column pivoting over X'X
    names the linearly dependent (aliased) term columns honestly."""
    p = X.shape[1]
    rank = int(matrix_rank(X))
    if rank == p:
        return None
    try:
        _q, _r, pivots = _qr_pivot(X.T @ X, pivoting=True, mode="economic")
    except ValueError:  # pragma: no cover - degenerate guard
        return {
            "rank": rank,
            "columns": p,
            "aliased": None,
            "note": (
                f"the model matrix is rank deficient (rank {rank} of {p} "
                "columns) -- the minimum-norm solution is reported and "
                "the aliased set could not be enumerated"
            ),
        }
    dependent = [int(i) for i in range(p) if i not in {int(x) for x in pivots[:rank]}]
    aliased_keys = [terms[i].key for i in dependent]
    return {
        "rank": rank,
        "columns": p,
        "aliased": aliased_keys,
        "note": (
            f"the model matrix is rank deficient (rank {rank} of {p} "
            "columns): the listed terms are linear combinations of the "
            "others (aliased) -- the fit reports the minimum-norm "
            "solution and the aliased terms' coefficients are NOT "
            "separately interpretable"
        ),
    }


def _anova_partition(
    X: np.ndarray,
    y: np.ndarray,
    beta: np.ndarray,
    terms: list[Term],
    xtx_inv: np.ndarray,
    s2: float,
) -> dict[str, Any]:
    """The ANOVA rows + the term-level partial SS (each term's
    ``beta_j**2 / c_jj`` -- the adjusted sum of squares, which for the
    orthogonal-coded design coincides with the sequential one)."""
    n = X.shape[0]
    rank = int(matrix_rank(X))
    df_res = n - rank
    df_reg = rank - 1
    fitted = X @ beta
    resid = y - fitted
    sse = float(resid @ resid)
    sst = float(((y - y.mean()) ** 2).sum())
    ssr = sst - sse

    anova: dict[str, Any] = {
        "regression": {
            "ss": ssr,
            "df": df_reg,
            "ms": ssr / df_reg if df_reg > 0 else None,
            "f": (ssr / df_reg) / s2 if df_reg > 0 and s2 > 0 else None,
            "p": float(sps.f.sf((ssr / df_reg) / s2, df_reg, df_res))
            if df_reg > 0 and s2 > 0 and df_res > 0
            else None,
        },
        "residual": {"ss": sse, "df": df_res, "ms": s2},
        "total": {"ss": sst, "df": n - 1},
    }

    # replicated coded design points -> pure error / lack of fit
    uniq, inverse, counts = np.unique(X, axis=0, return_inverse=True, return_counts=True)
    sspe = 0.0
    df_pe = 0
    for g in range(len(uniq)):
        if counts[g] > 1:
            group_y = y[inverse == g]
            sspe += float(((group_y - group_y.mean()) ** 2).sum())
            df_pe += int(counts[g] - 1)
    if df_pe > 0:
        ss_lof = sse - sspe
        df_lof = df_res - df_pe
        ms_pe = sspe / df_pe
        if df_lof > 0 and ms_pe > 0.0:
            f_lof = (ss_lof / df_lof) / ms_pe
            p_lof = float(sps.f.sf(f_lof, df_lof, df_pe))
            lof_note = (
                "a significant lack-of-fit F says the second-order "
                "polynomial does not capture the response's behaviour "
                "over the design region -- investigate before optimising"
            )
        else:
            f_lof = None
            p_lof = None
            lof_note = (
                "the pure-error variance is exactly zero (noise-free "
                "replicates) so the lack-of-fit F ratio is UNDEFINED "
                "-- reported as null, never invented"
            )
        anova["pure_error"] = {"ss": sspe, "df": df_pe, "ms": ms_pe}
        anova["lack_of_fit"] = {
            "ss": ss_lof,
            "df": df_lof,
            "ms": ss_lof / df_lof if df_lof > 0 else None,
            "f": f_lof,
            "p": p_lof,
            "note": lof_note,
        }
    else:
        anova["pure_error"] = None
        anova["lack_of_fit"] = None
        anova["lack_of_fit_note"] = (
            "no replicated design points: pure error (and with it the "
            "lack-of-fit F) is NOT computable -- nulls, never invented"
        )

    rows: list[dict[str, Any]] = []
    for j, term in enumerate(terms):
        if term.kind == "intercept":
            continue
        c_jj = float(xtx_inv[j, j])
        ss = float(beta[j] ** 2 / c_jj) if c_jj > 0 else 0.0
        f_j = ss / s2 if s2 > 0 else None
        rows.append(
            {
                "term": term.key,
                "label": term.label,
                "ss": ss,
                "f": f_j,
                "p": float(sps.f.sf(f_j, 1, df_res))
                if f_j is not None and df_res > 0
                else None,
            }
        )
    anova["terms"] = rows
    return anova


def fit_response_surface(
    frame: pd.DataFrame,
    factors: list[FactorSpec],
    response_columns: list[str],
    *,
    design_meta: dict[str, Any] | None = None,
    confidence: float = 0.95,
    provenance_extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Fit the full second-order model for EVERY response column (§6.4).

    The frame carries the OBSERVED experiments in actual units (the
    design's ``actual`` levels plus the measured responses).  Rows with
    any missing factor/response value are dropped complete-case -- the
    dropped count is reported, never silent.  The fitted bundle rides
    the returned dict as ``bundle`` for the model-store / predict /
    contour / optimise lanes.
    """
    _validate_factors(factors)
    if not (1 <= len(response_columns) <= MAX_RESPONSES):
        raise ValueError(
            f"the RSM fit needs 1..{MAX_RESPONSES} response columns "
            f"({len(response_columns)} given)"
        )
    if not (0.5 < confidence < 1.0):
        raise ValueError(
            f"the confidence level must lie in (0.5, 1.0) ({confidence})"
        )
    dupes = [c for c in response_columns if response_columns.count(c) > 1]
    if dupes:
        raise ValueError(
            f"response columns must be unique ({sorted(set(dupes))})"
        )
    missing = [c for c in response_columns if c not in frame.columns]
    if missing:
        raise ValueError(f"response columns missing from the frame: {missing}")
    overlap = [f.name for f in factors if f.name in response_columns]
    if overlap:
        raise ValueError(f"columns cannot be both factor and response: {overlap}")

    work = frame[[f.name for f in factors] + list(response_columns)].apply(
        pd.to_numeric, errors="coerce"
    )
    complete = work.dropna()
    dropped = int(len(work) - len(complete))
    if len(complete) < 3:
        raise ValueError(
            f"only {len(complete)} complete rows survive the missing-value "
            "drop -- an RSM fit needs at least 3"
        )

    coded = np.column_stack(
        [
            (complete[f.name].to_numpy(dtype=float) - f.center) / f.half_range
            for f in factors
        ]
    )
    terms = build_terms(factors)
    X = model_matrix(coded, terms)
    n, p = X.shape
    if n < p:
        raise ValueError(
            f"the design has fewer runs ({n}) than model terms ({p}) -- "
            "the second-order model is not estimable; use a bigger design"
        )
    rank = int(matrix_rank(X))
    aliasing = _alias_disclosure(X, terms)

    started = time.time()
    beta_all: dict[str, np.ndarray] = {}
    stats_all: dict[str, dict[str, Any]] = {}
    coef_tables: dict[str, list[dict[str, Any]]] = {}
    anova_all: dict[str, dict[str, Any]] = {}
    diag_tables: dict[str, list[dict[str, Any]]] = {}
    hierarchy_notes: list[str] = []

    t_crit = float(sps.t.ppf(1.0 - (1.0 - confidence) / 2.0, max(n - rank, 1)))
    xtx_inv = np.linalg.pinv(X.T @ X)
    h = np.einsum("ij,jk,ik->i", X, xtx_inv, X)

    for response in response_columns:
        y = complete[response].to_numpy(dtype=float)
        beta = np.linalg.pinv(X) @ y
        beta_all[response] = beta
        fitted = X @ beta
        resid = y - fitted
        sse = float(resid @ resid)
        sst = float(((y - y.mean()) ** 2).sum())
        df_res = n - rank
        s2 = sse / df_res if df_res > 0 else float("nan")
        rmse = float(np.sqrt(s2)) if df_res > 0 else float("nan")
        r2 = (1.0 - sse / sst) if sst > 0 else float("nan")
        adj_r2 = (
            (1.0 - (sse / df_res) / (sst / (n - 1)))
            if df_res > 0 and n > 1 and sst > 0
            else float("nan")
        )
        press = float(np.sum((resid / np.maximum(1.0 - h, 1e-12)) ** 2))
        pred_r2 = (1.0 - press / sst) if sst > 0 else float("nan")

        anova_all[response] = _anova_partition(
            X, y, beta, terms, xtx_inv, s2 if s2 > 0 else 0.0
        )

        # the coefficient table
        se_beta = (
            np.sqrt(np.maximum(s2 * np.diag(xtx_inv), 0.0))
            if s2 > 0
            else np.zeros(p)
        )
        table: list[dict[str, Any]] = []
        for j, term in enumerate(terms):
            t_stat = float(beta[j] / se_beta[j]) if se_beta[j] > 0 else None
            p_val = (
                float(2.0 * sps.t.sf(abs(t_stat), df_res))
                if t_stat is not None and df_res > 0
                else None
            )
            table.append(
                {
                    "term": term.key,
                    "label": term.label,
                    "kind": term.kind,
                    "estimate": float(beta[j]),
                    "std_error": float(se_beta[j]) if se_beta[j] > 0 else None,
                    "t": t_stat,
                    "p": p_val,
                    "ci_low": float(beta[j] - t_crit * se_beta[j])
                    if se_beta[j] > 0
                    else None,
                    "ci_high": float(beta[j] + t_crit * se_beta[j])
                    if se_beta[j] > 0
                    else None,
                }
            )
        coef_tables[response] = table

        # hierarchy: significant interaction/quadratic with insignificant
        # parent linear term -- flagged, never auto-removed
        lin_p = {
            term.key: row["p"]
            for term, row in zip(terms, table)
            if term.kind == "linear"
        }
        for term, row in zip(terms, table):
            if (
                term.kind == "interaction"
                and row["p"] is not None
                and row["p"] < 0.05
            ):
                i, j = int(term.key[1]), int(term.key[3])
                weak = [
                    f"x{idx}"
                    for idx in (i, j)
                    if (lin_p.get(f"x{idx}", 1.0) or 1.0) >= 0.05
                ]
                if weak:
                    hierarchy_notes.append(
                        f"response {response!r}: the interaction "
                        f"{term.key} ({term.label}) is significant "
                        f"(p={row['p']:.4g}) while its parent linear "
                        f"term(s) {weak} are not -- model hierarchy says "
                        "keep the parents anyway (flagged here, NEVER "
                        "auto-removed)"
                    )
            if (
                term.kind == "quadratic"
                and row["p"] is not None
                and row["p"] < 0.05
            ):
                i = int(term.key[1])
                if (lin_p.get(f"x{i}", 1.0) or 1.0) >= 0.05:
                    hierarchy_notes.append(
                        f"response {response!r}: the quadratic "
                        f"{term.key} ({term.label}) is significant "
                        f"(p={row['p']:.4g}) while its parent linear "
                        f"term x{i} is not -- keep the parent (flagged, "
                        "NEVER auto-removed)"
                    )

        # the diagnostics + fitted-vs-observed table.  A fit at machine
        # precision (rmse at the float noise floor, the noise-free demo
        # class) reports its scaled diagnostics as exact zeros -- the
        # studentized residuals and Cook's distances are undefined over
        # a zero residual variance, and reporting the raw ratios would
        # flag floating-point dust as outliers; the guard states it.
        machine_precision = (
            rmse is not None
            and not np.isnan(rmse)
            and rmse <= 1e-9 * (1.0 + abs(float(np.mean(y))))
        )
        if machine_precision:
            studentized = np.zeros(n)
            cooks = np.zeros(n)
            diagnostics_note = (
                "the fit is at machine precision (rmse at the float "
                "noise floor): the studentized residuals and Cook's "
                "distances are reported as exactly 0.0 -- undefined "
                "over zero residual variance, never the floating-point "
                "dust flagged as outliers"
            )
        else:
            studentized = (
                resid / np.sqrt(np.maximum(s2 * (1.0 - h), 1e-12))
                if s2 > 0
                else np.zeros(n)
            )
            cooks = (
                (resid**2 * h)
                / (max(rank, 1) * s2 * np.maximum((1.0 - h) ** 2, 1e-12))
                if s2 > 0
                else np.zeros(n)
            )
            diagnostics_note = None
        cooks_threshold = max(1.0, 4.0 / n)
        diag_rows: list[dict[str, Any]] = []
        outliers = 0
        influential = 0
        for i in range(n):
            out_flag = abs(studentized[i]) > 3.0
            inf_flag = float(cooks[i]) > cooks_threshold
            outliers += int(out_flag)
            influential += int(inf_flag)
            diag_rows.append(
                {
                    "run": i + 1,
                    "observed": float(y[i]),
                    "fitted": float(fitted[i]),
                    "residual": float(resid[i]),
                    "studentized": float(studentized[i]),
                    "leverage": float(h[i]),
                    "cooks_distance": float(cooks[i]),
                    "outlier_flag": bool(out_flag),
                    "influential_flag": bool(inf_flag),
                }
            )
        diag_tables[response] = diag_rows
        stats_all[response] = {
            "n_runs": n,
            "df_residual": df_res,
            "rank": rank,
            "r2": r2,
            "adj_r2": adj_r2,
            "pred_r2": pred_r2,
            "rmse": rmse,
            "s": rmse,
            "press": press,
            "confidence": confidence,
            "outliers_flagged": outliers,
            "influential_flagged": influential,
            "cooks_threshold": cooks_threshold,
            "thresholds_note": (
                "outlier flag: |internal studentised residual| > 3; "
                "influential flag: Cook's distance > max(1, 4/n) = "
                f"{cooks_threshold:.3f} -- both STATED thresholds, both "
                "reported as flags, never silent removals"
            ),
            "machine_precision_fit": bool(machine_precision),
            "diagnostics_note": diagnostics_note,
        }

    fit_seconds = time.time() - started
    bundle = ResponseSurfaceBundle(
        factors=factors,
        terms=terms,
        response_names=list(response_columns),
        betas=beta_all,
        design_meta=dict(design_meta or {}),
        confidence=confidence,
        provenance=dict(provenance_extra or {}),
        xtx_inv=xtx_inv,
        X_coded=coded,
        y_observed={
            r: complete[r].to_numpy(dtype=float) for r in response_columns
        },
        df_residual=n - rank,
        rank=rank,
    )

    return {
        "bundle": bundle,
        "factors": [f.view() for f in factors],
        "terms": [
            {"key": t.key, "kind": t.kind, "label": t.label} for t in terms
        ],
        "n_runs": n,
        "dropped_rows": dropped,
        "coefficients": coef_tables,
        "anova": anova_all,
        "diagnostics": diag_tables,
        "fit_statistics": stats_all,
        "hierarchy_notes": hierarchy_notes,
        "aliasing": aliasing,
        "confidence": confidence,
        "fit_seconds": fit_seconds,
    }


# ---------------------------------------------------------------------------
# the persistence carrier
# ---------------------------------------------------------------------------


@dataclass
class ResponseSurfaceBundle:
    """The §7 persistence carrier: everything predict / contour /
    optimise / export need, in one picklable object (the model store
    and the joblib artifact lane carry it unchanged)."""

    factors: list[FactorSpec]
    terms: list[Term]
    response_names: list[str]
    betas: dict[str, np.ndarray]
    design_meta: dict[str, Any]
    confidence: float = 0.95
    provenance: dict[str, Any] = field(default_factory=dict)
    xtx_inv: np.ndarray | None = None
    X_coded: np.ndarray | None = None
    y_observed: dict[str, np.ndarray] = field(default_factory=dict)
    df_residual: int = 0
    rank: int = 0

    @property
    def contract(self) -> dict[str, Any]:
        """The JSON-safe contract (the §7 'persist the complete training
        contract' rule): factors, the term registry order, per-response
        coefficient vectors, the fit metadata, the environment."""
        return {
            "kind": "rsm",
            "model_version": 1,
            "factors": [f.view() for f in self.factors],
            "terms": [
                {"key": t.key, "kind": t.kind, "label": t.label}
                for t in self.terms
            ],
            "responses": list(self.response_names),
            "coefficients": {
                r: [float(b) for b in self.betas[r]] for r in self.response_names
            },
            "design_meta": dict(self.design_meta),
            "confidence": self.confidence,
            "n_factors": len(self.factors),
            "df_residual": self.df_residual,
            "rank": self.rank,
            "environment": environment_metadata(),
            "provenance": dict(self.provenance),
        }

    def response_index(self, name: str) -> int:
        try:
            return self.response_names.index(name)
        except ValueError:
            raise ValueError(
                f"unknown response {name!r} (the model carries "
                f"{self.response_names})"
            ) from None


def environment_metadata() -> dict[str, str]:
    """The pinned environment block that rides every bundle."""
    import sklearn

    return {
        "python": platform.python_version(),
        "numpy": np.__version__,
        "scipy": scipy.__version__,
        "sklearn": sklearn.__version__,
        "platform": platform.platform(),
    }


# ---------------------------------------------------------------------------
# §6.5 prediction
# ---------------------------------------------------------------------------


def _zone_vocabulary(coded: np.ndarray, alpha: float | None) -> list[str]:
    """The honest per-point zone: inside the ranges / the CCD axial
    region / outside the design region."""
    zones: list[str] = []
    reach = alpha if (alpha is not None and alpha > 1.0) else 1.0
    for row in coded:
        m = float(np.max(np.abs(row)))
        if m <= 1.0 + 1e-9:
            zones.append("inside_ranges")
        elif m <= reach + 1e-9:
            zones.append("axial_region")
        else:
            zones.append("outside_design")
    return zones


def predict_surface(
    bundle: ResponseSurfaceBundle,
    points: pd.DataFrame,
    *,
    confidence: float | None = None,
) -> dict[str, Any]:
    """Point predictions in ACTUAL units: per response the fitted value,
    the mean confidence interval and the new-observation prediction
    interval, plus the per-point zone vocabulary (extrapolation
    flagged, never silently extrapolated)."""
    conf = bundle.confidence if confidence is None else confidence
    if not (0.5 < conf < 1.0):
        raise ValueError(f"the confidence level must lie in (0.5, 1.0) ({conf})")
    missing = [f.name for f in bundle.factors if f.name not in points.columns]
    if missing:
        raise ValueError(f"point rows missing factor columns: {missing}")
    values = points[[f.name for f in bundle.factors]].apply(
        pd.to_numeric, errors="coerce"
    )
    if values.isna().to_numpy().any():
        raise ValueError("point rows carry non-numeric factor values")
    actual = values.to_numpy(dtype=float)
    coded = np.column_stack(
        [
            (actual[:, i] - f.center) / f.half_range
            for i, f in enumerate(bundle.factors)
        ]
    )
    X = model_matrix(coded, bundle.terms)
    df_res = max(bundle.df_residual, 1)
    t_crit = float(sps.t.ppf(1.0 - (1.0 - conf) / 2.0, df_res))
    alpha = bundle.design_meta.get("alpha")
    zones = _zone_vocabulary(coded, alpha if isinstance(alpha, float) else None)

    inv = bundle.xtx_inv
    if inv is None:  # pragma: no cover - bundle integrity guard
        raise ValueError("the bundle carries no fit (xtx_inv missing)")
    rows: list[dict[str, Any]] = []
    for i in range(coded.shape[0]):
        x0 = X[i]
        var_mean = float(x0 @ (inv @ x0))
        row: dict[str, Any] = {
            "run": i + 1,
            "zone": zones[i],
            "coded": {
                f.name: float(coded[i, j])
                for j, f in enumerate(bundle.factors)
            },
            "actual": {
                f.name: float(actual[i, j])
                for j, f in enumerate(bundle.factors)
            },
        }
        for r in bundle.response_names:
            yhat = float(x0 @ bundle.betas[r])
            s2 = _response_s2(bundle, r)
            half_ci = t_crit * float(np.sqrt(max(s2 * var_mean, 0.0)))
            half_pi = t_crit * float(
                np.sqrt(max(s2 * (1.0 + var_mean), 0.0))
            )
            row[r] = {
                "fitted": yhat,
                "ci_low": yhat - half_ci,
                "ci_high": yhat + half_ci,
                "pi_low": yhat - half_pi,
                "pi_high": yhat + half_pi,
            }
        rows.append(row)

    extrapolated = [i for i, z in enumerate(zones) if z != "inside_ranges"]
    return {
        "rows": rows,
        "responses": list(bundle.response_names),
        "confidence": conf,
        "df_residual": bundle.df_residual,
        "extrapolation": {
            "count": len(extrapolated),
            "runs": [i + 1 for i in extrapolated],
            "vocabulary": {
                "inside_ranges": "inside the declared factor ranges",
                "axial_region": (
                    "outside the ranges but inside the CCD's axial region "
                    f"(|coded| <= {alpha if isinstance(alpha, float) else 'alpha'}) "
                    "-- extrapolation beyond the corners, covered by the "
                    "axial runs themselves"
                ),
                "outside_design": (
                    "outside the design region entirely -- the number is "
                    "a model extrapolation, flagged, never presented as "
                    "an interpolation"
                ),
            },
        },
    }


def _response_s2(bundle: ResponseSurfaceBundle, response: str) -> float:
    """The residual variance per response, recomputed from the stored
    observed rows (the bundle keeps y_observed + X_coded for exactly
    this)."""
    X_coded = bundle.X_coded
    y = bundle.y_observed.get(response)
    if X_coded is None or y is None:  # pragma: no cover - integrity guard
        raise ValueError(
            f"the bundle carries no observed rows for {response!r}"
        )
    X = model_matrix(X_coded, bundle.terms)
    resid = y - X @ bundle.betas[response]
    sse = float(resid @ resid)
    df = max(bundle.df_residual, 1)
    return sse / df
