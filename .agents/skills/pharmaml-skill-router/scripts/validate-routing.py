#!/usr/bin/env python3
"""Deterministic routing regression tests and example evaluation."""
from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path
from typing import Any

ROUTER_DIR = Path(__file__).resolve().parent.parent
ROOT = ROUTER_DIR.parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))


def _load_route_module():
    path = Path(__file__).resolve().parent / "route.py"
    spec = importlib.util.spec_from_file_location("pharmaml_skill_route", path)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


route_mod = _load_route_module()

# (case name, task, files, expected mandatory/selected skills, forbidden skills, ordered pair or None)
CASES: list[tuple[str, str, list[str], list[str], list[str], tuple[str, str] | None]] = [
    ("bug-fix-python", "Fix a simple Python bug in the backend route.", [],
     ["systematic-debugging", "test-driven-development", "verification-before-completion"],
     ["architecture-audit", "scientific-ml-validation", "ci-cd-recovery"],
     ("systematic-debugging", "test-driven-development")),
    ("new-backend-feature", "Add a small backend feature with a FastAPI endpoint and pytest coverage.", [],
     ["brainstorming", "writing-plans", "test-driven-development", "python-engineering", "verification-before-completion"],
     ["cheminformatics-validation", "desktop-release-qa"],
     ("brainstorming", "verification-before-completion")),
    ("architecture-change", "Change module architecture to remove a dependency cycle between backend layers.", [],
     ["architecture-audit", "writing-plans", "test-driven-development", "verification-before-completion"],
     ["desktop-release-qa", "cheminformatics-validation"],
     ("architecture-audit", "verification-before-completion")),
    ("security-review", "Perform a security review of local service authentication, file access, and subprocess use.", [],
     ["security-audit", "verification-before-completion"],
     ["scientific-ml-validation", "react-patterns"],
     ("security-audit", "verification-before-completion")),
    ("testing", "Run the regression test matrix and QA for changed Python modules.", [],
     ["regression-and-qa", "verification-before-completion"],
     ["scientific-ml-validation", "desktop-release-qa"],
     ("regression-and-qa", "verification-before-completion")),
    ("scientific-ml", "Modify a scientific ML workflow for QSAR training with leakage checks and cross-validation.", [],
     ["scientific-ml-validation", "python-engineering", "test-driven-development", "verification-before-completion"],
     ["desktop-release-qa", "ci-cd-recovery"],
     ("scientific-ml-validation", "python-engineering")),
    ("cheminformatics", "Validate a molecular descriptor workflow with invalid SMILES and duplicate structures.", [],
     ["cheminformatics-validation", "regression-and-qa"],
     ["architecture-audit", "ci-cd-recovery"],
     ("cheminformatics-validation", "regression-and-qa")),
    ("integration-problem", "Investigate an integration problem between the frontend client and FastAPI endpoint for jobs.", [],
     ["integration-audit", "systematic-debugging", "verification-before-completion"],
     ["scientific-ml-validation", "desktop-release-qa"],
     ("integration-audit", "systematic-debugging")),
    ("windows-release", "Prepare a Windows release with Tauri installer packaging and clean install verification.", [],
     ["desktop-release-qa", "verification-before-completion"],
     ["scientific-ml-validation", "cheminformatics-validation"],
     ("desktop-release-qa", "verification-before-completion")),
    ("docs-only", "Documentation only: update docs/skills routing guide for model training.", [],
     ["living-docs-governance"],
     ["scientific-ml-validation", "python-engineering", "desktop-release-qa", "test-driven-development"],
     None),
    ("docs-only-files", "Update the workflow guide", ["docs/skills/ROUTING_GUIDE.md"],
     ["living-docs-governance"],
     ["scientific-ml-validation", "python-engineering"],
     None),
    ("full-audit", "Run a full project audit of the repository.", [],
     ["architecture-audit", "integration-audit", "security-audit", "regression-and-qa", "performance-profiling"],
     ["desktop-release-qa", "python-engineering"],
     ("architecture-audit", "performance-profiling")),
    ("negative-ui-only", "Update chart colors in the React dashboard component.", [],
     ["react-patterns"],
     ["scientific-ml-validation", "python-engineering", "security-audit"],
     None),
    ("negative-no-match", "zzz qqq vvv", [], [], ["security-audit", "python-engineering"], None),
]

# Professional simulated tasks required by the implementation brief.
SIMULATED_TASKS = {
    "fix_simple_python_bug": "Fix a simple Python bug in the backend route.",
    "add_backend_feature": "Add a small backend feature with a FastAPI endpoint and pytest coverage.",
    "modify_scientific_ml": "Modify a scientific ML workflow for QSAR training with leakage checks and cross-validation.",
    "validate_descriptor_workflow": "Validate a molecular descriptor workflow with invalid SMILES and duplicate structures.",
    "investigate_integration": "Investigate an integration problem between the frontend client and FastAPI endpoint for jobs.",
    "security_review": "Perform a security review of local service authentication, file access, and subprocess use.",
    "prepare_windows_release": "Prepare a Windows release with Tauri installer packaging and clean install verification.",
    "docs_only": "Documentation only: update docs/skills routing guide for model training.",
}


def evaluate_cases() -> dict[str, Any]:
    errors: list[str] = []
    results: list[dict[str, Any]] = []
    registry = route_mod.load_registry()
    for name, task, files, expected, forbidden, ordered in CASES:
        plan = route_mod.route(task, files, registry)
        selected = [item["name"] for item in plan["skills"]]
        for skill in expected:
            if skill not in selected:
                errors.append(f"{name}: expected skill {skill} not selected (got {selected})")
        for skill in forbidden:
            if skill in selected:
                errors.append(f"{name}: forbidden skill {skill} selected (got {selected})")
        if ordered:
            left, right = ordered
            if left in selected and right in selected and selected.index(left) > selected.index(right):
                errors.append(f"{name}: expected {left} before {right}, got {selected}")
        results.append({
            "case": name, "classes": plan["task_classes"],
            "selected": selected, "roles": {i["name"]: i["role"] for i in plan["skills"]},
            "suppressed": plan["suppressed"], "ok": True,
        })
    # Every registry positive example selects that skill; negative examples do not.
    for skill in registry["skills"]:
        if not skill.get("enabled", True):
            continue
        for example in skill.get("positive_examples", []):
            selected = [i["name"] for i in route_mod.route(example, [], registry)["skills"]]
            if skill["name"] not in selected:
                errors.append(f"positive example for {skill['name']} did not select it: {example!r} (got {selected})")
        for example in skill.get("negative_examples", []):
            selected = [i["name"] for i in route_mod.route(example, [], registry)["skills"]]
            if skill["name"] in selected:
                errors.append(f"negative example for {skill['name']} selected it: {example!r}")
    # Conflict checks.
    conflict_plan = route_mod.route(
        "Use tdd-workflow and test-driven-development for this testing task.", [], registry)
    suppressed = {e["skill"] for e in conflict_plan["suppressed"]}
    if "tdd-workflow" not in suppressed:
        errors.append("conflict: tdd-workflow should yield to test-driven-development")
    if "test-driven-development" not in [i["name"] for i in conflict_plan["skills"]]:
        errors.append("conflict: test-driven-development should remain selected")
    sec_plan = route_mod.route(
        "Use security-review and security-audit for a security review of tokens.", [], registry)
    sec_suppressed = {e["skill"] for e in sec_plan["suppressed"]}
    if "security-review" not in sec_suppressed:
        errors.append("conflict: security-review should yield to security-audit")
    # Negative invocation must not activate a skill.
    neg_explicit = route_mod.route(
        "Documentation only: do not use scientific-ml-validation for this guide.", [], registry)
    if "scientific-ml-validation" in [i["name"] for i in neg_explicit["skills"]]:
        errors.append("negative invocation: 'do not use' activated scientific-ml-validation")
    # Simulated tasks produce non-empty ordered plans; docs-only stays minimal.
    for label, task in SIMULATED_TASKS.items():
        plan = route_mod.route(task, [], registry)
        names = [i["name"] for i in plan["skills"]]
        if not names:
            errors.append(f"simulated task {label}: no skills selected")
        if label == "docs_only" and any(
            n in names for n in ("scientific-ml-validation", "python-engineering", "test-driven-development")
        ):
            errors.append(f"simulated task docs_only selected unrelated skills: {names}")
    total = len(CASES) + len(registry["skills"])
    return {
        "cases": len(CASES),
        "registry_skills_evaluated": len(registry["skills"]),
        "errors": errors,
        "results": results,
        "simulated": {k: v for k, v in SIMULATED_TASKS.items()},
        "accuracy": 1.0 if not errors else None,
        "total_checks": total,
    }


def main() -> int:
    report = evaluate_cases()
    if "--json" in sys.argv:
        print(json.dumps(report, indent=2))
    else:
        print(f"routing validation: {report['cases']} task cases, "
              f"{report['registry_skills_evaluated']} registry example pairs, "
              f"{len(report['errors'])} error(s)")
        for error in report["errors"]:
            print(f"- {error}")
    return 1 if report["errors"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
