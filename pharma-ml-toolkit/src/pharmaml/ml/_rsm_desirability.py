"""The rsm desirability half -- the contour grids, the Derringer-Suich
optimiser, the synthetic demo, the registry payload (the r473 split).

The desirability half of :mod:`pharmaml.ml.rsm` -- the two-factor contour
grids with the combined desirability grid, the goal validation, the
individual/combined desirability machinery with the multi-start SLSQP
optimiser (the per-factor sensitivity sweep, the curated Pareto
alternatives, the feasible-region mask), the seeded synthetic 17-run CCD
demo with its known noise-free responses, and the registry payload --
moved VERBATIM when ``rsm`` split along its own ``# 6.5 the contour /
surface grids`` banner (the r469 tuner / r470 xai / r471 explain / r472
molgraph precedent); the hub re-exports both halves so every caller and
the module ``__all__`` keep resolving identically.  The core names
(``FactorSpec``/``build_design``/``model_matrix``/``ResponseSurfaceBundle``
/ the bounds) import from :mod:`pharmaml.ml._rsm_core` -- the single
family-to-core dependency, one-directional (the core never imports this
module), no cycle.
"""
from __future__ import annotations

from typing import Any, Literal

import numpy as np
import pandas as pd
from scipy.optimize import minimize

from pharmaml.ml._rsm_core import (
    _MAX_SEED,
    ALPHA_TYPES,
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
    _factorial_rows,
    build_design,
    build_terms,
    model_matrix,
)

# ---------------------------------------------------------------------------
# §6.5 the contour / surface grids
# ---------------------------------------------------------------------------


def contour_grid(
    bundle: ResponseSurfaceBundle,
    *,
    factor_x: str,
    factor_y: str,
    fixed_actual: dict[str, float] | None = None,
    grid_points: int = 25,
    mode: Literal["response", "desirability"] = "response",
    response: str | None = None,
    goals: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """The two-factor grid payload: x/y in coded and actual units, the
    z values (one response's prediction, or the combined desirability
    under the goals), every other factor held at explicitly displayed
    fixed values (default: the design center)."""
    if not (MIN_GRID_POINTS <= grid_points <= MAX_GRID_POINTS):
        raise ValueError(
            f"grid_points must lie in {MIN_GRID_POINTS}..{MAX_GRID_POINTS} "
            f"({grid_points})"
        )
    names = [f.name for f in bundle.factors]
    for needed in (factor_x, factor_y):
        if needed not in names:
            raise ValueError(
                f"unknown factor {needed!r} (the model carries {names})"
            )
    if factor_x == factor_y:
        raise ValueError("the contour pair needs two DIFFERENT factors")
    if mode == "response":
        if response is None:
            raise ValueError("the response mode needs the response name")
        bundle.response_index(response)
    else:
        if not goals:
            raise ValueError("the desirability mode needs the goals list")
    fixed_default: dict[str, float] = {}
    for f in bundle.factors:
        if f.name in (factor_x, factor_y):
            continue
        supplied = (fixed_actual or {}).get(f.name)
        if supplied is None:
            fixed_default[f.name] = f.center
        else:
            fixed_default[f.name] = float(supplied)
    unknown_fixed = [k for k in (fixed_actual or {}) if k not in names]
    if unknown_fixed:
        raise ValueError(f"fixed values for unknown factors: {unknown_fixed}")

    xi = names.index(factor_x)
    yi = names.index(factor_y)
    grid = np.linspace(-1.0, 1.0, grid_points)
    xx, yy = np.meshgrid(grid, grid, indexing="ij")
    base = np.zeros((grid_points * grid_points, len(bundle.factors)))
    base[:, xi] = xx.ravel()
    base[:, yi] = yy.ravel()
    for name, value in fixed_default.items():
        j = names.index(name)
        base[:, j] = bundle.factors[j].code(value)

    X = model_matrix(base, bundle.terms)
    if mode == "response":
        if response is None:  # pragma: no cover - the guard above
            raise ValueError("the response mode needs the response name")
        z = (X @ bundle.betas[response]).reshape(grid_points, grid_points)
        z_payload = [[float(v) for v in row] for row in z]
        z_name = response
        z_note = (
            f"the fitted second-order prediction of {response!r} over the "
            "pair's coded box [-1, +1] (the declared ranges), every other "
            "factor at the displayed fixed values -- a MODEL surface, "
            "not measured data"
        )
    else:
        parsed, _ = _validate_goals(bundle, goals or [])
        d_grid = _combined_grid(bundle, parsed, base, grid_points)
        z_payload = d_grid
        z_name = "combined_desirability"
        z_note = (
            "the combined desirability D over the pair's coded box "
            "[-1, +1] under the request's goals -- the desirability "
            "OVERLAY (§6.5's multi-response contour overlay)"
        )

    fx = bundle.factors[xi]
    fy = bundle.factors[yi]
    return {
        "factor_x": {
            "name": fx.name,
            "unit": fx.unit,
            "coded": [float(v) for v in grid],
            "actual": [float(fx.decode(v)) for v in grid],
        },
        "factor_y": {
            "name": fy.name,
            "unit": fy.unit,
            "coded": [float(v) for v in grid],
            "actual": [float(fy.decode(v)) for v in grid],
        },
        "fixed": {
            name: {
                "actual": float(value),
                "coded": float(bundle.factors[names.index(name)].code(value)),
            }
            for name, value in fixed_default.items()
        },
        "grid_points": grid_points,
        "z_name": z_name,
        "z": z_payload,
        "note": z_note,
        "units_note": (
            "the z values ride the response's own units; the axes carry "
            "the factors' declared units -- the grid rows index factor_x, "
            "the columns index factor_y"
        ),
    }


def _combined_grid(
    bundle: ResponseSurfaceBundle,
    parsed: dict[str, dict[str, Any]],
    base: np.ndarray,
    grid_points: int,
) -> list[list[float]]:
    """The combined desirability over a grid of coded points."""
    X = model_matrix(base, bundle.terms)
    values = {r: X @ bundle.betas[r] for r in parsed}
    total_w = sum(spec["weight"] for spec in parsed.values())
    combined = np.ones(X.shape[0])
    for r, spec in parsed.items():
        d = np.array(
            [_individual_desirability(float(v), spec) for v in values[r]]
        )
        combined *= np.power(np.maximum(d, 1e-300), spec["weight"] / total_w)
    d_grid = combined.reshape(grid_points, grid_points)
    return [[float(v) for v in row] for row in d_grid]


# ---------------------------------------------------------------------------
# §6.6 the desirability machinery
# ---------------------------------------------------------------------------


def _validate_goals(
    bundle: ResponseSurfaceBundle,
    goals: list[dict[str, Any]],
) -> tuple[dict[str, dict[str, Any]], dict[str, Any]]:
    """The goals contract: every response of the model exactly once,
    each with a valid goal + bounds; the auto-bounds (observed min/max)
    applied where the request omits them -- the bounds source stated
    per goal, never silent."""
    if not goals:
        raise ValueError("the optimiser needs at least one goal")
    seen: list[str] = []
    parsed: dict[str, dict[str, Any]] = {}
    for g in goals:
        response = g.get("response")
        if response not in bundle.response_names:
            raise ValueError(
                f"goal for unknown response {response!r} "
                f"(the model carries {bundle.response_names})"
            )
        if response in seen:
            raise ValueError(f"response {response!r} carries more than one goal")
        seen.append(response)
        goal = g.get("goal")
        if goal not in GOALS:
            raise ValueError(
                f"unknown goal {goal!r} for {response!r} "
                f"(choose from {list(GOALS)})"
            )
        weight = float(g.get("weight", 1.0))
        if not (0.0 < weight <= 10.0):
            raise ValueError(
                f"the weight for {response!r} must lie in (0, 10] ({weight})"
            )
        exponent = float(g.get("exponent", 1.0))
        if not (0.1 <= exponent <= 10.0):
            raise ValueError(
                f"the exponent for {response!r} must lie in [0.1, 10] "
                f"({exponent})"
            )
        obs = bundle.y_observed.get(response)
        obs_min = float(np.min(obs)) if obs is not None and len(obs) else None
        obs_max = float(np.max(obs)) if obs is not None and len(obs) else None
        spec: dict[str, Any] = {
            "goal": goal,
            "weight": weight,
            "exponent": exponent,
        }
        provided_low = g.get("low")
        provided_high = g.get("high")
        if goal in ("maximize", "minimize"):
            low = provided_low if provided_low is not None else obs_min
            high = provided_high if provided_high is not None else obs_max
            if low is None or high is None:
                raise ValueError(
                    f"the {goal} goal for {response!r} needs low and high "
                    "bounds (the frame carried no observations to fall "
                    "back on)"
                )
            if not low < high:
                raise ValueError(
                    f"the {goal} goal for {response!r} needs low < high "
                    f"({low} >= {high})"
                )
            spec["low"] = float(low)
            spec["high"] = float(high)
            spec["bounds_source"] = (
                "request"
                if provided_low is not None and provided_high is not None
                else "observed"
            )
        elif goal == "target":
            low = provided_low if provided_low is not None else obs_min
            high = provided_high if provided_high is not None else obs_max
            target = g.get("target")
            if target is None:
                raise ValueError(
                    f"the target goal for {response!r} needs the target value"
                )
            if low is None or high is None or not low < target < high:
                raise ValueError(
                    f"the target goal for {response!r} needs "
                    f"low < target < high ({low}, {target}, {high})"
                )
            spec["low"] = float(low)
            spec["target"] = float(target)
            spec["high"] = float(high)
            spec["bounds_source"] = (
                "request" if provided_low is not None else "observed"
            )
        else:  # range
            low = provided_low
            high = g.get("high")
            if low is None or high is None or not low < high:
                raise ValueError(
                    f"the range goal for {response!r} needs both bounds "
                    f"with low < high ({low}, {high})"
                )
            spec["low"] = float(low)
            spec["high"] = float(high)
            spec["bounds_source"] = "request"
        parsed[response] = spec
    missing = [r for r in bundle.response_names if r not in seen]
    if missing:
        raise ValueError(f"every model response needs a goal (missing: {missing})")
    return parsed, {"responses": list(bundle.response_names)}


def _individual_desirability(value: float, spec: dict[str, Any]) -> float:
    """One Derringer-Suich individual desirability, stated per goal."""
    goal = spec["goal"]
    exponent = spec["exponent"]
    if goal == "range":
        return 1.0 if spec["low"] <= value <= spec["high"] else 0.0
    low, high = spec["low"], spec["high"]
    if goal == "maximize":
        if value <= low:
            return 0.0
        if value >= high:
            return 1.0
        return ((value - low) / (high - low)) ** exponent
    if goal == "minimize":
        if value <= low:
            return 1.0
        if value >= high:
            return 0.0
        return ((high - value) / (high - low)) ** exponent
    # target
    target = spec["target"]
    if value <= low or value >= high:
        return 0.0
    if value == target:
        return 1.0
    if value < target:
        return ((value - low) / (target - low)) ** exponent
    return ((high - value) / (high - target)) ** exponent


def _d_value(
    bundle: ResponseSurfaceBundle,
    coded: np.ndarray,
    parsed: dict[str, dict[str, Any]],
) -> float:
    """The combined desirability D at one coded point: the weighted
    geometric mean of the individual desirabilities (weights
    normalised by their sum -- the Derringer-Suich combination)."""
    X = model_matrix(np.atleast_2d(np.asarray(coded, dtype=float)), bundle.terms)
    total_w = sum(spec["weight"] for spec in parsed.values())
    combined = 1.0
    for response, spec in parsed.items():
        value = float((X @ bundle.betas[response])[0])
        d = _individual_desirability(value, spec)
        combined *= max(d, 1e-300) ** (spec["weight"] / total_w)
    return combined


def _parse_constraints(
    n_factors: int, constraints: list[dict[str, Any]] | None
) -> list[dict[str, Any]]:
    """Linear factor constraints over CODED factors: {"coefficients":
    [a1..ak], "sense": "<="|">=", "bound": b} -- a_i * x <= / >= b."""
    if not constraints:
        return []
    if len(constraints) > MAX_CONSTRAINTS:
        raise ValueError(
            f"at most {MAX_CONSTRAINTS} linear constraints ({len(constraints)} given)"
        )
    parsed: list[dict[str, Any]] = []
    for c in constraints:
        coeffs = c.get("coefficients")
        if not isinstance(coeffs, list) or len(coeffs) != n_factors:
            raise ValueError(
                f"each constraint needs one coefficient per factor ({n_factors}): {coeffs!r}"
            )
        numeric = []
        for a in coeffs:
            if not isinstance(a, (int, float)) or not np.isfinite(a):
                raise ValueError(f"constraint coefficients must be finite ({a!r})")
            numeric.append(float(a))
        sense = c.get("sense", "<=")
        if sense not in ("<=", ">="):
            raise ValueError(f"constraint sense must be '<=' or '>=' ({sense!r})")
        bound = c.get("bound")
        if not isinstance(bound, (int, float)) or not np.isfinite(bound):
            raise ValueError(f"constraint bound must be finite ({bound!r})")
        parsed.append(
            {"coefficients": numeric, "sense": sense, "bound": float(bound)}
        )
    return parsed


def _constraint_ok(x: np.ndarray, constraints: list[dict[str, Any]]) -> bool:
    for c in constraints:
        value = float(np.dot(c["coefficients"], x))
        if c["sense"] == "<=" and value > c["bound"] + 1e-9:
            return False
        if c["sense"] == ">=" and value < c["bound"] - 1e-9:
            return False
    return True


def _optimiser_starts(bundle: ResponseSurfaceBundle) -> list[np.ndarray]:
    """The deterministic start set: the design's own coded rows
    (deduped), the center, and the 2^k corners capped at 64."""
    if bundle.X_coded is None:  # pragma: no cover - integrity guard
        raise ValueError("the bundle carries no design rows")
    k = len(bundle.factors)
    starts: list[np.ndarray] = [np.zeros(k)]
    seen_starts: set[tuple[float, ...]] = {tuple(np.zeros(k))}
    for row in bundle.X_coded:
        key = tuple(np.round(row, 9))
        if key not in seen_starts:
            seen_starts.add(key)
            starts.append(np.array(row))
    corner_cap = min(2**k, 64)
    for row in _factorial_rows(k)[:corner_cap]:
        key = tuple(np.round(row, 9))
        if key not in seen_starts:
            seen_starts.add(key)
            starts.append(row.copy())
    return starts


def _polish(
    objective,
    starts: list[np.ndarray],
    bounds: list[tuple[float, float]],
    method: str,
    scipy_constraints: list[dict[str, Any]],
    constraint_list: list[dict[str, Any]],
) -> np.ndarray | None:
    """Run the deterministic multi-start sweep, return the best feasible
    coded point (or None when nothing feasible survives)."""
    best_x: np.ndarray | None = None
    best_value = -np.inf
    for start in starts:
        try:
            res = minimize(
                objective,
                start,
                method=method,
                bounds=bounds,
                constraints=scipy_constraints if method == "SLSQP" else [],
                options={"maxiter": 200, "ftol": 1e-12},
            )
        except Exception:  # noqa: BLE001, S112 — a failed start is skipped, the sweep's own robustness
            continue
        candidate = np.clip(np.asarray(res.x, dtype=float), -1.0, 1.0)
        if constraint_list and not _constraint_ok(candidate, constraint_list):
            continue
        value = -float(objective(candidate))
        if value > best_value:
            best_value = value
            best_x = candidate
    return best_x


def optimize_desirability(
    bundle: ResponseSurfaceBundle,
    goals: list[dict[str, Any]],
    *,
    constraints: list[dict[str, Any]] | None = None,
    pair: tuple[str, str] | None = None,
    grid_points: int = 25,
) -> dict[str, Any]:
    """The §6.6 multi-response optimisation.

    Deterministic multi-start local search confined to the coded box
    [-1, +1]^k (the declared factor ranges -- extrapolation cannot
    occur by construction; the prediction lane flags it separately):
    starts at the design's own points, the center, and the corners,
    each polished with a bounded gradient method (L-BFGS-B free of
    constraints; SLSQP honouring them).  The answer carries the
    candidate optimum with per-response predictions and individual
    desirabilities, the per-factor sensitivity sweep (a +-0.05 coded
    step, stated), the curated Pareto alternatives (per-response
    individual optima + weight-tilted optima -- a deterministic
    sample, honestly NOT the exhaustive front), and the feasible-
    region mask for the requested factor pair.
    """
    parsed, _info = _validate_goals(bundle, goals)
    names = [f.name for f in bundle.factors]
    k = len(bundle.factors)
    constraint_list = _parse_constraints(k, constraints)
    total_weight = sum(spec["weight"] for spec in parsed.values())

    def objective(x: np.ndarray, spec_map: dict[str, dict[str, Any]] = parsed) -> float:
        return -np.log(max(_d_value(bundle, x, spec_map), 1e-300))

    bounds = [(-1.0, 1.0)] * k
    scipy_constraints = []
    for c in constraint_list:
        if c["sense"] == "<=":
            scipy_constraints.append(
                {
                    "type": "ineq",
                    "fun": lambda x, c=c: c["bound"]
                    - float(np.dot(c["coefficients"], x)),
                }
            )
        else:
            scipy_constraints.append(
                {
                    "type": "ineq",
                    "fun": lambda x, c=c: float(np.dot(c["coefficients"], x))
                    - c["bound"],
                }
            )
    method = "SLSQP" if scipy_constraints else "L-BFGS-B"
    starts = _optimiser_starts(bundle)
    sweep_starts = starts if len(starts) <= 96 else starts[:96]

    best_x = _polish(objective, starts, bounds, method, scipy_constraints, constraint_list)
    if best_x is None:
        raise ValueError(
            "no feasible start survived the constraints -- loosen them "
            "or widen the factor ranges"
        )
    x_opt = best_x
    d_opt = _d_value(bundle, x_opt, parsed)

    def response_block(x: np.ndarray) -> dict[str, Any]:
        X = model_matrix(np.atleast_2d(x), bundle.terms)
        block: dict[str, Any] = {}
        for response, spec in parsed.items():
            value = float((X @ bundle.betas[response])[0])
            bounds_view = {
                key: spec.get(key)
                for key in ("low", "target", "high")
                if spec.get(key) is not None
            }
            block[response] = {
                "goal": spec["goal"],
                "prediction": value,
                "individual_desirability": _individual_desirability(
                    value, spec
                ),
                "weight": spec["weight"],
                "exponent": spec["exponent"],
                "bounds": bounds_view,
                "bounds_source": spec.get("bounds_source", "request"),
            }
        return block

    # the sensitivity sweep: +-0.05 coded per factor (clipped to the box)
    sensitivity: list[dict[str, Any]] = []
    for i in range(k):
        entry: dict[str, Any] = {
            "factor": names[i],
            "step_coded": 0.05,
            "low": {},
            "high": {},
        }
        for direction, tag in ((-0.05, "low"), (0.05, "high")):
            probe = x_opt.copy()
            probe[i] = float(np.clip(probe[i] + direction, -1.0, 1.0))
            d_probe = _d_value(bundle, probe, parsed)
            entry[tag] = {
                "coded": float(probe[i]),
                "combined_desirability": d_probe,
                "delta": d_probe - d_opt,
            }
        sensitivity.append(entry)

    # the Pareto alternatives: per-response individual optima + the
    # weight-tilted optima (one response's weight x4), both over the
    # capped sweep start list (the deterministic sample)
    alternatives: list[dict[str, Any]] = []
    for response, spec in parsed.items():
        solo_spec = {response: dict(spec, weight=1.0)}

        def solo_objective(
            x: np.ndarray, spec_map: dict[str, dict[str, Any]] = solo_spec
        ) -> float:
            return -np.log(max(_d_value(bundle, x, spec_map), 1e-300))

        best_solo = _polish(
            solo_objective, sweep_starts, bounds, method, scipy_constraints, constraint_list
        )
        if best_solo is not None:
            alternatives.append(
                {
                    "kind": "individual",
                    "response": response,
                    "goal": spec["goal"],
                    "combined_desirability": _d_value(
                        bundle, best_solo, solo_spec
                    ),
                    "note": (
                        f"the single-response optimum for {response!r} "
                        "alone (the Pareto corner -- how far the combined "
                        "optimum trades this response away)"
                    ),
                    "x_coded": {names[j]: float(best_solo[j]) for j in range(k)},
                    "x_actual": {
                        names[j]: float(bundle.factors[j].decode(best_solo[j]))
                        for j in range(k)
                    },
                    "predictions": {
                        r: float(
                            (
                                model_matrix(np.atleast_2d(best_solo), bundle.terms)
                                @ bundle.betas[r]
                            )[0]
                        )
                        for r in bundle.response_names
                    },
                }
            )

    for response in parsed:
        tilted_spec = {
            r: dict(spec, weight=(spec["weight"] * 4.0 if r == response else spec["weight"]))
            for r, spec in parsed.items()
        }

        def tilted_objective(
            x: np.ndarray, spec_map: dict[str, dict[str, Any]] = tilted_spec
        ) -> float:
            return -np.log(max(_d_value(bundle, x, spec_map), 1e-300))

        best_tilted = _polish(
            tilted_objective, sweep_starts, bounds, method, scipy_constraints, constraint_list
        )
        if best_tilted is not None:
            alternatives.append(
                {
                    "kind": "weight_tilted",
                    "response": response,
                    "goal": parsed[response]["goal"],
                    "combined_desirability": _d_value(
                        bundle, best_tilted, tilted_spec
                    ),
                    "note": (
                        f"the combined optimum with {response!r}'s weight "
                        "x4 -- how the compromise shifts when this "
                        "response dominates"
                    ),
                    "x_coded": {
                        names[j]: float(best_tilted[j]) for j in range(k)
                    },
                    "x_actual": {
                        names[j]: float(bundle.factors[j].decode(best_tilted[j]))
                        for j in range(k)
                    },
                    "predictions": {
                        r: float(
                            (
                                model_matrix(np.atleast_2d(best_tilted), bundle.terms)
                                @ bundle.betas[r]
                            )[0]
                        )
                        for r in bundle.response_names
                    },
                }
            )

    feasible_grid: dict[str, Any] | None = None
    if pair is not None:
        fx, fy = pair
        if fx not in names or fy not in names or fx == fy:
            raise ValueError(
                f"the feasible-grid pair needs two different known factors ({pair})"
            )
        xi = names.index(fx)
        yi = names.index(fy)
        if not (MIN_GRID_POINTS <= grid_points <= MAX_GRID_POINTS):
            raise ValueError(
                f"grid_points must lie in {MIN_GRID_POINTS}..{MAX_GRID_POINTS} "
                f"({grid_points})"
            )
        grid = np.linspace(-1.0, 1.0, grid_points)
        feasible = np.zeros((grid_points, grid_points), dtype=bool)
        for a, xv in enumerate(grid):
            for b, yv in enumerate(grid):
                point = x_opt.copy()
                point[xi] = xv
                point[yi] = yv
                feasible[a, b] = (
                    _constraint_ok(point, constraint_list) if constraint_list else True
                )
        feasible_grid = {
            "factor_x": fx,
            "factor_y": fy,
            "grid_points": grid_points,
            "other_factors_at": {
                names[j]: float(x_opt[j])
                for j in range(k)
                if j not in (xi, yi)
            },
            "feasible": [
                [bool(feasible[a, b]) for b in range(grid_points)]
                for a in range(grid_points)
            ],
            "note": (
                "the feasible-region mask over the pair's coded box with "
                "every other factor held at the candidate optimum's coded "
                "values (TRUE = feasible under the linear constraints)"
            ),
        }

    return {
        "candidate": {
            "x_coded": {names[j]: float(x_opt[j]) for j in range(k)},
            "x_actual": {
                names[j]: float(bundle.factors[j].decode(x_opt[j]))
                for j in range(k)
            },
            "combined_desirability": d_opt,
            "responses": response_block(x_opt),
        },
        "weights": {r: parsed[r]["weight"] for r in parsed},
        "total_weight": total_weight,
        "constraints": [
            {
                "coefficients": c["coefficients"],
                "sense": c["sense"],
                "bound": c["bound"],
            }
            for c in constraint_list
        ],
        "sensitivity": sensitivity,
        "sensitivity_note": (
            "each factor stepped +-0.05 in CODED units (clipped to the "
            "box) around the candidate -- the combined desirability's "
            "delta reads as the optimisation's soft direction per factor"
        ),
        "pareto_alternatives": alternatives,
        "pareto_note": (
            "the curated deterministic alternatives (per-response "
            "individual optima + weight-tilted combined optima) -- a "
            "SAMPLE of the trade-off surface, honestly NOT the "
            "exhaustive Pareto front; when the individual optima sit "
            "far apart the responses CONFLICT and the single combined "
            "optimum is a compromise, not a victory"
        ),
        "feasible_grid": feasible_grid,
        "region_note": (
            "the search is confined to the coded box [-1, +1]^k -- the "
            "declared factor ranges -- so the optimum CANNOT extrapolate "
            "outside the experiment by construction (the prediction "
            "lane flags extrapolated points separately with its zone "
            "vocabulary)"
        ),
        "bounds_source_note": (
            "desirability bounds the request did not set fall back to "
            "the OBSERVED design min/max per response -- stated per goal "
            "in bounds_source, never silent"
        ),
    }


# ---------------------------------------------------------------------------
# the synthetic demo
# ---------------------------------------------------------------------------

DEMO_FACTORS = [
    FactorSpec("temperature_c", 50.0, 90.0, unit="degC"),
    FactorSpec("ph", 5.0, 9.0, unit="pH"),
    FactorSpec("substrate_mM", 10.0, 50.0, unit="mM"),
]
DEMO_RESPONSES = ["yield_pct", "purity_pct"]

# the KNOWN synthetic surfaces (over coded x1, x2, x3), aligned to the
# term registry order (intercept, x1, x2, x3, x1x2, x1x3, x2x3, x1^2,
# x2^2, x3^2):
#   yield_pct  = 78 + 4x1 + 6x2 - 2x3 + 2.5x1x2 - 1x1x3 + 0.5x2x3
#                 - 4x1^2 - 3.5x2^2 - 1x3^2
#   purity_pct = 92 - 3x1 + 1.5x2 - 1x3 + 0.8x1x2 + 0.4x1x3 - 0.2x2x3
#                 - 2x1^2 - 1.5x2^2 - 0.5x3^2
_DEMO_COEFS = {
    "yield_pct": [
        78.0, 4.0, 6.0, -2.0, 2.5, -1.0, 0.5, -4.0, -3.5, -1.0,
    ],
    "purity_pct": [
        92.0, -3.0, 1.5, -1.0, 0.8, 0.4, -0.2, -2.0, -1.5, -0.5,
    ],
}


def demo_rsm_dataset() -> pd.DataFrame:
    """The seeded SYNTHETIC observed frame: a 17-run rotatable CCD over
    the three demo factors (2^3 factorial + 2*3 axial at alpha =
    1.682 + 3 centers, un-randomised so the frame is fully
    deterministic) with BOTH responses evaluated on the KNOWN surfaces,
    NO noise -- the exact-coefficient-recovery and exact-optimum
    verifications ride this.  Labelled synthetic wherever it travels."""
    factors = DEMO_FACTORS
    design = build_design(
        factors,
        "ccd",
        alpha_type="rotatable",
        center_points=3,
        replicates=1,
        randomize=False,
        seed=42,
    )
    terms = build_terms(factors)
    rows: list[dict[str, float]] = []
    for run in design["runs"]:
        coded = np.array(
            [run["coded"][f.name] for f in factors], dtype=float
        )
        X = model_matrix(np.atleast_2d(coded), terms)
        row: dict[str, float] = {
            f.name: float(f.decode(v)) for f, v in zip(factors, coded)
        }
        for response in DEMO_RESPONSES:
            row[response] = float((X @ np.array(_DEMO_COEFS[response]))[0])
        rows.append(row)
    return pd.DataFrame(rows)


def rsm_registry_payload() -> dict[str, Any]:
    """The vocabulary answer for the route's registry endpoint."""
    demo = demo_rsm_dataset()
    return {
        "designs": [
            {
                "key": "ccd",
                "label": "Central Composite Design",
                "alpha_types": list(ALPHA_TYPES),
                "min_factors": 2,
                "max_factors": MAX_FACTORS,
                "runs_formula": "2^k + 2k + centers (x replicates)",
                "blocking": True,
                "note": (
                    "the classic CCD: the 2^k factorial corners, 2k "
                    "axial runs at +/-alpha (rotatable alpha = (2k)^(1/4) "
                    "by default -- OUTSIDE the declared ranges, "
                    "disclosed), and replicated center points; the "
                    "two-block split (factorial + axial blocks) is "
                    "supported"
                ),
            },
            {
                "key": "box_behnken",
                "label": "Box-Behnken Design",
                "alpha_types": None,
                "min_factors": 3,
                "max_factors": MAX_FACTORS,
                "runs_formula": "4 * k(k-1)/2 + centers (x replicates)",
                "blocking": False,
                "note": (
                    "every factor PAIR at its 2^2 corners with all other "
                    "factors at the center -- all levels inside [-1, +1] "
                    "(the design never leaves the declared ranges); "
                    "blocking honestly NOT supported (a typed refusal)"
                ),
            },
            {
                "key": "full_factorial",
                "label": "Full 2^k Factorial",
                "alpha_types": None,
                "min_factors": 2,
                "max_factors": 8,
                "runs_formula": "2^k + centers (x replicates)",
                "blocking": False,
                "note": (
                    "all 2^k corners plus centers, capped at 8 factors "
                    "(2^9+ corners would exceed the 512-run bound); a "
                    "first-order screen -- the second-order model needs "
                    "the center/axial structure of the CCD for its "
                    "curvature terms"
                ),
            },
        ],
        "goals": list(GOALS),
        "model": {
            "order": "second-order polynomial in coded factors",
            "terms": "1 intercept + k linear + k(k-1)/2 interaction + k quadratic",
            "term_count_formula": "1 + 2k + k(k-1)/2",
        },
        "bounds": {
            "min_factors": MIN_FACTORS,
            "max_factors": MAX_FACTORS,
            "max_design_runs": MAX_DESIGN_RUNS,
            "max_responses": MAX_RESPONSES,
            "grid_points": [MIN_GRID_POINTS, MAX_GRID_POINTS],
            "confidence": "(0.5, 1.0)",
            "max_constraints": MAX_CONSTRAINTS,
            "seed": [0, _MAX_SEED],
        },
        "demo_dataset": {
            "name": "synthetic-rsm-demo",
            "synthetic": True,
            "factors": [f.view() for f in DEMO_FACTORS],
            "responses": list(DEMO_RESPONSES),
            "runs": len(demo),
            "design": "ccd rotatable (2^3 + 2*3 axial + 3 centers, un-randomised)",
            "noise": False,
            "note": (
                "the seeded SYNTHETIC demonstration experiment: the "
                "responses are KNOWN quadratic surfaces evaluated "
                "noise-free over the design -- every number it produces "
                "is a model estimate over generated data, never an "
                "experimental fact; the known coefficients make the "
                "exact-recovery verification possible"
            ),
        },
        "scope_statement": (
            "RSM is a designed-experiment modelling discipline: the "
            "design generators (CCD / Box-Behnken / full factorial), the "
            "second-order fit with its ANOVA and diagnostics, the "
            "contour / 3-D surface data, and the Derringer-Suich "
            "desirability optimisation -- NOT the generic multi-response "
            "ML (that lane predicts; this lane explains a designed "
            "experiment), NOT multi-objective optimisation, NOT "
            "drug-response matrix factorisation, and NOT an ordinary 3-D "
            "visualisation.  Blocking is the two-block CCD split only; "
            "lack-of-fit needs genuinely replicated design points "
            "(no replicates -> honest nulls); the optimiser is confined "
            "to the declared factor ranges so it cannot extrapolate by "
            "construction, and the prediction lane flags extrapolated "
            "points with its zone vocabulary."
        ),
    }
