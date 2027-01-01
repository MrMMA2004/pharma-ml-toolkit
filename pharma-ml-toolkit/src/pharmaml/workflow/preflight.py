"""Workflow preflight ("can this graph run here?").

:func:`preflight_workflow` checks the whole graph BEFORE execution and
answers one typed check list per node:

* structural validation (the engine's own :meth:`WorkflowSpec.validate`);
* input feeds — every required input port is wired to an upstream node
  or supplied as a run-time initial input;
* optional dependencies the step's backend needs (RDKit, MDAnalysis) —
  checked with ``importlib.util.find_spec`` and reported as
  available/unavailable, never guessed;
* file parameters of the file-based steps exist and are non-empty;
* the Vina executable the ``docking.vina`` step would launch resolves
  to a real path.

Nothing executes here: no docking engine, no trajectory read, no
model fit.  A preflight answer is a readiness report, never a result.
"""

from __future__ import annotations

import importlib.util
from pathlib import Path
from typing import Any

from .contracts import STEP_REGISTRY

__all__ = [
    "STEP_DEPENDENCIES",
    "preflight_workflow",
]

#: Step -> optional Python package the step's backend imports.
#: Only the steps whose backend has a hard optional-dependency gate are
#: listed; every other step runs on the core stack.
STEP_DEPENDENCIES: dict[str, str] = {
    "chem.descriptors": "rdkit",
    "chem.similarity": "rdkit",
    "chem.scaffold_network": "rdkit",
    "md.trajectory": "MDAnalysis",
}

#: Step -> file parameters that must point at an existing non-empty file.
STEP_FILE_PARAMS: dict[str, tuple[str, ...]] = {
    "docking.vina": ("receptor", "ligand"),
    "md.trajectory": ("topology_path", "trajectory_path"),
}


def _package_available(module_name: str) -> bool:
    try:
        return importlib.util.find_spec(module_name) is not None
    except (ImportError, ValueError):
        return False


def _vina_executable(params: dict[str, Any]) -> tuple[bool, str]:
    """Resolve the Vina executable the step would launch (read-only)."""
    from pharmaml.docking.workflow import engine_argv

    vina_bin = str(params.get("vina_bin", "vina")).strip() or "vina"
    engine_dir = str(params.get("engine_dir", "")).strip() or None
    try:
        prefix = engine_argv(vina_bin, engine_dir)
    except Exception as exc:  # noqa: BLE001 - the refusal is the check text
        return False, f"{type(exc).__name__}: {exc}"
    return True, str(prefix[0]) if prefix else vina_bin


def _file_check(raw: Any, *, optional: bool = False) -> dict[str, Any]:
    text = str(raw or "").strip()
    if not text:
        if optional:
            return {"ok": True, "detail": "not given (optional)"}
        return {"ok": False, "detail": "path is empty"}
    path = Path(text).expanduser()
    if not path.exists():
        return {"ok": False, "detail": f"file not found: {text}"}
    if not path.is_file():
        return {"ok": False, "detail": f"not a file: {text}"}
    if path.stat().st_size == 0:
        return {"ok": False, "detail": f"file is empty: {text}"}
    return {"ok": True, "detail": f"{text} ({path.stat().st_size} bytes)"}


def preflight_workflow(
    spec: Any,
    *,
    initial_inputs: tuple[str, ...] = ("records",),
) -> dict[str, Any]:
    """Check every node of ``spec`` and return the readiness report."""
    errors = list(spec.validate())
    order = None if errors else spec.topological_order()
    known_inputs = set(initial_inputs)
    node_reports: list[dict[str, Any]] = []
    for node_id in sorted(spec.nodes):
        node = spec.nodes[node_id]
        step = STEP_REGISTRY.get(node.step_id)
        if step is None:
            node_reports.append({
                "node_id": node_id,
                "step_id": node.step_id,
                "ready": False,
                "checks": [{
                    "name": "step",
                    "ok": False,
                    "detail": f"unknown step {node.step_id!r}",
                }],
            })
            continue
        checks: list[dict[str, Any]] = []
        checks.append({
            "name": "step",
            "ok": True,
            "detail": f"{step.step_id} -> {step.backend}",
        })
        known_params = {p.name for p in step.parameters}
        unknown_params = sorted(set(node.params) - known_params)
        checks.append({
            "name": "parameters",
            "ok": not unknown_params,
            "detail": (
                "all parameters known"
                if not unknown_params
                else f"unknown parameter(s): {unknown_params}"
            ),
        })
        missing_inputs: list[str] = []
        for port in step.inputs:
            wired = port.name in node.wiring
            fed = wired or port.name in known_inputs
            if port.required and not fed:
                missing_inputs.append(port.name)
        checks.append({
            "name": "inputs",
            "ok": not missing_inputs,
            "detail": (
                "every required input is wired or supplied at run time "
                f"(initial inputs: {sorted(known_inputs)})"
                if not missing_inputs
                else f"unfed required input(s): {missing_inputs}"
            ),
        })
        dependency = STEP_DEPENDENCIES.get(step.step_id)
        if dependency:
            available = _package_available(dependency)
            checks.append({
                "name": "dependency",
                "ok": available,
                "detail": (
                    f"{dependency}: available"
                    if available
                    else f"{dependency}: not installed in this environment"
                ),
            })
        for param_name in STEP_FILE_PARAMS.get(step.step_id, ()):
            optional = param_name == "trajectory_path"
            raw = node.params.get(param_name)
            text = str(raw or "").strip()
            if text.startswith("asset:"):
                asset_id = text[len("asset:"):]
                try:
                    from .assets import stored_asset

                    stored_asset(asset_id)
                    checks.append({
                        "name": f"file:{param_name}",
                        "ok": True,
                        "detail": f"stored asset {asset_id}",
                    })
                except Exception as exc:  # noqa: BLE001 - refusal is the check text
                    checks.append({
                        "name": f"file:{param_name}",
                        "ok": False,
                        "detail": f"asset not available: {exc}",
                    })
                continue
            result = _file_check(raw, optional=optional)
            checks.append({
                "name": f"file:{param_name}",
                "ok": result["ok"],
                "detail": result["detail"],
            })
        # Any other asset:<id> reference on this node must also resolve.
        try:
            from .assets import iter_asset_refs, stored_asset

            node_refs = [
                (key, value)
                for (nid, key, value) in iter_asset_refs(spec)
                if nid == node_id
            ]
        except Exception:  # noqa: BLE001
            node_refs = []
        for key, value in node_refs:
            asset_id = value[len("asset:"):]
            try:
                stored_asset(asset_id)
                checks.append({
                    "name": f"asset:{key}",
                    "ok": True,
                    "detail": f"stored asset {asset_id}",
                })
            except Exception as exc:  # noqa: BLE001
                checks.append({
                    "name": f"asset:{key}",
                    "ok": False,
                    "detail": f"asset not available: {exc}",
                })
        if step.step_id == "docking.vina":
            ok, detail = _vina_executable(node.params)
            checks.append({
                "name": "executable",
                "ok": ok,
                "detail": detail,
            })
        node_reports.append({
            "node_id": node_id,
            "step_id": step.step_id,
            "ready": all(check["ok"] for check in checks),
            "checks": checks,
        })
    ready = (not errors) and all(node["ready"] for node in node_reports)
    return {
        "schema": "pharmaml-workflow-preflight/1",
        "valid": not errors,
        "errors": errors,
        "ready": ready,
        "topological_order": order,
        "node_count": len(spec.nodes),
        "spec_digest": spec.canonical_digest(),
        "initial_inputs": sorted(known_inputs),
        "nodes": node_reports,
        "notice": (
            "readiness report only: no step runs during preflight; "
            "dependency and executable checks describe this machine, "
            "not the machine that will run the graph"
        ),
    }
