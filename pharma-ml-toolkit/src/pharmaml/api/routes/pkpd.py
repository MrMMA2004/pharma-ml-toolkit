"""``/api/v1/pkpd`` — the PK/PD workspace's API surface over the REAL
backend (part10's row four).

All calculations are the toolkit's own pharmacometrics layer:

* ``GET /api/v1/pkpd/catalog`` — the route inventory (groups, the
  backend functions each endpoint wraps).
* ``POST /api/v1/pkpd/nca`` — :func:`pharmaml.pharma.pk.nca_summary` +
  :func:`auc_trapezoid` (linear + log) + the terminal-phase fit
  (:func:`pharmaml.pkpd.nca_ext.fit_terminal_phase`), inputs validated
  by :func:`pharmaml.utils.validation.validate_concentration_series`.
* ``POST /api/v1/pkpd/steady-state`` —
  :func:`pharmaml.pkpd.nca_ext.steady_state_metrics`.
* ``POST /api/v1/pkpd/iv-bolus`` —
  :func:`pharmaml.pharma.pk.iv_bolus_concentration`.
* ``POST /api/v1/pkpd/bateman`` —
  :func:`pharmaml.pkpd.compartments.bateman` (oral one-compartment).
* ``POST /api/v1/pkpd/superposition`` —
  :func:`pharmaml.pkpd.compartments.superposition` over a causal
  bateman unit response.
* ``POST /api/v1/pkpd/pbpk`` — :class:`pharmaml.pkpd.pbpk.MinimalPBPK`
  (``build_params`` + ``solve_dataframe``; iv or oral).
* ``POST /api/v1/pkpd/pd`` —
  :func:`pharmaml.pharma.pd.effect_table` (sigmoid Emax).
* ``POST /api/v1/pkpd/ddi`` — the DDI risk-assessment lane (PK-3)
  over :mod:`pharmaml.pkpd.ddi`: the FDA-2020 basic model
  (``1/(fm/R + 1-fm)`` over the engine's own ``R = 1 + I/Ki``),
  the Cheng-Prusoff Ki derivation, the AUC-ratio classification, the
  Guest et al. window verdicts and the GMFE qualification metrics
  over observed/predicted pairs.
* ``POST /api/v1/pkpd/sensitivity`` — the sensitivity /
  standard-PK-parameter lane (PK-4) over
  :mod:`pharmaml.pkpd.sensitivity`: the OSP-Suite elasticity
  analysis (``d ln(PK) / d ln(p)``) of the closed-form models'
  own PK parameters to their own parameters, the 31-entry
  standard-PK-parameter registry riding the answer.
* ``POST /api/v1/pkpd/population`` —
  :func:`pharmaml.pkpd.population.simulate_population` as a managed
  job over a bateman model with IIV on ``ka``: the route batches the
  subjects (50 per batch, each batch a REAL seeded simulation) and
  reports honest ``job.progress`` per batch; cancelling between
  batches lands the job CANCELLED, never FAILED.  The payload returns
  population summary curves (mean / p5 / p95) plus the first few
  subject profiles.
* ``POST /api/v1/pkpd/nlme/fit`` — the NLME estimation lane (PK-5)
  over :func:`pharmaml.pharma.nlme.fit_population` (the
  FOCEI-flavored joint-likelihood estimator on the toolkit's own
  autograd tape): the NONMEM-style records arrive from the demo study
  (truth known — the recovery block rides the answer) or pasted raw
  rows; the fit is a managed job with cancellation honored BETWEEN
  Adam steps (the engine's own ``on_iteration`` hook), and the answer
  carries the fitted thetas / Omega / sigma, the per-subject
  empirical-Bayes etas, the PRED/IPRED/CWRES rows, the AIC/BIC over
  the joint objective, and the eta-shrinkage + Omega condition number
  + GOF block (the :mod:`pharmaml.pharma.poppk` helpers) reported
  WITH the fit.
* ``POST /api/v1/pkpd/nlme/diagnostics`` — the poppk diagnostics over
  user-supplied parameter tables (the staged plan's step 1): the
  eta-shrinkage / epsilon-shrinkage / condition-number / GOF / VPC
  blocks, each optional-but-paired (the honest 422s name the pair).
"""

from __future__ import annotations

from typing import Any, Literal

import numpy as np
import pandas as pd
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from pharmaml.exceptions import DataValidationError
from pharmaml.pharma.odesim import (
    EventSchedule,
    ODEModel,
    solve_ode,
)
from pharmaml.pharma.pd import effect_table
from pharmaml.pharma.pk import auc_trapezoid, iv_bolus_concentration, nca_summary
from pharmaml.pharma.poppk import eta_shrinkage as poppk_eta_shrinkage
from pharmaml.pkpd.compartments import bateman, superposition
from pharmaml.pkpd.ddi import (
    P_GP_DDI_RECORDS,
    chen_prusoff,
    competitive_inhibition_factor,
    ddi_classification,
    ddi_network_summary,
    guest_et_al_limits,
    qualification_metrics,
    within_guest,
    within_twofold,
)
from pharmaml.pkpd.nca_ext import fit_terminal_phase, steady_state_metrics
from pharmaml.pkpd.pbpk import MinimalPBPK
from pharmaml.pkpd.population import simulate_population
from pharmaml.pkpd.sensitivity import (
    PK_PARAMETER_REGISTRY,
    pk_parameter_frame,
    sensitivity_analysis,
)
from pharmaml.utils.validation import validate_concentration_series

from ..events import EventType
from ..jobs import CancelledJob
from ..stores import json_safe

router = APIRouter(prefix="/pkpd", tags=["pkpd"])

_MAX_POINTS = 10000
_POP_BATCH = 50
_MAX_EVENTS = 1000


class TimesConcRequest(BaseModel):
    times: list[float] = Field(min_length=2, max_length=_MAX_POINTS)
    conc: list[float] = Field(min_length=2, max_length=_MAX_POINTS)

    def _validated(self) -> tuple[np.ndarray, np.ndarray]:
        return validate_concentration_series(self.times, self.conc)


class NcaRequest(TimesConcRequest):
    # part16 §8 (Phase 5, surfaced by the demo lane): the NCA lane's
    # scientific core (nca_summary / fit_terminal_phase / the log
    # trapezoid in nca_ext.py) deliberately accepts intentional zeros
    # — a pre-dose t=0 row is standard PK practice, and the shipped
    # examples/data/pk_profile.csv starts with one.  The blanket
    # positive-only validation belongs to the lanes where a zero
    # concentration is a real input error; NCA mirrors the
    # steady-state precedent (require_positive_conc=False) instead,
    # and the route keeps its own auc_log guard (np.all(conc > 0)).
    def _validated(self) -> tuple[np.ndarray, np.ndarray]:
        return validate_concentration_series(
            self.times, self.conc, require_positive_conc=False
        )


class SteadyStateRequest(TimesConcRequest):
    tau: float = Field(gt=0.0, le=10000.0)
    dose: float | None = Field(default=None, gt=0.0)
    lambda_z: float | None = Field(default=None, gt=0.0)

    def _validated(self) -> tuple[np.ndarray, np.ndarray]:
        # steady-state profiles legitimately carry zero concentrations
        # (troughs / not-yet-absorbed segments): only negatives are a
        # client error here
        return validate_concentration_series(
            self.times, self.conc, require_positive_conc=False
        )


class IvBolusRequest(BaseModel):
    c0: float = Field(ge=0.0)
    ke: float = Field(gt=0.0, le=10.0)
    times: list[float] = Field(min_length=1, max_length=_MAX_POINTS)


class BatemanRequest(BaseModel):
    dose_per_volume: float = Field(ge=0.0)
    ka: float = Field(gt=0.0, le=100.0)
    ke: float = Field(gt=0.0, le=100.0)
    times: list[float] = Field(min_length=1, max_length=_MAX_POINTS)


class SuperpositionRequest(BatemanRequest):
    tau: float = Field(gt=0.0, le=10000.0)
    n_doses: int = Field(default=8, ge=1, le=1000)


class PbpkRequest(BaseModel):
    times: list[float] = Field(min_length=1, max_length=_MAX_POINTS)
    dose_mg: float = Field(gt=0.0, le=100000.0)
    route: Literal["iv", "oral"] = "iv"
    ka: float = Field(default=1.0, gt=0.0, le=100.0)
    f: float = Field(default=0.85, gt=0.0, le=1.0)
    bw: float = Field(default=70.0, gt=0.0, le=500.0)
    clint: float = Field(default=50.0, gt=0.0, le=100000.0)
    fu: float = Field(default=0.10, gt=0.0, le=1.0)
    bp: float = Field(default=1.20, gt=0.0, le=100.0)
    kp_lung: float = Field(default=2.0, gt=0.0, le=100.0)
    kp_liver: float = Field(default=5.0, gt=0.0, le=100.0)
    kp_kidney: float = Field(default=3.0, gt=0.0, le=100.0)
    kp_rest: float = Field(default=1.5, gt=0.0, le=100.0)


class PdRequest(BaseModel):
    concentrations: list[float] = Field(
        default_factory=lambda: [0.1, 1.0, 10.0, 100.0],
        min_length=1, max_length=2000,
    )
    e0: float = Field(default=0.0)
    emax: float
    ec50: float = Field(gt=0.0)
    hill: float = Field(default=1.0, gt=0.0, le=20.0)


class PopulationRequest(BaseModel):
    theta: list[float] = Field(min_length=3, max_length=3)
    omega_diag: list[float] = Field(min_length=1, max_length=1)
    times: list[float] = Field(min_length=2, max_length=2000)
    n_subjects: int = Field(default=100, ge=10, le=20000)
    seed: int = Field(default=0, ge=0, le=2**31 - 1)
    sigma_add: float = Field(default=0.0, ge=0.0, le=1000.0)
    sigma_prop: float = Field(default=0.0, ge=0.0, le=10.0)
    n_profiles: int = Field(default=3, ge=0, le=10)
    mode: Literal["job", "sync"] = "job"


@router.get("/catalog")
def pkpd_catalog(request: Request) -> dict:
    return {
        "groups": [
            {"group": "nca", "routes": ["/nca", "/steady-state"],
             "backend": "pharmaml.pharma.pk + pharmaml.pkpd.nca_ext"},
            {"group": "models", "routes": ["/iv-bolus", "/bateman",
                                           "/superposition", "/pbpk",
                                           "/ode"],
             "backend": "pharmaml.pharma.pk + pharmaml.pkpd.compartments + pbpk "
                        "+ pharmaml.pharma.odesim (the PK-2 event-table lane)"},
            {"group": "ddi", "routes": ["/ddi"],
             "backend": "pharmaml.pkpd.ddi (Guest limits, FDA 2020 "
                        "classification, GMFE, the P-gp network)"},
            {"group": "sensitivity", "routes": ["/sensitivity"],
             "backend": "pharmaml.pkpd.sensitivity (the OSP-Suite "
                        "elasticity + the 31-entry PK registry)"},
            {"group": "pd", "routes": ["/pd"],
             "backend": "pharmaml.pharma.pd"},
            {"group": "population", "routes": ["/population"],
             "backend": "pharmaml.pkpd.population.simulate_population"},
        ]
    }


@router.post("/nca")
def nca(req: NcaRequest, request: Request) -> dict:
    times, conc = req._validated()
    summary = nca_summary(times, conc)
    auc_linear = auc_trapezoid(times, conc, method="linear")
    auc_log: float | None = None
    if bool(np.all(conc > 0.0)):
        auc_log = float(auc_trapezoid(times, conc, method="log"))
    terminal = fit_terminal_phase(times, conc)
    return {
        "summary": summary.as_dict(),
        "auc_trapezoid_linear": float(auc_linear),
        "auc_trapezoid_log": auc_log,
        "terminal": {
            "start_index": int(terminal.start_index),
            "end_index": int(terminal.end_index),
            "n_points": int(terminal.n_points),
            "lambda_z": float(terminal.lambda_z),
            "r2": float(terminal.r2),
            "r2_adj": float(terminal.r2_adj),
            "half_life": float(terminal.half_life),
            "clast_pred": float(terminal.clast_pred),
            "span_half_lives": float(terminal.span_half_lives),
            "span_low": bool(terminal.span_low),
            "method": terminal.method,
        },
        "n_points": len(times),
    }


@router.post("/steady-state")
def steady_state(req: SteadyStateRequest, request: Request) -> dict:
    times, conc = req._validated()
    try:
        metrics = steady_state_metrics(
            times, conc, req.tau, dose=req.dose, lambda_z=req.lambda_z
        )
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {"tau": req.tau, "metrics": metrics.as_dict(), "n_points": len(times)}


@router.post("/iv-bolus")
def iv_bolus(req: IvBolusRequest, request: Request) -> dict:
    times = np.asarray(req.times, dtype=float)
    values = iv_bolus_concentration(req.c0, req.ke, times)
    # part25 Phase 7 — the chart's OWN X rides the answer: the
    # concentration-time contract draws time (h) on X against
    # concentration (mg/L, the c0 = dose/V convention) on Y, and the
    # times the backend actually evaluated are the only honest grid
    # (the UI's request-side grid may have drifted while the call was
    # in flight; an array index is never a time).
    return {
        "c0": req.c0,
        "ke": req.ke,
        "n_points": len(times),
        "times": json_safe([float(t) for t in np.atleast_1d(times)]),
        "concentration": json_safe([float(v) for v in np.atleast_1d(values)]),
    }


@router.post("/bateman")
def bateman_route(req: BatemanRequest, request: Request) -> dict:
    times = np.asarray(req.times, dtype=float)
    values = bateman(req.dose_per_volume, req.ka, req.ke, times)
    # part25 Phase 7 — the chart's OWN X rides the answer (the same
    # time (h) -> concentration (mg/L) contract as the IV lane)
    return {
        "dose_per_volume": req.dose_per_volume,
        "ka": req.ka,
        "ke": req.ke,
        "n_points": len(times),
        "times": json_safe([float(t) for t in np.atleast_1d(times)]),
        "concentration": json_safe([float(v) for v in np.atleast_1d(values)]),
    }


@router.post("/superposition")
def superposition_route(req: SuperpositionRequest, request: Request) -> dict:
    times = np.asarray(req.times, dtype=float)

    def unit_response(t: np.ndarray) -> np.ndarray:
        # causal: bateman(0) == 0 exactly, so clipping negative
        # time-since-dose to zero is the honest causal continuation
        clamped = np.clip(np.asarray(t, dtype=float), 0.0, None)
        return np.asarray(
            bateman(req.dose_per_volume, req.ka, req.ke, clamped)
        )

    values = superposition(times, unit_response, req.tau, req.n_doses)
    # part25 Phase 7 — the chart's OWN X rides the answer (time (h)
    # on X, the superposed concentration (mg/L) on Y)
    return {
        "tau": req.tau,
        "n_doses": req.n_doses,
        "n_points": len(times),
        "times": json_safe([float(t) for t in np.atleast_1d(times)]),
        "concentration": json_safe([float(v) for v in np.asarray(values)]),
    }


@router.post("/pbpk")
def pbpk(req: PbpkRequest, request: Request) -> dict:
    times = np.asarray(req.times, dtype=float)
    params = MinimalPBPK.build_params(
        bw=req.bw, clint=req.clint, fu=req.fu, bp=req.bp,
        kp_lung=req.kp_lung, kp_liver=req.kp_liver,
        kp_kidney=req.kp_kidney, kp_rest=req.kp_rest,
    )
    model = MinimalPBPK(params)
    frame = model.solve_dataframe(
        times, req.dose_mg, route=req.route, ka=req.ka, f=req.f
    )
    rows = frame.to_dict(orient="records")
    return {
        "route": req.route,
        "dose_mg": req.dose_mg,
        "compartments": MinimalPBPK.COMPARTMENTS,
        "n_points": len(rows),
        "rows": json_safe(rows),
    }


# ---------------------------------------------------------------------------
# PK-2 — the generic compartmental ODE simulation lane (event tables)
# ---------------------------------------------------------------------------

class OdeEvent(BaseModel):
    """One dosing record — the engine's own ``Event`` vocabulary.

    ``rate > 0`` makes the record an infusion running for
    ``amt / rate`` hours (the mrgsolve duration rule); ``rate == 0``
    is a bolus.  ``ii`` + ``addl`` schedule identical extra doses
    every ``ii`` hours after this one (the b.i.d./q.d. regimen
    grammar); ``evid`` 3 is the RxODE reset record.  A zero-``amt``
    event is a missed dose — the engine adds nothing, the profile
    shows the honest decay.
    """

    time: float = Field(default=0.0, ge=0.0, le=100000.0)
    amt: float = Field(default=0.0, ge=0.0, le=1e9)
    rate: float = Field(default=0.0, ge=0.0, le=1e6)
    cmt: str | int | None = Field(
        default=None, max_length=32
    )
    ii: float = Field(default=0.0, ge=0.0, le=10000.0)
    addl: int = Field(default=0, ge=0, le=1000)
    evid: Literal[1, 3] = 1


class OdeRequest(BaseModel):
    """PK-2 — a compartment structure + an event list + a time grid.

    The model is the engine's own RxODE-style source (``d/dt(...)``
    lines, ``cmt(...)`` declarations, parameter assignments — the
    ``ODEModel`` grammar); ``params`` overrides the source's own
    values (the ETA lane).  The answer carries the per-state profile
    arrays over the requested grid, the model's own outputs when
    declared, and — when ``nca_column`` names one of them — the NCA
    summary over that series (``nca_summary`` applied to the simulated
    profile, the roadmap's NCA-on-top).
    """

    model: str = Field(min_length=1, max_length=20000)
    params: dict[str, float] | None = Field(
        default=None, max_length=64
    )
    events: list[OdeEvent] = Field(min_length=1, max_length=_MAX_EVENTS)
    times: list[float] = Field(min_length=1, max_length=_MAX_POINTS)
    nca_column: str | None = Field(default=None, max_length=32)
    method: Literal["rk4", "euler"] = "rk4"
    h: float = Field(default=0.02, gt=0.0, le=1.0)


@router.post("/ode")
def ode(req: OdeRequest, request: Request) -> dict:
    """Simulate a custom compartmental model under a dosing event table.

    PK-2 (the roadmap's row 28): the closed-form one-compartment
    family this router has always served (iv-bolus, bateman,
    superposition) cannot express multi-compartment models with
    arbitrary dosing events — oral + infusion + missed doses,
    lagged absorption, resets.  ``pharmaml.pharma.odesim`` implements
    the whole semantics (``ODEModel`` + ``solve_ode`` + the
    ``EventSchedule`` grammar); this route is the lane the engines
    were always missing.
    """
    try:
        model = ODEModel(req.model, name="api-ode")
    except (ArithmeticError, ValueError, DataValidationError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    default_cmt = model.states[0] if model.states else 1
    # the engine's own factory rides each row: it expands ii/addl
    # regimens into explicit doses (the et() grammar's own semantics)
    try:
        schedule = EventSchedule()
        for row in req.events:
            schedule = schedule + EventSchedule.dose(
                amt=row.amt,
                time=row.time,
                cmt=default_cmt if row.cmt is None else row.cmt,
                rate=row.rate,
                ii=row.ii,
                addl=row.addl,
                evid=row.evid,
            )
    except (ArithmeticError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    try:
        result = solve_ode(
            model,
            schedule,
            times=list(req.times),
            params=dict(req.params or {}),
            method=req.method,
            h=req.h,
        )
    except (ArithmeticError, ValueError, DataValidationError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    payload: dict[str, Any] = {
        "states": list(result.state_names),
        "n_points": int(result.times.size),
        "times": json_safe([float(t) for t in result.times]),
        "profiles": {
            name: json_safe([float(v) for v in result.states[:, j]])
            for j, name in enumerate(result.state_names)
        },
    }
    if result.output_names:
        payload["outputs"] = {
            name: json_safe([float(v) for v in result.outputs[:, j]])
            for j, name in enumerate(result.output_names)
        }
    # the NCA-on-top: the roadmap's own clause — nca_summary applied
    # to the simulated series (a state or a declared output; an
    # output is where a concentration usually lives, C2 = centr / V2)
    if req.nca_column is not None:
        series = None
        for j, name in enumerate(result.state_names):
            if name == req.nca_column:
                series = result.states[:, j]
                break
        if series is None:
            for j, name in enumerate(result.output_names):
                if name == req.nca_column:
                    series = result.outputs[:, j]
                    break
        if series is None:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"nca_column {req.nca_column!r} is neither a declared "
                    f"state ({', '.join(result.state_names)}) nor a "
                    f"declared output ({', '.join(result.output_names)})"
                ),
            )
        try:
            summary = nca_summary(result.times, series)
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        payload["nca"] = {
            "column": req.nca_column,
            "summary": summary.as_dict(),
        }
    return payload


# ---------------------------------------------------------------------------
# PK-3 — the DDI risk-assessment lane
# ---------------------------------------------------------------------------

class DdiRequest(BaseModel):
    """PK-3 — the DDI risk call a pharmacist makes first.

    Two lanes over :mod:`pharmaml.pkpd.ddi`, the engine this router
    never served: the *inhibition* lane takes the perpetrator/
    substrate parameters (``Ki`` directly, or the Cheng-Prusoff triple
    ``ic50``/``substrate_conc``/``km`` the engine derives Ki from) plus
    the inhibitor concentration ``[I]`` and the fraction metabolized
    ``fm``, and answers the FDA-2020 basic-model AUC ratio
    ``1 / (fm/R + 1 - fm)`` over the engine's own ``R = 1 + I/Ki``;
    the *qualification* lane takes an observed/predicted AUC-ratio
    pair set and answers the GMFE scorecard.  ``observed_ratio``
    (inhibition lane) anchors the Guest et al. window verdict.
    """

    mode: Literal["inhibition", "qualification"] = "inhibition"
    # the inhibition lane — the perpetrator/substrate parameters:
    ki: float | None = Field(default=None, gt=0.0, le=1e9)
    ic50: float | None = Field(default=None, gt=0.0, le=1e9)
    substrate_conc: float | None = Field(default=None, gt=0.0, le=1e9)
    km: float | None = Field(default=None, gt=0.0, le=1e9)
    inhibitor_conc: float | None = Field(default=None, gt=0.0, le=1e9)
    fm: float | None = Field(default=None, gt=0.0, le=1.0)
    observed_ratio: float | None = Field(default=None, gt=0.0)
    # the qualification lane — the observed/predicted ratio pairs:
    observed: list[float] | None = Field(
        default=None, min_length=1, max_length=1000
    )
    predicted: list[float] | None = Field(
        default=None, min_length=1, max_length=1000
    )
    include_network: bool = False


def _network_block() -> dict[str, Any]:
    """The real 34-record digoxin P-gp network, grouped by the engine."""
    rows = []
    for (perpetrator, route), entry in sorted(
        ddi_network_summary().items()
    ):
        row: dict[str, Any] = {
            "perpetrator": perpetrator,
            "route": route,
            "n": int(entry["n"]),
        }
        for key in ("median_auc_ratio", "min_auc_ratio", "max_auc_ratio",
                    "median_cmax_ratio"):
            if key in entry:
                row[key] = float(entry[key])
        rows.append(row)
    return {
        "victim": "Digoxin",
        "n_records": len(P_GP_DDI_RECORDS),
        "groups": rows,
    }


@router.post("/ddi")
def ddi(req: DdiRequest, request: Request) -> dict:
    """The DDI risk assessment — Guest limits, FDA classification, GMFE.

    PK-3 (the roadmap's row 29): the engine implements the whole DDI
    stack (the basic model, the Cheng-Prusoff Ki derivation, the FDA
    2020 categories, the Guest et al. acceptance cone, the GMFE
    qualification scorecard, the real P-gp digoxin network) and no
    route served any of it.  This is the missing lane; every number
    below is the engine's own verdict.
    """
    if req.include_network:
        network = _network_block()
    else:
        network = None
    if req.mode == "qualification":
        if req.observed is None or req.predicted is None:
            raise HTTPException(
                status_code=422,
                detail=(
                    "qualification mode needs both the observed and the "
                    "predicted AUC-ratio arrays (each value strictly "
                    "positive)"
                ),
            )
        try:
            metrics = qualification_metrics(req.observed, req.predicted)
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        return {
            "mode": "qualification",
            "n_pairs": int(metrics["n"]),
            "metrics": {
                "n": int(metrics["n"]),
                "gmfe": float(metrics["gmfe"]),
                "fraction_within_twofold": float(
                    metrics["fraction_within_twofold"]
                ),
                "fraction_within_guest": float(
                    metrics["fraction_within_guest"]
                ),
            },
            "network": network,
        }
    # the inhibition lane — client errors up front (the DL-1 rule)
    if req.inhibitor_conc is None:
        raise HTTPException(
            status_code=422,
            detail="inhibition mode needs inhibitor_conc ([I]) > 0",
        )
    if req.ki is not None and req.ic50 is not None:
        raise HTTPException(
            status_code=422,
            detail=(
                "give either ki directly or the Cheng-Prusoff triple "
                "(ic50 + substrate_conc + km), not both"
            ),
        )
    ki_source = "direct"
    ki = req.ki
    if ki is None:
        if req.ic50 is None:
            raise HTTPException(
                status_code=422,
                detail=(
                    "inhibition mode needs ki (or the Cheng-Prusoff "
                    "ic50 + substrate_conc + km triple) for the perpetrator"
                ),
            )
        if req.substrate_conc is None:
            raise HTTPException(
                status_code=422,
                detail=(
                    "the Cheng-Prusoff derivation needs substrate_conc "
                    "alongside ic50"
                ),
            )
        if req.km is None:
            raise HTTPException(
                status_code=422,
                detail=(
                    "the Cheng-Prusoff derivation needs km alongside ic50"
                ),
            )
        try:
            ki = chen_prusoff(
                ic50=req.ic50,
                substrate_conc=req.substrate_conc,
                km=req.km,
            )
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        ki_source = "chen_prusoff"
    fm = 1.0 if req.fm is None else req.fm
    inhibitor_conc = float(req.inhibitor_conc)
    try:
        r_inhibition = 1.0 + inhibitor_conc / ki
        clint_multiplier = competitive_inhibition_factor(
            inhibitor_conc, ki
        )
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    # the FDA 2020 basic model: AUCg/AUC = 1 / (fm/R + (1 - fm))
    auc_ratio = 1.0 / (fm / r_inhibition + (1.0 - fm))
    try:
        classification = ddi_classification(auc_ratio)
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    observed_block: dict[str, Any] | None = None
    if req.observed_ratio is not None:
        low, high = guest_et_al_limits(req.observed_ratio)
        try:
            pair_metrics = qualification_metrics(
                [req.observed_ratio], [auc_ratio]
            )
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        observed_block = {
            "ratio": float(req.observed_ratio),
            "guest_limits": {"lower": float(low), "upper": float(high)},
            "within_guest": within_guest(auc_ratio, req.observed_ratio),
            "within_twofold": within_twofold(auc_ratio, req.observed_ratio),
            "classification": ddi_classification(req.observed_ratio),
            "qualification": {
                "n": int(pair_metrics["n"]),
                "gmfe": float(pair_metrics["gmfe"]),
                "fraction_within_twofold": float(
                    pair_metrics["fraction_within_twofold"]
                ),
                "fraction_within_guest": float(
                    pair_metrics["fraction_within_guest"]
                ),
            },
        }
    return {
        "mode": "inhibition",
        "ki": float(ki),
        "ki_source": ki_source,
        "inhibitor_conc": inhibitor_conc,
        "fm": float(fm),
        "r_inhibition": float(r_inhibition),
        "clint_multiplier": float(clint_multiplier),
        "auc_ratio": float(auc_ratio),
        "classification": classification,
        "observed": observed_block,
        "network": network,
    }


# ---------------------------------------------------------------------------
# PK-4 — the sensitivity / standard-PK-parameter lane
# ---------------------------------------------------------------------------

#: the closed-form one-compartment family's own parameter vocabulary
_IV_PARAMS: tuple[str, ...] = ("CL", "V")
_BATEMAN_PARAMS: tuple[str, ...] = ("CL", "V", "ka", "F")
_BATEMAN_REQUIRED: tuple[str, ...] = ("CL", "V", "ka")

#: the standard PK parameters each model's metric lane supports (every
#: name is a registry entry; the registry's own frame rides the answer)
_IV_METRICS: tuple[str, ...] = (
    "AUC_inf", "C_max", "Thalf", "MRT", "Vss", "Vd",
)
_BATEMAN_METRICS: tuple[str, ...] = (
    "AUC_inf", "C_max", "t_max", "Thalf",
)
_LN2 = float(np.log(2.0))


class SensitivityRequest(BaseModel):
    """PK-4 — the OSP-Suite sensitivity workflow over a real model.

    ``model`` picks the closed-form structure (the router's own
    iv-bolus / bateman family); ``params`` carries the model's own
    reference values (the vocabulary above); ``pk_parameter`` names the
    standard PK parameter whose sensitivity is measured — one of the
    engine's own 31-entry registry.  The engine varies every parameter
    symmetrically at ``ref * (1 +/- variation_range * k/steps)`` and
    reports the elasticity ``d ln(PK) / d ln(p)`` in the ``sa.csv``
    schema, plus the cumulative-0.9 ranking the OSP
    ``allPKParameterSensitivitiesFor`` filter produces.
    """

    model: Literal["iv-bolus", "bateman"]
    params: dict[str, float] = Field(min_length=1, max_length=8)
    pk_parameter: str = Field(min_length=1, max_length=64)
    dose: float = Field(default=100.0, gt=0.0, le=1e9)
    variation_range: float = Field(default=0.1, gt=0.0, lt=1.0)
    number_of_steps: int = Field(default=2, ge=1, le=8)


def _iv_metric(pk_parameter: str, dose: float, cl: float, v: float) -> float:
    """The one-compartment IV closed forms (the model's own algebra)."""
    if pk_parameter == "AUC_inf":
        return dose / cl
    if pk_parameter == "C_max":
        return dose / v
    if pk_parameter == "Thalf":
        return _LN2 * v / cl
    if pk_parameter == "MRT":
        return v / cl
    if pk_parameter in ("Vss", "Vd"):
        return v
    raise AssertionError(pk_parameter)  # pragma: no cover - guarded above


def _bateman_metric(
    pk_parameter: str, dose: float, cl: float, v: float, ka: float, f: float
) -> float:
    """The oral one-compartment metrics over the REAL bateman engine.

    ``AUC_inf = F*D/CL`` and ``Thalf = ln2*V/CL`` are the model's own
    algebra; ``C_max`` / ``t_max`` are the curve's own analytic peak
    (``ln(ka/ke)/(ka-ke)``) evaluated through the engine's own
    :func:`bateman` curve.
    """
    ke = cl / v
    if pk_parameter == "AUC_inf":
        return f * dose / cl
    if pk_parameter == "Thalf":
        return _LN2 / ke
    if pk_parameter in ("C_max", "t_max"):
        if abs(ka - ke) < 1e-12:
            # the ka == ke degenerate peak: the curve's own symmetry point
            t_peak = 1.0 / ka
        else:
            t_peak = float(np.log(ka / ke) / (ka - ke))
        if pk_parameter == "t_max":
            return t_peak
        return float(bateman(f * dose / v, ka, ke, t_peak))
    raise AssertionError(pk_parameter)  # pragma: no cover - guarded above


@router.post("/sensitivity")
def sensitivity(req: SensitivityRequest, request: Request) -> dict:
    """The parameter/covariate sensitivity ranking (the OSP workflow).

    PK-4 (the roadmap's row 30): the engine implements the OSP-Suite
    sensitivity workflow (the elasticity convention, the ``sa.csv``
    schema, the cumulative threshold filter, the 31-entry standard-PK
    registry) and no route served it.  This lane measures how the
    closed-form models' own PK parameters move when their own
    parameters vary — which covariate drives exposure is the question
    every pop-PK discussion resolves.
    """
    if req.model == "iv-bolus":
        allowed = _IV_PARAMS
        supported = _IV_METRICS
        missing = [name for name in _IV_PARAMS if name not in req.params]
        if missing:
            raise HTTPException(
                status_code=422,
                detail=(
                    "the iv-bolus model needs "
                    + " and ".join(missing)
                    + " in params (its own vocabulary: "
                    + ", ".join(allowed)
                    + ")"
                ),
            )
    else:
        allowed = _BATEMAN_PARAMS
        required = _BATEMAN_REQUIRED
        supported = _BATEMAN_METRICS
        missing = [name for name in required if name not in req.params]
        if missing:
            raise HTTPException(
                status_code=422,
                detail=(
                    "the bateman model needs "
                    + " and ".join(missing)
                    + " in params (its own vocabulary: "
                    + ", ".join(allowed)
                    + ")"
                ),
            )
    unknown = [name for name in req.params if name not in allowed]
    if unknown:
        raise HTTPException(
            status_code=422,
            detail=(
                f"unknown parameter(s) {', '.join(unknown)} for model "
                f"{req.model!r} — its own vocabulary: "
                + ", ".join(allowed)
            ),
        )
    if req.pk_parameter not in PK_PARAMETER_REGISTRY:
        raise HTTPException(
            status_code=422,
            detail=(
                f"unknown pk_parameter {req.pk_parameter!r} — the "
                "registry's own vocabulary: "
                + ", ".join(PK_PARAMETER_REGISTRY)
            ),
        )
    if req.pk_parameter not in supported:
        raise HTTPException(
            status_code=422,
            detail=(
                f"model {req.model!r} does not serve pk_parameter "
                f"{req.pk_parameter!r} — it serves: "
                + ", ".join(supported)
            ),
        )
    params = dict(req.params)
    if req.model == "iv-bolus":

        def simulation(p: dict[str, float]) -> float:
            return _iv_metric(
                req.pk_parameter, req.dose, p["CL"], p["V"]
            )

    else:
        params.setdefault("F", 1.0)

        def simulation(p: dict[str, float]) -> float:
            return _bateman_metric(
                req.pk_parameter,
                req.dose,
                p["CL"],
                p["V"],
                p["ka"],
                p.get("F", 1.0),
            )

    try:
        result = sensitivity_analysis(
            simulation,
            params,
            req.pk_parameter,
            number_of_steps=req.number_of_steps,
            variation_range=req.variation_range,
        )
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    rows = json_safe(result.frame.to_dict(orient="records"))
    thresholded = json_safe(
        result.thresholded().to_dict(orient="records")
    )
    registry = json_safe(
        pk_parameter_frame().reset_index().to_dict(orient="records")
    )
    return {
        "model": req.model,
        "pk_parameter": req.pk_parameter,
        "dose": req.dose,
        "params": dict(req.params),
        "number_of_steps": req.number_of_steps,
        "variation_range": req.variation_range,
        "output_path": result.output_path,
        "rows": rows,
        "thresholded_rows": thresholded,
        "registry": registry,
    }


@router.post("/pd")
def pd_route(req: PdRequest, request: Request) -> dict:
    table = effect_table(
        req.concentrations, req.e0, req.emax, req.ec50, hill=req.hill
    )
    return {
        "e0": req.e0, "emax": req.emax, "ec50": req.ec50, "hill": req.hill,
        "n_points": len(req.concentrations),
        **{k: json_safe(v) for k, v in table.items()},
    }


def _population_predict(theta: list[float]):
    """predict_fn(theta, eta, times): bateman with IIV on ka."""
    def predict(theta_: Any, eta: Any, times: Any) -> np.ndarray:
        ka = float(theta_[1]) * float(np.exp(np.asarray(eta)[0]))
        return np.asarray(
            bateman(float(theta_[0]), ka, float(theta_[2]), times)
        )
    return predict


def _population_body(
    theta: list[float],
    omega_diag: list[float],
    times: list[float],
    n_subjects: int,
    seed: int,
    sigma_add: float,
    sigma_prop: float,
    n_profiles: int,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Job/sync body: REAL simulate_population, batched for telemetry."""
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the population stage.")
    predict_fn = _population_predict(theta)
    grid = np.asarray(times, dtype=float)
    profiles: list[np.ndarray] = []
    done = 0
    while done < n_subjects:
        if cancel_event is not None and cancel_event.is_set():
            raise CancelledJob(
                f"population simulation cancelled after {done}/{n_subjects} subjects"
            )
        batch = min(_POP_BATCH, n_subjects - done)
        profiles.extend(
            simulate_population(
                predict_fn, theta, omega_diag, grid, batch,
                seed=seed + done, sigma_add=sigma_add, sigma_prop=sigma_prop,
            )
        )
        done += batch
        if manager is not None and job_id is not None:
            manager.report_progress(
                job_id,
                min(99, int(100.0 * done / n_subjects)),
                f"simulated {done}/{n_subjects} subjects",
            )
    matrix = np.vstack([np.asarray(p).reshape(1, -1) for p in profiles])
    mean = matrix.mean(axis=0)
    p5 = np.percentile(matrix, 5, axis=0)
    p95 = np.percentile(matrix, 95, axis=0)
    # part25 Phase 7 — the chart's OWN X rides the body: the job lane
    # completes long after the UI's request-side grid may have been
    # edited, so the REST relay carries the exact evaluation grid the
    # three summary series (mean/p5/p95, concentration in mg/L) were
    # computed on; the array index is never a time.
    return {
        "n_subjects": n_subjects,
        "n_times": len(grid),
        "seed": seed,
        "times": json_safe([float(t) for t in grid]),
        "summary": {
            "mean": json_safe([float(v) for v in mean]),
            "p5": json_safe([float(v) for v in p5]),
            "p95": json_safe([float(v) for v in p95]),
        },
        "subject_profiles": [
            json_safe([float(v) for v in profiles[i]])
            for i in range(min(n_profiles, len(profiles)))
        ],
    }


@router.post("/population")
def population(req: PopulationRequest, request: Request) -> dict:
    if float(req.omega_diag[0]) < 0.0:
        raise HTTPException(status_code=422, detail="omega_diag must be >= 0")
    if req.mode == "sync":
        return {
            "mode": "sync",
            **_population_body(
                req.theta, req.omega_diag, req.times, req.n_subjects,
                req.seed, req.sigma_add, req.sigma_prop, req.n_profiles,
            ),
        }
    manager = request.app.state.job_manager
    record = manager.submit(
        "pkpd.population",
        "pkpd",
        _population_body,
        configuration={
            "theta": req.theta,
            "omega_diag": req.omega_diag,
            "n_subjects": req.n_subjects,
            "n_times": len(req.times),
            "seed": req.seed,
            "sigma_add": req.sigma_add,
            "sigma_prop": req.sigma_prop,
        },
        theta=req.theta,
        omega_diag=req.omega_diag,
        times=req.times,
        n_subjects=req.n_subjects,
        seed=req.seed,
        sigma_add=req.sigma_add,
        sigma_prop=req.sigma_prop,
        n_profiles=req.n_profiles,
        manager=manager,
    )
    return {"mode": "job", "job": record.public()}


# -- PK-5 (the roadmap's row 40): the NLME estimation lane --------------
#
# The staged plan the row names: (1) the poppk diagnostics over
# user-supplied parameter tables (the /nlme/diagnostics lane below),
# (2) the bounded joint-likelihood estimator over the REAL engine
# (pharma/nlme.py's fit_population -- every per-subject eta a free
# parameter on the autograd tape, conditional estimation with the
# interaction half honored) as a managed job with cancellation
# between Adam steps, (3) the UI estimation card.  The pre-registered
# acceptance is pinned by test: parameter recovery within tolerance
# on the demo ground-truth population, eta-shrinkage and the Omega
# condition number reported with every fit.


class NlmeRawRow(BaseModel):
    """One raw observation row (the source project's own layout)."""

    ID: int = Field(ge=1, le=100000)
    TIME_H: float = Field(ge=0.0, le=10000.0)
    CONC_MG_L: float = Field(ge=0.0, le=100000.0)
    DOSE_MG: float = Field(gt=0.0, le=100000.0)
    WEIGHT_KG: float = Field(gt=0.0, le=500.0)


class NlmeFitRequest(BaseModel):
    source: Literal["demo", "records"] = "demo"
    # the demo lane: the seeded ground-truth population (the
    # acceptance fixture -- the recovery verdict rides the answer)
    seed: int = Field(default=42, ge=0, le=2**31 - 1)
    n_subjects: int = Field(default=8, ge=3, le=40)
    # the records lane: raw observation rows (>= 3 subjects x 2 rows,
    # the engine's own minimums enforced at the fit)
    records: list[NlmeRawRow] | None = Field(default=None, max_length=2000)
    init: dict[str, float] | None = None
    iterations: int = Field(default=300, ge=20, le=2000)
    lr: float = Field(default=0.08, gt=0.0, le=1.0)
    mode: Literal["job", "sync"] = "job"


def _nlme_records_frame(req: NlmeFitRequest):
    """The NONMEM records frame: the demo ground truth or the pasted rows."""

    from pharmaml.pharma.nlme import build_nonmem_records, demo_population

    if req.source == "demo":
        study = demo_population(seed=req.seed, n_subjects=req.n_subjects)
        return study.records, study.truth
    if not req.records or len(req.records) < 6:
        raise HTTPException(
            status_code=422,
            detail=(
                "the records lane needs the raw observation rows (>= 6: "
                "at least 3 subjects x 2 observations -- the engine's own "
                "subject/observation minimums)"
            ),
        )
    raw = pd.DataFrame([row.model_dump() for row in req.records])
    try:
        records = build_nonmem_records(raw)
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return records, None


def _nlme_fit_body(
    records,
    truth,
    init,
    iterations,
    lr,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Job/sync body: the REAL fit_population + the diagnostics block."""
    from pharmaml.pharma.nlme import fit_population
    from pharmaml.pharma.poppk import condition_number, gof_summary

    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the estimation stage.")

    def on_iteration(iteration: int, total: int) -> bool:
        if manager is not None and job_id is not None and iteration % 25 == 0:
            manager.report_progress(
                job_id,
                min(95, int(100.0 * iteration / max(1, total))),
                f"optimizing {iteration}/{total}",
                event=EventType.ITERATION_UPDATE,
            )
        return not (cancel_event is not None and cancel_event.is_set())

    if manager is not None and job_id is not None:
        manager.report_progress(job_id, 5, "fitting the joint likelihood")
    from pharmaml.exceptions import JobCancelled as BackendJobCancelled

    try:
        fit = fit_population(
            records, init=init, iterations=iterations, lr=lr,
            on_iteration=on_iteration,
        )
    except BackendJobCancelled as exc:
        # the engine's own between-steps signal -> the JobManager's
        # cancellation state machine (the RL lane's own translation)
        raise CancelledJob(str(exc)) from exc
    if manager is not None and job_id is not None:
        manager.report_progress(job_id, 96, "the diagnostics block")
    shrinkage = fit.shrinkage()
    omega_matrix = np.diag(
        [fit.omega["ka"], fit.omega["cl"], fit.omega["v"]]
    )
    cond = float(condition_number(omega_matrix))
    predictions = fit.predict()
    observed = predictions["DV"].to_numpy(dtype=float)
    ipred = predictions["IPRED"].to_numpy(dtype=float)
    gof = gof_summary(observed, ipred)
    n_obs = len(predictions)
    n_params = 8  # tka, tcl, tv, 3 omega, 2 sigma (the etas are modes)
    # AIC/BIC over the joint objective (the standard -2LL forms; the
    # poppk.aic_bic helper is the RSS-based twin for least-squares fits)
    aic = fit.ofv + 2.0 * n_params
    bic = fit.ofv + n_params * float(np.log(max(1, n_obs)))
    recovery: dict[str, float] | None = None
    if truth:
        recovery = {
            key: abs(fit.theta[key] - float(truth[key]))
            for key in ("tka", "tcl", "tv")
        }
    if manager is not None and job_id is not None:
        manager.report_progress(job_id, 100, "the fit is registered")
    return {
        "fit": {
            "theta": json_safe(dict(fit.theta)),
            "omega": json_safe(dict(fit.omega)),
            "sigma": json_safe(dict(fit.sigma)),
            "ofv": float(fit.ofv),
            "n_iterations": int(fit.n_iterations),
            "history": json_safe([float(v) for v in fit.history]),
            "n_subjects": int(fit.etas.shape[0]),
            "n_observations": n_obs,
            "n_parameters": n_params,
            "aic": float(aic),
            "bic": float(bic),
        },
        "diagnostics": {
            "eta_shrinkage_pct": json_safe(dict(shrinkage)),
            "omega_condition_number": cond,
            "gof": json_safe(dict(gof)),
        },
        "truth": json_safe(truth) if truth else None,
        "recovery": json_safe(recovery) if recovery else None,
        "etas": json_safe(
            fit.etas.to_dict(orient="records")
        ),
        "predictions": json_safe(
            predictions.head(200).to_dict(orient="records")
        ),
    }


@router.post("/nlme/fit")
def nlme_fit(req: NlmeFitRequest, request: Request) -> dict:
    records, truth = _nlme_records_frame(req)
    if req.mode == "sync":
        return {
            "mode": "sync",
            **_nlme_fit_body(
                records, truth, req.init, req.iterations, req.lr,
            ),
        }
    manager = request.app.state.job_manager
    record = manager.submit(
        "pkpd.nlme_fit",
        "pkpd",
        _nlme_fit_body,
        configuration={
            "source": req.source,
            "n_subjects": (
                req.n_subjects if req.source == "demo" else len(req.records or [])
            ),
            "iterations": req.iterations,
            "lr": req.lr,
            "seed": req.seed,
        },
        records=records,
        truth=truth,
        init=req.init,
        iterations=req.iterations,
        lr=req.lr,
        manager=manager,
    )
    return {"mode": "job", "job": record.public()}


class PoppkDiagnosticsRequest(BaseModel):
    """PK-5 stage 1: the poppk diagnostics over user-supplied tables.

    Every block is optional but at least one must be given, and each
    block's own inputs must arrive together (etas needs omega,
    observed needs predicted) -- the honest 422s name the pair.
    """

    # one row per subject, one column per random effect
    etas: list[list[float]] | None = Field(
        default=None, min_length=2, max_length=500
    )
    # the random-effect VARIANCES (nlme.eta_shrinkage's own contract)
    omega_variances: list[float] | None = Field(
        default=None, min_length=1, max_length=10
    )
    covariance: list[list[float]] | None = Field(
        default=None, min_length=2, max_length=10
    )
    observed: list[float] | None = Field(
        default=None, min_length=2, max_length=5000
    )
    predicted: list[float] | None = Field(
        default=None, min_length=2, max_length=5000
    )
    iwres: list[float] | None = Field(
        default=None, min_length=2, max_length=5000
    )


@router.post("/nlme/diagnostics")
def nlme_diagnostics(req: PoppkDiagnosticsRequest, request: Request) -> dict:
    from pharmaml.pharma.poppk import (
        condition_number,
        epsilon_shrinkage,
        gof_summary,
    )

    computed: list[str] = []
    shrinkage: dict[str, float] | None = None
    cond: float | None = None
    gof: dict[str, float] | None = None
    eps_shrink: float | None = None
    if req.etas is not None or req.omega_variances is not None:
        if req.etas is None or req.omega_variances is None:
            raise HTTPException(
                status_code=422,
                detail="eta shrinkage needs etas AND omega_variances together",
            )
        rows = np.asarray(req.etas, dtype=float)
        if rows.ndim != 2 or rows.shape[1] != len(req.omega_variances):
            raise HTTPException(
                status_code=422,
                detail=(
                    f"etas is ({rows.shape[0]}, {rows.shape[1] if rows.ndim == 2 else 0}) "
                    f"but omega_variances has {len(req.omega_variances)} "
                    "entries -- one variance per eta column"
                ),
            )
        omegas = np.asarray(req.omega_variances, dtype=float)
        if np.any(omegas <= 0):
            raise HTTPException(
                status_code=422,
                detail="omega_variances must be positive (variances)",
            )
        # the poppk engine takes standard deviations on its omega axis;
        # the request names variances (the NLME convention) -- the
        # sqrt is the unit conversion, documented here
        shrinkage = {
            f"eta_{index + 1}": 100.0 * float(value)
            for index, value in enumerate(
                poppk_eta_shrinkage(rows, np.sqrt(omegas))
            )
        }
        computed.append("eta_shrinkage")
    if req.covariance is not None:
        matrix = np.asarray(req.covariance, dtype=float)
        if matrix.ndim != 2 or matrix.shape[0] != matrix.shape[1]:
            raise HTTPException(
                status_code=422,
                detail="covariance must be a square matrix",
            )
        cond = float(condition_number(matrix))
        computed.append("condition_number")
    if req.observed is not None or req.predicted is not None:
        if req.observed is None or req.predicted is None:
            raise HTTPException(
                status_code=422,
                detail="gof needs observed AND predicted together",
            )
        if len(req.observed) != len(req.predicted):
            raise HTTPException(
                status_code=422,
                detail=(
                    f"observed has {len(req.observed)} rows but predicted "
                    f"{len(req.predicted)} -- the gof pair must align"
                ),
            )
        gof = gof_summary(req.observed, req.predicted)
        computed.append("gof")
    if req.iwres is not None:
        eps_shrink = 100.0 * float(epsilon_shrinkage(req.iwres))
        computed.append("epsilon_shrinkage")
    if not computed:
        raise HTTPException(
            status_code=422,
            detail=(
                "give at least one diagnostics block: etas+omega_variances "
                "(eta shrinkage), covariance (condition number), "
                "observed+predicted (gof), or iwres (epsilon shrinkage)"
            ),
        )
    return {
        "computed": computed,
        "eta_shrinkage_pct": json_safe(shrinkage) if shrinkage else None,
        "condition_number": cond,
        "gof": json_safe(gof) if gof else None,
        "epsilon_shrinkage_pct": eps_shrink,
    }
