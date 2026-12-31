"""``/api/v1/generative`` — the Generative AI workspace's API surface
over the REAL backend (part10's queued row).

* ``POST /api/v1/generative/scoring/preview`` — an explicit RDKit raw-component → REINVENT4 numeric score-transform preview, custom-alert SMARTS flags, toolkit standardization, and a digest-registered CSV artifact.
* ``GET /api/v1/generative/objectives`` — the scoring-oracle catalog
  (the :mod:`pharmaml.generative.scoring` vocabulary: QED, SAS,
  band objectives, similarity, substructure, novelty, and the
  weighted multi-objective) with each objective's parameter schema.
* ``POST /api/v1/generative/rnn/train`` —
  :meth:`pharmaml.generative.rnn.SmilesRnn.train_prior` over an
  inline corpus or a registered dataset's SMILES column (sync or
  managed job).  The prior registers in the session prior store
  with its REAL per-epoch loss curve; job mode publishes the loss
  curve as a ``training.metrics`` event when training ends.
* ``POST /api/v1/generative/rnn/sample`` —
  :meth:`SmilesRnn.sample` from a session prior (temperature, top-k,
  seed, max length — all passed through to the backend verbatim).
* ``POST /api/v1/generative/optimize`` —
  :class:`pharmaml.generative.genetic.GeneticOptimizer` over a
  built objective spec, seed SMILES and/or corpus.  The optimizer's
  OWN progress callback drives ``iteration.update`` events per
  generation; returning ``False`` from the adapter when the job's
  cancel flag is set triggers the backend's native
  ``JobCancelled`` — the evolution itself stops at the checkpoint,
  and the job lands in CANCELLED (never FAILED).
* ``POST /api/v1/generative/gan/train`` + ``/gan/sample`` —
  :class:`pharmaml.generative.gan.FeatureSpaceGAN` over a
  registered dataset's numeric feature matrix (part18 §5.6's
  adversarial lane, integrated HERE in Generative AI per the spec,
  never the supervised registry).  FEATURE-space, not molecules:
  the responses say so, and sampling carries the honest
  distributional parity report.
* ``POST /api/v1/generative/diffusion/train`` +
  ``/diffusion/sample`` —
  :class:`pharmaml.generative.diffusion.FeatureSpaceDiffusion`, the
  same contract over the DDPM machinery (linear schedule, noise
  prediction, the full reverse chain).  Same honest scope: feature
  rows, not molecules.

part27 Phase 4 (R464): the six job bodies and the lane machinery
they own (the objective-spec vocabulary — the catalog + the one
builder — the prior/GA/GAN/diffusion/RL/MCTS bodies) moved verbatim
to ``pharmaml.application.generative`` (the Application layer — the
R462/R463 precedent's shape, the LAST queued route family).  This
route module keeps the **compatibility facades** (identical job-body
signatures and JobManager wiring), translates the use cases'
``UseCaseCancelled`` into the Job Manager's ``CancelledJob``, and
keeps auth/validation/DTO policy at this boundary (the direction
api → application → runtime → domain is enforced by
``tests/test_architecture_boundaries_r441.py``).
"""

from __future__ import annotations

import csv
import io
import math
import random
import uuid  # noqa: F401 — the route module historically imported it; the id minting moved with the bodies
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from pharmaml.application.generative import (
    OBJECTIVE_CATALOG,
    build_objective,
    optimize_generation,
    train_feature_diffusion,
    train_feature_gan,
    train_smiles_prior,
)
from pharmaml.application.generative import (
    mcts_optimize as mcts_optimize_use_case,
)
from pharmaml.application.generative import (
    rl_optimize as rl_optimize_use_case,
)
from pharmaml.chem.selfies_codec import (
    batch_smiles_to_selfies,
    selfies_roundtrip_report,
    selfies_to_smiles,
)
from pharmaml.exceptions import (
    DataValidationError,
    DependencyError,
    ModelError,
)
from pharmaml.generative.diffusion import FeatureSpaceDiffusion
from pharmaml.generative.gan import FeatureSpaceGAN
from pharmaml.generative.moses_metrics import generation_metrics
from pharmaml.generative.rnn import SmilesRnn

from ..jobs import CancelledJob
from ..stores import json_safe

router = APIRouter(prefix="/generative", tags=["generative"])

# ---------------------------------------------------------------------------
# part27 Phase 4 (R464) — the generative route-family migration: the six
# job bodies (the prior-train body, the GA optimize body, the GAN and
# diffusion train bodies, the RL and MCTS optimize bodies) and the lane
# machinery they own (the objective-spec vocabulary — the catalog + the
# one builder) moved verbatim to ``pharmaml.application.generative``
# (the Application layer; ADR: docs/ARCHITECTURE/ADR_MODULAR_MONOLITH.md).
# The names below are the **compatibility facades**: the job-body
# signatures, the JobManager wiring and the public API contract are
# unchanged.  This adapter layer translates the use cases'
# ``UseCaseCancelled`` into the Job Manager's ``CancelledJob``; auth,
# validation and DTO policy stay at this boundary.
# ---------------------------------------------------------------------------

#: Facades — the implementation moved to the application layer; the
#: aliases keep the historical import surface of this module stable for
#: every existing importer (identity-pinned to the owning module).
_OBJECTIVE_CATALOG = OBJECTIVE_CATALOG
_build_objective = build_objective

_MAX_INLINE_SMILES = 5000
_MAX_SAMPLE = 500



class ScoreTransformPreviewRequest(BaseModel):
    """Preview a numeric REINVENT4 raw-component transform over pasted SMILES."""

    smiles: list[str] = Field(min_length=1, max_length=50)
    component: str = Field(default="molecular_weight", min_length=1, max_length=80)
    transform: str = Field(default="DoubleSigmoid", min_length=1, max_length=80)
    params: dict[str, float] = Field(default_factory=dict, max_length=8)
    alerts: list[str] = Field(default_factory=list, max_length=50)


class SelfiesRoundtripRequest(BaseModel):
    """Audit a bounded SMILES batch through the production SELFIES codec."""

    smiles: list[str] = Field(min_length=1, max_length=50)


class PriorTrainRequest(BaseModel):
    smiles: list[str] | None = Field(
        default=None, max_length=_MAX_INLINE_SMILES
    )
    dataset_id: str | None = None
    column: str | None = None
    name: str = "smiles-prior"
    embedding_dim: int = Field(default=48, ge=8, le=256)
    hidden_dim: int = Field(default=96, ge=8, le=512)
    n_layers: int = Field(default=1, ge=1, le=8)
    epochs: int = Field(default=8, ge=1, le=200)
    batch_size: int = Field(default=32, ge=4, le=512)
    lr: float = Field(default=0.005, gt=0.0, le=1.0)
    grad_clip: float = Field(default=5.0, gt=0.0, le=100.0)
    seed: int = Field(default=42, ge=0, le=2**31 - 1)
    mode: Literal["job", "sync"] = "job"
    # GEN-5 (the roadmap's row 39): the genome vocabulary the prior
    # trains over.  "selfies" encodes the corpus through the codec
    # BEFORE training (valid-by-construction samples) and /rnn/sample
    # decodes the raw samples back to working-set SMILES.
    representation: Literal["smiles", "selfies"] = "smiles"


class SampleRequest(BaseModel):
    prior_id: str
    n: int = Field(default=10, ge=1, le=_MAX_SAMPLE)
    temperature: float = Field(default=1.0, gt=0.05, le=3.0)
    top_k: int | None = Field(default=None, ge=1, le=256)
    seed: int | None = Field(default=None, ge=0, le=2**31 - 1)
    max_length: int = Field(default=120, ge=10, le=256)


class OptimizeRequest(BaseModel):
    objective: dict[str, Any]
    seed_smiles: list[str] | None = Field(
        default=None, max_length=200
    )
    dataset_id: str | None = None
    column: str | None = None
    population_size: int = Field(default=64, ge=4, le=512)
    generations: int = Field(default=20, ge=1, le=500)
    mutation_rate: float = Field(default=0.08, ge=0.0, le=1.0)
    crossover_rate: float = Field(default=0.7, ge=0.0, le=1.0)
    elitism: int = Field(default=4, ge=0, le=64)
    tournament_k: int = Field(default=3, ge=2, le=16)
    max_smiles_length: int = Field(default=120, ge=20, le=256)
    # GEN-1 (the roadmap's row 4): the operator modes the engine has
    # validated since part19 — mutation's structural family (uniform
    # character moves, scaffold decoration resampling, ring-topology
    # geometry, bioisostere pairs) and the crossover family (plain
    # splice vs BREED-style scaffold_hop linker excision/splicing),
    # plus the scaffold-hop child gate (min_heavy_atoms, 1 = off) —
    # forwarded verbatim into GeneticOptimizer.
    mutation: Literal[
        "uniform", "scaffold", "topology", "bioisostere"
    ] = "uniform"
    crossover: Literal["splice", "scaffold_hop"] = "splice"
    min_heavy_atoms: int = Field(default=1, ge=1, le=500)
    seed: int = Field(default=42, ge=0, le=2**31 - 1)
    top_n: int = Field(default=10, ge=1, le=50)
    mode: Literal["job", "sync"] = "job"
    # GEN-5: same switch, GA lane -- the seed corpus is encoded to
    # SELFIES genomes, the evolution's mutation/crossover ride the
    # codec's symbol-level operators, and the ranked working set comes
    # back decoded.
    representation: Literal["smiles", "selfies"] = "smiles"


def _resolve_corpus(
    request: Request,
    req: PriorTrainRequest | OptimizeRequest,
) -> tuple[list[str], dict[str, Any]]:
    """Inline smiles or a dataset SMILES column (validated, counted)."""
    inline = getattr(req, "smiles", None)
    if inline:
        corpus = [s for s in inline if isinstance(s, str) and s.strip()]
        if len(corpus) < 5:
            raise HTTPException(
                status_code=422,
                detail="a prior corpus needs at least 5 SMILES strings",
            )
        return corpus, {"source": "inline", "n": len(corpus)}
    if req.dataset_id is not None:
        dataset = request.app.state.dataset_store.get(req.dataset_id)
        if dataset is None:
            raise HTTPException(
                status_code=404, detail="Unknown dataset_id."
            )
        column = req.column or dataset.target
        if column not in dataset.frame.columns:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"column {column!r} not in dataset "
                    f"{req.dataset_id!r} "
                    f"(columns: {[str(c) for c in dataset.frame.columns]})"
                ),
            )
        series = dataset.frame[column].dropna()
        corpus = [str(v) for v in series.tolist()]
        if len(corpus) < 5:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"column {column!r} has only {len(corpus)} usable "
                    "rows; a prior corpus needs at least 5"
                ),
            )
        return corpus, {
            "source": "dataset",
            "dataset_id": req.dataset_id,
            "column": column,
            "n": len(corpus),
        }
    raise HTTPException(
        status_code=422,
        detail="give either smiles=[...] or dataset_id (+ column)",
    )


@router.get("/objectives")
def objectives(request: Request) -> dict:
    return {"objectives": _OBJECTIVE_CATALOG}


@router.get("/priors")
def priors(request: Request) -> dict:
    return {"priors": request.app.state.prior_store.list()}


@router.get("/priors/{prior_id}")
def prior_view(prior_id: str, request: Request) -> dict:
    record = request.app.state.prior_store.get(prior_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown prior_id.")
    return record.view()


def _canonical_workset(smiles: str) -> str | None:
    """The RDKit canonical working-set spelling (``None`` = refused).

    The GEN-5 decode lane's final arbiter -- the SELFIES grammar is
    robust, but its default semantic constraints admit valence states
    RDKit's model rejects, so a decoded sample only enters the working
    set when RDKit sanitises it (the same admission every smiles-mode
    molecule passes).
    """
    from pharmaml.generative._utils import canonical_smiles

    return canonical_smiles(smiles)


def _encode_corpus(corpus: list[str]) -> tuple[list[str], dict[str, Any]]:
    """GEN-5: encode a SMILES corpus to SELFIES genomes (row 39).

    The codec's own batch report rides along: every failed row is
    counted and listed (never silently dropped), and the 5-corpus
    minimum is enforced on the ENCODED set -- a corpus that mostly
    fails to encode is a client error, not a doomed job.  A missing
    optional wheel is the honest 422 with the codec's own pip hint,
    never a bare 500.
    """
    try:
        report = batch_smiles_to_selfies(corpus)
    except (DataValidationError, DependencyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    encoded = [s for s in report.selfies if s is not None]
    meta: dict[str, Any] = {
        "n_input": report.n_input,
        "n_encoded": report.n_encoded,
        "n_failed": report.n_failed,
        "errors": [
            {"index": i, "smiles": s, "message": m}
            for i, s, m in report.errors[:20]
        ],
    }
    if len(encoded) < 5:
        raise HTTPException(
            status_code=422,
            detail=(
                f"only {len(encoded)}/{report.n_input} corpus rows encoded "
                "to SELFIES -- a prior corpus needs at least 5 "
                f"({report.n_failed} failed, first: "
                f"{[e[1] for e in report.errors[:3]]})"
            ),
        )
    return encoded, meta


def _prior_train_body(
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
    """Compatibility facade →
    :func:`pharmaml.application.generative.train_smiles_prior`.

    Job/sync body: the REAL SmilesRnn.train_prior + registration — the
    orchestration lives in the application layer now.
    """

    # part29 Phase H — the deferred application-layer import (the exception
    # resolves at runtime; importing it eagerly rode the 700 ms stack)
    from pharmaml.application.descriptors import UseCaseCancelled
    try:
        return train_smiles_prior(
            name, corpus, corpus_source, build_params, train_params,
            prior_store, bus=bus, manager=manager, job_id=job_id,
            cancel_event=cancel_event, representation=representation,
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc


@router.post("/rnn/train")
def train_prior(req: PriorTrainRequest, request: Request) -> dict:
    corpus, source = _resolve_corpus(request, req)
    # GEN-5: the corpus is encoded through the codec BEFORE training
    # (the roadmap's own clause) -- the batch report rides the corpus
    # source so the page can render the honest encode accounting.
    encode_meta: dict[str, Any] | None = None
    if req.representation == "selfies":
        corpus, encode_meta = _encode_corpus(corpus)
        source = {
            **json_safe(source),
            "representation": "selfies",
            "selfies_encode": encode_meta,
        }
    build_params: dict[str, Any] = {
        "embedding_dim": req.embedding_dim,
        "hidden_dim": req.hidden_dim,
        "n_layers": req.n_layers,
        "seed": req.seed,
    }
    if req.representation == "selfies":
        # GEN-5: the SELFIES prior trains over the codec's symbol
        # vocabulary (token-level, not character-level) so sampled
        # strings are grammatical SELFIES sequences
        build_params["tokenizer"] = "selfies"
    train_params = {
        "epochs": req.epochs,
        "batch_size": req.batch_size,
        "lr": req.lr,
        "grad_clip": req.grad_clip,
    }
    if req.mode == "sync":
        return {
            "mode": "sync",
            **_prior_train_body(
                req.name, corpus, json_safe(source), build_params,
                train_params, request.app.state.prior_store,
                bus=request.app.state.bus,
                representation=req.representation,
            ),
        }
    manager = request.app.state.job_manager
    record = manager.submit(
        "generative.prior_train",
        "generative-ai",
        _prior_train_body,
        configuration={
            "name": req.name,
            "corpus": source,
            "representation": req.representation,
            **build_params,
            **train_params,
        },
        name=req.name,
        corpus=corpus,
        corpus_source=json_safe(source),
        build_params=build_params,
        train_params=train_params,
        prior_store=request.app.state.prior_store,
        bus=request.app.state.bus,
        manager=manager,
        representation=req.representation,
    )
    return {"mode": "job", "job": record.public()}


@router.post("/rnn/sample")
def generative_sample(req: SampleRequest, request: Request) -> dict:
    record = request.app.state.prior_store.get(req.prior_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown prior_id.")
    # The registry also holds the feature-space priors (GAN / diffusion),
    # whose samplers take ``n`` + ``seed`` only and return numeric rows.
    # Calling them here raised TypeError -> a bare 500.
    if not isinstance(record.model, SmilesRnn):
        raise HTTPException(
            status_code=422,
            detail=(
                f"prior {req.prior_id} is a feature-space prior; the token "
                "sampler needs a SMILES RNN prior (sample feature priors "
                "through POST /api/v1/generative/gan/sample or "
                "/api/v1/generative/diffusion/sample)"
            ),
        )
    raw_samples = record.model.sample(
        req.n,
        temperature=req.temperature,
        seed=req.seed,
        max_length=req.max_length,
        top_k=req.top_k,
    )
    # GEN-5: a SELFIES prior samples genomes -- the working set is the
    # DECODED SMILES (the roadmap's "samples decoded for the working
    # set" clause), with the honest round-trip accounting: a genome
    # that fails to decode (or decodes to a molecule RDKit refuses) is
    # counted and listed, never silently dropped.
    if record.representation == "selfies":
        samples: list[str] = []
        rejected: list[str] = []
        for genome in raw_samples:
            try:
                decoded = selfies_to_smiles(genome)
            except (DataValidationError, DependencyError):
                rejected.append(genome)
                continue
            canonical = _canonical_workset(decoded)
            if canonical is None:
                rejected.append(genome)
            else:
                samples.append(canonical)
        return {
            "prior_id": req.prior_id,
            "n_requested": req.n,
            "n_sampled": len(samples),
            "unique": len(set(samples)),
            "samples": samples,
            "representation": "selfies",
            "roundtrip": {
                "n_raw": len(raw_samples),
                "n_decoded": len(samples),
                "n_rejected": len(rejected),
                "rejected": rejected[:20],
            },
            "params": {
                "temperature": req.temperature,
                "top_k": req.top_k,
                "seed": req.seed,
                "max_length": req.max_length,
            },
        }
    return {
        "prior_id": req.prior_id,
        "n_requested": req.n,
        "n_sampled": len(raw_samples),
        "unique": len(set(raw_samples)),
        "samples": raw_samples,
        "representation": "smiles",
        "params": {
            "temperature": req.temperature,
            "top_k": req.top_k,
            "seed": req.seed,
            "max_length": req.max_length,
        },
    }


def _optimize_body(
    objective_spec: dict[str, Any],
    seed_smiles: list[str] | None,
    corpus: list[str] | None,
    ga_kwargs: dict[str, Any],
    top_n: int,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Compatibility facade →
    :func:`pharmaml.application.generative.optimize_generation`.

    Job/sync body: the REAL evolution with per-generation telemetry —
    the orchestration lives in the application layer now.
    """

    # part29 Phase H — the deferred application-layer import (the exception
    # resolves at runtime; importing it eagerly rode the 700 ms stack)
    from pharmaml.application.descriptors import UseCaseCancelled
    try:
        return optimize_generation(
            objective_spec, seed_smiles, corpus, ga_kwargs, top_n,
            manager=manager, job_id=job_id, cancel_event=cancel_event,
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc


@router.post("/optimize")
def generative_optimize(req: OptimizeRequest, request: Request) -> dict:
    # validate the objective spec up front (both modes): an unknown
    # kind is a client error, not an asynchronous job failure
    _build_objective(req.objective)
    # GEN-5: the SELFIES lane's own up-front client errors -- a doomed
    # request fails here, never as an asynchronous job failure (the
    # DL-1 rule the mpnn lane codified).
    if (
        req.representation == "selfies"
        and (req.mutation != "uniform" or req.crossover != "splice")
    ):
        raise HTTPException(
            status_code=422,
            detail=(
                "SELFIES representation rides the symbol-level "
                "uniform mutation + the token splice crossover -- "
                "the structural operators (scaffold / topology / "
                "bioisostere / scaffold_hop) need the SMILES grammar"
            ),
        )
    seed_smiles = req.seed_smiles
    corpus: list[str] | None = None
    if req.dataset_id is not None:
        corpus, _source = _resolve_corpus(request, req)
    if seed_smiles is None and corpus is None:
        # no seeds at all: give the optimizer the corpus itself
        if corpus is None:
            raise HTTPException(
                status_code=422,
                detail=(
                    "give seed_smiles and/or dataset_id (+column); the "
                    "evolution needs at least one starting structure"
                ),
            )
        seed_smiles = list(corpus)
    # GEN-5: encode the seed corpus through the codec -- the evolution
    # runs over SELFIES genomes (symbol mutation + token splice, the
    # codec's own operators) and the ranked working set comes back
    # decoded by the engine.
    encode_meta: dict[str, Any] | None = None
    if req.representation == "selfies":
        pool = list(corpus) if corpus is not None else list(seed_smiles or [])
        genomes, encode_meta = _encode_corpus(pool)
        if corpus is not None:
            corpus = genomes
        else:
            corpus = genomes
        seed_smiles = genomes
    ga_kwargs: dict[str, Any] = {
        "population_size": req.population_size,
        "generations": req.generations,
        "mutation_rate": req.mutation_rate,
        "crossover_rate": req.crossover_rate,
        "elitism": req.elitism,
        "tournament_k": req.tournament_k,
        "max_smiles_length": req.max_smiles_length,
        # the GEN-1 operator modes, verbatim into the optimizer (the
        # engine's own __init__ validation is the guard)
        "mutation": req.mutation,
        "crossover": req.crossover,
        "min_heavy_atoms": req.min_heavy_atoms,
        "seed": req.seed,
        "representation": req.representation,
    }
    if req.representation == "selfies":
        # SELFIES genomes run longer than their SMILES spellings
        # (bracketed symbols) -- the length cap scales to the longest
        # encoded genome so the corpus is not silently decimated by
        # the cap the SMILES lane calibrated (bounded at 4x the
        # request's cap: the honest knob stays the user's).
        longest = max(len(g) for g in (corpus or []))
        ga_kwargs["max_smiles_length"] = max(
            req.max_smiles_length, min(4 * req.max_smiles_length, longest)
        )
    if req.mode == "sync":
        result = _optimize_body(
            req.objective, seed_smiles, corpus, ga_kwargs, req.top_n,
        )
        if encode_meta is not None:
            result["optimization"]["representation"] = "selfies"
            result["optimization"]["selfies_encode"] = encode_meta
        return {"mode": "sync", **result}
    manager = request.app.state.job_manager
    record = manager.submit(
        "generative.optimize",
        "generative-ai",
        _optimize_body,
        configuration={
            "objective": req.objective,
            "n_seed_smiles": len(seed_smiles or []),
            "corpus": bool(corpus),
            "representation": req.representation,
            **ga_kwargs,
        },
        objective_spec=req.objective,
        seed_smiles=seed_smiles,
        corpus=corpus,
        ga_kwargs=ga_kwargs,
        top_n=req.top_n,
        manager=manager,
    )
    return {"mode": "job", "job": record.public()}


# -- REINVENT score-transform laboratory (Web Chem Lab parity) ---------
#
# The eight-transform DSL already lives in pharmaml.generative. This
# local-first route exposes the numeric raw-component subset to the
# installed Studio, with a registered CSV artifact for the Tauri save
# broker. ValueMapping is deliberately not offered here: it maps
# categorical strings, not RDKit numeric descriptors.
_SCORE_PREVIEW_TRANSFORMS = frozenset({
    "sigmoid",
    "reversesigmoid",
    "doublesigmoid",
    "rightstep",
    "leftstep",
    "step",
    "exponentialdecay",
})


def _score_transform_key(value: str) -> str:
    return value.strip().lower().replace("_", "").replace("-", "")


@router.post("/scoring/preview")
def generative_score_transform_preview(
    req: ScoreTransformPreviewRequest,
    request: Request,
) -> dict[str, Any]:
    """Score up to 50 SMILES with an explicit RDKit component/REINVENT transform.

    This is a preview and reporting lane, not a persistent optimiser
    objective. It delegates the raw value, transform and alert semantics
    to the same production library used by the genetic/RL/MCTS objectives.
    """
    try:
        from rdkit import Chem, rdBase
    except ImportError as exc:
        raise HTTPException(
            status_code=422,
            detail=(
                "RDKit is required for the REINVENT score-transform preview. "
                "Install the Chemistry extra (pip install -e '.[chem]')."
            ),
        ) from exc

    from pharmaml.chem.standardize import reinvent_standardize_smiles
    from pharmaml.generative.scoring_transforms import (
        RAW_COMPONENTS,
        CustomAlertsObjective,
        RawComponentObjective,
        make_transform,
    )

    smiles = [value.strip() for value in req.smiles if value and value.strip()]
    if not smiles:
        raise HTTPException(status_code=422, detail="Pass at least one non-empty SMILES string.")
    if len(smiles) > 50:
        raise HTTPException(status_code=422, detail="At most 50 molecules are accepted per score-transform preview.")
    if any(len(value) > 4096 for value in smiles):
        raise HTTPException(status_code=422, detail="Each SMILES entry is limited to 4096 characters.")
    if req.component not in RAW_COMPONENTS:
        raise HTTPException(
            status_code=422,
            detail=(
                f"Unknown raw component {req.component!r}; choose one of: "
                + ", ".join(sorted(RAW_COMPONENTS))
            ),
        )
    transform_key = _score_transform_key(req.transform)
    if transform_key not in _SCORE_PREVIEW_TRANSFORMS:
        raise HTTPException(
            status_code=422,
            detail=(
                "This preview accepts the seven numeric REINVENT transforms only; "
                "ValueMapping is reserved for categorical raw components."
            ),
        )
    if any(not math.isfinite(float(value)) for value in req.params.values()):
        raise HTTPException(status_code=422, detail="Transform parameters must all be finite numbers.")
    # The windowed transforms need a meaningful window and a positive
    # steepness: an inverted window would silently flip the desirability
    # and a non-positive k would flatten it, so the preview fails closed.
    # (The library itself still admits the documented high == low hard-step
    # degenerate case; only the strictly inverted window is rejected here.)
    preview_params = {key.strip().lower(): float(value) for key, value in req.params.items()}
    if "low" in preview_params and "high" in preview_params and preview_params["low"] > preview_params["high"]:
        raise HTTPException(
            status_code=422,
            detail="The transform window is inverted: low must not exceed high "
            f"(got low={preview_params['low']}, high={preview_params['high']}).",
        )
    if "k" in preview_params and preview_params["k"] <= 0:
        raise HTTPException(
            status_code=422,
            detail="The steepness parameter k must be positive.",
        )

    try:
        transform = make_transform(req.transform, **req.params)
        objective = RawComponentObjective(req.component, transform)
    except (DataValidationError, TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    alerts = [value.strip() for value in req.alerts if value and value.strip()]
    if any(len(value) > 512 for value in alerts):
        raise HTTPException(status_code=422, detail="Each custom-alert SMARTS pattern is limited to 512 characters.")
    alert_queries: list[tuple[str, Any]] = []
    for smarts in alerts:
        query = Chem.MolFromSmarts(smarts)
        if query is None:
            raise HTTPException(status_code=422, detail=f"alert SMARTS could not be parsed: {smarts!r}")
        alert_queries.append((smarts, query))
    custom_alerts = CustomAlertsObjective(alerts) if alerts else None

    rows: list[dict[str, Any]] = []
    for index, value in enumerate(smiles):
        mol = Chem.MolFromSmiles(value)
        raw_value: float | None = None
        score: float | None = None
        error: str | None = None
        standardized: str | None = None
        matched_alerts: list[str] = []
        alert_score: float | None = None
        if mol is None:
            error = "RDKit could not parse this SMILES; RawComponentObjective assigns a zero score."
            score = 0.0
        else:
            try:
                raw = float(objective.raw_value(value))
                raw_value = raw if math.isfinite(raw) else None
                transformed = float(objective.score(value))
                score = transformed if math.isfinite(transformed) else None
            except Exception as exc:  # noqa: BLE001 — isolate one malformed molecule
                error = str(exc)
            try:
                standardized = reinvent_standardize_smiles(value)
            except Exception:  # noqa: BLE001 — the standardizer is row-local
                standardized = None
            for smarts, query in alert_queries:
                if mol.GetSubstructMatches(query):
                    matched_alerts.append(smarts)
            if custom_alerts is not None:
                try:
                    candidate = float(custom_alerts.score(value))
                    alert_score = candidate if math.isfinite(candidate) else None
                except Exception:  # noqa: BLE001 — alert failure remains row-local
                    alert_score = None
        rows.append({
            "index": index,
            "smiles": value,
            "raw": raw_value,
            "score": score,
            "standardized": standardized,
            "changed": standardized is not None and standardized != value,
            "alerts": matched_alerts,
            "alertScore": alert_score,
            "ok": error is None and score is not None,
            "error": error,
        })

    output = io.StringIO(newline="")
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(["index", "smiles", "raw", "score", "standardized", "changed", "alerts", "error"])
    for row in rows:
        writer.writerow([
            row["index"],
            row["smiles"],
            row["raw"],
            row["score"],
            row["standardized"],
            row["changed"],
            " | ".join(row["alerts"]),
            row["error"],
        ])
    artifact = request.app.state.artifact_store.register(
        kind="table",
        filename="reinvent-score-transform-preview.csv",
        content_type="text/csv; charset=utf-8",
        data=output.getvalue().encode("utf-8"),
        meta={
            "format": "csv",
            "component": req.component,
            "transform": transform_key,
            "params": req.params,
            "molecule_count": len(smiles),
            "alert_count": len(alerts),
            "rdkit_version": str(rdBase.rdkitVersion),
        },
        provenance={
            "workflow": "generative",
            "source": "reinvent-score-transform-preview",
        },
    )
    return {
        "component": req.component,
        "component_label": RAW_COMPONENTS[req.component][0],
        "component_unit": RAW_COMPONENTS[req.component][2],
        "transform": transform_key,
        "params": req.params,
        "alerts": alerts,
        "components": [
            {"key": key, "label": spec[0], "unit": spec[2]}
            for key, spec in sorted(RAW_COMPONENTS.items())
        ],
        "transforms": sorted(_SCORE_PREVIEW_TRANSFORMS),
        "rows": rows,
        "rdkitVersion": str(rdBase.rdkitVersion),
        "artifact": artifact.view(),
        "scientific_note": (
            "Raw values are descriptors from RDKit; transformed scores are clipped to [0, 1] "
            "by RawComponentObjective. Invalid SMILES receive a zero score and are marked. "
            "Custom-alert matches are rule-based SMARTS flags, not clinical or toxicity conclusions. "
            "Standardization is reported separately and does not change the scored input molecule."
        ),
    }


@router.post("/selfies/roundtrip")
def generative_selfies_roundtrip(
    req: SelfiesRoundtripRequest,
    request: Request,
) -> dict[str, Any]:
    """Encode and decode up to 50 SMILES and audit canonical round-trip fidelity.

    The route exposes the same SELFIES codec used by the Generative AI
    prior/evolution engines. Every input row is retained in the response
    and CSV artifact, including rows rejected by RDKit or the encoder.
    """
    try:
        from rdkit import Chem, rdBase
    except ImportError as exc:
        raise HTTPException(
            status_code=422,
            detail=(
                "RDKit is required for the SELFIES round-trip audit. "
                "Install the Chemistry extra (pip install -e '.[chem]')."
            ),
        ) from exc

    smiles = [value.strip() for value in req.smiles if value and value.strip()]
    if not smiles:
        raise HTTPException(
            status_code=422,
            detail="Pass at least one non-empty SMILES string.",
        )
    if len(smiles) > 50:
        raise HTTPException(
            status_code=422,
            detail="At most 50 molecules are accepted per SELFIES round-trip audit.",
        )
    if any(len(value) > 4096 for value in smiles):
        raise HTTPException(
            status_code=422,
            detail="Each SMILES entry is limited to 4096 characters.",
        )

    try:
        encoded_batch = batch_smiles_to_selfies(smiles)
        audit = selfies_roundtrip_report(smiles)
    except DependencyError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    encode_errors = {index: message for index, _value, message in encoded_batch.errors}
    rows: list[dict[str, Any]] = []
    for index, value in enumerate(smiles):
        encoded = encoded_batch.selfies[index]
        original_mol = Chem.MolFromSmiles(value)
        decoded: str | None = None
        error: str | None = None
        if original_mol is None:
            error = "RDKit could not parse the input SMILES."
        elif encoded is None:
            error = encode_errors.get(index, "The SELFIES encoder rejected this molecule.")
        else:
            try:
                decoded = selfies_to_smiles(encoded)
            except (DataValidationError, DependencyError) as exc:
                error = str(exc)

        decoded_mol = Chem.MolFromSmiles(decoded) if decoded is not None else None
        canonical_match = bool(
            original_mol is not None
            and decoded_mol is not None
            and Chem.MolToSmiles(original_mol) == Chem.MolToSmiles(decoded_mol)
        )
        if error is None and not canonical_match:
            error = (
                "The decoded molecule did not match the input's canonical "
                "RDKit SMILES."
                if decoded_mol is not None
                else "The decoded SMILES could not be parsed by RDKit."
            )
        rows.append({
            "index": index,
            "smiles": value,
            "selfies": encoded,
            "decoded": decoded,
            "canonicalMatch": canonical_match,
            "ok": canonical_match and error is None,
            "error": error,
        })

    output = io.StringIO(newline="")
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow([
        "index", "smiles", "selfies", "decoded",
        "canonical_match", "ok", "error",
    ])
    for row in rows:
        writer.writerow([
            row["index"],
            row["smiles"],
            row["selfies"],
            row["decoded"],
            row["canonicalMatch"],
            row["ok"],
            row["error"],
        ])

    artifact = request.app.state.artifact_store.register(
        kind="table",
        filename="selfies-roundtrip-audit.csv",
        content_type="text/csv; charset=utf-8",
        data=output.getvalue().encode("utf-8"),
        meta={
            "format": "csv",
            "molecule_count": len(smiles),
            "canonical_match_count": audit.n_canonical_match,
            "fidelity": audit.fidelity,
            "rdkit_version": str(rdBase.rdkitVersion),
        },
        provenance={
            "workflow": "generative",
            "source": "selfies-roundtrip-audit",
        },
    )
    return {
        "nInput": audit.n_input,
        "nParsed": audit.n_parsed,
        "nEncoded": audit.n_encoded,
        "nDecoded": audit.n_decoded,
        "nCanonicalMatch": audit.n_canonical_match,
        "fidelity": audit.fidelity,
        "alphabetSize": audit.alphabet_size,
        "maxSelfiesLen": audit.max_selfies_len,
        "meanSelfiesLen": audit.mean_selfies_len,
        "encodeErrors": [list(item) for item in audit.encode_errors],
        "mismatchExamples": [list(item) for item in audit.mismatch_examples],
        "rows": rows,
        "rdkitVersion": str(rdBase.rdkitVersion),
        "artifact": artifact.view(),
        "scientific_note": (
            "Round-trip fidelity is the fraction of input rows that are "
            "RDKit-parseable, SELFIES-encodable, decodable and canonical-SMILES "
            "equal. Invalid or rejected rows remain visible and are never "
            "silently dropped."
        ),
    }


# -- GEN-2 (the roadmap's row 5): the MOSES generation-metrics lane ----
#
# generation_metrics (moses_metrics.py) computes the full MOSES-lite
# suite -- validity, uniqueness, novelty vs a reference corpus, the
# internal diversities, scaffold diversity, the property-shift table --
# and nothing anywhere served it: the Validate stage inferred validity
# from the descriptor engine's parse alone and no uniqueness / novelty /
# IntDiv readout existed. This route is the wiring.


class GenerationMetricsRequest(BaseModel):
    generated: list[str] = Field(min_length=1, max_length=5000)
    reference: list[str] | None = Field(default=None, max_length=10000)
    dataset_id: str | None = None
    column: str | None = None


def _resolve_reference(
    request: Request, req: GenerationMetricsRequest
) -> tuple[list[str] | None, dict[str, Any]]:
    """The reference corpus: an inline list or a dataset SMILES column.

    Unlike the prior-train corpus (>= 5), a reference set of even one
    usable SMILES is an honest denominator for novelty -- the bound
    here is existence, never size.
    """
    if req.reference is not None and len(req.reference) > 0:
        if req.dataset_id is not None:
            raise HTTPException(
                status_code=422,
                detail="pass either reference or dataset_id, not both",
            )
        corpus = [s for s in req.reference if isinstance(s, str) and s.strip()]
        if len(corpus) < 1:
            raise HTTPException(
                status_code=422,
                detail="a reference corpus needs at least 1 SMILES string",
            )
        return corpus, {"source": "inline", "n": len(corpus)}
    if req.dataset_id is not None:
        dataset = request.app.state.dataset_store.get(req.dataset_id)
        if dataset is None:
            raise HTTPException(status_code=404, detail="Unknown dataset_id.")
        column = req.column or dataset.target
        if column not in dataset.frame.columns:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"column {column!r} not in dataset "
                    f"{req.dataset_id!r} "
                    f"(columns: {[str(c) for c in dataset.frame.columns]})"
                ),
            )
        series = dataset.frame[column].dropna()
        corpus = [str(v) for v in series.tolist()]
        if len(corpus) < 1:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"column {column!r} has no usable rows for a "
                    "reference corpus"
                ),
            )
        return corpus, {"source": "dataset", "n": len(corpus)}
    return None, {"source": None, "n": 0}


@router.post("/metrics")
def generation_metrics_route(
    req: GenerationMetricsRequest, request: Request
) -> dict:
    """The MOSES-lite audit over a generated SMILES list.

    The full metrics dict + the property-shift table; novelty and the
    reference means are honest nulls without a reference (the engine's
    own "not measured", never a fake 1.0).
    """
    reference, reference_source = _resolve_reference(request, req)
    try:
        audit = generation_metrics(req.generated, reference)
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    shifts = audit.property_shifts.reset_index().rename(
        columns={"index": "property"}
    )
    return {
        "n_generated": audit.n_generated,
        "n_valid": audit.n_valid,
        "valid_fraction": audit.valid_fraction,
        "n_unique": audit.n_unique,
        "unique_fraction": audit.unique_fraction,
        "n_novel": audit.n_novel,
        "novel_fraction": audit.novel_fraction,
        "internal_diversity_1": audit.internal_diversity_1,
        "internal_diversity_2": audit.internal_diversity_2,
        "scaffold_diversity": audit.scaffold_diversity,
        "n_scaffolds": audit.n_scaffolds,
        "pairwise_truncated": audit.pairwise_truncated,
        "property_shifts": json_safe(
            shifts.to_dict(orient="records")
        ),
        "reference": reference_source,
    }


# -- the feature-space GAN / Diffusion lanes (part18 §5.6, the API leg) ------
#
# FEATURE-space generative models over a registered dataset's numeric
# feature matrix — the honest scope line rides every response: these
# are synthetic FEATURE ROWS, not molecules (the SMILES lanes above own
# molecular generation), and nothing sampled is experimentally
# validated data.  They register in the session prior store like the
# RNN prior (the tabular analogue of the same registry).

class GanTrainRequest(BaseModel):
    dataset_id: str
    name: str = "feature-gan"
    latent_dim: int = Field(default=16, ge=1, le=128)
    hidden_layers: list[int] = Field(default=[64], min_length=0, max_length=8)
    d_steps: int = Field(default=1, ge=1, le=8)
    epochs: int = Field(default=100, ge=1, le=2000)
    batch_size: int = Field(default=32, ge=1, le=512)
    learning_rate: float = Field(default=2e-4, gt=0.0, le=1.0)
    weight_decay: float = Field(default=0.0, ge=0.0, le=1.0)
    random_state: int = Field(default=42, ge=0, le=2**31 - 1)
    mode: Literal["job", "sync"] = "job"


class GanSampleRequest(BaseModel):
    prior_id: str
    n: int = Field(default=32, ge=1, le=500)
    seed: int | None = Field(default=None, ge=0, le=2**31 - 1)


def _gan_train_body(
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
    """Compatibility facade →
    :func:`pharmaml.application.generative.train_feature_gan`.

    Job/sync body: the REAL FeatureSpaceGAN adversarial fit — the
    orchestration lives in the application layer now.
    """

    # part29 Phase H — the deferred application-layer import (the exception
    # resolves at runtime; importing it eagerly rode the 700 ms stack)
    from pharmaml.application.descriptors import UseCaseCancelled
    try:
        return train_feature_gan(
            name, X, build_params, dataset_source, prior_store,
            bus=bus, manager=manager, job_id=job_id,
            cancel_event=cancel_event,
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc


@router.post("/gan/train")
def gan_train(req: GanTrainRequest, request: Request) -> dict:
    store = request.app.state.dataset_store
    dataset = store.get(req.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    X = dataset.X
    build_params = {
        "latent_dim": req.latent_dim,
        "hidden_layers": tuple(req.hidden_layers),
        "d_steps": req.d_steps,
        "epochs": req.epochs,
        "batch_size": req.batch_size,
        "learning_rate": req.learning_rate,
        "weight_decay": req.weight_decay,
        "random_state": req.random_state,
    }
    dataset_source = f"dataset:{req.dataset_id}"
    if req.mode == "sync":
        try:
            return {
                "mode": "sync",
                **_gan_train_body(
                    req.name, X, build_params, dataset_source,
                    request.app.state.prior_store,
                    bus=request.app.state.bus,
                ),
            }
        except (DataValidationError, ModelError, ValueError) as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    manager = request.app.state.job_manager
    record = manager.submit(
        "generative.gan_train",
        "generative-ai",
        _gan_train_body,
        configuration={
            "name": req.name,
            "dataset_id": req.dataset_id,
            **build_params,
        },
        name=req.name,
        X=X,
        build_params=build_params,
        dataset_source=dataset_source,
        prior_store=request.app.state.prior_store,
        bus=request.app.state.bus,
        manager=manager,
    )
    return {"mode": "job", "job": record.public()}


@router.post("/gan/sample")
def gan_sample(req: GanSampleRequest, request: Request) -> dict:
    record = request.app.state.prior_store.get(req.prior_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown prior_id.")
    if not isinstance(record.model, FeatureSpaceGAN):
        raise HTTPException(
            status_code=422,
            detail=(
                f"prior {req.prior_id} is not a feature GAN; the GAN sampler "
                "needs one trained through POST /api/v1/generative/gan/train"
            ),
        )
    try:
        rows = record.model.sample(req.n, seed=req.seed)
    except ModelError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    report = record.model.quality_report()
    return {
        "prior_id": req.prior_id,
        "n_requested": req.n,
        "n_sampled": int(rows.shape[0]),
        "rows": json_safe(rows.tolist()),
        "quality": report,
        "params": {"seed": req.seed},
        "note": (
            "synthetic feature rows — a distributional parity report, not "
            "real data; feature-space generation, not molecules"
        ),
    }


class DiffusionTrainRequest(BaseModel):
    dataset_id: str
    name: str = "feature-diffusion"
    timesteps: int = Field(default=100, ge=2, le=1000)
    hidden_layers: list[int] = Field(default=[64], min_length=0, max_length=8)
    epochs: int = Field(default=120, ge=1, le=2000)
    batch_size: int = Field(default=32, ge=1, le=512)
    learning_rate: float = Field(default=1e-3, gt=0.0, le=1.0)
    weight_decay: float = Field(default=1e-4, ge=0.0, le=1.0)
    random_state: int = Field(default=42, ge=0, le=2**31 - 1)
    mode: Literal["job", "sync"] = "job"


class DiffusionSampleRequest(BaseModel):
    prior_id: str
    n: int = Field(default=32, ge=1, le=500)
    seed: int | None = Field(default=None, ge=0, le=2**31 - 1)


def _diffusion_train_body(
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
    """Compatibility facade →
    :func:`pharmaml.application.generative.train_feature_diffusion`.

    Job/sync body: the REAL FeatureSpaceDiffusion DDPM fit — the
    orchestration lives in the application layer now.
    """

    # part29 Phase H — the deferred application-layer import (the exception
    # resolves at runtime; importing it eagerly rode the 700 ms stack)
    from pharmaml.application.descriptors import UseCaseCancelled
    try:
        return train_feature_diffusion(
            name, X, build_params, dataset_source, prior_store,
            bus=bus, manager=manager, job_id=job_id,
            cancel_event=cancel_event,
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc


@router.post("/diffusion/train")
def diffusion_train(req: DiffusionTrainRequest, request: Request) -> dict:
    store = request.app.state.dataset_store
    dataset = store.get(req.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    X = dataset.X
    build_params = {
        "timesteps": req.timesteps,
        "hidden_layers": tuple(req.hidden_layers),
        "epochs": req.epochs,
        "batch_size": req.batch_size,
        "learning_rate": req.learning_rate,
        "weight_decay": req.weight_decay,
        "random_state": req.random_state,
    }
    dataset_source = f"dataset:{req.dataset_id}"
    if req.mode == "sync":
        try:
            return {
                "mode": "sync",
                **_diffusion_train_body(
                    req.name, X, build_params, dataset_source,
                    request.app.state.prior_store,
                    bus=request.app.state.bus,
                ),
            }
        except (DataValidationError, ModelError, ValueError) as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    manager = request.app.state.job_manager
    record = manager.submit(
        "generative.diffusion_train",
        "generative-ai",
        _diffusion_train_body,
        configuration={
            "name": req.name,
            "dataset_id": req.dataset_id,
            **build_params,
        },
        name=req.name,
        X=X,
        build_params=build_params,
        dataset_source=dataset_source,
        prior_store=request.app.state.prior_store,
        bus=request.app.state.bus,
        manager=manager,
    )
    return {"mode": "job", "job": record.public()}


@router.post("/diffusion/sample")
def diffusion_sample(req: DiffusionSampleRequest, request: Request) -> dict:
    record = request.app.state.prior_store.get(req.prior_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown prior_id.")
    if not isinstance(record.model, FeatureSpaceDiffusion):
        raise HTTPException(
            status_code=422,
            detail=(
                f"prior {req.prior_id} is not a feature diffusion model; the "
                "diffusion sampler needs one trained through POST "
                "/api/v1/generative/diffusion/train"
            ),
        )
    try:
        rows = record.model.sample(req.n, seed=req.seed)
    except ModelError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    report = record.model.quality_report()
    return {
        "prior_id": req.prior_id,
        "n_requested": req.n,
        "n_sampled": int(rows.shape[0]),
        "rows": json_safe(rows.tolist()),
        "quality": report,
        "params": {"seed": req.seed},
        "note": (
            "synthetic feature rows — a distributional parity report, not "
            "real data; feature-space generation, not molecules"
        ),
    }


# -- GEN-3: the REINVENT-style RL optimizer (the roadmap's row 17) --------

class RlOptimizeRequest(BaseModel):
    """POST /api/v1/generative/rl-optimize — the molecular RL body.

    The objective spec rides the SAME vocabulary the GA lane and the
    prior-train lane serve (``_build_objective`` — one builder, one
    catalog, never a second scoring authority); the prior is a
    session-trained molecular RNN prior (``prior_id``) or the
    engine's own on-the-fly prior over an inline corpus (or the
    engine's DEFAULT_CORPUS when neither is given).
    """

    objective: dict[str, Any]
    # a session-trained molecular prior (POST /api/v1/generative/rnn/train);
    # when None the engine trains its own prior from the corpus
    prior_id: str | None = None
    # the on-the-fly prior's corpus (ignored — refused — with prior_id):
    # inline SMILES, or None for the engine's own DEFAULT_CORPUS
    smiles: list[str] | None = Field(
        default=None, max_length=_MAX_INLINE_SMILES
    )
    prior_epochs: int = Field(default=8, ge=1, le=200)
    # the engine's own optimize knobs (mirrored verbatim)
    iterations: int = Field(default=30, ge=1, le=500)
    batch_size: int = Field(default=32, ge=4, le=256)
    temperature: float = Field(default=0.9, gt=0.05, le=3.0)
    lr: float = Field(default=0.003, gt=0.0, le=1.0)
    anchor_weight: float = Field(default=0.1, ge=0.0, le=10.0)
    entropy_bonus: float = Field(default=0.02, ge=0.0, le=1.0)
    replay_size: int = Field(default=64, ge=1, le=1024)
    patience: int = Field(default=5, ge=1, le=100)
    max_smiles_length: int = Field(default=120, ge=10, le=256)
    seed: int = Field(default=42, ge=0, le=2**31 - 1)
    top_n: int = Field(default=20, ge=1, le=100)
    mode: Literal["job", "sync"] = "job"


def _rl_optimize_body(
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
    """Compatibility facade →
    :func:`pharmaml.application.generative.rl_optimize`.

    Job/sync body: the REAL policy-gradient fine-tuning loop — the
    orchestration lives in the application layer now.
    """

    # part29 Phase H — the deferred application-layer import (the exception
    # resolves at runtime; importing it eagerly rode the 700 ms stack)
    from pharmaml.application.descriptors import UseCaseCancelled
    try:
        return rl_optimize_use_case(
            objective_spec, prior, corpus, prior_epochs, rl_kwargs,
            iterations, top_n, prior_source,
            prior_record=prior_record, bus=bus, manager=manager,
            job_id=job_id, cancel_event=cancel_event,
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc


@router.post("/rl-optimize")
def rl_optimize(req: RlOptimizeRequest, request: Request) -> dict:
    """GEN-3 — the REINVENT-style molecular RL optimizer.

    ``run_rl_optimization`` over a session-trained prior (``prior_id``)
    or the engine's own on-the-fly prior; the objective spec rides the
    SAME vocabulary the GA lane serves; a managed job with per-step
    telemetry (the RNN train lane's event pattern) and cancellation
    BETWEEN iterations (the population-route precedent).
    """
    # the objective spec validated up front (both modes): an unknown
    # kind is a client error, not an asynchronous job failure
    _build_objective(req.objective)

    prior = None
    prior_record = None
    corpus = None
    prior_source = "engine's on-the-fly prior over the DEFAULT_CORPUS"
    if req.prior_id is not None:
        if req.smiles is not None:
            raise HTTPException(
                status_code=422,
                detail=(
                    "pass prior_id or an inline corpus (smiles), not both — "
                    "the prior lane never silently ignores a corpus"
                ),
            )
        prior_record = request.app.state.prior_store.get(req.prior_id)
        if prior_record is None:
            raise HTTPException(
                status_code=404, detail="Unknown prior_id."
            )
        if not isinstance(prior_record.model, SmilesRnn):
            raise HTTPException(
                status_code=422,
                detail=(
                    f"prior {req.prior_id} is a feature-space prior; the "
                    "RL lane needs a MOLECULAR prior trained through "
                    "POST /api/v1/generative/rnn/train"
                ),
            )
        prior = prior_record.model
        prior_source = f"session prior {req.prior_id}"
    elif req.smiles is not None:
        corpus = [s for s in req.smiles if isinstance(s, str) and s.strip()]
        if len(corpus) < 5:
            raise HTTPException(
                status_code=422,
                detail=(
                    "an on-the-fly prior corpus needs at least 5 SMILES "
                    "strings (the prior-train lane's own minimum)"
                ),
            )
        prior_source = f"engine's on-the-fly prior over {len(corpus)} SMILES"

    rl_kwargs = {
        "iterations": req.iterations,
        "batch_size": req.batch_size,
        "temperature": req.temperature,
        "lr": req.lr,
        "anchor_weight": req.anchor_weight,
        "entropy_bonus": req.entropy_bonus,
        "replay_size": req.replay_size,
        "patience": req.patience,
        "max_smiles_length": req.max_smiles_length,
        "seed": req.seed,
    }
    manager = request.app.state.job_manager
    if req.mode == "sync":
        return {
            "mode": "sync",
            **_rl_optimize_body(
                req.objective, prior, corpus, req.prior_epochs, rl_kwargs,
                req.iterations, req.top_n, prior_source,
                prior_record=prior_record, bus=request.app.state.bus,
            ),
        }
    record = manager.submit(
        "generative.rl-optimize",
        "generative-ai",
        _rl_optimize_body,
        configuration={
            "objective": req.objective,
            "prior_id": req.prior_id,
            "corpus": (
                f"inline ({len(corpus)} SMILES)"
                if corpus is not None
                else ("none" if req.prior_id is not None else "DEFAULT_CORPUS")
            ),
            "iterations": req.iterations,
            "batch_size": req.batch_size,
            "seed": req.seed,
        },
        objective_spec=req.objective,
        prior=prior,
        corpus=corpus,
        prior_epochs=req.prior_epochs,
        rl_kwargs=rl_kwargs,
        iterations=req.iterations,
        top_n=req.top_n,
        prior_source=prior_source,
        prior_record=prior_record,
        bus=request.app.state.bus,
        manager=manager,
    )
    return {"mode": "job", "job": record.public()}


class MctsOptimizeRequest(BaseModel):
    """POST /api/v1/generative/mcts-optimize — the tree-search body.

    The objective spec rides the SAME vocabulary every optimize lane
    serves (``_build_objective`` — one builder, one catalog, never a
    second scoring authority); the tree policy is a session-trained
    molecular RNN prior (``prior_id``, injected as the engine's own
    ``policy`` callable) or the engine's own on-the-fly prior over an
    inline corpus (or the engine's DEFAULT_CORPUS when neither is
    given); ``prefix`` is ChemTSv2's extension mode -- root the tree at
    a partial SMILES and search only its continuations.
    """

    objective: dict[str, Any]
    # a session-trained molecular prior (POST /api/v1/generative/rnn/train)
    # used as the tree POLICY; when None the engine trains its own prior
    prior_id: str | None = None
    # the on-the-fly prior's corpus (ignored — refused — with prior_id):
    # inline SMILES, or None for the engine's own DEFAULT_CORPUS
    smiles: list[str] | None = Field(
        default=None, max_length=_MAX_INLINE_SMILES
    )
    prior_epochs: int = Field(default=8, ge=1, le=200)
    # ChemTSv2's extension mode: root the tree at this partial SMILES
    prefix: str = ""
    # the engine's own optimize knobs (mirrored verbatim, bounds and all)
    iterations: int = Field(default=16, ge=1, le=500)
    c_val: float = Field(default=1.0, ge=0.0, le=100.0)
    tree_policy: Literal["uct", "puct"] = "uct"
    puct_c: float = Field(default=2.5, ge=0.0, le=100.0)
    expansion_threshold: float = Field(default=0.995, gt=0.0, le=1.0)
    simulation_num: int = Field(default=3, ge=1, le=100)
    max_len: int = Field(default=80, ge=4, le=256)
    seed: int = Field(default=42, ge=0, le=2**31 - 1)
    top_n: int = Field(default=20, ge=1, le=100)
    mode: Literal["job", "sync"] = "job"


def _mcts_optimize_body(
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
    """Compatibility facade →
    :func:`pharmaml.application.generative.mcts_optimize`.

    Job/sync body: the REAL tree search (UCB1/PUCT over prefixes) — the
    orchestration lives in the application layer now.
    """

    # part29 Phase H — the deferred application-layer import (the exception
    # resolves at runtime; importing it eagerly rode the 700 ms stack)
    from pharmaml.application.descriptors import UseCaseCancelled
    try:
        return mcts_optimize_use_case(
            objective_spec, policy, corpus, prior_epochs, mcts_kwargs,
            prefix, iterations, top_n, prior_source,
            prior_record=prior_record, bus=bus, manager=manager,
            job_id=job_id, cancel_event=cancel_event,
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc


@router.post("/mcts-optimize")
def mcts_optimize(req: MctsOptimizeRequest, request: Request) -> dict:
    """GEN-4 — the MCTS molecule designer (ChemTSv2's one-player game).

    ``run_mcts_optimization`` over a session-trained prior injected as
    the tree policy (``prior_id``) or the engine's own on-the-fly
    prior; the objective spec rides the SAME vocabulary the GA and RL
    lanes serve; a managed job with per-cycle telemetry (the RL lane's
    event pattern) and cancellation BETWEEN cycles (the engine's own
    ``on_iteration`` hook); ``prefix`` is ChemTSv2's extension mode.
    """
    # the objective spec validated up front (both modes): an unknown
    # kind is a client error, not an asynchronous job failure
    _build_objective(req.objective)

    policy = None
    prior_record = None
    corpus = None
    prior_source = "engine's on-the-fly prior over the DEFAULT_CORPUS"
    if req.prior_id is not None:
        if req.smiles is not None:
            raise HTTPException(
                status_code=422,
                detail=(
                    "pass prior_id or an inline corpus (smiles), not both — "
                    "the MCTS lane never silently ignores a corpus"
                ),
            )
        prior_record = request.app.state.prior_store.get(req.prior_id)
        if prior_record is None:
            raise HTTPException(
                status_code=404, detail="Unknown prior_id."
            )
        if not isinstance(prior_record.model, SmilesRnn):
            raise HTTPException(
                status_code=422,
                detail=(
                    f"prior {req.prior_id} is a feature-space prior; the "
                    "MCTS lane needs a MOLECULAR prior trained through "
                    "POST /api/v1/generative/rnn/train"
                ),
            )
        # the engine's own policy protocol: the trained RNN's
        # next-token distribution IS the callable the search rides
        policy = prior_record.model.next_token_distribution
        prior_source = f"session prior {req.prior_id}"
    elif req.smiles is not None:
        corpus = [s for s in req.smiles if isinstance(s, str) and s.strip()]
        if len(corpus) < 5:
            raise HTTPException(
                status_code=422,
                detail=(
                    "an on-the-fly prior corpus needs at least 5 SMILES "
                    "strings (the prior-train lane's own minimum)"
                ),
            )
        prior_source = f"engine's on-the-fly prior over {len(corpus)} SMILES"

    # ChemTSv2's extension mode pre-flighted up front (the DL-1 rule):
    # a prefix with no room to grow is a client error, never an
    # asynchronous job failure — the engine's own bound, mirrored here
    if not isinstance(req.prefix, str):
        raise HTTPException(
            status_code=422,
            detail=f"prefix must be a str, got {req.prefix!r}",
        )
    if len(req.prefix) >= req.max_len:
        raise HTTPException(
            status_code=422,
            detail=(
                f"prefix ({len(req.prefix)} chars) must be shorter than "
                f"max_len ({req.max_len}) — there is no room to grow"
            ),
        )

    mcts_kwargs = {
        "iterations": req.iterations,
        "c_val": req.c_val,
        "tree_policy": req.tree_policy,
        "puct_c": req.puct_c,
        "expansion_threshold": req.expansion_threshold,
        "simulation_num": req.simulation_num,
        "max_len": req.max_len,
        "seed": req.seed,
    }
    manager = request.app.state.job_manager
    if req.mode == "sync":
        return {
            "mode": "sync",
            **_mcts_optimize_body(
                req.objective, policy, corpus, req.prior_epochs,
                mcts_kwargs, req.prefix, req.iterations, req.top_n,
                prior_source,
                prior_record=prior_record, bus=request.app.state.bus,
            ),
        }
    record = manager.submit(
        "generative.mcts-optimize",
        "generative-ai",
        _mcts_optimize_body,
        configuration={
            "objective": req.objective,
            "prior_id": req.prior_id,
            "corpus": (
                f"inline ({len(corpus)} SMILES)"
                if corpus is not None
                else ("none" if req.prior_id is not None else "DEFAULT_CORPUS")
            ),
            "prefix": req.prefix or "none",
            "iterations": req.iterations,
            "tree_policy": req.tree_policy,
            "seed": req.seed,
        },
        objective_spec=req.objective,
        policy=policy,
        corpus=corpus,
        prior_epochs=req.prior_epochs,
        mcts_kwargs=mcts_kwargs,
        prefix=req.prefix,
        iterations=req.iterations,
        top_n=req.top_n,
        prior_source=prior_source,
        prior_record=prior_record,
        bus=request.app.state.bus,
        manager=manager,
    )
    return {"mode": "job", "job": record.public()}


class GenerativeFigureRequest(BaseModel):
    """POST /api/v1/generative/figure — extra generative-run chart artifact."""

    family: Literal[
        "operator-trajectory",
        "pareto-front",
        "rl-introspection",
        "mcts-introspection",
        "sa-distribution",
    ]
    optimization: dict[str, Any] | None = None
    levels: list[str] | None = None
    x: str | None = None
    y: str | None = None
    smiles: list[str] | None = Field(default=None, max_length=5000)
    title: str | None = None
    format: Literal["PNG", "SVG", "TIFF", "JPEG"] = "PNG"
    dpi: int = Field(default=150, ge=72, le=300)


@router.post("/figure")
def generative_figure(req: GenerativeFigureRequest, request: Request) -> dict:
    """Render one extra generative chart (GA/RL/MCTS/SA) as an artifact."""
    from types import SimpleNamespace

    from pharmaml.viz.generative_plots import (
        plot_mcts_introspection,
        plot_operator_trajectory,
        plot_pareto_front,
        plot_rl_introspection,
        plot_sa_distribution,
    )

    from ._figure_utils import register_figure

    opt = req.optimization or {}
    title_kw = {"title": req.title} if req.title else {}
    try:
        if req.family == "sa-distribution":
            if not req.smiles:
                raise DataValidationError(
                    "sa-distribution needs smiles=[...] from the completed run"
                )
            payload = plot_sa_distribution(SimpleNamespace(smiles=list(req.smiles)))
            figure = payload["figure"]
            meta = {
                "family": req.family,
                "n": payload["n"],
                "n_invalid": payload["n_invalid"],
                "mean": payload["mean"],
            }
        else:
            history = opt.get("history")
            if not isinstance(history, list) or not history:
                raise DataValidationError(
                    f"the {req.family} family needs optimization.history from a completed run"
                )
            metadata = opt.get("metadata")
            if not isinstance(metadata, dict):
                metadata = {}
            breakdown = opt.get("breakdown")
            if not isinstance(breakdown, list):
                top = opt.get("top")
                breakdown = [
                    row.get("breakdown", {})
                    for row in (top if isinstance(top, list) else [])
                    if isinstance(row, dict)
                ]
            result = SimpleNamespace(
                history=history,
                metadata=metadata,
                breakdown=breakdown,
                smiles=list(req.smiles or []),
            )
            meta = {"family": req.family}
            if req.family == "operator-trajectory":
                levels = tuple(req.levels) if req.levels else ("mutation",)
                figure = plot_operator_trajectory(result, levels=levels, **title_kw)
            elif req.family == "pareto-front":
                if not req.x or not req.y:
                    raise DataValidationError(
                        "pareto-front needs the two objective names x and y"
                    )
                figure = plot_pareto_front(result, req.x, req.y, **title_kw)
            elif req.family == "rl-introspection":
                figure = plot_rl_introspection(result, **title_kw)
            else:
                figure = plot_mcts_introspection(result, **title_kw)
        artifact = register_figure(
            request.app.state.artifact_store,
            figure,
            f"generative-{req.family}",
            format=req.format,
            dpi=req.dpi,
            meta=meta,
            provenance={"workflow": "generative"},
        )
    except HTTPException:
        raise
    except (DataValidationError, DependencyError, ModelError, ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {"family": req.family, "artifact": artifact}



class MoleculeSurgeryRequest(BaseModel):
    """Bounded ring-topology enumeration or seeded scaffold-hop crossover."""

    mode: Literal["topology", "breed"]
    smiles: str | None = Field(default=None, max_length=300)
    parent_a: str | None = Field(default=None, max_length=300)
    parent_b: str | None = Field(default=None, max_length=300)
    children: int = Field(default=4, ge=1, le=8)
    seed: int = Field(default=42, ge=0, le=999_999)
    min_ring_size: int = Field(default=5, ge=3, le=11)
    max_ring_size: int = Field(default=8, ge=4, le=12)
    max_smiles_length: int = Field(default=120, ge=20, le=300)
    min_heavy_atoms: int = Field(default=3, ge=1, le=100)


def _molecule_surgery_grid(entries: list[tuple[str, str | None]], title: str) -> Any:
    """Render a bounded RDKit structure grid for the surgery result."""
    import matplotlib

    matplotlib.use("Agg", force=True)
    import matplotlib.pyplot as plt
    import numpy as np
    from rdkit import Chem
    from rdkit.Chem import Draw

    count = max(len(entries), 1)
    columns = 3 if count <= 6 else 4
    rows = max(1, -(-count // columns))
    figure, axes = plt.subplots(
        rows, columns, figsize=(3.1 * columns, 3.0 * rows + 0.5), squeeze=False
    )
    panels = [panel for row_axes in axes for panel in row_axes]
    for panel in panels:
        for spine in panel.spines.values():
            spine.set_visible(False)
        panel.set_xticks([])
        panel.set_yticks([])
    if not entries:
        panels[0].text(0.5, 0.5, "nothing to draw", ha="center", va="center")
    for panel, (caption, smiles) in zip(panels, entries):
        molecule = Chem.MolFromSmiles(smiles) if smiles else None
        if molecule is None:
            panel.text(
                0.5,
                0.5,
                f"{caption}\n(no viable structure)",
                ha="center",
                va="center",
                fontsize=9,
            )
            continue
        raster = np.asarray(Draw.MolToImage(molecule, size=(300, 300)))
        panel.imshow(raster)
        panel.set_title(caption[:34], fontsize=8, pad=6)
    figure.suptitle(title, fontsize=10)
    figure.tight_layout(rect=(0, 0, 1, 0.96))
    return figure


@router.post("/surgery")
def molecule_surgery(req: MoleculeSurgeryRequest, request: Request) -> dict[str, Any]:
    """Expose the legacy ring-topology and BREED-style scaffold-hop operators."""
    try:
        try:
            from rdkit import Chem, rdBase
        except ImportError as exc:
            raise DependencyError(
                "RDKit is required for molecule surgery. Install the Chemistry extra."
            ) from exc

        from pharmaml.generative import ring_topology_moves, scaffold_hop_crossover

        if req.mode == "topology":
            if req.smiles is None or not req.smiles.strip():
                raise HTTPException(
                    status_code=422,
                    detail="smiles must be a non-empty molecular string for topology mode.",
                )
            source = req.smiles.strip()
            molecule = Chem.MolFromSmiles(source)
            if molecule is None:
                raise HTTPException(
                    status_code=422,
                    detail="The molecule did not parse; check the SMILES string.",
                )
            if req.max_ring_size < req.min_ring_size:
                raise HTTPException(
                    status_code=422,
                    detail="max_ring_size must be greater than or equal to min_ring_size.",
                )
            canonical = Chem.MolToSmiles(molecule, canonical=True)
            mutants = ring_topology_moves(
                canonical,
                min_ring_size=req.min_ring_size,
                max_ring_size=req.max_ring_size,
            )
            topology_entries: list[tuple[str, str | None]] = [
                (f"Mutant {index + 1} — {smiles}", smiles)
                for index, smiles in enumerate(mutants[:24])
            ]
            summary = (
                f"{len(mutants)} distinct one-step ring-size mutant(s) — "
                "saturated, non-fused ring contraction/expansion candidates."
                if mutants
                else (
                    "No qualifying saturated ring was found. Aromatic and fused/spiro "
                    "rings are conservatively excluded; acyclic molecules have no moves."
                )
            )
            if len(mutants) > 24:
                summary += " The structure grid shows the first 24 candidates."
            figure = _molecule_surgery_grid(
                topology_entries,
                f"Ring topology moves — {len(mutants)} candidate(s)",
            )
            from ._figure_utils import register_figure

            artifact = register_figure(
                request.app.state.artifact_store,
                figure,
                "molecule-surgery-topology",
                format="PNG",
                meta={
                    "mode": "topology",
                    "source_smiles": canonical,
                    "n_mutants": len(mutants),
                    "rdkit_version": rdBase.rdkitVersion,
                },
                provenance={"workflow": "generative", "operation": "ring-topology"},
            )
            return json_safe({
                "mode": "topology",
                "source": canonical,
                "mutants": mutants,
                "summary": summary,
                "grid_panels": len(topology_entries),
                "elapsed_engine": "ring_topology_moves",
                "rdkit_version": rdBase.rdkitVersion,
                "artifact": artifact,
            })

        if req.parent_a is None or not req.parent_a.strip():
            raise HTTPException(
                status_code=422,
                detail="parent_a must be a non-empty SMILES string for breed mode.",
            )
        if req.parent_b is None or not req.parent_b.strip():
            raise HTTPException(
                status_code=422,
                detail="parent_b must be a non-empty SMILES string for breed mode.",
            )
        parent_a_mol = Chem.MolFromSmiles(req.parent_a.strip())
        parent_b_mol = Chem.MolFromSmiles(req.parent_b.strip())
        if parent_a_mol is None:
            raise HTTPException(status_code=422, detail="Parent A did not parse; check its SMILES.")
        if parent_b_mol is None:
            raise HTTPException(status_code=422, detail="Parent B did not parse; check its SMILES.")
        parent_a = Chem.MolToSmiles(parent_a_mol, canonical=True)
        parent_b = Chem.MolToSmiles(parent_b_mol, canonical=True)

        rng = random.Random(req.seed)
        litter: list[str | None] = []
        for _ in range(req.children):
            litter.append(
                scaffold_hop_crossover(
                    parent_a,
                    parent_b,
                    rng,
                    max_smiles_length=req.max_smiles_length,
                    min_heavy_atoms=req.min_heavy_atoms,
                )
            )
        viable = [child for child in litter if child]
        entries: list[tuple[str, str | None]] = [
            ("Parent A", parent_a),
            ("Parent B", parent_b),
        ]
        entries.extend(
            (f"Child {index + 1}", child)
            for index, child in enumerate(litter[:22])
        )
        summary = (
            f"{len(viable)}/{req.children} viable scaffold-hop children "
            f"(seed {req.seed}). The operator uses homologous ring/linker/bridge cuts; "
            "the generated structures are not a synthesis or activity prediction."
        )
        figure = _molecule_surgery_grid(
            entries[:24],
            f"Scaffold-hop litter — {len(viable)}/{req.children} viable",
        )
        from ._figure_utils import register_figure

        artifact = register_figure(
            request.app.state.artifact_store,
            figure,
            "molecule-surgery-breed",
            format="PNG",
            meta={
                "mode": "breed",
                "parent_a": parent_a,
                "parent_b": parent_b,
                "requested_children": req.children,
                "viable_children": len(viable),
                "seed": req.seed,
                "rdkit_version": rdBase.rdkitVersion,
            },
            provenance={"workflow": "generative", "operation": "scaffold-hop"},
        )
        return json_safe({
            "mode": "breed",
            "parent_a": parent_a,
            "parent_b": parent_b,
            "children": req.children,
            "seed": req.seed,
            "litter": litter,
            "viable": len(viable),
            "summary": summary,
            "grid_panels": len(entries[:24]),
            "rdkit_version": rdBase.rdkitVersion,
            "artifact": artifact,
        })
    except HTTPException:
        raise
    except (DataValidationError, DependencyError, ModelError, ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

