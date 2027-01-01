"""The Generative AI workspace's lane use cases (part27 Phase 4, the
generative route-family migration; R464, the R441/R460/R462/R463
facade pattern) — the LAST queued route family.

The orchestration below moved verbatim from
``pharmaml/api/routes/generative.py``: the job bodies that used to live
inside the route module are now Application-layer use cases —
``train_smiles_prior`` (the route's ``_prior_train_body``, the REAL
``SmilesRnn.train_prior`` + the ``PriorRecord`` registration),
``optimize_generation`` (``_optimize_body``, the GA evolution over
``GeneticOptimizer`` with the per-generation progress adapter),
``train_feature_gan`` (``_gan_train_body``), ``train_feature_diffusion``
(``_diffusion_train_body``), ``rl_optimize`` (``_rl_optimize_body``) and
``mcts_optimize`` (``_mcts_optimize_body``) — plus the lane machinery
the bodies own: the objective-spec vocabulary (``OBJECTIVE_CATALOG``,
``build_objective`` — one builder, one catalog, never a second scoring
authority).

**Ports** (the adapter supplies the live objects; this module performs
no ``pharmaml.api`` import — the direction api → application →
runtime → domain is enforced by
``tests/test_architecture_boundaries_r441.py``):

``prior_store``
    A duck-typed PriorStore port (``.register(record)``) supplied by
    the adapter — the molecular and feature-space train lanes end in
    a prior registration.
``bus`` / ``manager`` / ``job_id``
    The duck-typed event-bus and Job-Manager ports; the per-iteration
    telemetry (``ITERATION_UPDATE``) and the end-of-run
    ``TRAINING_METRICS`` events ride them.

The R461 unblocker, realized for the third family: the use cases NAME
the runtime record types they construct — ``PriorRecord`` and
``FeaturePriorRecord`` from :mod:`pharmaml.runtime.stores` — instead of
duck-typing the whole store surface through the old API path.

**Cancellation** raises :class:`UseCaseCancelled` at exactly the sites
the pre-migration bodies raised ``CancelledJob`` (the same stage
wording — "Cancelled before the prior build stage." / "…the GAN build
stage." / "…the denoiser build stage." / "…the RL assembly stage." /
"…the MCTS assembly stage." / "Cancelled between RL iterations
(after N)" / "Cancelled between MCTS cycles (after N)"); the API facades
translate it back into the Job Manager's ``CancelledJob`` so the
managed-job contract is unchanged.  The engines' own
:class:`~pharmaml.exceptions.JobCancelled` re-translates through the
use-case signal the same way (the GA lane's evolution stops at its own
checkpoint).

**The honest 422s** the bodies carried as ``HTTPException(422)``
translate to :class:`DataValidationError` with the identical message
(the app-level handler answers the same ``422 {"detail": ...}`` wire
shape every route served; the reachable sites are pre-flighted by the
route anyway — the in-body copies are the defensive duplicates).

The science is 100% the existing domain engines
(:mod:`pharmaml.generative.rnn`, :mod:`pharmaml.generative.genetic`,
:mod:`pharmaml.generative.gan`, :mod:`pharmaml.generative.diffusion`,
:mod:`pharmaml.generative.rl`, :mod:`pharmaml.generative.mcts`,
:mod:`pharmaml.generative.scoring`); nothing here reimplements an
algorithm.
"""

from __future__ import annotations

import uuid
from typing import Any

from pharmaml.application.descriptors import UseCaseCancelled
from pharmaml.exceptions import (
    DataValidationError,
    ModelError,
)
from pharmaml.exceptions import (
    JobCancelled as BackendJobCancelled,
)
from pharmaml.generative.diffusion import FeatureSpaceDiffusion
from pharmaml.generative.gan import FeatureSpaceGAN
from pharmaml.generative.genetic import GeneticOptimizer
from pharmaml.generative.mcts import run_mcts_optimization
from pharmaml.generative.rl import run_rl_optimization
from pharmaml.generative.rnn import SmilesRnn
from pharmaml.generative.scoring import (
    LogPBandObjective,
    MolecularWeightBandObjective,
    MultiObjective,
    NoveltyObjective,
    QedObjective,
    SAScoreObjective,
    SimilarityObjective,
    SubstructureObjective,
    TpsaBandObjective,
)
from pharmaml.runtime.events import EventType
from pharmaml.runtime.stores import (
    FeaturePriorRecord,
    PriorRecord,
    json_safe,
)

__all__ = [
    "OBJECTIVE_CATALOG",
    "build_objective",
    "mcts_optimize",
    "optimize_generation",
    "rl_optimize",
    "train_feature_diffusion",
    "train_feature_gan",
    "train_smiles_prior",
]

OBJECTIVE_CATALOG: list[dict[str, Any]] = [
    {
        "kind": "qed", "class": "QedObjective",
        "params": {},
        "description": "quantified drug-likeness (0..1, higher better)",
    },
    {
        "kind": "sas", "class": "SASScoreObjective",
        "params": {"easy": 3.0, "hard": 7.0},
        "description": "synthetic accessibility score (lower better)",
    },
    {
        "kind": "logp_band", "class": "LogPBandObjective",
        "params": {"lo": None, "hi": None},
        "description": "LogP inside [lo, hi]",
    },
    {
        "kind": "mw_band", "class": "MolecularWeightBandObjective",
        "params": {"lo": None, "hi": None},
        "description": "molecular weight inside [lo, hi] Da",
    },
    {
        "kind": "tpsa_band", "class": "TpsaBandObjective",
        "params": {"lo": None, "hi": None},
        "description": "topological polar surface area inside [lo, hi]",
    },
    {
        "kind": "similarity", "class": "SimilarityObjective",
        "params": {"seed_smiles": None, "radius": 2, "n_bits": 2048},
        "description": "Tanimoto similarity to a seed molecule",
    },
    {
        "kind": "substructure", "class": "SubstructureObjective",
        "params": {"smarts": None},
        "description": "contains the SMARTS substructure (0/1)",
    },
    {
        "kind": "novelty", "class": "NoveltyObjective",
        "params": {"corpus": None, "radius": 2, "n_bits": 2048},
        "description": "dissimilarity from a reference corpus",
    },
    {
        "kind": "multi", "class": "MultiObjective",
        "params": {
            "objectives": ["nested objective specs"],
            "weights": "optional per-objective weights",
        },
        "description": "weighted combination of nested objectives",
    },
]


def _number(spec: dict, key: str, kind: str) -> float:
    value = spec.get(key)
    if not isinstance(value, (int, float)) or isinstance(value, bool):
        raise DataValidationError(
            f"objective {kind!r} needs numeric {key!r}"
        )
    return float(value)


def _string(spec: dict, key: str, kind: str) -> str:
    value = spec.get(key)
    if not isinstance(value, str) or not value.strip():
        raise DataValidationError(
            f"objective {kind!r} needs string {key!r}"
        )
    return value


def build_objective(spec: Any) -> Any:
    """Build the REAL scoring objective from a request spec (moved
    verbatim from the route's ``_build_objective``; behavior-identical
    — the 422 lanes are the application layer's ``DataValidationError``
    now, the same wire shape the app handler serves)."""
    if not isinstance(spec, dict):
        raise DataValidationError(
            "objective must be an object spec"
        )
    kind = spec.get("kind")
    if kind == "qed":
        return QedObjective()
    if kind == "sas":
        return SAScoreObjective(
            easy=_number(spec, "easy", "sas"),
            hard=_number(spec, "hard", "sas"),
        )
    if kind == "logp_band":
        return LogPBandObjective(
            lo=_number(spec, "lo", "logp_band"),
            hi=_number(spec, "hi", "logp_band"),
        )
    if kind == "mw_band":
        return MolecularWeightBandObjective(
            lo=_number(spec, "lo", "mw_band"),
            hi=_number(spec, "hi", "mw_band"),
        )
    if kind == "tpsa_band":
        return TpsaBandObjective(
            lo=_number(spec, "lo", "tpsa_band"),
            hi=_number(spec, "hi", "tpsa_band"),
        )
    if kind == "similarity":
        return SimilarityObjective(
            seed_smiles=_string(spec, "seed_smiles", "similarity"),
            radius=int(spec.get("radius", 2)),
            n_bits=int(spec.get("n_bits", 2048)),
        )
    if kind == "substructure":
        return SubstructureObjective(
            smarts=_string(spec, "smarts", "substructure")
        )
    if kind == "novelty":
        corpus = spec.get("corpus")
        if corpus is not None and not isinstance(corpus, list):
            raise DataValidationError(
                "novelty corpus must be a list of SMILES"
            )
        return NoveltyObjective(
            corpus=corpus,
            radius=int(spec.get("radius", 2)),
            n_bits=int(spec.get("n_bits", 2048)),
        )
    if kind == "multi":
        nested = spec.get("objectives")
        if not isinstance(nested, list) or not nested:
            raise DataValidationError(
                "multi objective needs a non-empty objectives list"
            )
        weights = spec.get("weights")
        if weights is not None and (
            not isinstance(weights, list)
            or len(weights) != len(nested)
        ):
            raise DataValidationError(
                "weights must align with the objectives list"
            )
        return MultiObjective(
            [build_objective(s) for s in nested], weights=weights
        )
    raise DataValidationError(
        f"unknown objective kind {kind!r}; see "
        "GET /api/v1/generative/objectives"
    )


def train_smiles_prior(
    name: str,
    corpus: list[str],
    corpus_source: str,
    build_params: dict[str, Any],
    train_params: dict[str, Any],
    prior_store,
    bus=None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
    representation: str = "smiles",
) -> dict:
    """Job/sync body: the REAL SmilesRnn.train_prior + registration
    (moved verbatim from the route's ``_prior_train_body``;
    behavior-identical)."""
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled before the prior build stage.")
    if manager is not None and job_id is not None:
        manager.report_progress(
            job_id, 5, f"tokenizing {len(corpus)} SMILES"
        )
    rnn = SmilesRnn(**build_params)
    if manager is not None and job_id is not None:
        manager.report_progress(
            job_id, 10, "training the prior"
        )
    losses = rnn.train_prior(corpus, **train_params)
    if manager is not None and job_id is not None:
        manager.report_progress(job_id, 90, "registering the prior")
    record = PriorRecord(
        prior_id=f"prior-{uuid.uuid4().hex[:12]}",
        model=rnn,
        name=name,
        params={**build_params, **train_params},
        n_train_smiles=len(corpus),
        losses=[float(x) for x in losses],
        corpus_source=corpus_source,
        representation=representation,
    )
    prior_store.register(record)
    # the loss curve is REAL telemetry: publish it as training.metrics
    if bus is not None:
        bus.publish(
            EventType.TRAINING_METRICS,
            {
                "stage": "prior trained",
                "epochs": len(losses),
                "losses": json_safe([float(x) for x in losses]),
                "final_loss": float(losses[-1]) if losses else None,
            },
            job_id=job_id,
        )
    return {"prior": record.view()}


def optimize_generation(
    objective_spec: dict[str, Any],
    seed_smiles: list[str] | None,
    corpus: list[str] | None,
    ga_kwargs: dict[str, Any],
    top_n: int,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Job/sync body: the REAL evolution with per-generation telemetry
    (moved verbatim from the route's ``_optimize_body``;
    behavior-identical)."""
    objective = build_objective(objective_spec)
    optimizer = GeneticOptimizer(objective, **ga_kwargs)

    def progress_adapter(generation: int, generations: int,
                         stage: str) -> bool:
        # iteration telemetry on the bus + the job record
        if manager is not None and job_id is not None:
            pct = min(100, int(100.0 * generation / max(1, generations)))
            manager.report_progress(
                job_id, pct, f"{stage} {generation}/{generations}",
                event=EventType.ITERATION_UPDATE,
            )
        # returning False stops the evolution at its own checkpoint:
        # the backend raises JobCancelled itself (the real cancel path)
        return not (cancel_event is not None and cancel_event.is_set())

    try:
        result = optimizer.optimize(
            seed_smiles=seed_smiles, corpus=corpus,
            progress=progress_adapter,
        )
    except BackendJobCancelled as exc:  # the backend's own signal
        # translate to the use-case signal; the API facade re-translates
        # into the JobManager's cancellation state machine
        raise UseCaseCancelled(str(exc)) from exc
    ranked = sorted(
        zip(result.smiles, result.scores, result.breakdown),
        key=lambda t: t[1],
        reverse=True,
    )
    top = [
        {"smiles": s, "score": json_safe(sc),
         "breakdown": json_safe(br)}
        for s, sc, br in ranked[:top_n]
    ]
    return {
        "optimization": {
            "best": result.best,
            "best_score": json_safe(result.best_score),
            "generations": len(result.history),
            "history": json_safe(result.history),
            "metadata": json_safe(result.metadata),
            "top": top,
        }
    }


def train_feature_gan(
    name: str,
    X,
    build_params: dict[str, Any],
    dataset_source: str,
    prior_store,
    bus=None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Job/sync body: the REAL FeatureSpaceGAN adversarial fit (moved
    verbatim from the route's ``_gan_train_body``; behavior-identical)."""
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled before the GAN build stage.")
    if manager is not None and job_id is not None:
        manager.report_progress(job_id, 5, "building the adversarial pair")
    gan = FeatureSpaceGAN(**build_params)
    if manager is not None and job_id is not None:
        manager.report_progress(job_id, 10, "training the adversarial pair")
    gan.fit(X.to_numpy())
    record = FeaturePriorRecord(
        prior_id=f"prior-{uuid.uuid4().hex[:12]}",
        model=gan,
        name=name,
        kind="feature_gan",
        params=build_params,
        n_train_rows=len(X),
        losses=[h["g_loss"] for h in gan.history_],
        dataset_source=dataset_source,
    )
    prior_store.register(record)
    if bus is not None:
        bus.publish(
            EventType.TRAINING_METRICS,
            {
                "stage": "feature GAN trained",
                "epochs": len(gan.history_),
                "final_g_loss": gan.history_[-1]["g_loss"] if gan.history_ else None,
                "final_d_loss": gan.history_[-1]["d_loss"] if gan.history_ else None,
            },
            job_id=job_id,
        )
    view = record.view()
    view["final_d_loss"] = (
        gan.history_[-1]["d_loss"] if gan.history_ else None
    )
    view["note"] = (
        "feature-space generative model — synthetic feature rows, NOT "
        "molecules (the SMILES lanes own molecular generation)"
    )
    return {"prior": view}


def train_feature_diffusion(
    name: str,
    X,
    build_params: dict[str, Any],
    dataset_source: str,
    prior_store,
    bus=None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Job/sync body: the REAL FeatureSpaceDiffusion DDPM fit (moved
    verbatim from the route's ``_diffusion_train_body``;
    behavior-identical)."""
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled before the denoiser build stage.")
    if manager is not None and job_id is not None:
        manager.report_progress(job_id, 5, "building the denoiser")
    dpm = FeatureSpaceDiffusion(**build_params)
    if manager is not None and job_id is not None:
        manager.report_progress(job_id, 10, "training the noise predictor")
    dpm.fit(X.to_numpy())
    record = FeaturePriorRecord(
        prior_id=f"prior-{uuid.uuid4().hex[:12]}",
        model=dpm,
        name=name,
        kind="feature_diffusion",
        params=build_params,
        n_train_rows=len(X),
        losses=[h["train_loss"] for h in dpm.history_],
        dataset_source=dataset_source,
    )
    prior_store.register(record)
    if bus is not None:
        bus.publish(
            EventType.TRAINING_METRICS,
            {
                "stage": "feature diffusion trained",
                "epochs": len(dpm.history_),
                "final_train_loss": (
                    dpm.history_[-1]["train_loss"] if dpm.history_ else None
                ),
            },
            job_id=job_id,
        )
    view = record.view()
    view["note"] = (
        "feature-space generative model — synthetic feature rows, NOT "
        "molecules (the SMILES lanes own molecular generation)"
    )
    return {"prior": view}


def rl_optimize(
    objective_spec: dict[str, Any],
    prior: Any,
    corpus: list[str] | None,
    prior_epochs: int,
    rl_kwargs: dict[str, Any],
    iterations: int,
    top_n: int,
    prior_source: str,
    prior_record=None,
    bus=None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Job/sync body: the REAL policy-gradient fine-tuning loop (moved
    verbatim from the route's ``_rl_optimize_body``;
    behavior-identical)."""
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled before the RL assembly stage.")
    if manager is not None and job_id is not None:
        manager.report_progress(
            job_id, 5, "assembling the objective"
        )
    objective = build_objective(objective_spec)
    if manager is not None and job_id is not None:
        manager.report_progress(
            job_id, 12, f"the prior ({prior_source})"
        )

    def on_iteration(index: int) -> None:
        # the cancellation seam (the population-route precedent): a
        # mid-run cancel lands BETWEEN iterations, before this
        # iteration's sampling — the engine's own hook
        if cancel_event is not None and cancel_event.is_set():
            raise UseCaseCancelled(
                f"Cancelled between RL iterations (after {index})"
            )
        if manager is not None and job_id is not None:
            manager.report_progress(
                job_id,
                min(90, 12 + int(78.0 * (index + 1) / max(1, iterations))),
                f"RL iteration {index + 1}/{iterations}",
                event=EventType.ITERATION_UPDATE,
            )

    try:
        result = run_rl_optimization(
            objective,
            prior=prior,
            corpus=corpus,
            prior_epochs=prior_epochs,
            on_iteration=on_iteration,
            **rl_kwargs,
        )
    except (DataValidationError, ModelError) as exc:
        raise DataValidationError(str(exc)) from exc

    if manager is not None and job_id is not None:
        manager.report_progress(job_id, 92, "ranking the run")

    # the per-iteration telemetry published through the SAME event the
    # prior-train lane rides (TRAINING_METRICS): the mean/best score
    # curves + the prior-drift diagnostics — the history the engine
    # already computed, never a fabricated stream
    if bus is not None:
        bus.publish(
            EventType.TRAINING_METRICS,
            {
                "stage": "rl optimized",
                "iterations": len(result.history),
                "mean_scores": [
                    json_safe(row.get("mean_score"))
                    for row in result.history
                ],
                "best_scores": [
                    json_safe(row.get("best_score"))
                    for row in result.history
                ],
                "drift": [
                    json_safe(row.get("drift"))
                    for row in result.history
                ],
            },
            job_id=job_id,
        )

    ranked = sorted(
        zip(result.smiles, result.scores, result.breakdown),
        key=lambda t: t[1],
        reverse=True,
    )
    top = [
        {"smiles": s, "score": json_safe(sc),
         "breakdown": json_safe(br)}
        for s, sc, br in ranked[:top_n]
    ]
    return {
        "optimization": {
            "best": result.best,
            "best_score": json_safe(result.best_score),
            "iterations": len(result.history),
            "history": json_safe(result.history),
            "metadata": json_safe(result.metadata),
            "top": top,
        },
        "prior": prior_record.view() if prior_record is not None else None,
        "note": (
            "the REINVENT-style recipe over the REAL engine: the "
            "policy-gradient fine-tuning of a SMILES RNN prior against "
            "the scoring objective, with the prior-drift anchor and the "
            "experience-replay buffer; the history carries one record "
            "per iteration (mean/best score, valid fraction, the drift "
            "diagnostics) — the engine's own introspection, never a "
            "fabricated stream"
        ),
    }


def mcts_optimize(
    objective_spec: dict[str, Any],
    policy: Any,
    corpus: list[str] | None,
    prior_epochs: int,
    mcts_kwargs: dict[str, Any],
    prefix: str,
    iterations: int,
    top_n: int,
    prior_source: str,
    prior_record=None,
    bus=None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Job/sync body: the REAL tree search (UCB1/PUCT over prefixes;
    moved verbatim from the route's ``_mcts_optimize_body``;
    behavior-identical)."""
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled before the MCTS assembly stage.")
    if manager is not None and job_id is not None:
        manager.report_progress(job_id, 5, "assembling the objective")
    objective = build_objective(objective_spec)
    if manager is not None and job_id is not None:
        manager.report_progress(
            job_id, 12, f"the tree policy ({prior_source})"
        )

    def on_iteration(index: int) -> None:
        # the cancellation seam (the RL lane's own precedent): a mid-run
        # cancel lands BETWEEN cycles, before this cycle's selection —
        # the engine's own hook
        if cancel_event is not None and cancel_event.is_set():
            raise UseCaseCancelled(
                f"Cancelled between MCTS cycles (after {index})"
            )
        if manager is not None and job_id is not None:
            manager.report_progress(
                job_id,
                min(90, 12 + int(78.0 * (index + 1) / max(1, iterations))),
                f"MCTS cycle {index + 1}/{iterations}",
                event=EventType.ITERATION_UPDATE,
            )

    try:
        result = run_mcts_optimization(
            objective,
            policy=policy,
            corpus=corpus,
            prior_epochs=prior_epochs,
            prefix=prefix,
            on_iteration=on_iteration,
            **mcts_kwargs,
        )
    except (DataValidationError, ModelError) as exc:
        raise DataValidationError(str(exc)) from exc

    if manager is not None and job_id is not None:
        manager.report_progress(job_id, 92, "ranking the run")

    # the per-cycle telemetry published through the SAME event the RL
    # lane rides (TRAINING_METRICS): the mean/best score curves + the
    # tree's own bookkeeping (unique molecules, cache hits) — the
    # history the engine already computed, never a fabricated stream
    if bus is not None:
        bus.publish(
            EventType.TRAINING_METRICS,
            {
                "stage": "mcts optimized",
                "iterations": len(result.history),
                "mean_scores": [
                    json_safe(row.get("mean_score"))
                    for row in result.history
                ],
                "best_scores": [
                    json_safe(row.get("best_score"))
                    for row in result.history
                ],
                "n_unique": [
                    json_safe(row.get("n_unique"))
                    for row in result.history
                ],
            },
            job_id=job_id,
        )

    ranked = sorted(
        zip(result.smiles, result.scores, result.breakdown),
        key=lambda t: t[1],
        reverse=True,
    )
    top = [
        {"smiles": s, "score": json_safe(sc),
         "breakdown": json_safe(br)}
        for s, sc, br in ranked[:top_n]
    ]
    return {
        "optimization": {
            "best": result.best,
            "best_score": json_safe(result.best_score),
            "iterations": len(result.history),
            "history": json_safe(result.history),
            "metadata": json_safe(result.metadata),
            "top": top,
        },
        "prior": prior_record.view() if prior_record is not None else None,
        "note": (
            "the ChemTSv2-style tree search over the REAL engine: UCB1 "
            "or PUCT over SMILES prefixes, the expansion threshold's "
            "adaptive branching, the dedup cache scoring every distinct "
            "canonical molecule once; the history carries one record "
            "per cycle (best/mean score, unique molecules, nodes, cache "
            "hits) — the engine's own introspection, never a fabricated "
            "stream"
        ),
    }
