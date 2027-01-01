"""Exposure–response fitting for the Emax model family.

The forward PD models live in :mod:`pharmaml.pharma.pd` (hyperbolic
Emax, sigmoid/Hill Emax, inhibitory Emax); this module estimates their
parameters from observed (exposure, effect) pairs.  Exposure is any
validated exposure metric (unbound concentration, AUC, Cmax), never an
unvalidated dose.  Parameters are fitted by bounded non-linear least
squares (``scipy.optimize.least_squares``, trust-region reflective)
started from data-derived values.  The answer reports the coefficients,
the observation count, the residual RMSE, the coefficient of
determination, and whether the optimiser converged — an unconverged
fit is returned with ``converged=False``, never presented as an
estimate.

Models
------
* ``"emax"`` — ``E = E0 + Emax · C / (EC50 + C)`` (3 parameters);
* ``"sigmoid_emax"`` — ``E = E0 + Emax · C^h / (EC50^h + C^h)``
  (4 parameters; pass ``hill=...`` to hold the Hill coefficient fixed);
* ``"inhibitory_emax"`` — ``E = E0 − Imax · C / (IC50 + C)``
  (3 parameters; ``Emax`` holds Imax and ``EC50`` holds IC50).

An Emax amplitude may come back negative when the data decrease with
exposure; that is the same curve, not a validation failure.

Examples
--------
>>> import numpy as np
>>> from pharmaml.pharma.pd import emax_effect
>>> from pharmaml.pharma.exposure_response import (
...     fit_exposure_response, predict_exposure_response,
... )
>>> conc = np.array([0.0, 1.0, 3.0, 10.0, 30.0, 100.0])
>>> effect = np.array(emax_effect(conc, 10.0, 20.0, 5.0))
>>> fit = fit_exposure_response(conc, effect, model="emax")
>>> fit.converged, fit.n, fit.hill is None
(True, 6, True)
>>> round(fit.e0, 3), round(fit.emax, 3), round(fit.ec50, 3)
(10.0, 20.0, 5.0)
>>> bool(fit.r2 > 0.999999)
True
>>> round(float(predict_exposure_response(fit, conc)[0]), 6)
10.0
>>> fit_exposure_response([0.0, 1.0], [1.0, 2.0])
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: at least 4 observations are needed to fit 'emax', got 2
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

import numpy as np

from pharmaml.exceptions import DataValidationError

__all__ = [
    "EXPOSURE_RESPONSE_MODELS",
    "ExposureResponseFit",
    "fit_exposure_response",
    "predict_exposure_response",
]

EXPOSURE_RESPONSE_MODELS: tuple[str, ...] = (
    "emax",
    "sigmoid_emax",
    "inhibitory_emax",
)
_MIN_OBSERVATIONS = 4
_EC50_FLOOR = 1e-12
_HILL_BOUNDS = (0.2, 5.0)
_MAX_NFEV = 500


@dataclass(frozen=True)
class ExposureResponseFit:
    """One fitted exposure–response curve plus its honest diagnostics.

    ``emax`` holds Emax (or Imax for ``inhibitory_emax``); ``ec50`` holds
    EC50 (or IC50).  ``hill`` is ``None`` for the three-parameter models
    and the fitted or fixed Hill coefficient for ``sigmoid_emax``.
    ``r2`` is ``None`` when the effect values carry zero variance (the
    coefficient of determination is then undefined).
    """

    model: str
    n: int
    e0: float
    emax: float
    ec50: float
    hill: float | None
    r2: float | None
    rmse: float
    converged: bool
    nfev: int

    def to_dict(self) -> dict[str, Any]:
        """A JSON-safe rendering of the fit (r2 may be ``null``)."""
        return {
            "schema": "pharmaml-exposure-response/1",
            "model": self.model,
            "n": self.n,
            "e0": self.e0,
            "emax": self.emax,
            "ec50": self.ec50,
            "hill": self.hill,
            "r2": self.r2,
            "rmse": self.rmse,
            "converged": self.converged,
            "nfev": self.nfev,
        }


def _predict(
    model: str,
    exposure: Any,
    e0: float,
    emax: float,
    ec50: float,
    hill: float | None,
) -> Any:
    """Forward prediction through the real :mod:`pharmaml.pharma.pd` models."""
    from pharmaml.pharma.pd import (
        emax_effect,
        inhibitory_emax_effect,
        sigmoid_emax_effect,
    )

    if model == "emax":
        return emax_effect(exposure, e0, emax, ec50)
    if model == "inhibitory_emax":
        return inhibitory_emax_effect(exposure, e0, emax, ec50, 1.0)
    return sigmoid_emax_effect(
        exposure, e0, emax, ec50, 1.0 if hill is None else float(hill)
    )


def fit_exposure_response(
    exposure: Sequence[float] | np.ndarray,
    effect: Sequence[float] | np.ndarray,
    *,
    model: str = "emax",
    hill: float | None = None,
) -> ExposureResponseFit:
    """Fit one Emax-family model to observed (exposure, effect) pairs.

    Parameters
    ----------
    exposure:
        1-D non-negative finite exposure values; at least two distinct
        positive values are needed to identify EC50 (or IC50).
    effect:
        1-D finite effect values matching ``exposure`` in length; at
        least four observations are required.
    model:
        One of :data:`EXPOSURE_RESPONSE_MODELS`.
    hill:
        Optional fixed Hill coefficient for ``sigmoid_emax`` only.

    Raises
    ------
    DataValidationError
        For an unknown model, wrong shapes/lengths, fewer than four
        observations, non-finite values, negative exposure, a single
        distinct positive exposure, or ``hill`` on another model.
    """
    if model not in EXPOSURE_RESPONSE_MODELS:
        raise DataValidationError(
            f"unknown exposure-response model {model!r}; expected one of "
            f"{', '.join(EXPOSURE_RESPONSE_MODELS)}"
        )
    try:
        x = np.asarray(exposure, dtype=float)
        y = np.asarray(effect, dtype=float)
    except (TypeError, ValueError) as exc:
        raise DataValidationError(
            f"exposure and effect must be numeric sequences: {exc}"
        ) from exc
    if x.ndim != 1 or y.ndim != 1:
        raise DataValidationError("exposure and effect must be 1-D sequences")
    if x.size != y.size:
        raise DataValidationError(
            f"exposure ({x.size}) and effect ({y.size}) lengths differ"
        )
    if x.size < _MIN_OBSERVATIONS:
        raise DataValidationError(
            f"at least {_MIN_OBSERVATIONS} observations are needed to fit "
            f"{model!r}, got {x.size}"
        )
    if not np.isfinite(x).all():
        raise DataValidationError(
            "exposure must be finite numbers (NaN/inf rejected)"
        )
    if not np.isfinite(y).all():
        raise DataValidationError(
            "effect must be finite numbers (NaN/inf rejected)"
        )
    if (x < 0).any():
        raise DataValidationError("exposure must be non-negative")
    positive = x[x > 0]
    if positive.size == 0 or np.unique(positive).size < 2:
        raise DataValidationError(
            "exposure needs at least two distinct positive values to "
            "identify an EC50/IC50"
        )
    if hill is not None:
        if model != "sigmoid_emax":
            raise DataValidationError(
                "hill only applies to the 'sigmoid_emax' model"
            )
        if not np.isfinite(hill) or hill <= 0:
            raise DataValidationError("hill must be a positive finite number")

    from scipy.optimize import least_squares

    low_mask = x == x.min()
    e0_init = float(y[low_mask].mean())
    span = float(y.max() - y.min())
    amplitude_init = span if span > 0 else 1.0
    if model == "inhibitory_emax":
        down = e0_init - float(y.min())
        if down > 0:
            amplitude_init = down
    else:
        up = float(y.max()) - e0_init
        if up > 0:
            amplitude_init = up
    ec50_init = float(np.median(positive))

    if model == "sigmoid_emax" and hill is None:
        x0 = np.array([e0_init, amplitude_init, ec50_init, 1.0], dtype=float)
        lower = np.array([-np.inf, -np.inf, _EC50_FLOOR, _HILL_BOUNDS[0]])
        upper = np.array([np.inf, np.inf, np.inf, _HILL_BOUNDS[1]])

        def residual(params: np.ndarray) -> np.ndarray:
            predicted = _predict(
                "sigmoid_emax", x, float(params[0]), float(params[1]),
                float(params[2]), float(params[3]),
            )
            return np.asarray(predicted, dtype=float) - y
    else:
        x0 = np.array([e0_init, amplitude_init, ec50_init], dtype=float)
        lower = np.array([-np.inf, -np.inf, _EC50_FLOOR])
        upper = np.array([np.inf, np.inf, np.inf])

        def residual(params: np.ndarray) -> np.ndarray:
            predicted = _predict(
                model, x, float(params[0]), float(params[1]),
                float(params[2]), hill,
            )
            return np.asarray(predicted, dtype=float) - y

    result = least_squares(
        residual, x0, bounds=(lower, upper), method="trf",
        max_nfev=_MAX_NFEV, xtol=1e-10, ftol=1e-10, gtol=1e-10,
    )
    fitted = np.asarray(result.x, dtype=float)
    residuals = np.asarray(result.fun, dtype=float)
    sse = float(np.sum(residuals * residuals))
    sst = float(np.sum((y - y.mean()) ** 2))
    r2 = None if sst <= 0 else 1.0 - sse / sst
    hill_out: float | None = None
    if model == "sigmoid_emax":
        hill_out = float(hill) if hill is not None else float(fitted[3])
    return ExposureResponseFit(
        model=model,
        n=int(x.size),
        e0=float(fitted[0]),
        emax=float(fitted[1]),
        ec50=float(fitted[2]),
        hill=hill_out,
        r2=None if r2 is None else float(r2),
        rmse=float(np.sqrt(sse / x.size)),
        converged=bool(result.success),
        nfev=int(result.nfev),
    )


def predict_exposure_response(
    fit: ExposureResponseFit,
    exposure: float | Sequence[float] | np.ndarray,
) -> float | np.ndarray:
    """Predict effects at new exposures with a fitted curve.

    Delegates to the same :mod:`pharmaml.pharma.pd` forward function the
    fit used, so the prediction and the fitted objective can never
    disagree; exposure validation (non-negative, finite) is the PD
    module's own.
    """
    if not isinstance(fit, ExposureResponseFit):
        raise DataValidationError(
            "predict_exposure_response needs an ExposureResponseFit"
        )
    prediction = _predict(
        fit.model, exposure, fit.e0, fit.emax, fit.ec50, fit.hill
    )
    if np.ndim(exposure) == 0:
        return float(prediction)
    return np.asarray(prediction, dtype=float)
