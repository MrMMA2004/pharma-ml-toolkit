"""Response Surface Methodology (RSM) -- part17 §6 (the R1 lane).

The scientific grounding, stated once up front: Response Surface
Methodology (Box & Wilson, 1951) is a *designed-experiment* modelling
discipline -- you first plan a design (an experiment matrix whose
factor levels are chosen so the second-order model is estimable),
run the experiments, fit the full quadratic polynomial in coded
factors, inspect its ANOVA and diagnostics, visualise the surface,
and only then optimise (single response directly; several responses
through the Derringer-Suich desirability transformation).  The
mandate's own distinction table holds: RSM is NOT the generic
multi-response ML of part17 §5 (that lane predicts; this lane
*explains* a designed experiment), NOT multi-objective optimisation
(the desirability scale answers "how acceptable is each response"
before any Pareto reasoning), NOT drug-response matrix
factorisation (no cell-line panels here), and NOT an ordinary 3-D
visualisation (the surfaces are fitted models with confidence
geometry, not plotted raw data).

What lands:

* :func:`build_design` -- the §6.3 design generators: central
  composite (rotatable ``alpha = (2k)**(1/4)`` / faced ``alpha = 1``
  / custom), Box-Behnken, and the full 2^k factorial, each with
  factor-range validation, coded and actual level tables, center
  points, whole-design replicates, seeded within-block
  randomisation, the classic two-block CCD split, and the honest
  assumptions stated (a rotatable CCD's axial runs sit OUTSIDE the
  declared factor ranges -- disclosed, never hidden).
* :func:`build_terms` + :func:`model_matrix` -- the §6.4
  second-order term registry (intercept, k linear, k(k-1)/2
  interaction, k quadratic terms) and its coded model matrix.
* :func:`fit_response_surface` -- the honest fit: least squares
  (minimum-norm pinv under rank deficiency, the rank and the
  aliased-term set DISCLOSED), the coefficient table with standard
  errors / t / p / per-term partial SS, the ANOVA partition
  (regression / residual / pure error / lack-of-fit, the last two
  only where replicated design points exist -- a null elsewhere,
  never invented), hierarchy notes (a significant interaction or
  quadratic with an insignificant parent linear term is FLAGGED,
  never auto-removed), the full diagnostics block (R2, adjusted R2,
  predicted R2 over the exact leave-one-out PRESS, RMSE, leverage,
  internal studentised residuals, Cook's distance with stated
  thresholds), and fitted-vs-observed with residual rows.
* :class:`ResponseSurfaceBundle` -- the persistence carrier: the
  factor specs, the term registry, one coefficient vector per
  response, the statistics, the coded design matrix and observed
  responses (the optimiser's start set and the desirability
  auto-bounds), and the JSON-safe contract -- picklable through the
  session model store and the joblib artifact lane.
* :func:`predict_surface` -- point predictions in ACTUAL units with
  the mean confidence interval and the new-observation prediction
  interval, and the honest zone vocabulary per point (inside the
  factor ranges / the CCD's axial region / outside the design
  region -- extrapolation is flagged, never silently extrapolated).
* :func:`contour_grid` -- the §6.5 visualisation data: a two-factor
  grid with every other factor held at explicitly displayed fixed
  values, either a chosen response's prediction or the combined
  desirability under the request's goals.
* :func:`optimize_desirability` -- the §6.6 multi-response
  optimiser: minimise / maximise / target / in-range goals, the
  Derringer-Suich individual desirabilities with per-response
  weights and exponents, the combined geometric desirability,
  optional linear factor constraints (over coded factors, honoured
  by SLSQP), a deterministic multi-start search confined to the
  coded box (the stated factor ranges -- extrapolation cannot occur
  by construction, and the prediction lane flags it separately),
  the per-factor sensitivity sweep, the curated Pareto alternatives
  (per-response individual optima + weight-tilted optima -- a
  deterministic sample, honestly not an exhaustive front), and the
  feasible-region mask for the chosen factor pair.
* :func:`demo_rsm_dataset` -- the seeded SYNTHETIC experiment frame:
  a 17-run rotatable CCD over three factors (temperature / pH /
  substrate concentration) with two known noise-free quadratic
  responses, labelled synthetic wherever it travels.  The surfaces
  are KNOWN, so the tests verify exact coefficient recovery and
  the optima verify against the analytic stationary conditions.

The honest scope: no mixture/process-noise modelling, no
non-polynomial surface families, no Bayesian RSM; blocking is the
classic two-block CCD split only (Box-Behnken and full-factorial
blocking are refused with a typed error, never faked); lack-of-fit
needs genuinely replicated design points (no replicates, no pure
error, a null -- stated); and every optimisation number is a model
estimate over the fitted surface, never an experimental fact.

(The r473 split: the core half -- the bounds, the factors, the design
generators, the term registry, the fit machinery, the bundle, the
prediction lane -- now lives in :mod:`pharmaml.ml._rsm_core`, the
desirability half -- the contour grids, the Derringer-Suich optimiser,
the synthetic demo, the registry payload -- in
:mod:`pharmaml.ml._rsm_desirability`; this hub re-exports both so the
public surface above is unchanged, the r469 tuner / r470 xai / r471
explain / r472 molgraph precedent.)
"""

from __future__ import annotations

from pharmaml.ml._rsm_core import (  # every name rides __all__ -- no F401 fires
    ALPHA_TYPES,
    DESIGN_TYPES,
    GOALS,
    MAX_CONSTRAINTS,
    MAX_DESIGN_RUNS,
    MAX_FACTORS,
    MAX_GRID_POINTS,
    MAX_RESPONSES,
    MIN_FACTORS,
    MIN_GRID_POINTS,
    FactorSpec,
    ResponseSurfaceBundle,
    build_design,
    build_terms,
    environment_metadata,
    fit_response_surface,
    model_matrix,
    predict_surface,
)
from pharmaml.ml._rsm_desirability import (  # noqa: F401 -- the four probed privates; the rest ride __all__
    _DEMO_COEFS,
    DEMO_FACTORS,
    DEMO_RESPONSES,
    _d_value,
    _individual_desirability,
    _validate_goals,
    contour_grid,
    demo_rsm_dataset,
    optimize_desirability,
    rsm_registry_payload,
)

__all__ = [
    "ALPHA_TYPES",
    "DEMO_FACTORS",
    "DEMO_RESPONSES",
    "DESIGN_TYPES",
    "GOALS",
    "MAX_CONSTRAINTS",
    "MAX_DESIGN_RUNS",
    "MAX_FACTORS",
    "MAX_GRID_POINTS",
    "MAX_RESPONSES",
    "MIN_FACTORS",
    "MIN_GRID_POINTS",
    "FactorSpec",
    "ResponseSurfaceBundle",
    "build_design",
    "build_terms",
    "contour_grid",
    "demo_rsm_dataset",
    "environment_metadata",
    "fit_response_surface",
    "model_matrix",
    "optimize_desirability",
    "predict_surface",
    "rsm_registry_payload",
]
