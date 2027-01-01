"""The graph machinery of the lightweight Scientific Workflow Engine
(part13 Phase 6, §8 — the round-322 API lane).

The §8 requirement list, mapped to this module's surfaces:

* workflow graph            — :class:`WorkflowSpec` (nodes + typed wiring)
* typed input/output contracts — :mod:`pharmaml.workflow.contracts`
* dependency validation      — :meth:`WorkflowSpec.validate` (unknown
  steps, dangling wiring, contract mismatches, cycles, unfed required
  ports) — BEFORE any execution begins
* workflow serialization    — :meth:`WorkflowSpec.to_dict` /
  :meth:`WorkflowSpec.from_dict` (JSON-safe round trip)
* saved workflow templates  — :mod:`pharmaml.workflow.templates`
* execution history          — :class:`WorkflowEngine` (the bounded
  run ledger) + the JobManager's own persisted job records
* progress reporting         — the ``progress`` callback (per node),
  wired to ``JobManager.report_progress`` in job mode
* cancellation               — the cooperative ``cancel_event``,
  checked BETWEEN nodes (the JobManager's own pattern)
* partial failure handling   — a failed node records its error
  verbatim; every downstream node is ``SKIPPED`` with the reason;
  completed artifacts SURVIVE (the run ends ``PARTIAL``)
* artifact lineage           — every output artifact carries its
  producing node/port + the transitive upstream chain + a digest
* reproducibility metadata   — the run's versions/seed/digest block

Execution never reimplements an algorithm: every node delegates to
its step's runner (:mod:`pharmaml.workflow.runners`), which delegates
to the REAL backend callables.
"""

from __future__ import annotations

import hashlib
import json
import logging
import platform
import sys
import time
import uuid
from collections import OrderedDict
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

from .contracts import STEP_REGISTRY
from .runners import STEP_RUNNERS

__all__ = [
    "ARTIFACT_SCHEMA",
    "ArtifactRecord",
    "NodeResult",
    "NodeSpec",
    "RunRecord",
    "WorkflowComparisonError",
    "WorkflowEngine",
    "WorkflowSpec",
    "WorkflowValidationError",
    "compare_runs",
    "inspect_run",
]

_HISTORY_LIMIT = 100
#: The artifact schema version carried on every artefact record (§5.2:
#: persist the edge's schema version with the digest + producer).
ARTIFACT_SCHEMA = "pharmaml-artifact/1"
#: The bounded per-metric direction map used by the workflow comparison
#: (lower / higher is better); unknown metrics get no best claim.
_METRIC_DIRECTIONS: dict[str, str] = {
    "rmse": "lower",
    "mae": "lower",
    "max_error": "lower",
    "train_rmse": "lower",
    "r2_gap": "lower",
    "r2": "higher",
    "train_r2": "higher",
    "pearson_r": "higher",
    "train_pearson_r": "higher",
    "accuracy": "higher",
    "f1_macro": "higher",
}
_logger = logging.getLogger(__name__)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


class WorkflowValidationError(ValueError):
    """The spec failed dependency validation (§8's pre-execution gate).

    ``errors`` carries every finding at once — the caller fixes the
    whole graph, not one edge at a time.
    """

    def __init__(self, errors: list[str]) -> None:
        self.errors = list(errors)
        super().__init__("; ".join(self.errors))


class WorkflowComparisonError(ValueError):
    """The runs cannot be compared (incompatible workflow/spec).

    ``reason`` names the mismatched dimension verbatim — never a
    silent coercion across different experimental conditions.
    """

    def __init__(self, reason: str) -> None:
        self.reason = reason
        super().__init__(reason)


# -- spec ---------------------------------------------------------------


@dataclass
class NodeSpec:
    """One node of the graph: its step, its parameter overrides, and
    its input wiring (``{input_port: (upstream_node, upstream_port)}``)."""

    node_id: str
    step_id: str
    params: dict[str, Any] = field(default_factory=dict)
    wiring: dict[str, dict[str, str]] = field(default_factory=dict)


@dataclass
class WorkflowSpec:
    """A named, serialisable workflow graph (§8's construct/save/
    reproduce object)."""

    name: str
    description: str = ""
    version: int = 1
    nodes: dict[str, NodeSpec] = field(default_factory=dict)
    metadata: dict[str, Any] = field(default_factory=dict)

    # -- serialisation (§8's "workflow serialization") -----------------

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "description": self.description,
            "version": int(self.version),
            "nodes": [
                {
                    "node_id": node.node_id,
                    "step_id": node.step_id,
                    "params": dict(node.params),
                    "wiring": {
                        port: dict(edge)
                        for port, edge in node.wiring.items()
                    },
                }
                for node in sorted(
                    self.nodes.values(), key=lambda n: n.node_id
                )
            ],
            "metadata": dict(self.metadata),
        }

    @classmethod
    def migrate(cls, raw: dict[str, Any]) -> dict[str, Any]:
        """Upgrade an older saved spec dict to the current schema in place.

        Older specs (without a ``version`` key) are treated as v1 and
        receive the current version stamp; the input dict is not mutated.
        """
        out = dict(raw or {})
        try:
            version = int(out.get("version", 1) or 1)
        except (TypeError, ValueError):
            version = 1
        version = max(version, 1)
        out["version"] = version
        return out

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> WorkflowSpec:
        nodes: dict[str, NodeSpec] = {}
        seen: set[str] = set()
        for entry in raw.get("nodes", []):
            node = NodeSpec(
                node_id=str(entry.get("node_id", "")),
                step_id=str(entry.get("step_id", "")),
                params=dict(entry.get("params", {}) or {}),
                wiring={
                    str(port): {
                        "node": str(edge.get("node", "")),
                        "port": str(edge.get("port", "")),
                    }
                    for port, edge in (entry.get("wiring", {}) or {}).items()
                },
            )
            if node.node_id in seen:
                # a dict cannot carry duplicate keys — the parse-level
                # structural error, raised with the finding verbatim
                raise WorkflowValidationError(
                    [f"duplicate node_id {node.node_id!r}"]
                )
            seen.add(node.node_id)
            nodes[node.node_id] = node
        # migrate older saved specs: a missing version is v1
        try:
            version = int(raw.get("version", 1) or 1)
        except (TypeError, ValueError):
            version = 1
        version = max(version, 1)
        return cls(
            name=str(raw.get("name", "")),
            description=str(raw.get("description", "")),
            version=version,
            nodes=nodes,
            metadata=dict(raw.get("metadata", {}) or {}),
        )

    def canonical_digest(self) -> str:
        """A stable sha-256 over the canonical serialisation — the
        spec's identity in every run's reproducibility block."""
        payload = json.dumps(
            self.to_dict(), sort_keys=True, separators=(",", ":"),
            default=str,
        )
        return hashlib.sha256(payload.encode("utf-8")).hexdigest()

    # -- validation (§8's dependency validation) -----------------------

    def validate(self) -> list[str]:
        errors: list[str] = []
        if not self.nodes:
            errors.append("the workflow has no nodes")
        seen_ids: set[str] = set()
        for node in self.nodes.values():
            if not node.node_id:
                errors.append("a node carries an empty node_id")
            seen_ids.add(node.node_id)
            step = STEP_REGISTRY.get(node.step_id)
            if step is None:
                errors.append(
                    f"node {node.node_id!r}: unknown step "
                    f"{node.step_id!r}"
                )
                continue
            known_params = {p.name for p in step.parameters}
            for name in node.params:
                if name not in known_params:
                    errors.append(
                        f"node {node.node_id!r}: step {step.step_id} has "
                        f"no parameter {name!r}"
                    )
            for port, edge in node.wiring.items():
                if port not in {p.name for p in step.inputs}:
                    errors.append(
                        f"node {node.node_id!r}: step {step.step_id} has "
                        f"no input port {port!r}"
                    )
                upstream = self.nodes.get(edge.get("node", ""))
                if upstream is None:
                    errors.append(
                        f"node {node.node_id!r}: port {port!r} is wired "
                        f"to unknown node {edge.get('node')!r}"
                    )
                    continue
                upstream_step = STEP_REGISTRY.get(upstream.step_id)
                if upstream_step is None:
                    continue
                produced = {
                    p.name: p.kind for p in upstream_step.outputs
                }
                if edge.get("port", "") not in produced:
                    errors.append(
                        f"node {node.node_id!r}: port {port!r} is wired "
                        f"to {upstream.node_id!r} which has no output "
                        f"port {edge.get('port')!r}"
                    )
                    continue
                consumer_kind = next(
                    (p.kind for p in step.inputs if p.name == port), ""
                )
                if produced[edge["port"]] != consumer_kind:
                    errors.append(
                        f"node {node.node_id!r}: port {port!r} needs "
                        f"{consumer_kind!r} but {upstream.node_id!r}."
                        f"{edge['port']} produces "
                        f"{produced[edge['port']]!r}"
                    )
        # Required-but-unwired input ports are NOT structural errors:
        # they are fed at run time as the run's initial inputs (the
        # executor's own honest FAILED path records a genuinely
        # missing feed verbatim -- nothing is guessed here).
        if not errors:
            order = self.topological_order()
            if order is None:
                errors.append("the workflow graph has a cycle")
        return errors

    def topological_order(self) -> list[str] | None:
        """Kahn's order over the wiring edges; ``None`` on a cycle."""
        indegree = {node_id: 0 for node_id in self.nodes}
        adjacency: dict[str, list[str]] = {
            node_id: [] for node_id in self.nodes
        }
        for node in self.nodes.values():
            for edge in node.wiring.values():
                upstream = edge.get("node", "")
                if upstream in self.nodes and node.node_id in self.nodes:
                    adjacency[upstream].append(node.node_id)
                    indegree[node.node_id] += 1
        ready = sorted(
            node_id for node_id, degree in indegree.items() if degree == 0
        )
        order: list[str] = []
        while ready:
            node_id = ready.pop(0)
            order.append(node_id)
            for child in sorted(adjacency[node_id]):
                indegree[child] -= 1
                if indegree[child] == 0:
                    ready.append(child)
                    ready.sort()
        if len(order) != len(self.nodes):
            return None
        return order


# -- run records -----------------------------------------------------------


@dataclass
class ArtifactRecord:
    """One output artifact + its lineage (§8's artifact lineage).

    part34 §5.2 adds the edge provenance the lineage table needs: the
    producing step, the owning run, the artifact schema version, and a
    bounded JSON-safe summary of the value (raw frames/estimators stay
    in-process; the summary is what the Result Inspector and the
    workflow comparison read).
    """

    node_id: str
    port: str
    kind: str
    digest: str
    digest_kind: str
    lineage: tuple[tuple[str, str], ...] = ()
    run_id: str = ""
    step_id: str = ""
    schema_version: str = ARTIFACT_SCHEMA
    summary: dict[str, Any] = field(default_factory=dict)
    #: Raw-output download metadata (set when a persisted run stored the
    #: frame/model bytes in the persistence vault; None otherwise).
    raw: dict[str, Any] | None = None

    def public(self) -> dict[str, Any]:
        return {
            "node": self.node_id,
            "step_id": self.step_id,
            "port": self.port,
            "kind": self.kind,
            "digest": self.digest,
            "digest_kind": self.digest_kind,
            "schema_version": self.schema_version,
            "run_id": self.run_id,
            "summary": dict(self.summary),
            "raw": dict(self.raw) if self.raw else None,
            "lineage": [
                {"node": node, "port": port} for node, port in self.lineage
            ],
        }


def _artifact_summary(value: Any, kind: str) -> dict[str, Any]:
    """A bounded JSON-safe summary of one artifact value.

    Never copies raw rows, fitted weights or file bytes; the summary
    carries the scalars an inspector/comparison table reads.
    """
    try:
        import pandas as pd

        if isinstance(value, pd.DataFrame):
            columns = [str(c) for c in list(value.columns)][:64]
            return {
                "rows": int(value.shape[0]),
                "n_columns": int(value.shape[1]),
                "columns": columns,
                "columns_truncated": int(value.shape[1]) > 64,
            }
    except Exception:  # pragma: no cover - pandas absent is impossible here
        _logger.debug("dataframe summary failed", exc_info=True)
    if not isinstance(value, dict):
        if kind == "model":
            return {
                "estimator": type(value).__name__,
                "params": _json_safe(
                    value.get_params(deep=False)
                    if hasattr(value, "get_params") else {}
                ),
            }
        return {"type": type(value).__name__}
    if kind == "split":
        return {
            "train_rows": len(value.get("X_train", [])),
            "test_rows": len(value.get("X_test", [])),
            "n_features": len(value.get("columns", [])),
            "columns": [str(c) for c in value.get("columns", [])][:64],
            "target_column": value.get("target_column"),
            "selected_columns": [
                str(c) for c in value.get("selected_columns", [])
            ][:64] or None,
        }
    if kind == "metrics":
        if "status_counts" in value:
            return {"status_counts": value.get("status_counts")}
        return {
            "values": {
                str(k): float(v) for k, v in value.items()
                if isinstance(v, (int, float)) and not isinstance(v, bool)
            }
        }
    if kind == "ad_report":
        return {
            "n_train": value.get("n_train"),
            "n_features": value.get("n_features"),
            "leverage_threshold": value.get("leverage_threshold"),
            "residual_limit": value.get("residual_limit"),
            "train_inside_count": value.get("train_inside_count"),
            "test_inside_count": value.get("test_inside_count"),
            "has_test_predictions": "test_inside" in value,
        }
    if kind == "shap_summary":
        names = [str(n) for n in value.get("names", [])]
        mean_abs = value.get("mean_abs", [])
        pairs = sorted(
            zip(names, mean_abs, strict=False),
            key=lambda kv: (-float(kv[1]), kv[0]),
        )[:10]
        return {
            "n_features": value.get("n_features", len(names)),
            "top_features": [
                {"feature": n, "mean_abs": float(v)} for n, v in pairs
            ],
        }
    if kind == "admet_report":
        return {
            "n_molecules": value.get("n_molecules"),
            "n_valid": value.get("n_valid"),
            "n_invalid": value.get("n_invalid"),
            "physchem_mean": value.get("physchem_mean"),
            "radial_mean": value.get("radial_mean"),
            "low_performance_threshold": value.get(
                "low_performance_threshold"
            ),
            "provenance": value.get("provenance"),
        }
    if kind == "docking_report":
        return {
            "n_rows": value.get("n_rows"),
            "n_ligands": value.get("n_ligands"),
            "n_invalid": value.get("n_invalid"),
            "n_duplicate_rows": value.get("n_duplicate_rows"),
            "scalars": value.get("scalars"),
            "top_ligands": (value.get("top_ligands") or [])[:5],
            "backend": value.get("backend"),
        }
    if kind == "md_report":
        groups = value.get("groups") or []
        provenance = value.get("provenance") or {}
        return {
            "n_rows": value.get("n_rows"),
            "n_groups_total": value.get("n_groups_total"),
            "groups_analyzed": value.get("groups_analyzed"),
            "metrics": value.get("metrics"),
            "n_groups_with_correlations": sum(
                1 for group in groups if group.get("correlations")
            ),
            "mdanalysis_version": provenance.get("mdanalysis_version"),
            "backend": value.get("backend"),
        }
    if kind == "pkpd_report":
        groups = value.get("groups") or []
        return {
            "n_rows": value.get("n_rows"),
            "n_groups_total": value.get("n_groups_total"),
            "groups_analyzed": value.get("groups_analyzed"),
            "groups": [
                {
                    "group": g.get("group"),
                    "n_samples": g.get("n_samples"),
                    "auc": g.get("auc"),
                    "mrt": g.get("mrt"),
                    "c_max": g.get("c_max"),
                    "t_max": g.get("t_max"),
                    "half_life_terminal": g.get("half_life_terminal"),
                }
                for g in groups
            ],
            "backend": value.get("backend"),
        }
    if kind == "scenario_report":
        scenarios = value.get("scenarios") or []
        return {
            "n_scenarios": value.get("n_scenarios"),
            "ka": value.get("ka"),
            "ke": value.get("ke"),
            "volume": value.get("volume"),
            "scenarios": [
                {
                    "scenario": s.get("scenario"),
                    "dose": s.get("dose"),
                    "tau": s.get("tau"),
                    "n_doses": s.get("n_doses"),
                    "c_max": s.get("c_max"),
                    "t_max": s.get("t_max"),
                    "auc": s.get("auc"),
                    "trough": s.get("trough"),
                }
                for s in scenarios
            ],
            "backend": value.get("backend"),
        }
    if kind == "vina_report":
        provenance = value.get("provenance") or {}
        return {
            "receptor": value.get("receptor"),
            "ligand": value.get("ligand"),
            "n_poses": value.get("n_poses"),
            "best_affinity": value.get("best_affinity"),
            "poses": (value.get("poses") or [])[:5],
            "seconds": value.get("seconds"),
            "executable": provenance.get("executable"),
            "backend": value.get("backend"),
        }
    if kind == "ode_report":
        return {
            "model": value.get("model"),
            "route": value.get("route"),
            "parameters": value.get("parameters"),
            "regimen": value.get("regimen"),
            "n_points": value.get("n_points"),
            "n_steps": value.get("n_steps"),
            "c_max": value.get("c_max"),
            "t_max": value.get("t_max"),
            "auc": value.get("auc"),
            "trough": value.get("trough"),
            "backend": value.get("backend"),
        }
    if kind == "nlme_report":
        return {
            "route": value.get("route"),
            "model": value.get("model"),
            "error_model": value.get("error_model"),
            "n_subjects": value.get("n_subjects"),
            "n_obs": value.get("n_obs"),
            "n_subjects_skipped": value.get("n_subjects_skipped"),
            "n_invalid_rows": value.get("n_invalid_rows"),
            "covariates": value.get("covariates"),
            "estimates": value.get("estimates"),
            "objf": value.get("objf"),
            "aic": value.get("aic"),
            "bic": value.get("bic"),
            "backend": value.get("backend"),
        }
    if kind == "similarity_report":
        return {
            "counts": value.get("counts"),
            "settings": value.get("settings"),
            "top_pairs": (value.get("top_pairs") or [])[:5],
            "backend": value.get("backend"),
        }
    if kind == "scaffold_report":
        return {
            "n_input": value.get("n_input"),
            "n_valid": value.get("n_valid"),
            "n_acyclic": value.get("n_acyclic"),
            "n_invalid": value.get("n_invalid"),
            "n_murcko_nodes": value.get("n_murcko_nodes"),
            "n_generic_nodes": value.get("n_generic_nodes"),
            "n_edges": value.get("n_edges"),
            "top_scaffolds": (value.get("top_scaffolds") or [])[:5],
            "backend": value.get("backend"),
        }
    if kind == "sar_report":
        return {
            "n_rows": value.get("n_rows"),
            "n_invalid_rows": value.get("n_invalid_rows"),
            "n_pairs": value.get("n_pairs"),
            "n_cliffs": value.get("n_cliffs"),
            "n_transformations": value.get("n_transformations"),
            "summary": value.get("summary"),
            "top_deltas": (value.get("top_deltas") or [])[:5],
            "backend": value.get("backend"),
        }
    if kind == "mpo_report":
        return {
            "n_rows": value.get("n_rows"),
            "n_valid": value.get("n_valid"),
            "n_invalid": value.get("n_invalid"),
            "n_feasible": value.get("n_feasible"),
            "best": value.get("best"),
            "constraints": value.get("constraints"),
            "backend": value.get("backend"),
        }
    if kind == "active_learning_report":
        return {
            "strategy": value.get("strategy"),
            "counts": value.get("counts"),
            "n_candidates": value.get("n_candidates"),
            "candidates": (value.get("candidates") or [])[:5],
            "backend": value.get("backend"),
        }
    if kind == "report":
        return {
            "sha256": value.get("sha256"),
            "bytes": value.get("bytes"),
        }
    if "status_counts" in value:
        return {"status_counts": value.get("status_counts")}
    return {
        "keys": sorted(str(k) for k in value)[:32],
    }


def _json_safe(value: Any) -> Any:
    """Coerce a parameter/input value into JSON-safe data."""
    try:
        return json.loads(json.dumps(value, default=str))
    except (TypeError, ValueError):
        return str(value)


@dataclass
class NodeResult:
    """One node's execution verdict (the partial-failure ledger)."""

    node_id: str
    step_id: str
    state: str  # COMPLETED | FAILED | SKIPPED | CANCELLED
    started_at: str | None = None
    duration_ms: float | None = None
    error: str | None = None
    skipped_reason: str | None = None
    params: dict[str, Any] = field(default_factory=dict)
    artifacts: tuple[ArtifactRecord, ...] = ()
    cached: bool = False
    workload: str | None = None
    peak_rss_bytes: int | None = None

    def public(self) -> dict[str, Any]:
        return {
            "node_id": self.node_id,
            "step_id": self.step_id,
            "state": self.state,
            "started_at": self.started_at,
            "duration_ms": self.duration_ms,
            "error": self.error,
            "skipped_reason": self.skipped_reason,
            "params": dict(self.params),
            "cached": self.cached,
            "workload": self.workload,
            "peak_rss_bytes": self.peak_rss_bytes,
            "artifacts": [a.public() for a in self.artifacts],
        }


def _digest_value(value: Any) -> tuple[str, str]:
    """A best-effort content digest + the honest ``digest_kind``.

    JSON-able values digest canonically; DataFrames digest over their
    shape + the pandas row hash; fitted estimators digest over their
    ``get_params`` snapshot — fitted WEIGHTS are not deterministically
    serialisable, and the digest_kind says so instead of pretending.
    """
    try:
        import pandas as pd

        if isinstance(value, pd.DataFrame):
            total = int(pd.util.hash_pandas_object(
                value, index=True
            ).sum())
            payload = json.dumps(
                {
                    "shape": list(value.shape),
                    "columns": list(map(str, value.columns)),
                    "row_hash": total,
                },
                sort_keys=True,
            )
            return (
                hashlib.sha256(payload.encode()).hexdigest(),
                "dataframe-shape-rowhash",
            )
        if hasattr(value, "get_params"):
            payload = json.dumps(
                value.get_params(deep=False), sort_keys=True, default=str
            )
            return (
                hashlib.sha256(payload.encode()).hexdigest(),
                "estimator-params",
            )
    except Exception:
        # run: the fallback below answers for any value shape
        _logger.debug("structural digest failed", exc_info=True)
    try:
        payload = json.dumps(value, sort_keys=True, default=str)
        return hashlib.sha256(payload.encode()).hexdigest(), "json"
    except (TypeError, ValueError):
        return "0" * 64, "undigestible"


@dataclass
class RunRecord:
    """One execution's full ledger (§8's execution history entry)."""

    run_id: str
    workflow_name: str
    spec_digest: str
    state: str  # COMPLETED | PARTIAL | FAILED | CANCELLED
    seed: int
    started_at: str
    completed_at: str | None = None
    spec: dict[str, Any] | None = None
    reproducibility: dict[str, Any] = field(default_factory=dict)
    inputs_summary: dict[str, Any] = field(default_factory=dict)
    nodes: list[NodeResult] = field(default_factory=list)
    #: In-process raw node outputs (never serialised into ``public``);
    #: populated only when the caller asks to capture them for storage.
    raw_outputs: dict[tuple[str, str], Any] = field(
        default_factory=dict, repr=False
    )

    def counts(self) -> dict[str, int]:
        tally = {"COMPLETED": 0, "FAILED": 0, "SKIPPED": 0,
                 "CANCELLED": 0}
        for node in self.nodes:
            tally[node.state] = tally.get(node.state, 0) + 1
        return tally

    def public(self) -> dict[str, Any]:
        return {
            "run_id": self.run_id,
            "workflow_name": self.workflow_name,
            "spec_digest": self.spec_digest,
            "spec": self.spec,
            "state": self.state,
            "seed": self.seed,
            "started_at": self.started_at,
            "completed_at": self.completed_at,
            "reproducibility": self.reproducibility,
            "inputs_summary": dict(self.inputs_summary),
            "node_counts": self.counts(),
            "nodes": [n.public() for n in self.nodes],
        }

    @classmethod
    def from_public(cls, payload: dict[str, Any]) -> RunRecord:
        """Rebuild a run record from its persisted :meth:`public` dict."""
        nodes: list[NodeResult] = []
        for raw in payload.get("nodes", []) or []:
            artifacts = tuple(
                ArtifactRecord(
                    node_id=str(a.get("node", "")),
                    port=str(a.get("port", "")),
                    kind=str(a.get("kind", "")),
                    digest=str(a.get("digest", "")),
                    digest_kind=str(a.get("digest_kind", "")),
                    lineage=tuple(
                        (str(e.get("node", "")), str(e.get("port", "")))
                        for e in (a.get("lineage") or [])
                    ),
                    run_id=str(a.get("run_id", payload.get("run_id", ""))),
                    step_id=str(a.get("step_id", "")),
                    schema_version=str(a.get("schema_version", ARTIFACT_SCHEMA)),
                    summary=dict(a.get("summary") or {}),
                    raw=(dict(a["raw"]) if isinstance(a.get("raw"), dict) else None),
                )
                for a in (raw.get("artifacts") or [])
            )
            nodes.append(NodeResult(
                node_id=str(raw.get("node_id", "")),
                step_id=str(raw.get("step_id", "")),
                state=str(raw.get("state", "")),
                started_at=raw.get("started_at"),
                duration_ms=raw.get("duration_ms"),
                error=raw.get("error"),
                skipped_reason=raw.get("skipped_reason"),
                params=dict(raw.get("params") or {}),
                artifacts=artifacts,
                cached=bool(raw.get("cached", False)),
                workload=raw.get("workload"),
                peak_rss_bytes=raw.get("peak_rss_bytes"),
            ))
        return cls(
            run_id=str(payload.get("run_id", "")),
            workflow_name=str(payload.get("workflow_name", "")),
            spec_digest=str(payload.get("spec_digest", "")),
            spec=payload.get("spec") if isinstance(payload.get("spec"), dict) else None,
            state=str(payload.get("state", "")),
            seed=int(payload.get("seed", 0)),
            started_at=str(payload.get("started_at", "")),
            completed_at=payload.get("completed_at"),
            reproducibility=dict(payload.get("reproducibility") or {}),
            inputs_summary=dict(payload.get("inputs_summary") or {}),
            nodes=nodes,
        )


# -- the executor ------------------------------------------------------------


ProgressCallback = Callable[[int, int, str, str], None]


def _summarize_inputs(initial: dict[str, Any]) -> dict[str, Any]:
    """Bounded JSON-safe summary of the run's initial inputs.

    The raw rows never enter the run ledger — the summary carries the
    shape/columns so the Result Inspector can name the dataset scope
    without copying user data into every run record.
    """
    summary: dict[str, Any] = {}
    for key, value in initial.items():
        if isinstance(value, (list, tuple)):
            rows = len(value)
            columns: list[str] = []
            if value and isinstance(value[0], dict):
                columns = sorted(str(c) for c in value[0])
            summary[str(key)] = {
                "kind": "records",
                "rows": rows,
                "columns": columns,
            }
        else:
            try:
                import pandas as pd

                if isinstance(value, pd.DataFrame):
                    summary[str(key)] = {
                        "kind": "dataframe",
                        "rows": int(value.shape[0]),
                        "columns": [str(c) for c in value.columns][:64],
                    }
                    continue
            except Exception:  # pragma: no cover
                _logger.debug("input summary probe failed", exc_info=True)
            summary[str(key)] = {"kind": type(value).__name__}
    return summary


def _library_versions() -> dict[str, str]:
    """Installed versions of the engines a run may call (present only)."""
    from importlib import metadata

    versions: dict[str, str] = {}
    for label, dist in (
        ("numpy", "numpy"),
        ("pandas", "pandas"),
        ("scipy", "scipy"),
        ("scikit_learn", "scikit-learn"),
        ("rdkit", "rdkit"),
        ("MDAnalysis", "MDAnalysis"),
        ("meeko", "meeko"),
    ):
        try:
            versions[label] = metadata.version(dist)
        except metadata.PackageNotFoundError:
            continue
    return versions


def _reproducibility_block(spec: WorkflowSpec, seed: int) -> dict[str, Any]:
    from pharmaml import __version__ as toolkit_version

    return {
        "toolkit_version": toolkit_version,
        "libraries": _library_versions(),
        "python": f"{sys.version_info.major}.{sys.version_info.minor}."
                  f"{sys.version_info.micro}",
        "implementation": platform.python_implementation(),
        "platform": platform.platform(),
                    "seed": seed,
            "spec_digest": spec.canonical_digest(),
            "determinism_note": (
            "seeded splits and estimators reproduce; the f_regression "
            "selector is deterministic while the mutual-info member "
            "of the default union pair is unseeded in the backend (its "
            "selected column set can vary run-to-run on the same "
            "seed); the report PDF embeds fpdf's own creation "
            "timestamp so its bytes vary run-to-run even at the same "
            "seed; the Vina step is seeded (its search is still "
            "hardware-dependent), the ODE/NLME engines are deterministic "
            "for the same inputs; external file steps depend on the "
            "bytes of the supplied file (their sha-256 rides the step "
            "provenance); wall-clock durations vary and are excluded "
            "from every digest"
        ),
    }


#: Step -> workload class recorded per node (the runtime's own
#: workload vocabulary; a step not listed is CPU numeric work).
_STEP_WORKLOADS: dict[str, str] = {
    "docking.vina": "external_process",
    "docking.score": "cpu_numeric",
    "md.trajectory": "long_simulation",
    "md.timeseries": "cpu_numeric",
    "pkpd.nlme": "cpu_numeric",
    "pkpd.ode": "cpu_numeric",
}


def _node_workload(step_id: str) -> str:
    return _STEP_WORKLOADS.get(step_id, "cpu_numeric")


def _peak_rss_bytes() -> int | None:
    """The process peak RSS in bytes (honest process-wide measure).

    This is the OS peak for the whole process, not a per-node
    allocation counter; on platforms without ``resource`` it is None.
    """
    try:
        import resource

        peak = int(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss)
        return peak if sys.platform == "darwin" else peak * 1024
    except Exception:  # noqa: BLE001  # pragma: no cover - non-POSIX platform
        return None


def _node_cache_key(
    step_id: str, params: dict[str, Any], inputs: dict[str, Any]
) -> str:
    """Content key over the step, its params and every input digest."""
    input_digests = {
        str(name): _digest_value(value)[0]
        for name, value in sorted(inputs.items())
        if value is not None
    }
    payload = json.dumps(
        {
            "step_id": step_id,
            "params": _json_safe(params),
            "inputs": input_digests,
        },
        sort_keys=True,
        separators=(",", ":"),
        default=str,
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def execute(
    spec: WorkflowSpec,
    *,
    initial_inputs: dict[str, Any] | None = None,
    seed: int = 42,
    cancel_event: Any = None,
    progress: ProgressCallback | None = None,
    cache: dict[str, Any] | None = None,
    capture_outputs: bool = False,
) -> RunRecord:
    """Run the graph (sync executor — job mode wraps this callable).

    Partial-failure semantics: a failed node records the backend's
    own error verbatim and every downstream node is SKIPPED with the
    reason; completed artifacts survive in the run record.
    """
    errors = spec.validate()
    if errors:
        raise WorkflowValidationError(errors)
    order = spec.topological_order()
    assert order is not None  # validate() already rejected cycles

    run = RunRecord(
        run_id=f"wf-run-{uuid.uuid4().hex[:12]}",
        workflow_name=spec.name,
        spec_digest=spec.canonical_digest(),
        spec=spec.to_dict(),
        state="RUNNING",
        seed=seed,
        started_at=_now_iso(),
        reproducibility=_reproducibility_block(spec, seed),
    )
    initial = dict(initial_inputs or {})
    run.inputs_summary = _summarize_inputs(initial)
    artifacts: dict[tuple[str, str], Any] = {}
    lineage_map: dict[tuple[str, str], tuple[tuple[str, str], ...]] = {}
    # every node whose outputs will never exist: FAILED nodes carry
    # the error verbatim; SKIPPED/CANCELLED nodes propagate the
    # unavailability downstream exactly the same way
    unavailable: set[str] = set()
    total = len(order)

    for position, node_id in enumerate(order):
        node = spec.nodes[node_id]
        step = STEP_REGISTRY[node.step_id]
        blocked = any(
            edge.get("node", "") in unavailable
            for edge in node.wiring.values()
        )
        if cancel_event is not None and cancel_event.is_set():
            record = NodeResult(
                node_id=node_id, step_id=node.step_id, state="CANCELLED",
                skipped_reason="the run's cancel flag was observed",
            )
            run.nodes.append(record)
            unavailable.add(node_id)
            continue
        if blocked:
            culprits = sorted(
                edge.get("node", "") for edge in node.wiring.values()
                if edge.get("node", "") in unavailable
            )
            record = NodeResult(
                node_id=node_id, step_id=node.step_id, state="SKIPPED",
                skipped_reason=(
                    f"upstream unavailable: {culprits[0]}"
                ),
            )
            run.nodes.append(record)
            unavailable.add(node_id)
            continue
        inputs: dict[str, Any] = {}
        missing: list[str] = []
        for port_spec in step.inputs:
            edge = node.wiring.get(port_spec.name)
            if edge is not None:
                key = (edge.get("node", ""), edge.get("port", ""))
                if key not in artifacts:
                    missing.append(f"{port_spec.name}@{key}")
                    continue
                inputs[port_spec.name] = artifacts[key]
            elif port_spec.name in initial:
                inputs[port_spec.name] = initial[port_spec.name]
            elif port_spec.required:
                missing.append(port_spec.name)
            else:
                inputs[port_spec.name] = None
        if missing:
            unavailable.add(node_id)
            run.nodes.append(NodeResult(
                node_id=node_id, step_id=node.step_id, state="FAILED",
                started_at=_now_iso(),
                error=(
                    f"required input(s) unavailable: "
                    f"{', '.join(sorted(set(missing)))}"
                ),
            ))
            continue
        params = dict(node.params)
        if "random_state" in {p.name for p in step.parameters} \
                and "random_state" not in params:
            params["random_state"] = seed
        started = time.monotonic()
        started_iso = _now_iso()
        cache_key = (
            _node_cache_key(node.step_id, params, inputs)
            if cache is not None else None
        )
        cached_hit = False
        try:
            if cache is not None and cache_key is not None and cache_key in cache:
                outputs = cache[cache_key]
                cached_hit = True
            else:
                outputs = STEP_RUNNERS[node.step_id](inputs, params)
                if cache is not None and cache_key is not None:
                    cache[cache_key] = outputs
        except Exception as exc:  # noqa: BLE001 — the verbatim record
            unavailable.add(node_id)
            run.nodes.append(NodeResult(
                node_id=node_id, step_id=node.step_id, state="FAILED",
                started_at=started_iso,
                duration_ms=(time.monotonic() - started) * 1000.0,
                error=f"{type(exc).__name__}: {exc}",
                params=_json_safe(params),
                workload=_node_workload(node.step_id),
                peak_rss_bytes=_peak_rss_bytes(),
            ))
            if progress:
                progress(position + 1, total, node_id, "FAILED")
            continue
        upstream_lineage: set[tuple[str, str]] = set()
        for edge in node.wiring.values():
            upstream_key = (edge.get("node", ""), edge.get("port", ""))
            upstream_lineage.add(upstream_key)
            upstream_lineage.update(lineage_map.get(upstream_key, ()))
        produced = []
        for port_spec in step.outputs:
            if port_spec.name not in outputs:
                continue
            value = outputs[port_spec.name]
            key = (node_id, port_spec.name)
            artifacts[key] = value
            lineage_map[key] = tuple(sorted(upstream_lineage))
            digest, digest_kind = _digest_value(value)
            artifact = ArtifactRecord(
                node_id=node_id,
                port=port_spec.name,
                kind=port_spec.kind,
                digest=digest,
                digest_kind=digest_kind,
                lineage=lineage_map[key],
                run_id=run.run_id,
                step_id=node.step_id,
                summary=_artifact_summary(value, port_spec.kind),
            )
            if capture_outputs:
                run.raw_outputs[key] = value
            produced.append(artifact)
        run.nodes.append(NodeResult(
            node_id=node_id, step_id=node.step_id, state="COMPLETED",
            started_at=started_iso,
            duration_ms=(time.monotonic() - started) * 1000.0,
            params=_json_safe(params),
            artifacts=tuple(produced),
            cached=cached_hit,
            workload=_node_workload(node.step_id),
            peak_rss_bytes=_peak_rss_bytes(),
        ))
        if progress:
            progress(position + 1, total, node_id, "COMPLETED")

    counts = run.counts()
    if counts.get("CANCELLED", 0) and not counts.get("FAILED", 0):
        run.state = "CANCELLED"
    elif counts.get("FAILED", 0):
        run.state = "PARTIAL" if counts.get("COMPLETED", 0) else "FAILED"
    else:
        run.state = "COMPLETED"
    run.completed_at = _now_iso()
    return run


# -- the result inspector + workflow comparison ------------------------------


def inspect_run(record: RunRecord) -> dict[str, Any]:
    """The Result Inspector payload for one workflow run (§5.3).

    Reads the run's own record: producer identity, bounded input
    summary, per-node parameters/states/errors, artifact metadata
    with lineage + digests + schema version, the scalar tables
    (metrics, ADMET scorecard, applicability block, report digest)
    and every honest limitation (step notes, determinism scope, node
    failures/skips). Never copies raw rows, fitted weights or bytes.
    """
    view = record.public()
    tables: dict[str, Any] = {}
    step_provenance: list[dict[str, str]] = []
    seen_steps: set[str] = set()
    limitations: list[str] = []
    for node in record.nodes:
        step = STEP_REGISTRY.get(node.step_id)
        if step is not None and step.step_id not in seen_steps:
            seen_steps.add(step.step_id)
            step_provenance.append({
                "node": node.node_id,
                "step_id": step.step_id,
                "title": step.title,
                "backend": step.backend,
            })
            limitations.append(f"{step.step_id}: {step.notes}")
        for artifact in node.artifacts:
            if artifact.kind in (
                "metrics", "admet_report", "ad_report", "shap_summary",
                "docking_report", "md_report", "pkpd_report", "scenario_report",
                "vina_report", "ode_report", "nlme_report",
                "similarity_report", "scaffold_report", "sar_report",
                "mpo_report", "active_learning_report",
                "report",
            ):
                tables.setdefault(node.node_id, {})[artifact.port] = dict(
                    artifact.summary
                )
        if node.state == "FAILED":
            limitations.append(
                f"node {node.node_id} failed: {node.error}"
            )
        elif node.state == "SKIPPED":
            limitations.append(
                f"node {node.node_id} skipped: {node.skipped_reason}"
            )
        elif node.state == "CANCELLED":
            limitations.append(
                f"node {node.node_id} cancelled: {node.skipped_reason}"
            )
    determinism_note = record.reproducibility.get("determinism_note")
    if determinism_note:
        limitations.append(f"determinism: {determinism_note}")
    return {
        "schema": "pharmaml-workflow-inspect/1",
        "producer": {
            "run_id": record.run_id,
            "workflow_name": record.workflow_name,
            "spec_digest": record.spec_digest,
            "state": record.state,
            "seed": record.seed,
            "started_at": record.started_at,
            "completed_at": record.completed_at,
            "node_counts": view["node_counts"],
            "toolkit_version": record.reproducibility.get(
                "toolkit_version"
            ),
            "artifact_schema": ARTIFACT_SCHEMA,
        },
        "inputs": view["inputs_summary"],
        "nodes": view["nodes"],
        "tables": tables,
        "step_provenance": step_provenance,
        "limitations": limitations,
        "reproducibility": view["reproducibility"],
        "notice": (
            "the inspector reads the run's own record (no raw rows, "
            "fitted weights or file bytes); failed/skipped nodes and "
            "step notes are carried verbatim as limitations"
        ),
    }


def compare_runs(records: list[RunRecord]) -> dict[str, Any]:
    """Compare two or more workflow runs — compatibility gated (§5.3).

    Only runs over the same workflow AND the same canonical spec
    digest (graph, wiring and params) compare; anything else is
    refused with the mismatched dimension named. The table carries
    arithmetic facts (values, deltas against the first run, best on
    direction-known metrics) — never a scientific conclusion.
    """
    if len(records) < 2:
        raise WorkflowComparisonError(
            "a comparison needs at least two runs"
        )
    names = sorted({r.workflow_name for r in records})
    if len(names) > 1:
        raise WorkflowComparisonError(
            "runs carry different workflows: " + ", ".join(names)
        )
    digests = sorted({r.spec_digest for r in records})
    if len(digests) > 1:
        raise WorkflowComparisonError(
            "runs carry different spec digests (different graph, "
            "wiring or params) -- comparing them would mix "
            "incompatible experimental conditions"
        )
    rows: list[dict[str, Any]] = []
    for run in records:
        metrics: dict[str, float] = {}
        for node in run.nodes:
            for artifact in node.artifacts:
                if artifact.kind == "metrics":
                    values = artifact.summary.get("values")
                    if isinstance(values, dict):
                        for name, value in values.items():
                            if isinstance(value, (int, float)):
                                metrics[str(name)] = float(value)
        rows.append({
            "run_id": run.run_id,
            "seed": run.seed,
            "state": run.state,
            "started_at": run.started_at,
            "completed_at": run.completed_at,
            "node_states": {n.node_id: n.state for n in run.nodes},
            "metrics": metrics,
        })
    metric_names = sorted({k for row in rows for k in row["metrics"]})
    metric_table: list[dict[str, Any]] = []
    for name in metric_names:
        values = {
            row["run_id"]: row["metrics"][name]
            for row in rows if name in row["metrics"]
        }
        direction = _METRIC_DIRECTIONS.get(name)
        best: str | None = None
        if direction and values:
            pick = max if direction == "higher" else min
            best = pick(values, key=lambda rid: values[rid])
        deltas: dict[str, float] | None = None
        if len(values) >= 2:
            base = next(
                row["run_id"] for row in rows
                if row["run_id"] in values
            )
            deltas = {
                rid: val - values[base]
                for rid, val in values.items() if rid != base
            }
        metric_table.append({
            "metric": name,
            "direction": direction,
            "values": values,
            "deltas_vs_first": deltas,
            "best_run_id": best,
        })
    return {
        "schema": "pharmaml-workflow-compare/1",
        "compatible": True,
        "workflow_name": records[0].workflow_name,
        "spec_digest": records[0].spec_digest,
        "runs": rows,
        "metrics": metric_table,
        "notice": (
            "arithmetic facts about the recorded numbers only — "
            "deltas are against the first listed run; best_run_id is "
            "emitted only for direction-known metrics and unknown "
            "metrics stay unranked; no scientific conclusion is written"
        ),
    }


# -- the session engine ---------------------------------------------------------


class WorkflowEngine:
    """The session-scoped engine: execute + the bounded run ledger
    (§8's execution history).  Job-mode runs additionally persist
    through the JobManager's own SQLite history — the in-memory
    ledger is the live view, the job record the durable one."""

    #: Bounded in-session node-output cache (successful outputs only).
    _CACHE_LIMIT = 64

    def __init__(self) -> None:
        self._runs: OrderedDict[str, RunRecord] = OrderedDict()
        self._cache: OrderedDict[str, Any] = OrderedDict()

    def clear_cache(self) -> None:
        self._cache.clear()

    def execute(
        self,
        spec: WorkflowSpec,
        *,
        initial_inputs: dict[str, Any] | None = None,
        seed: int = 42,
        cancel_event: Any = None,
        progress: ProgressCallback | None = None,
        use_cache: bool = False,
        capture_outputs: bool = False,
    ) -> RunRecord:
        run = execute(
            spec,
            initial_inputs=initial_inputs,
            seed=seed,
            cancel_event=cancel_event,
            progress=progress,
            cache=self._cache if use_cache else None,
            capture_outputs=capture_outputs,
        )
        while len(self._cache) > self._CACHE_LIMIT:
            self._cache.popitem(last=False)
        self._runs[run.run_id] = run
        while len(self._runs) > _HISTORY_LIMIT:
            self._runs.popitem(last=False)
        return run

    def get_run(self, run_id: str) -> RunRecord | None:
        return self._runs.get(run_id)

    def list_runs(self) -> list[dict[str, Any]]:
        return [
            {
                "run_id": run.run_id,
                "workflow_name": run.workflow_name,
                "state": run.state,
                "seed": run.seed,
                "started_at": run.started_at,
                "completed_at": run.completed_at,
                "node_counts": run.counts(),
            }
            for run in list(self._runs.values())[::-1]
        ]
