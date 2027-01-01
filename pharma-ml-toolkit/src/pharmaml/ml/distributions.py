"""The statistical distributions toolbox — part25 Phase 13 (items 76–79).

Nine distributions over :mod:`scipy.stats` (item 76): the continuous
**Normal**, **Student t**, **Chi-square**, **F**, **Uniform**,
**Exponential** and **Log-normal** families and the discrete
**Binomial** and **Poisson** families.  Each carries (item 77):

* **parameter validation** — the honest, per-family rules
  (:func:`validate_parameters`, every invalid parameter named);
* **support** — computed from the frozen distribution, stated exactly;
* **PDF or PMF** — :func:`density_or_mass`, named for what it is
  (item 78: continuous *density* and discrete *probability mass* are
  different objects and never share an axis without their units);
* **CDF** — :func:`cdf_values`;
* **PPF / quantiles** — :func:`quantiles`;
* **seeded random variates** — :func:`sample_values`
  (``numpy.random.default_rng(seed)``, byte-reproducible).

Around the core, item 79's surfaces:

* :func:`distribution_summary` — the moments (mean/std/skew/kurtosis)
  with **honest ``None``** where the family does not define them (a
  t with ``df<=1`` has NO mean; an F with ``dfd<=2`` has NO mean) —
  never a silent ``nan``;
* :func:`sample_diagnostics` — a drawn sample against its population:
  the moment comparison plus the goodness-of-fit verdict — the
  Kolmogorov–Smirnov test for continuous families, the pooled
  chi-square test for discrete ones (sparse buckets pooled to honour
  the expected-count rule; an insufficient sample is the honest
  "not enough data" verdict, never a fabricated p-value);
* :func:`plot_distribution` — the figure (the sample histogram against
  the theoretical curve for continuous families; the mass stems against
  the sample frequencies for discrete ones), rendered through the lazy
  :mod:`pharmaml.viz._compat` layer, byte-reproducible at ``path``.

The units/scale clause (item 78) rides every family spec: the
statement of what the random variable measures (plain units for the
location families; the exponential's mean-seconds/scale duality; the
log-normal's multiplicative scale).  The
:mod:`pharmaml.ml.stats` course sampler stays untouched — it teaches
with five kinds and population moments; this toolbox is the full
reference surface.

Examples
--------
>>> import numpy as np
>>> from pharmaml.ml.distributions import (
...     CONTINUOUS_KINDS, DISCRETE_KINDS, cdf_values, density_or_mass,
...     distribution_summary, quantiles, sample_diagnostics,
...     sample_values, validate_parameters,
... )
>>> sorted(CONTINUOUS_KINDS)
['chi_square', 'exponential', 'f', 'lognormal', 'normal', 'student_t', 'uniform']
>>> sorted(DISCRETE_KINDS)
['binomial', 'poisson']
>>> validate_parameters("normal", mu=0.0, sigma=1.0) == {"mu": 0.0, "sigma": 1.0}
True
>>> validate_parameters("normal", mu=0.0, sigma=-1.0)
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: normal.sigma must be positive, got -1.0
>>> round(density_or_mass("normal", [0.0], mu=0.0, sigma=1.0)["values"][0], 6)
0.398942
>>> round(cdf_values("exponential", [2.0], scale=2.0)["values"][0], 6)
0.632121
>>> [round(q, 6) for q in quantiles("normal", [0.5], mu=10.0, sigma=2.0)["values"]]
[10.0]
>>> draws = sample_values("poisson", 5, seed=7, mu=3.0)
>>> draws["values"]
[4, 1, 4, 3, 5]
>>> summary = distribution_summary("student_t", df=5.0)
>>> (round(summary["mean"], 6), round(summary["std"], 6))
(0.0, 1.290994)
>>> distribution_summary("student_t", df=0.5)["mean"] is None  # no mean exists
True
>>> diag = sample_diagnostics("normal", np.random.default_rng(0).normal(0, 1, 500),
...                           mu=0.0, sigma=1.0)
>>> round(diag["sample_mean"], 6), diag["n"]
(-0.02689, 500)
>>> diag["test"]["name"]
'kolmogorov-smirnov'
"""

from __future__ import annotations

import math
from typing import Any

import numpy as np
from scipy import stats as scipy_stats

from pharmaml.exceptions import DataValidationError

__all__ = [
    "CONTINUOUS_KINDS",
    "DISCRETE_KINDS",
    "DISTRIBUTION_SPECS",
    "DistributionSpec",
    "cdf_values",
    "density_or_mass",
    "distribution_summary",
    "list_distributions",
    "plot_distribution",
    "quantiles",
    "sample_diagnostics",
    "sample_values",
    "validate_parameters",
]


# --------------------------------------------------------------------------- #
# the family specs (items 76 + 78)
# --------------------------------------------------------------------------- #


class DistributionSpec:
    """One family: its kind, its parameters' rules, its units statement."""

    __slots__ = (
        "family", "kind", "parameters", "scipy_kwargs", "scipy_name",
        "units",
    )

    def __init__(
        self,
        kind: str,
        family: str,
        parameters: dict[str, str],
        units: str,
        scipy_name: str,
        scipy_kwargs: dict[str, str],
    ) -> None:
        self.kind = kind
        self.family = family  # "continuous" | "discrete"
        self.parameters = parameters  # name -> the validation rule text
        self.units = units
        self.scipy_name = scipy_name
        self.scipy_kwargs = scipy_kwargs  # our name -> scipy's name

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"DistributionSpec({self.kind!r}, {self.family})"


#: The seven continuous families (item 76): density functions — the
#: PDF integrates to 1 over the support; the y axis is a *density*,
#: not a probability.
CONTINUOUS_KINDS: tuple[str, ...] = (
    "normal", "student_t", "chi_square", "f", "uniform", "exponential",
    "lognormal",
)

#: The two discrete families (item 76): probability mass functions —
#: the PMF sums to exactly 1 over the integer support; a point's mass
#: IS its probability.
DISCRETE_KINDS: tuple[str, ...] = ("binomial", "poisson")

DISTRIBUTION_SPECS: dict[str, DistributionSpec] = {
    "normal": DistributionSpec(
        kind="normal",
        family="continuous",
        parameters={
            "mu": "the location (mean), any real number",
            "sigma": "the scale (standard deviation), strictly positive",
        },
        units=(
            "plain units: the random variable is measured in whatever "
            "the experiment measures (ng/mL, °C, ...); mu carries the "
            "unit, sigma the same unit"
        ),
        scipy_name="norm",
        scipy_kwargs={"mu": "loc", "sigma": "scale"},
    ),
    "student_t": DistributionSpec(
        kind="student_t",
        family="continuous",
        parameters={
            "df": "degrees of freedom, strictly positive",
            "loc": "the location (0 for the standard t), any real number",
            "scale": "the scale, strictly positive",
        },
        units=(
            "plain units; the t arises as a standardized statistic "
            "divided by its estimated standard error — heavy tails "
            "(moments exist only past their df thresholds)"
        ),
        scipy_name="t",
        scipy_kwargs={"df": "df", "loc": "loc", "scale": "scale"},
    ),
    "chi_square": DistributionSpec(
        kind="chi_square",
        family="continuous",
        parameters={
            "df": "degrees of freedom, strictly positive",
            "loc": "the location (0 for the standard chi-square)",
            "scale": "the scale (1 for the standard chi-square), positive",
        },
        units=(
            "squared units of the underlying standard normal(s): the "
            "sum of df independent z² values"
        ),
        scipy_name="chi2",
        scipy_kwargs={"df": "df", "loc": "loc", "scale": "scale"},
    ),
    "f": DistributionSpec(
        kind="f",
        family="continuous",
        parameters={
            "dfn": "the numerator degrees of freedom, strictly positive",
            "dfd": "the denominator degrees of freedom, strictly positive",
            "loc": "the location (0 for the standard F)",
            "scale": "the scale (1 for the standard F), positive",
        },
        units=(
            "a ratio of two scaled chi-square statistics — unitless; "
            "the variance-ratio scale"
        ),
        scipy_name="f",
        scipy_kwargs={"dfn": "dfn", "dfd": "dfd", "loc": "loc", "scale": "scale"},
    ),
    "uniform": DistributionSpec(
        kind="uniform",
        family="continuous",
        parameters={
            "loc": "the lower bound of the support, any real number",
            "scale": "the width (upper = loc + scale), strictly positive",
        },
        units=(
            "plain units over [loc, loc+scale]; the density is the "
            "constant 1/scale — every equal-width interval is equally "
            "likely"
        ),
        scipy_name="uniform",
        scipy_kwargs={"loc": "loc", "scale": "scale"},
    ),
    "exponential": DistributionSpec(
        kind="exponential",
        family="continuous",
        parameters={
            "scale": (
                "the mean (1/rate): the average waiting time, strictly "
                "positive — the rate lambda is 1/scale"
            ),
            "loc": "the location (0 for the standard exponential)",
        },
        units=(
            "time-like units (the waiting-time reading): scale is the "
            "mean waiting time in those units; the rate lambda = 1/scale "
            "carries events-per-unit"
        ),
        scipy_name="expon",
        scipy_kwargs={"scale": "scale", "loc": "loc"},
    ),
    "lognormal": DistributionSpec(
        kind="lognormal",
        family="continuous",
        parameters={
            "mu": "the mean of the variable's natural logarithm, any real number",
            "sigma": "the standard deviation of the log, strictly positive",
        },
        units=(
            "multiplicative scale: the variable is exp(N(mu, sigma²)) — "
            "positive by construction; the MEDIAN is exp(mu), the mean "
            "is exp(mu + sigma²/2) (always above the median)"
        ),
        scipy_name="lognorm",
        scipy_kwargs={"mu": "_mu", "sigma": "s"},  # _mu resolved specially
    ),
    "binomial": DistributionSpec(
        kind="binomial",
        family="discrete",
        parameters={
            "n": "the number of trials, a positive integer",
            "p": "the success probability per trial, in [0, 1]",
        },
        units=(
            "a COUNT of successes in n Bernoulli trials: integer 0..n, "
            "unitless; p is a probability"
        ),
        scipy_name="binom",
        scipy_kwargs={"n": "n", "p": "p"},
    ),
    "poisson": DistributionSpec(
        kind="poisson",
        family="discrete",
        parameters={
            "mu": "the rate lambda (the mean count per interval), strictly positive",
        },
        units=(
            "a COUNT of events per fixed interval: integer 0, 1, 2, ...; "
            "lambda carries events-per-interval, and the interval must "
            "be stated with the data"
        ),
        scipy_name="poisson",
        scipy_kwargs={"mu": "mu"},
    ),
}

_ALL_KINDS: tuple[str, ...] = CONTINUOUS_KINDS + DISCRETE_KINDS

#: the smallest expected-count per bucket for the discrete chi-square
#: GOF (the classic Cochran rule): buckets below it pool into neighbours
_MIN_EXPECTED = 5.0


# --------------------------------------------------------------------------- #
# validation + the frozen distribution (item 77)
# --------------------------------------------------------------------------- #


def _require_kind(kind: str) -> DistributionSpec:
    spec = DISTRIBUTION_SPECS.get(kind)
    if spec is None:
        raise DataValidationError(
            f"unknown distribution {kind!r} (one of {list(_ALL_KINDS)})"
        )
    return spec


def validate_parameters(kind: str, **params: float) -> dict[str, float]:
    """Validate one family's parameters against its honest rules.

    Returns the cleaned parameter dict (the defaults filled in); every
    violation names its parameter and the rule it broke.  The binomial
    ``n`` accepts an integer-valued float but returns a true ``int``.
    """
    spec = _require_kind(kind)
    known = set(spec.parameters)
    unknown = sorted(set(params) - known)
    if unknown:
        raise DataValidationError(
            f"{kind} takes {sorted(known)}, got unknown {unknown}"
        )
    cleaned: dict[str, float] = {}
    for name in known:
        if name not in params:
            # the family defaults (the textbook canonical forms) --
            # per kind, because the same name can mean different
            # things: poisson.mu is a RATE (must default positive),
            # normal.mu a location (defaults 0)
            per_kind: dict[str, dict[str, float]] = {
                "poisson": {"mu": 1.0},
            }
            defaults: dict[str, float] = {
                "mu": 0.0, "sigma": 1.0, "df": 1.0, "dfn": 1.0, "dfd": 1.0,
                "loc": 0.0, "scale": 1.0, "n": 1, "p": 0.5,
            }
            defaults.update(per_kind.get(kind, {}))
            cleaned[name] = defaults.get(name, 1.0)
            continue
        value = params[name]
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise DataValidationError(
                f"{kind}.{name} must be a number, got {value!r}"
            )
        if isinstance(value, float) and not math.isfinite(value):
            raise DataValidationError(
                f"{kind}.{name} must be finite, got {value}"
            )
        cleaned[name] = value
    # the per-family rules, stated per parameter
    if kind in ("normal", "lognormal") and cleaned["sigma"] <= 0:
        raise DataValidationError(
            f"{kind}.sigma must be positive, got {cleaned['sigma']}"
        )
    if kind == "student_t" and cleaned["df"] <= 0:
        raise DataValidationError(
            f"student_t.df must be positive, got {cleaned['df']}"
        )
    if kind == "chi_square" and cleaned["df"] <= 0:
        raise DataValidationError(
            f"chi_square.df must be positive, got {cleaned['df']}"
        )
    if kind == "f":
        if cleaned["dfn"] <= 0:
            raise DataValidationError(
                f"f.dfn must be positive, got {cleaned['dfn']}"
            )
        if cleaned["dfd"] <= 0:
            raise DataValidationError(
                f"f.dfd must be positive, got {cleaned['dfd']}"
            )
    if kind in ("uniform", "exponential") and cleaned["scale"] <= 0:
        raise DataValidationError(
            f"{kind}.scale must be positive, got {cleaned['scale']}"
        )
    if kind == "binomial":
        n = cleaned["n"]
        if float(n) != int(n) or int(n) < 1:
            raise DataValidationError(
                f"binomial.n must be a positive integer, got {n}"
            )
        cleaned["n"] = int(n)
        if not 0.0 <= cleaned["p"] <= 1.0:
            raise DataValidationError(
                f"binomial.p must be in [0, 1], got {cleaned['p']}"
            )
    if kind == "poisson" and cleaned["mu"] <= 0:
        raise DataValidationError(
            f"poisson.mu (lambda) must be positive, got {cleaned['mu']}"
        )
    return cleaned


def _frozen(kind: str, params: dict[str, float]):
    """The validated frozen scipy distribution for a kind."""
    spec = _require_kind(kind)
    kwargs: dict[str, float] = {}
    for our_name, scipy_name in spec.scipy_kwargs.items():
        if scipy_name == "_mu":  # the lognormal dual: mu -> scale=exp(mu)
            continue
        kwargs[scipy_name] = params[our_name]
    if kind == "lognormal":
        kwargs["scale"] = math.exp(params["mu"])
        kwargs["loc"] = 0.0
    return getattr(scipy_stats, spec.scipy_name)(**kwargs)


# --------------------------------------------------------------------------- #
# the catalog (item 76 + 78)
# --------------------------------------------------------------------------- #


def list_distributions() -> dict[str, Any]:
    """The catalog: every kind with its family, parameters, units."""
    return {
        "kinds": list(_ALL_KINDS),
        "families": {
            "continuous": list(CONTINUOUS_KINDS),
            "discrete": list(DISCRETE_KINDS),
        },
        "specs": {
            kind: {
                "kind": kind,
                "family": spec.family,
                "parameters": dict(spec.parameters),
                "units": spec.units,
            }
            for kind, spec in DISTRIBUTION_SPECS.items()
        },
    }


# --------------------------------------------------------------------------- #
# the core functions (item 77)
# --------------------------------------------------------------------------- #


def _as_points(values: Any, *, minimum: int = 1) -> np.ndarray:
    array = np.asarray(values, dtype=float)
    if array.ndim != 1:
        raise DataValidationError(
            f"points must be a 1-d sequence, got shape {array.shape}"
        )
    if array.size < minimum:
        raise DataValidationError(
            f"at least {minimum} point(s) required, got {array.size}"
        )
    if not np.all(np.isfinite(array)):
        raise DataValidationError("points must all be finite")
    return array


def density_or_mass(
    kind: str, points: Any, **params: float
) -> dict[str, Any]:
    """The density (continuous) or probability mass (discrete) at points.

    Item 78's separation is the API's own shape: the returned
    ``measure`` field is ``"density"`` or ``"mass"`` and the response
    carries the units statement, so a caller can never confuse a
    density value with a probability.
    """
    spec = _require_kind(kind)
    cleaned = validate_parameters(kind, **params)
    frozen = _frozen(kind, cleaned)
    grid = _as_points(points)
    if spec.family == "continuous":
        values = frozen.pdf(grid)
        measure = "density"
    else:
        values = frozen.pmf(grid)
        measure = "mass"
    lower, upper = frozen.support()
    return {
        "kind": kind,
        "family": spec.family,
        "measure": measure,
        "units": spec.units,
        "points": grid.tolist(),
        "values": values.tolist(),
        "support": [float(lower), float(upper)],
        "parameters": cleaned,
    }


def cdf_values(kind: str, points: Any, **params: float) -> dict[str, Any]:
    """The cumulative probability P(X <= point) at each point."""
    spec = _require_kind(kind)
    cleaned = validate_parameters(kind, **params)
    frozen = _frozen(kind, cleaned)
    grid = _as_points(points)
    lower, upper = frozen.support()
    return {
        "kind": kind,
        "family": spec.family,
        "points": grid.tolist(),
        "values": frozen.cdf(grid).tolist(),
        "support": [float(lower), float(upper)],
        "parameters": cleaned,
    }


def quantiles(
    kind: str, probabilities: Any, **params: float
) -> dict[str, Any]:
    """The PPF (inverse CDF): the point below which the given
    probability of the mass/density lies."""
    spec = _require_kind(kind)
    cleaned = validate_parameters(kind, **params)
    frozen = _frozen(kind, cleaned)
    probs = np.asarray(probabilities, dtype=float)
    if probs.ndim != 1 or probs.size < 1:
        raise DataValidationError("probabilities must be a non-empty 1-d sequence")
    if not np.all(np.isfinite(probs)):
        raise DataValidationError("probabilities must all be finite")
    if np.any(probs < 0.0) or np.any(probs > 1.0):
        raise DataValidationError(
            f"probabilities must be in [0, 1], got [{probs.min()}, {probs.max()}]"
        )
    lower, upper = frozen.support()
    return {
        "kind": kind,
        "family": spec.family,
        "probabilities": probs.tolist(),
        "values": frozen.ppf(probs).tolist(),
        "support": [float(lower), float(upper)],
        "parameters": cleaned,
    }


def sample_values(
    kind: str, size: int, *, seed: int = 0, **params: float
) -> dict[str, Any]:
    """``size`` seeded random variates from the family.

    The count parameter is ``size`` (scipy's own name): the binomial
    family's ``n`` parameter is a SHAPE parameter and must never
    collide with the draw count — ``sample_values("binomial", 100,
    n=20, p=0.5)`` draws 100 values from Binomial(20, 0.5).  The
    generator is ``numpy.random.default_rng(seed)`` — the same
    seeded-generator discipline the toolkit's other samplers use, so
    a (kind, params, size, seed) tuple always reproduces
    byte-identical draws.
    """
    spec = _require_kind(kind)
    cleaned = validate_parameters(kind, **params)
    if not isinstance(size, int) or isinstance(size, bool):
        raise DataValidationError(f"size must be an integer, got {size!r}")
    if not 1 <= size <= 1_000_000:
        raise DataValidationError(f"size must be in [1, 1000000], got {size}")
    frozen = _frozen(kind, cleaned)
    rng = np.random.default_rng(seed)
    draws = frozen.rvs(size=size, random_state=rng)
    if spec.family == "discrete":
        draws = draws.astype(int)
    lower, upper = frozen.support()
    return {
        "kind": kind,
        "family": spec.family,
        "size": size,
        "seed": seed,
        "values": draws.tolist(),
        "support": [float(lower), float(upper)],
        "parameters": cleaned,
    }


# --------------------------------------------------------------------------- #
# item 79 — the summary, the diagnostics, the plot
# --------------------------------------------------------------------------- #


def distribution_summary(kind: str, **params: float) -> dict[str, Any]:
    """The family's moments with honest ``None`` where none exist.

    A Student-t with ``df <= 1`` has NO mean; an F with ``dfd <= 2``
    has NO mean; the moments scipy reports as ``nan`` come back as
    ``None`` — the caller never mistakes a missing moment for a value.
    """
    spec = _require_kind(kind)
    cleaned = validate_parameters(kind, **params)
    frozen = _frozen(kind, cleaned)
    mean, var, skew, kurt = frozen.stats(moments="mvsk")

    def _honest(value: float) -> float | None:
        number = float(value)
        return number if math.isfinite(number) else None

    lower, upper = frozen.support()
    summary: dict[str, Any] = {
        "kind": kind,
        "family": spec.family,
        "units": spec.units,
        "parameters": cleaned,
        "support": [float(lower), float(upper)],
        "mean": _honest(mean),
        "variance": _honest(var),
        "std": _honest(math.sqrt(float(var))) if _honest(var) is not None else None,
        "skewness": _honest(skew),
        "excess_kurtosis": _honest(kurt),
        "median": _honest(frozen.ppf(0.5)),
    }
    return summary


def _ks_test(values: np.ndarray, frozen: Any) -> dict[str, Any]:
    result = scipy_stats.kstest(values, frozen.cdf)
    return {
        "name": "kolmogorov-smirnov",
        "statistic": float(result.statistic),
        "p_value": float(result.pvalue),
        "verdict": "consistent" if result.pvalue >= 0.05 else "inconsistent",
        "threshold": 0.05,
    }


def _pooled_chi_square(
    values: np.ndarray, frozen: Any
) -> dict[str, Any]:
    """The discrete goodness-of-fit: observed counts vs the PMF's
    expectations, sparse buckets pooled to honour the expected-count
    rule; an un-poolable sample is the honest "insufficient" verdict.
    """
    n = int(values.size)
    counts: dict[int, int] = {}
    for value in values:
        counts[int(value)] = counts.get(int(value), 0) + 1
    # the candidate support: observed keys + the high-probability
    # unobserved points (a Poisson(3) sample may miss the far tail)
    lo = min(counts)
    hi = max(counts)
    support_lo: int = lo
    while support_lo > 0 and float(frozen.pmf(support_lo - 1)) * n >= _MIN_EXPECTED:
        support_lo -= 1
    support_hi: int = hi
    while float(frozen.pmf(support_hi + 1)) * n >= _MIN_EXPECTED:
        support_hi += 1
    support = list(range(support_lo, support_hi + 1))
    expected = {point: float(frozen.pmf(point)) * n for point in support}
    # pool the sparse buckets inward: build [lo..hi_ext] runs whose
    # expected sums reach _MIN_EXPECTED
    buckets: list[tuple[list[int], float, int]] = []
    run_points: list[int] = []
    run_expected = 0.0
    for point in support:
        run_points.append(point)
        run_expected += expected[point]
        if run_expected >= _MIN_EXPECTED:
            run_observed = sum(counts.get(p, 0) for p in run_points)
            buckets.append((run_points, run_expected, run_observed))
            run_points, run_expected = [], 0.0
    if run_points:  # the trailing run pools into the last full bucket
        if buckets:
            last = buckets[-1]
            buckets[-1] = (
                last[0] + run_points,
                last[1] + run_expected,
                last[2] + sum(counts.get(p, 0) for p in run_points),
            )
        elif run_expected > 0:
            buckets.append((
                run_points, run_expected,
                sum(counts.get(p, 0) for p in run_points),
            ))
    if len(buckets) < 2:
        return {
            "name": "chi-square-pooled",
            "statistic": None,
            "p_value": None,
            "verdict": "insufficient",
            "reason": (
                f"only {len(buckets)} poolable bucket(s) at n={n} "
                f"(the expected-count rule needs >= {_MIN_EXPECTED:.0f} "
                "per bucket) — no honest test is possible"
            ),
        }
    observed = np.array([b[2] for b in buckets], dtype=float)
    expected_arr = np.array([b[1] for b in buckets], dtype=float)
    # renormalize the expected to the observed total (the pooled tail
    # probabilities must sum to the sample actually observed)
    expected_arr *= observed.sum() / expected_arr.sum()
    result = scipy_stats.chisquare(observed, expected_arr)
    return {
        "name": "chi-square-pooled",
        "statistic": float(result.statistic),
        "p_value": float(result.pvalue),
        "degrees_of_freedom": len(buckets) - 1,
        "buckets": len(buckets),
        "verdict": "consistent" if result.pvalue >= 0.05 else "inconsistent",
        "threshold": 0.05,
    }


def sample_diagnostics(
    kind: str, values: Any, **params: float
) -> dict[str, Any]:
    """A drawn sample against its population (item 79).

    The moment comparison (sample vs the family's honest moments) plus
    the goodness-of-fit verdict: Kolmogorov–Smirnov for continuous
    families, the pooled chi-square for discrete ones.  The verdict is
    never fabricated: an insufficient sample says so.
    """
    spec = _require_kind(kind)
    cleaned = validate_parameters(kind, **params)
    frozen = _frozen(kind, cleaned)
    grid = _as_points(values, minimum=2)
    population = distribution_summary(kind, **cleaned)
    diagnostics: dict[str, Any] = {
        "kind": kind,
        "family": spec.family,
        "n": int(grid.size),
        "parameters": cleaned,
        "sample_mean": float(grid.mean()),
        "sample_std": float(grid.std(ddof=1)),
        "sample_min": float(grid.min()),
        "sample_max": float(grid.max()),
        "population_mean": population["mean"],
        "population_std": population["std"],
    }
    if spec.family == "continuous":
        diagnostics["test"] = _ks_test(grid, frozen)
    else:
        diagnostics["test"] = _pooled_chi_square(grid, frozen)
    return diagnostics


def plot_distribution(
    kind: str,
    *,
    path: str | None = None,
    sample_n: int = 500,
    seed: int = 0,
    points: Any | None = None,
    **params: float,
) -> dict[str, Any]:
    """The figure + the stats it stands on (item 79).

    Continuous families: the seeded sample's density histogram against
    the theoretical PDF curve.  Discrete families: the theoretical PMF
    stems against the sample's relative frequencies.  The stats are
    computed first (this call never needs matplotlib to answer the
    numbers); the figure renders through the lazy headless layer and,
    when ``path`` is given, saves byte-reproducibly and closes.
    """
    spec = _require_kind(kind)
    cleaned = validate_parameters(kind, **params)
    frozen = _frozen(kind, cleaned)
    draw = sample_values(kind, sample_n, seed=seed, **cleaned)
    sample = np.asarray(draw["values"], dtype=float)
    if spec.family == "continuous":
        lower, upper = frozen.support()
        if np.isfinite(lower) and np.isfinite(upper):
            grid = np.linspace(float(lower), float(upper), 400)
        else:
            lo = frozen.ppf(0.001)
            hi = frozen.ppf(0.999)
            span = hi - lo
            grid = np.linspace(float(lo - 0.05 * span), float(hi + 0.05 * span), 400)
        curve = frozen.pdf(grid)
        stats_block = {
            "kind": kind,
            "family": "continuous",
            "grid_min": float(grid[0]),
            "grid_max": float(grid[-1]),
            "pdf_max": float(np.max(curve)),
            "sample_mean": float(sample.mean()),
            "sample_std": float(sample.std(ddof=1)),
        }
    else:
        lower, upper = frozen.support()
        lo = max(0, int(lower))
        hi = min(int(upper), lo + 200) if np.isfinite(upper) else lo + 200
        # the plotted window: where the mass actually lives
        while frozen.pmf(lo) * sample_n < 1.0 and lo < hi:
            lo += 1
        while frozen.pmf(hi) * sample_n < 1.0 and hi > lo:
            hi -= 1
        support = np.arange(lo, hi + 1)
        masses = frozen.pmf(support)
        freqs = np.array([
            float(np.mean(sample == point)) for point in support
        ])
        stats_block = {
            "kind": kind,
            "family": "discrete",
            "support_min": lo,
            "support_max": hi,
            "pmf_max": float(np.max(masses)),
            "sample_mean": float(sample.mean()),
            "sample_std": float(sample.std(ddof=1)),
        }

    if path is None:
        return stats_block

    from pharmaml.viz._compat import (
        PALETTE,
        close_figure,
        new_figure,
        save_figure,
    )

    fig, ax = new_figure(figsize=(8.0, 5.0))
    try:
        if spec.family == "continuous":
            ax.hist(
                sample, bins=30, density=True, color=PALETTE[0],
                alpha=0.45, label="sample (density)",
            )
            ax.plot(
                grid, curve, color=PALETTE[1], linewidth=2.0,
                label="theoretical PDF",
            )
            ax.set_ylabel("density (1/unit)")
        else:
            width = 0.4
            ax.bar(
                support - width / 2, masses, width=width, color=PALETTE[1],
                alpha=0.9, label="theoretical PMF",
            )
            ax.bar(
                support + width / 2, freqs, width=width, color=PALETTE[0],
                alpha=0.45, label="sample frequency",
            )
            ax.set_ylabel("probability mass")
        ax.set_xlabel(kind)
        ax.set_title(
            f"{kind} — {'density' if spec.family == 'continuous' else 'mass'}"
            f" + seeded sample (n={sample_n}, seed={seed})"
        )
        ax.legend(frameon=False)
        save_figure(fig, path)
    finally:
        close_figure(fig)
    stats_block["path"] = str(path)
    return stats_block
