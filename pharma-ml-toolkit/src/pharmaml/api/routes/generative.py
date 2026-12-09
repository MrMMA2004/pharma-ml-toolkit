"""``/api/v1/generative`` — the Generative AI workspace's API surface
over the REAL backend (part10's queued row).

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
"""

from __future__ import annotations

import uuid
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from pharmaml.chem.selfies_codec import (
    batch_smiles_to_selfies,
    selfies_to_smiles,
)
from pharmaml.exceptions import (
    DataValidationError,
    DependencyError,
    ModelError,
)
from pharmaml.exceptions import (
    JobCancelled as BackendJobCancelled,
)
from pharmaml.generative.diffusion import FeatureSpaceDiffusion
from pharmaml.generative.gan import FeatureSpaceGAN
from pharmaml.generative.genetic import GeneticOptimizer
from pharmaml.generative.mcts import run_mcts_optimization
from pharmaml.generative.moses_metrics import generation_metrics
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

from ..events import EventType
from ..jobs import CancelledJob
from ..stores import FeaturePriorRecord, PriorRecord, json_safe

router = APIRouter(prefix="/generative", tags=["generative"])

_MAX_INLINE_SMILES = 5000
_MAX_SAMPLE = 500

_OBJECTIVE_CATALOG: list[dict[str, Any]] = [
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
        raise HTTPException(
            status_code=422,
            detail=f"objective {kind!r} needs numeric {key!r}",
        )
    return float(value)


def _string(spec: dict, key: str, kind: str) -> str:
    value = spec.get(key)
    if not isinstance(value, str) or not value.strip():
        raise HTTPException(
            status_code=422,
            detail=f"objective {kind!r} needs string {key!r}",
        )
    return value


def _build_objective(spec: Any) -> Any:
    """Build the REAL scoring objective from a request spec."""
    if not isinstance(spec, dict):
        raise HTTPException(
            status_code=422, detail="objective must be an object spec"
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
            raise HTTPException(
                status_code=422,
                detail="novelty corpus must be a list of SMILES",
            )
        return NoveltyObjective(
            corpus=corpus,
            radius=int(spec.get("radius", 2)),
            n_bits=int(spec.get("n_bits", 2048)),
        )
    if kind == "multi":
        nested = spec.get("objectives")
        if not isinstance(nested, list) or not nested:
            raise HTTPException(
                status_code=422,
                detail="multi objective needs a non-empty objectives list",
            )
        weights = spec.get("weights")
        if weights is not None and (
            not isinstance(weights, list)
            or len(weights) != len(nested)
        ):
            raise HTTPException(
                status_code=422,
                detail="weights must align with the objectives list",
            )
        return MultiObjective(
            [_build_objective(s) for s in nested], weights=weights
        )
    raise HTTPException(
        status_code=422,
        detail=(
            f"unknown objective kind {kind!r}; see "
            "GET /api/v1/generative/objectives"
        ),
    )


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
    """Job/sync body: the REAL SmilesRnn.train_prior + registration."""
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the prior build stage.")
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
def sample(req: SampleRequest, request: Request) -> dict:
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
    """Job/sync body: the REAL evolution with per-generation telemetry."""
    objective = _build_objective(objective_spec)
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
        # translate to the JobManager's cancellation state machine
        raise CancelledJob(str(exc)) from exc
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


@router.post("/optimize")
def optimize(req: OptimizeRequest, request: Request) -> dict:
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
    """Job/sync body: the REAL FeatureSpaceGAN adversarial fit."""
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the GAN build stage.")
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
    """Job/sync body: the REAL FeatureSpaceDiffusion DDPM fit."""
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the denoiser build stage.")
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
    """Job/sync body: the REAL policy-gradient fine-tuning loop."""
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the RL assembly stage.")
    if manager is not None and job_id is not None:
        manager.report_progress(
            job_id, 5, "assembling the objective"
        )
    objective = _build_objective(objective_spec)
    if manager is not None and job_id is not None:
        manager.report_progress(
            job_id, 12, f"the prior ({prior_source})"
        )

    def on_iteration(index: int) -> None:
        # the cancellation seam (the population-route precedent): a
        # mid-run cancel lands BETWEEN iterations, before this
        # iteration's sampling — the engine's own hook
        if cancel_event is not None and cancel_event.is_set():
            raise CancelledJob(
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
        raise HTTPException(status_code=422, detail=str(exc)) from exc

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
    """Job/sync body: the REAL tree search (UCB1/PUCT over prefixes)."""
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the MCTS assembly stage.")
    if manager is not None and job_id is not None:
        manager.report_progress(job_id, 5, "assembling the objective")
    objective = _build_objective(objective_spec)
    if manager is not None and job_id is not None:
        manager.report_progress(
            job_id, 12, f"the tree policy ({prior_source})"
        )

    def on_iteration(index: int) -> None:
        # the cancellation seam (the RL lane's own precedent): a mid-run
        # cancel lands BETWEEN cycles, before this cycle's selection —
        # the engine's own hook
        if cancel_event is not None and cancel_event.is_set():
            raise CancelledJob(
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
        raise HTTPException(status_code=422, detail=str(exc)) from exc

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
