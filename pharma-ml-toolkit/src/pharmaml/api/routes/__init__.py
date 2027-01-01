"""Route aggregation — organised by domain (part10 §9.1).

The WebSocket channel is included WITHOUT the REST guard: FastAPI
applies router-level dependencies to websocket routes with the WS
scope, and the WS protocol carries the token in its own handshake
(``?token=`` / ``X-Session-Token`` — see routes/events.py), plus
the loopback bind keeps non-local peers off the socket entirely.
"""

from __future__ import annotations

from fastapi import APIRouter

from . import (
    admet,
    advanced_validation,
    algorithms,
    amr,
    applicability_domain,
    artifacts,
    audit,
    best_of_ml,
    biology,
    campaign_files,
    capabilities,
    chemistry,
    cleaning,
    connectors,
    database,
    datasets,
    distributions,
    dl,
    docking,
    drugresponse,
    dta,
    events,
    generative,
    glossary,
    health,
    inferential,
    jobs,
    legacy_data_tools,
    md,
    ml,
    model_evaluation,
    mpo,
    multiobjective,
    multiresponse,
    pharmacogenomics,
    pkpd,
    reinforce,
    repurposing,
    rsm,
    runs,
    samples,
    sampling,
    semi_supervised,
    system,
    table_tools,
    unsupervised,
    visualization,
    workflow,
)

__all__ = ["api_router", "ws_router"]


api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health.router)
api_router.include_router(capabilities.router)
# INT-3 (the roadmap's row 21) — the contextual-help lane over the
# REAL studio glossary engine (one engine, two renderers: the Qt
# tooltips and the web HelpTerm popover can never drift apart).
api_router.include_router(glossary.router)
api_router.include_router(jobs.router)
# part24 (the tenth workspace) — the Bacteriology & AMR lanes over the
# pharmaml.amr engine (taxonomy/isolate/antibiotic catalogs, the
# versioned EUCAST/CLSI/FDA breakpoint interpretation engine, the
# resistance-phenotype rules with MDR/XDR/PDR coverage, the genomics
# adapters, the antibiogram/surveillance lane and the manifest export).
api_router.include_router(amr.router)
api_router.include_router(biology.router)
api_router.include_router(algorithms.router)
api_router.include_router(chemistry.router)
api_router.include_router(datasets.router)
api_router.include_router(table_tools.router)
api_router.include_router(legacy_data_tools.router)
api_router.include_router(campaign_files.router)
api_router.include_router(distributions.router)
api_router.include_router(inferential.router)
api_router.include_router(cleaning.router)
# part35 Phase 4 queue item 8 — the offline-first external connector:
# a local PubChem CSV dump is mapped by pharmaml.connectors and cached.
# Offline local PubChem/ChEMBL compound dumps; no runtime network access.
api_router.include_router(connectors.router)
api_router.include_router(sampling.router)
api_router.include_router(ml.router)
api_router.include_router(best_of_ml.router)
api_router.include_router(advanced_validation.router)
api_router.include_router(artifacts.router)
api_router.include_router(dl.router)
api_router.include_router(semi_supervised.router)
api_router.include_router(generative.router)
api_router.include_router(docking.router)
api_router.include_router(pkpd.router)
api_router.include_router(md.router)
api_router.include_router(visualization.router)
api_router.include_router(applicability_domain.router)
api_router.include_router(model_evaluation.router)
api_router.include_router(admet.router)
api_router.include_router(dta.router)
api_router.include_router(repurposing.router)
api_router.include_router(drugresponse.router)
api_router.include_router(pharmacogenomics.router)
# part34 Phase 5 — molecule-level multi-parameter optimisation over
# pharmaml.ml.mpo (property constraints -> ranked desirability scores).
api_router.include_router(mpo.router)
api_router.include_router(multiobjective.router)
# part17 §5 (the campaign queue's M1 lane) — the generic
# multi-response ML over pharmaml.ml.multiresponse.
api_router.include_router(multiresponse.router)
# part17 §6 (the campaign queue's R1 lane) — the Response Surface
# Methodology engine over pharmaml.ml.rsm.
api_router.include_router(rsm.router)
# part18 §4.3/§4.5 — the unsupervised clustering families (DBSCAN /
# mean shift / spectral) + Isolation Forest anomaly detection over
# pharmaml.ml.clustering / pharmaml.ml.anomaly.
api_router.include_router(unsupervised.router)
# part18 §6 — the EXPERIMENTAL reinforcement-learning lane (Q-learning,
# SARSA, compact DQN, REINFORCE, actor-critic), separated from the
# supervised registry by test.
api_router.include_router(reinforce.router)
api_router.include_router(workflow.router)
api_router.include_router(database.router)
api_router.include_router(system.router)
# part16 §8 (Phase 5) — the demo/sample-data lane over the REAL
# shipped examples/data files (curated metadata, no invention).
api_router.include_router(samples.router)
# part16 §15.2 (Phase 12) — the experiment-tracking / run-lineage lane:
# the query projection over the RunStore recorded at the training points.
api_router.include_router(runs.router)
# part25 Phase 8/9 — the append-only audit trail's read lane
api_router.include_router(audit.router)

ws_router = APIRouter(prefix="/api/v1")
ws_router.include_router(events.router)
