"""The pharmaml.studio package — Studio-side persistence for part5 §11.

The §11 nine-card previews must show *actual* loaded files, persisted runs,
or parsed campaign outputs — never fabricated metrics.  This package owns
both halves of that contract:

* :mod:`pharmaml.studio.runs` — the persisted-run record format and its
  atomic, best-effort writer (one small JSON file per finished Studio job).
* :mod:`pharmaml.studio.evidence` — the per-card evidence collectors that
  turn real sources (loaded datasets, run records, checkpoints, the live
  model registry) into :class:`~pharmaml.studio.evidence.CardEvidence`
  values, each carrying either real numbers or a precise empty state.

Nothing here imports Qt: the collectors are pure functions designed to run
inside a ``QThreadPool`` worker (the existing Studio architecture) and are
tested headlessly.
"""

# part29 Phase H - the lazy module surface (PEP 562), the pharmaml.ml
# and pharmaml.viz conversions' sibling: the eager submodule imports
# here pulled studio.reports -> viz.report (matplotlib + pandas) into
# EVERY `import pharmaml.studio` (the measured ~600 ms ride into the
# sidecar startup through the capabilities registry). The names
# resolve on first attribute access now; the submodules load their
# own deps on demand.

from __future__ import annotations

import importlib

#: exported name -> (submodule, inner name). The lazy surface map.
_LAZY_EXPORTS: dict[str, tuple[str, str]] = {
    "CAPABILITIES": ("pharmaml.studio.capability_registry", "CAPABILITIES"),
    "CARD_ORDER": ("pharmaml.studio.capability_registry", "CARD_ORDER"),
    "Capability": ("pharmaml.studio.capability_registry", "Capability"),
    "CardEvidence": ("pharmaml.studio.evidence", "CardEvidence"),
    "EMPTY_STATES": ("pharmaml.studio.evidence", "EMPTY_STATES"),
    "GLOSSARY": ("pharmaml.studio.glossary", "GLOSSARY"),
    "MANIFEST_SCHEMA": ("pharmaml.studio.reports", "MANIFEST_SCHEMA"),
    "OTHER_CARD_PRESENT": ("pharmaml.studio.capability_registry", "OTHER_CARD_PRESENT"),
    "PINNED_STACK": ("pharmaml.studio.reports", "PINNED_STACK"),
    "RUN_SCHEMA": ("pharmaml.studio.runs", "RUN_SCHEMA"),
    "RegistrySummary": ("pharmaml.studio.capability_registry", "RegistrySummary"),
    "SECTION_KEYS": ("pharmaml.studio.capability_registry", "SECTION_KEYS"),
    "WorkspaceEntry": ("pharmaml.studio.workspace", "WorkspaceEntry"),
    "apply_help": ("pharmaml.studio.glossary", "apply_help"),
    "capabilities_for_card": ("pharmaml.studio.capability_registry", "capabilities_for_card"),
    "card_route_target": ("pharmaml.studio.capability_registry", "card_route_target"),
    "collect_evidence": ("pharmaml.studio.evidence", "collect_evidence"),
    "current_project": ("pharmaml.studio.workspace", "current_project"),
    "dataset_evidence": ("pharmaml.studio.evidence", "dataset_evidence"),
    "dl_evidence": ("pharmaml.studio.evidence", "dl_evidence"),
    "docking_evidence": ("pharmaml.studio.evidence", "docking_evidence"),
    "empty_evidence": ("pharmaml.studio.evidence", "empty_evidence"),
    "entries": ("pharmaml.studio.workspace", "entries"),
    "explanation": ("pharmaml.studio.glossary", "explanation"),
    "find": ("pharmaml.studio.capability_registry", "find"),
    "generative_evidence": ("pharmaml.studio.evidence", "generative_evidence"),
    "latest_runs": ("pharmaml.studio.runs", "latest_runs"),
    "md_evidence": ("pharmaml.studio.evidence", "md_evidence"),
    "missing_keys": ("pharmaml.studio.glossary", "missing_keys"),
    "ml_evidence": ("pharmaml.studio.evidence", "ml_evidence"),
    "note": ("pharmaml.studio.workspace", "note"),
    "pkpd_evidence": ("pharmaml.studio.evidence", "pkpd_evidence"),
    "record_run": ("pharmaml.studio.runs", "record_run"),
    "run_families": ("pharmaml.studio.runs", "run_families"),
    "runs_root": ("pharmaml.studio.runs", "runs_root"),
    "set_current_project": ("pharmaml.studio.workspace", "set_current_project"),
    "summary": ("pharmaml.studio.capability_registry", "summary"),
    "summary_counts": ("pharmaml.studio.workspace", "summary_counts"),
    "tooltip_text": ("pharmaml.studio.glossary", "tooltip_text"),
    "viz_evidence": ("pharmaml.studio.evidence", "viz_evidence"),
    "workspace_path": ("pharmaml.studio.workspace", "workspace_path"),
    "write_manifest": ("pharmaml.studio.reports", "write_manifest"),
}

__all__ = [
    "CAPABILITIES",
    "CARD_ORDER",
    "EMPTY_STATES",
    "GLOSSARY",
    "MANIFEST_SCHEMA",
    "OTHER_CARD_PRESENT",
    "PINNED_STACK",
    "RUN_SCHEMA",
    "SECTION_KEYS",
    "Capability",
    "CardEvidence",
    "RegistrySummary",
    "WorkspaceEntry",
    "apply_help",
    "capabilities_for_card",
    "card_route_target",
    "collect_evidence",
    "current_project",
    "dataset_evidence",
    "dl_evidence",
    "docking_evidence",
    "empty_evidence",
    "entries",
    "explanation",
    "find",
    "generative_evidence",
    "latest_runs",
    "md_evidence",
    "missing_keys",
    "ml_evidence",
    "note",
    "pkpd_evidence",
    "record_run",
    "run_families",
    "runs_root",
    "set_current_project",
    "summary",
    "summary_counts",
    "tooltip_text",
    "viz_evidence",
    "workspace_path",
    "write_manifest",
]


def __getattr__(name: str):
    """PEP 562 - resolve an exported attribute lazily (first use imports)."""
    entry = _LAZY_EXPORTS.get(name)
    if entry is None:
        raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
    submodule, inner = entry
    module = importlib.import_module(submodule)
    value = getattr(module, inner)
    globals()[name] = value
    return value


def __dir__() -> list[str]:
    """The documented surface (the __all__ contract, unchanged)."""
    return sorted(__all__)

