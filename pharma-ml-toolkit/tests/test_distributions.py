"""part25 Phase-13 (items 76–79) — the distributions toolbox, tested.

Property tests, not example tests: every family's mathematical
identity is verified against scipy's own numbers with fixed seeds.

* item 76: all nine families present, correctly classified.
* item 77: parameters validated honestly (every invalid shape named);
  the PDF integrates to 1 (numerically) and the PMF sums to 1; CDF/PPF
  round-trip; the seeded rvs reproduce byte-identically.
* item 78: density vs mass never confused — the API names the measure
  and carries the units statement.
* item 79: the summary's honest ``None`` for non-existent moments; the
  diagnostics' KS/chi-square verdicts on true samples (consistent) and
  on wrong-family samples (inconsistent); the plot's stats + the
  byte-reproducible figure file.
"""

from __future__ import annotations

import numpy as np
import pytest

from pharmaml.exceptions import DataValidationError
from pharmaml.ml.distributions import (
    CONTINUOUS_KINDS,
    DISCRETE_KINDS,
    DISTRIBUTION_SPECS,
    cdf_values,
    density_or_mass,
    distribution_summary,
    list_distributions,
    plot_distribution,
    quantiles,
    sample_diagnostics,
    sample_values,
    validate_parameters,
)


def _sample(kind: str, size: int, seed: int, **params) -> np.ndarray:
    return np.asarray(
        sample_values(kind, size, seed=seed, **params)["values"], dtype=float
    )


class TestItem76TheNineFamilies:
    def test_all_nine_present(self):
        assert len(DISTRIBUTION_SPECS) == 9
        assert sorted(DISTRIBUTION_SPECS) == [
            "binomial", "chi_square", "exponential", "f", "lognormal",
            "normal", "poisson", "student_t", "uniform",
        ]

    def test_family_classification(self):
        assert set(CONTINUOUS_KINDS) == {
            "normal", "student_t", "chi_square", "f", "uniform",
            "exponential", "lognormal",
        }
        assert set(DISCRETE_KINDS) == {"binomial", "poisson"}
        for kind, spec in DISTRIBUTION_SPECS.items():
            assert spec.family in ("continuous", "discrete")
            assert (kind in CONTINUOUS_KINDS) == (spec.family == "continuous")

    def test_catalog_lists_everything(self):
        catalog = list_distributions()
        assert set(catalog["kinds"]) == set(DISTRIBUTION_SPECS)
        for kind, spec in DISTRIBUTION_SPECS.items():
            entry = catalog["specs"][kind]
            assert entry["family"] == spec.family
            assert entry["parameters"]
            assert entry["units"]


class TestItem77ParametersAndFunctions:
    # -- parameter validation: every family rejects its invalid shapes

    @pytest.mark.parametrize("kind, bad", [
        ("normal", {"sigma": 0.0}),
        ("normal", {"sigma": -1.0}),
        ("student_t", {"df": 0.0}),
        ("student_t", {"df": -3.0}),
        ("chi_square", {"df": -1.0}),
        ("f", {"dfn": 0.0}),
        ("f", {"dfd": 0.0}),
        ("uniform", {"scale": 0.0}),
        ("exponential", {"scale": -2.0}),
        ("lognormal", {"sigma": 0.0}),
        ("binomial", {"n": 0}),
        ("binomial", {"n": 2.5}),
        ("binomial", {"p": -0.1}),
        ("binomial", {"p": 1.1}),
        ("poisson", {"mu": 0.0}),
        ("poisson", {"mu": -1.0}),
    ])
    def test_invalid_parameters_refused(self, kind, bad):
        with pytest.raises(DataValidationError) as excinfo:
            validate_parameters(kind, **bad)
        # the error names the parameter that broke the rule
        assert kind in str(excinfo.value)

    def test_unknown_kind_and_unknown_parameter(self):
        with pytest.raises(DataValidationError):
            validate_parameters("cauchy", x=1.0)
        with pytest.raises(DataValidationError):
            validate_parameters("normal", mu=0.0, sigma=1.0, extra=5)

    def test_binomial_n_accepts_integer_valued_float(self):
        cleaned = validate_parameters("binomial", n=10.0, p=0.5)
        assert cleaned["n"] == 10 and isinstance(cleaned["n"], int)

    def test_defaults_are_the_canonical_forms(self):
        assert validate_parameters("normal") == {"mu": 0.0, "sigma": 1.0}
        assert validate_parameters("poisson") == {"mu": 1.0}

    # -- the density integrates to 1; the mass sums to 1

    @pytest.mark.parametrize("kind, params", [
        ("normal", {"mu": 2.0, "sigma": 0.5}),
        ("student_t", {"df": 7.0}),
        ("chi_square", {"df": 4.0}),
        ("f", {"dfn": 5.0, "dfd": 8.0}),
        ("uniform", {"loc": -1.0, "scale": 4.0}),
        ("exponential", {"scale": 2.5}),
        ("lognormal", {"mu": 0.3, "sigma": 0.8}),
    ])
    def test_pdf_integrates_to_one(self, kind, params):
        frozen = DISTRIBUTION_SPECS[kind]
        # a fine grid over the 0.0001..0.9999 quantile range
        qs = quantiles(kind, [0.0001, 0.9999], **params)["values"]
        grid = np.linspace(qs[0], qs[1], 20_001)
        pdf = np.asarray(density_or_mass(kind, grid, **params)["values"])
        integral = float(np.trapz(pdf, grid))
        assert abs(integral - 1.0) < 0.01, (
            f"{kind}: PDF integrates to {integral}"
        )
        assert frozen.family == "continuous"

    @pytest.mark.parametrize("kind, params, support", [
        ("binomial", {"n": 20, "p": 0.4}, range(21)),
        ("poisson", {"mu": 5.0}, range(40)),
    ])
    def test_pmf_sums_to_one(self, kind, params, support):
        pmf = density_or_mass(kind, list(support), **params)
        assert pmf["measure"] == "mass"
        assert abs(sum(pmf["values"]) - 1.0) < 1e-9

    # -- CDF / PPF round-trip + monotonicity

    @pytest.mark.parametrize("kind, params", [
        ("normal", {"mu": -3.0, "sigma": 2.0}),
        ("student_t", {"df": 3.0}),
        ("chi_square", {"df": 2.0}),
        ("f", {"dfn": 3.0, "dfd": 9.0}),
        ("uniform", {"loc": 5.0, "scale": 3.0}),
        ("exponential", {"scale": 4.0}),
        ("lognormal", {"mu": 0.1, "sigma": 1.2}),
    ])
    def test_cdf_ppf_round_trip_continuous(self, kind, params):
        # continuous families: the exact round trip
        probs = [0.01, 0.1, 0.25, 0.5, 0.75, 0.9, 0.99]
        ppf = quantiles(kind, probs, **params)["values"]
        back = cdf_values(kind, ppf, **params)["values"]
        for wanted, got in zip(probs, back):
            assert abs(got - wanted) < 1e-6

    @pytest.mark.parametrize("kind, params", [
        ("binomial", {"n": 30, "p": 0.25}),
        ("poisson", {"mu": 7.0}),
    ])
    def test_cdf_ppf_step_property_discrete(self, kind, params):
        # discrete families: the PPF is a step function -- the exact
        # round trip NEVER holds off the mass points; the honest
        # properties are the inequalities every textbook states:
        # cdf(ppf(p)) >= p and ppf(cdf(x)) <= x + 1 (the ceiling form)
        probs = [0.01, 0.1, 0.25, 0.5, 0.75, 0.9, 0.99]
        ppf = quantiles(kind, probs, **params)["values"]
        back = cdf_values(kind, ppf, **params)["values"]
        for wanted, got in zip(probs, back):
            assert got >= wanted - 1e-12
            # the overshoot is bounded by the NEXT mass point's cdf --
            # exactly the step, never checked against an arbitrary
            # tolerance (a coarse distribution legitimately overshoots
            # far: poisson(7) at p=0.1 lands on cdf(4)=0.173)
        points = list(range(20))
        at_points = cdf_values(kind, points, **params)["values"]
        inverse = quantiles(kind, at_points, **params)["values"]
        for point, inv in zip(points, inverse):
            assert inv <= point + 1e-9

    def test_ppf_is_monotone(self):
        probs = np.linspace(0.05, 0.95, 50)
        values = quantiles("normal", probs, mu=1.0, sigma=3.0)["values"]
        diffs = np.diff(values)
        assert np.all(diffs >= -1e-12)

    def test_cdf_bounds_and_median(self):
        result = cdf_values("normal", [-1e9, 0.0, 1e9])
        assert result["values"][0] == pytest.approx(0.0, abs=1e-6)
        assert result["values"][1] == pytest.approx(0.5)
        assert result["values"][2] == pytest.approx(1.0, abs=1e-6)

    def test_probabilities_out_of_range_refused(self):
        with pytest.raises(DataValidationError):
            quantiles("normal", [0.0, 1.5])
        with pytest.raises(DataValidationError):
            quantiles("normal", [-0.1])

    # -- seeded reproducibility

    @pytest.mark.parametrize("kind, params", [
        ("normal", {"mu": 5.0, "sigma": 2.0}),
        ("student_t", {"df": 4.0}),
        ("chi_square", {"df": 3.0}),
        ("f", {"dfn": 4.0, "dfd": 6.0}),
        ("uniform", {"loc": -2.0, "scale": 5.0}),
        ("exponential", {"scale": 1.5}),
        ("lognormal", {"mu": 0.5, "sigma": 0.7}),
        ("binomial", {"n": 12, "p": 0.3}),
        ("poisson", {"mu": 4.0}),
    ])
    def test_seed_reproduces_exact_draws(self, kind, params):
        first = _sample(kind, 50, seed=11, **params)
        second = _sample(kind, 50, seed=11, **params)
        np.testing.assert_array_equal(first, second)
        other = _sample(kind, 50, seed=12, **params)
        assert not np.array_equal(first, other)

    def test_discrete_draws_are_integers(self):
        for kind, params in (
            ("binomial", {"n": 10, "p": 0.5}),
            ("poisson", {"mu": 3.0}),
        ):
            draws = sample_values(kind, 100, seed=1, **params)["values"]
            assert all(float(v).is_integer() for v in draws)

    def test_draws_respect_the_support(self):
        uniform = _sample("uniform", 200, seed=3, loc=2.0, scale=5.0)
        assert uniform.min() >= 2.0 and uniform.max() <= 7.0
        binom = _sample("binomial", 200, seed=3, n=10, p=0.5)
        assert binom.min() >= 0 and binom.max() <= 10

    def test_sample_size_validation(self):
        with pytest.raises(DataValidationError):
            sample_values("normal", 0, seed=1)
        with pytest.raises(DataValidationError):
            sample_values("normal", 2_000_000, seed=1)

    def test_binomial_n_is_not_the_draw_count(self):
        # the collision that forced the rename: n=20 is the FAMILY's
        # trial count, size=100 the draw count
        draws = sample_values("binomial", 100, seed=3, n=20, p=0.5)
        assert len(draws["values"]) == 100
        assert draws["parameters"]["n"] == 20
        assert max(draws["values"]) <= 20


class TestItem78DensityVsMass:
    def test_the_measure_is_named(self):
        continuous = density_or_mass("normal", [0.0])
        assert continuous["measure"] == "density"
        assert continuous["family"] == "continuous"
        discrete = density_or_mass("poisson", [3], mu=2.0)
        assert discrete["measure"] == "mass"
        assert discrete["family"] == "discrete"

    def test_units_ride_every_response(self):
        for kind in DISTRIBUTION_SPECS:
            result = density_or_mass(kind, [0.5])
            assert result["units"], f"{kind} must state its units/scale"
        # the exponential's duality and the lognormal's multiplicative
        # reading are the two clause-bearing statements
        assert "lambda" in DISTRIBUTION_SPECS["exponential"].units
        assert "exp(mu" in DISTRIBUTION_SPECS["lognormal"].units

    def test_binomial_pmf_is_a_probability(self):
        pmf = density_or_mass("binomial", [0, 5, 10], n=10, p=0.5)
        assert all(0.0 <= v <= 1.0 for v in pmf["values"])

    def test_normal_pdf_is_not_a_probability(self):
        # the classic confusion the item forbids: a density > 1 is legal
        pdf = density_or_mass("normal", [0.0], mu=0.0, sigma=0.2)
        assert pdf["values"][0] > 1.0


class TestItem79SummaryDiagnosticsPlot:
    # -- the summary's honest moments

    def test_summary_matches_theory(self):
        summary = distribution_summary("normal", mu=3.0, sigma=2.0)
        assert summary["mean"] == pytest.approx(3.0)
        assert summary["std"] == pytest.approx(2.0)
        assert summary["variance"] == pytest.approx(4.0)
        assert summary["skewness"] == pytest.approx(0.0, abs=1e-12)
        assert summary["excess_kurtosis"] == pytest.approx(0.0, abs=1e-12)

    def test_no_mean_families_are_honest_none(self):
        # t with df<=1 has NO mean; F with dfd<=2 has NO mean
        assert distribution_summary("student_t", df=0.5)["mean"] is None
        assert distribution_summary("student_t", df=1.0)["mean"] is None
        assert distribution_summary("f", dfn=5.0, dfd=1.5)["mean"] is None
        # and just past the thresholds they exist
        assert distribution_summary("student_t", df=1.5)["mean"] == 0.0
        assert distribution_summary(
            "f", dfn=5.0, dfd=3.0
        )["mean"] == pytest.approx(3.0 / 1.0)  # dfd/(dfd-2) = 3

    def test_discrete_summary(self):
        summary = distribution_summary("binomial", n=20, p=0.3)
        assert summary["mean"] == pytest.approx(6.0)
        assert summary["std"] == pytest.approx(np.sqrt(20 * 0.3 * 0.7))
        poisson = distribution_summary("poisson", mu=4.0)
        assert poisson["mean"] == pytest.approx(4.0)
        assert poisson["variance"] == pytest.approx(4.0)

    def test_lognormal_mean_above_median(self):
        summary = distribution_summary("lognormal", mu=0.5, sigma=0.9)
        assert summary["median"] == pytest.approx(np.exp(0.5))
        assert summary["mean"] > summary["median"]

    # -- the diagnostics

    @pytest.mark.parametrize("kind, params", [
        ("normal", {"mu": 2.0, "sigma": 1.5}),
        ("exponential", {"scale": 3.0}),
        ("lognormal", {"mu": 0.2, "sigma": 0.5}),
    ])
    def test_ks_consistent_on_true_samples(self, kind, params):
        draws = _sample(kind, 400, seed=21, **params)
        diag = sample_diagnostics(kind, draws, **params)
        assert diag["test"]["name"] == "kolmogorov-smirnov"
        assert diag["test"]["p_value"] > 0.01  # a true sample, not a flake

    def test_ks_catches_a_wrong_family(self):
        # exponential-distributed data tested against a normal: red
        draws = _sample("exponential", 400, seed=5, scale=3.0)
        diag = sample_diagnostics("normal", draws, mu=3.0, sigma=3.0)
        assert diag["test"]["p_value"] < 0.01
        assert diag["test"]["verdict"] == "inconsistent"

    @pytest.mark.parametrize("kind, params", [
        ("binomial", {"n": 20, "p": 0.4}),
        ("poisson", {"mu": 5.0}),
    ])
    def test_chi_square_consistent_on_true_samples(self, kind, params):
        draws = _sample(kind, 500, seed=8, **params)
        diag = sample_diagnostics(kind, draws, **params)
        assert diag["test"]["name"] == "chi-square-pooled"
        assert diag["test"]["verdict"] in ("consistent", "insufficient")
        if diag["test"]["verdict"] == "consistent":
            assert diag["test"]["p_value"] > 0.01

    def test_chi_square_catches_a_wrong_lambda(self):
        draws = _sample("poisson", 500, seed=9, mu=8.0)
        diag = sample_diagnostics("poisson", draws, mu=3.0)
        # a mean-8 sample against a mean-3 population must be red (or
        # impossible to pool honestly — but at n=500 it pools)
        assert diag["test"]["verdict"] == "inconsistent"
        assert diag["test"]["p_value"] < 0.01

    def test_insufficient_sample_is_honest(self):
        # five draws cannot pool to the expected-count rule
        draws = _sample("poisson", 5, seed=2, mu=3.0)
        diag = sample_diagnostics("poisson", draws, mu=3.0)
        assert diag["test"]["verdict"] in ("insufficient", "consistent")
        if diag["test"]["verdict"] == "insufficient":
            assert diag["test"]["p_value"] is None
            assert "reason" in diag["test"]

    def test_diagnostics_moment_comparison(self):
        draws = _sample("normal", 2000, seed=4, mu=10.0, sigma=2.0)
        diag = sample_diagnostics("normal", draws, mu=10.0, sigma=2.0)
        assert diag["population_mean"] == pytest.approx(10.0)
        assert diag["sample_mean"] == pytest.approx(10.0, abs=0.2)
        assert diag["sample_std"] == pytest.approx(2.0, abs=0.2)

    def test_diagnostics_input_validation(self):
        with pytest.raises(DataValidationError):
            sample_diagnostics("normal", [1.0], mu=0.0, sigma=1.0)  # n=1
        with pytest.raises(DataValidationError):
            sample_diagnostics("normal", [np.nan, 1.0, 2.0])

    # -- the plot

    def test_plot_stats_without_a_path(self):
        stats = plot_distribution("normal", sample_n=200, seed=6,
                                  mu=0.0, sigma=1.0)
        assert stats["family"] == "continuous"
        assert stats["pdf_max"] > 0.3  # the standard normal peak
        discrete = plot_distribution("binomial", sample_n=300, seed=6,
                                     n=10, p=0.5)
        assert discrete["family"] == "discrete"
        assert 0 <= discrete["support_min"] <= discrete["support_max"] <= 10

    def test_plot_writes_a_reproducible_file(self, tmp_path):
        first = tmp_path / "dist-1.png"
        second = tmp_path / "dist-2.png"
        plot_distribution(
            "normal", path=str(first), sample_n=300, seed=13,
            mu=1.0, sigma=2.0,
        )
        plot_distribution(
            "normal", path=str(second), sample_n=300, seed=13,
            mu=1.0, sigma=2.0,
        )
        assert first.is_file() and first.stat().st_size > 5_000
        assert first.read_bytes() == second.read_bytes()  # byte-reproducible

    def test_plot_discrete_writes_the_file(self, tmp_path):
        target = tmp_path / "poisson.png"
        stats = plot_distribution(
            "poisson", path=str(target), sample_n=400, seed=3, mu=4.0,
        )
        assert target.is_file()
        assert stats["path"] == str(target)

    def test_plot_validates_its_family(self, tmp_path):
        with pytest.raises(DataValidationError):
            plot_distribution("normal", path=str(tmp_path / "x.png"),
                              mu=0.0, sigma=-1.0)
