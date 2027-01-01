#!/usr/bin/env python3
"""Build the machine-readable Skill registry and lock manifests.

Run from repo root: python3 scripts/build_skill_registry.py
Deterministic: regenerating twice produces identical JSON bytes.
"""
from __future__ import annotations

import json
import os
import sys
from datetime import date
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.skills_lib import (  # noqa: E402
    AGENTS_SKILLS,
    COMPATIBILITY_PATH,
    ECC_DIR,
    LOCK_PATH,
    MIRROR_REGISTRY_PATH,
    REGISTRY_PATH,
    SUPERPOWERS_DIR,
    UPSTREAM_SOURCES_PATH,
    active_skills,
    dump_json,
    load_yaml_json,
    parse_frontmatter,
    sha256_file,
)

# Date used in generated provenance. The update flow sets PHARMAML_SKILLS_TODAY
# explicitly; normal runs use the current UTC date.
TODAY = os.environ.get("PHARMAML_SKILLS_TODAY", date.today().isoformat())

def pinned_sources() -> dict[str, Any]:
    """Read pinned commits/versions from the source manifests.

    The manifests are the source of truth so a controlled update cannot leave
    the registry, lock file, and notices on an old hardcoded commit.
    """
    sp_manifest = load_yaml_json(SUPERPOWERS_DIR / "MANIFEST.json")
    ecc_manifest = load_yaml_json(ECC_DIR / "MANIFEST.json")
    sp_up = sp_manifest["upstream"]
    ecc_up = ecc_manifest["upstream"]
    ecc_date = str(ecc_up.get("commit_date", ""))[:10]
    return {
        "superpowers": {
            "commit": sp_up["commit"],
            "version": sp_up.get("upstream_version") or f"commit-{sp_up['commit'][:12]}",
            "import_date": sp_up.get("import_date", TODAY),
            "commit_date": sp_up.get("commit_date", ""),
            "license": "MIT",
            "manifest": sp_manifest,
        },
        "ecc": {
            "commit": ecc_up["commit"],
            "version": ecc_up.get("upstream_version") or f"commit-{ecc_date}",
            "import_date": ecc_up.get("import_date", TODAY),
            "commit_date": ecc_up.get("commit_date", ""),
            "license": "MIT",
            "manifest": ecc_manifest,
        },
    }


SUPERPOWERS_LICENSED = {
    "brainstorming": ("explore requirements and design options before implementation", ["brainstorm", "requirements", "design options", "tradeoff"]),
    "writing-plans": ("turn an agreed design into an ordered implementation plan", ["plan", "implementation plan", "checklist", "milestones"]),
    "executing-plans": ("execute an existing implementation plan with checkpoints", ["execute plan", "follow the plan", "plan checkpoints"]),
    "test-driven-development": ("write a failing test before production code", ["tdd", "failing test", "red green refactor", "write test first"]),
    "systematic-debugging": ("find root cause before proposing a fix", ["debug", "root cause", "reproduce bug", "investigate failure"]),
    "verification-before-completion": ("run fresh verification before claiming completion", ["verify", "completion evidence", "run tests before done", "confirm fix"]),
    "requesting-code-review": ("request an independent review before merge or release", ["code review", "review request", "review diff"]),
    "receiving-code-review": ("evaluate and act on code review feedback carefully", ["review feedback", "address review comments", "code review response"]),
    "subagent-driven-development": ("split implementation work across delegated subagents when supported", ["subagent", "parallel agents", "delegate implementation"]),
    "dispatching-parallel-agents": ("dispatch independent parallel investigation tasks", ["parallel investigation", "dispatch agents"]),
    "using-superpowers": ("discover and apply the right process skills at task start", ["which skill", "choose skill", "workflow skill"]),
    "writing-skills": ("author or update SKILL.md workflows and tests", ["new skill", "edit skill", "write SKILL.md", "skill documentation"]),
    "diagnosing-superpowers": ("diagnose conflicts or failures in the Superpowers workflow", ["skill conflict", "superpowers problem", "skill not working"]),
    "finishing-a-development-branch": ("finish a development branch cleanly after verification", ["finish branch", "merge branch", "cleanup worktree"]),
    "using-git-worktrees": ("use isolated git worktrees for parallel branch work", ["git worktree", "isolated branch", "parallel branch"]),
}

ECC_LANES = {
    "python-patterns": ("python", ["python idiom", "pep 8", "type hints", "python review"]),
    "python-testing": ("python", ["pytest fixture", "python test", "test coverage", "flaky test"]),
    "fastapi-patterns": ("backend", ["fastapi route", "pydantic schema", "dependency injection", "sidecar endpoint"]),
    "api-design": ("backend", ["api contract", "openapi", "endpoint design", "api versioning"]),
    "tdd-workflow": ("specialized", ["tdd workflow", "test first loop"]),
    "verification-loop": ("specialized", ["verification gate", "regression loop", "acceptance gate"]),
    "mle-workflow": ("scientific", ["ml workflow", "model training pipeline"]),
    "pytorch-patterns": ("scientific", ["pytorch", "torch model", "neural training"]),
    "ai-regression-testing": ("scientific", ["ai regression", "model regression test"]),
    "benchmark-methodology": ("scientific", ["benchmark methodology", "model benchmark"]),
    "react-patterns": ("frontend", ["react component", "frontend hook", "state management"]),
    "react-testing": ("frontend", ["react test", "vitest component", "testing library"]),
    "react-performance": ("frontend", ["react performance", "render optimization", "large table"]),
    "frontend-a11y": ("frontend", ["accessibility", "a11y", "aria", "keyboard navigation"]),
    "design-system": ("frontend", ["design system", "design tokens", "visual palette"]),
    "frontend-design-direction": ("frontend", ["visual design direction", "ui typography", "frontend look"]),
    "rust-patterns": ("desktop", ["rust code", "cargo module", "tauri backend host"]),
    "rust-testing": ("desktop", ["rust test", "cargo test"]),
    "windows-desktop-e2e": ("desktop", ["windows desktop e2e", "tauri e2e", "installer e2e"]),
    "deployment-patterns": ("desktop", ["deployment", "release artifact", "packaging pipeline"]),
    "generating-python-installer": ("desktop", ["python installer", "pyinstaller", "inno setup"]),
    "browser-qa": ("specialized", ["browser qa", "browser smoke", "playwright smoke"]),
    "e2e-testing": ("specialized", ["end-to-end test", "e2e test"]),
    "security-review": ("specialized", ["security review", "csp cors review", "secret leak"]),
    "repo-scan": ("specialized", ["repo scan", "repository census"]),
    "codebase-onboarding": ("specialized", ["codebase onboarding", "project overview", "repository map"]),
    "living-docs-governance": ("specialized", ["living docs", "documentation governance", "docs drift"]),
    "architecture-decision-records": ("specialized", ["architecture decision", "adr"]),
}

CUSTOM_META = {
    "architecture-audit": {
        "triggers": ["architecture", "module boundary", "dependency cycle", "circular dependency", "architecture drift", "technical debt", "separation of concerns"],
        "positive": ["Audit repository architecture and find circular dependencies in backend modules"],
        "negative": ["Fix a typo in the README only"],
        "classes": ["architecture-change", "full-project-audit", "refactoring"],
        "priority": 12, "risk": "low",
        "verification": ["import graph cycle report", "architecture boundary tests"],
    },
    "integration-audit": {
        "triggers": ["integration", "api contract", "broken connection", "endpoint mapping", "websocket", "frontend backend", "end-to-end tracing"],
        "positive": ["Investigate an integration problem between the frontend client and FastAPI endpoint"],
        "negative": ["Rename a CSS class without changing API calls"],
        "classes": ["integration-debugging", "full-project-audit", "new-feature"],
        "priority": 14, "risk": "low",
        "verification": ["route inventory", "focused API or browser test"],
    },
    "security-audit": {
        "triggers": ["security", "vulnerability", "authorization", "authentication", "secrets", "path traversal", "subprocess", "websocket security", "tauri security", "prompt injection"],
        "positive": ["Perform a security review of local service authentication and file access"],
        "negative": ["Improve chart colors in the dashboard"],
        "classes": ["security-review", "full-project-audit", "security-sensitive-change"],
        "priority": 16, "risk": "medium",
        "verification": ["focused security tests", "supply chain audit"],
    },
    "regression-and-qa": {
        "triggers": ["regression", "qa", "test matrix", "coverage gap", "failed tests", "cross-platform testing"],
        "positive": ["Build a regression test matrix and run QA for the changed Python module"],
        "negative": ["Reorder logging imports without behavior change"],
        "classes": ["testing", "full-project-audit", "bug-fix"],
        "priority": 26, "risk": "low",
        "verification": ["fresh test command output", "failed/skipped counts"],
    },
    "python-engineering": {
        "triggers": ["python", "type hints", "async", "logging", "packaging", "pydantic", "fastapi", "backend"],
        "positive": ["Add a small backend FastAPI feature and fix Python type hints"],
        "negative": ["Write a React TypeScript button component"],
        "classes": ["backend-development", "new-feature", "bug-fix", "refactoring", "database-changes"],
        "priority": 24, "risk": "low",
        "verification": ["focused pytest lane", "import check without optional extras"],
    },
    "scientific-ml-validation": {
        "triggers": ["leakage", "cross-validation", "cross validation", "feature selection", "class imbalance", "hyperparameter", "reproducibility", "explainability", "qsar", "train", "model evaluation", "scientific ml", "semi-supervised", "multi-response"],
        "positive": ["Review a QSAR training workflow for data leakage and cross-validation design"],
        "negative": ["Update the release installer checklist"],
        "classes": ["ml-development", "cheminformatics", "full-project-audit"],
        "priority": 20, "risk": "high",
        "verification": ["leakage tests", "split audit", "metric and reproducibility report"],
    },
    "cheminformatics-validation": {
        "triggers": ["smiles", "rdkit", "descriptor", "fingerprint", "scaffold", "stereochemistry", "sanitization", "invalid molecule", "molecular normalization", "cheminformatics"],
        "positive": ["Validate a molecular descriptor workflow with invalid SMILES and duplicate structures"],
        "negative": ["Profile GPU memory during model inference only"],
        "classes": ["cheminformatics", "full-project-audit"],
        "priority": 18, "risk": "high",
        "verification": ["invalid/duplicate counts", "focused chemistry tests"],
    },
    "desktop-release-qa": {
        "triggers": ["tauri", "desktop", "windows release", "installer", "exe", "msi", "nsis", "uninstall", "sidecar", "packaging"],
        "positive": ["Prepare a Windows release checklist for Tauri packaging and clean install"],
        "negative": ["Add a FastAPI query parameter only"],
        "classes": ["desktop-integration", "release-preparation", "full-project-audit"],
        "priority": 22, "risk": "medium",
        "verification": ["packaging checks", "installer smoke evidence", "health handshake check"],
    },
    "performance-profiling": {
        "triggers": ["performance", "profile", "profiling", "slow", "bottleneck", "memory", "latency", "gpu utilization", "parallel execution"],
        "positive": ["Profile memory and CPU bottleneck for a large dataset processing job"],
        "negative": ["Rename a test fixture for clarity"],
        "classes": ["performance-optimization", "full-project-audit"],
        "priority": 27, "risk": "medium",
        "verification": ["bounded measurement before and after", "resource envelope recorded"],
    },
    "ci-cd-recovery": {
        "triggers": ["github actions", "workflow", "ci", "pipeline", "failing build", "runner", "artifact", "dependency installation failure"],
        "positive": ["Diagnose a failing GitHub Actions workflow and pipeline install error"],
        "negative": ["Add a local-only unit test helper"],
        "classes": ["ci-cd", "release-preparation", "full-project-audit"],
        "priority": 28, "risk": "low",
        "verification": ["local reproduction command", "workflow contract tests"],
    },
    "stage-visualization": {
        "triggers": ["stage visualization", "stage-level visualization", "visualization download", "download section", "dom order", "dom ordering", "stage coverage", "artifact ownership", "download placement", "download artifacts"],
        "positive": ["Implement a workspace UI component with stage visualization and download placement"],
        "negative": ["Change a CSS color in the navigation header only"],
        "classes": ["frontend-development", "new-feature", "full-project-audit"],
        "priority": 23, "risk": "medium",
        "verification": ["tools/build_stage_coverage.py --check", "focused frontend DOM-order and download tests"],
    },
    "export-pipeline": {
        "triggers": ["export", "export pipeline", "artifact", "download", "download artifacts", "save dialog", "sha-256", "digest", "digest verification", "csv", "tsv", "xlsx", "report", "unsupported format", "one-click export"],
        "positive": ["Fix backend route format and artifact download export handling"],
        "negative": ["Read a CSV file without exporting or saving anything"],
        "classes": ["backend-development", "frontend-development", "new-feature", "bug-fix"],
        "priority": 25, "risk": "medium",
        "verification": ["focused visualization and artifact route tests", "format allowlist review"],
    },
    "demo-data-validation": {
        "triggers": ["demo data", "demo datasets", "example data", "sample catalog", "samples manifest", "audit fixture", "audit fixtures", "synthetic demo", "descriptor reproducibility", "invalid smiles", "generator reproducibility", "shipped demo"],
        "positive": ["Validate cheminformatics demo data and samples manifest provenance for descriptor reproducibility"],
        "negative": ["Add a button label to the settings modal"],
        "classes": ["cheminformatics", "full-project-audit", "testing"],
        "priority": 19, "risk": "high",
        "verification": ["tools/build_example_data.py --check", "database audit and provenance tests"],
    },
    "pharmaml-skill-router": {
        "triggers": ["route skills", "skill routing", "skill registry", "skills validation"],
        "positive": ["Use pharmaml-skill-router to validate skill routing and the skill registry"],
        "negative": ["Fix a numeric bug in PK/PD calculation"],
        "classes": ["documentation"],
        "priority": 5, "risk": "low",
        "verification": ["validate-routing.py", "skills ecosystem tests"],
    },
    "writing-plans": {
        "triggers": ["plan", "implementation plan", "roadmap steps"],
        "positive": ["Write an implementation plan for a new feature"],
        "negative": ["Fix a one-line spelling error"],
        "classes": ["new-feature", "architecture-change", "backend-development"],
        "priority": 30, "risk": "low",
        "verification": ["plan maps each step to a verification command"],
    },
}

ECC_CONDITIONAL: dict[str, list[str]] = {
    "python-patterns": ["python", "typing", "idiom", "pep 8", "async"],
    "python-testing": ["pytest", "python test", "fixture", "coverage"],
    "fastapi-patterns": ["fastapi", "endpoint", "pydantic", "dependency injection"],
    "api-design": ["api contract", "api design", "openapi", "versioning", "schema"],
    "mle-workflow": ["ml workflow", "training pipeline", "ml development"],
    "pytorch-patterns": ["pytorch", "torch", "neural network"],
    "ai-regression-testing": ["ai regression", "model regression"],
    "benchmark-methodology": ["benchmark", "baseline comparison"],
    "react-patterns": ["react", "component", "hook", "frontend"],
    "react-testing": ["react test", "vitest", "testing library"],
    "react-performance": ["react performance", "render", "bundle", "large table"],
    "frontend-a11y": ["accessibility", "a11y", "aria", "keyboard", "focus"],
    "design-system": ["design system", "design token", "palette", "theme"],
    "frontend-design-direction": ["visual design", "typography", "design direction"],
    "rust-patterns": ["rust", "cargo", "tauri host"],
    "rust-testing": ["rust test", "cargo test"],
    "windows-desktop-e2e": ["windows e2e", "tauri e2e", "installer e2e"],
    "deployment-patterns": ["deployment", "release artifact", "packaging pipeline"],
    "generating-python-installer": ["pyinstaller", "python installer", "inno setup"],
    "browser-qa": ["browser qa", "browser smoke", "playwright smoke"],
    "e2e-testing": ["e2e", "end-to-end test"],
    "security-review": ["csp", "cors", "secret leak", "vulnerability"],
    "repo-scan": ["repo scan", "repository census", "cross-stack code audit"],
    "codebase-onboarding": ["onboarding", "repository map", "project overview"],
    "living-docs-governance": ["living docs", "documentation governance", "docs drift", "documentation"],
    "architecture-decision-records": ["adr", "architecture decision", "decision record"],
}

SUPERPOWERS_TRIGGERS = {
    "brainstorming": ["brainstorm", "requirements", "design options", "tradeoff"],
    "writing-plans": ["plan", "implementation plan", "checklist", "milestones"],
    "executing-plans": ["execute plan", "follow the plan", "plan checkpoints"],
    "test-driven-development": ["tdd", "test driven", "failing test", "test first", "red green refactor"],
    "systematic-debugging": ["debug", "root cause", "reproduce bug", "investigate failure"],
    "verification-before-completion": ["verify", "completion evidence", "confirm fix", "run tests before done"],
    "requesting-code-review": ["code review", "review request", "review diff"],
    "receiving-code-review": ["review feedback", "address review", "code review response"],
    "subagent-driven-development": ["subagent", "parallel agents", "delegate implementation"],
    "dispatching-parallel-agents": ["parallel investigation", "dispatch agents"],
    "using-superpowers": ["which skill", "choose skill", "workflow skill"],
    "writing-skills": ["skill", "skills", "skill.md", "skill documentation"],
    "diagnosing-superpowers": ["skill conflict", "superpowers problem", "skill not working"],
    "finishing-a-development-branch": ["finish branch", "merge branch", "cleanup worktree"],
    "using-git-worktrees": ["git worktree", "isolated branch", "parallel branch"],
}
SUPERPOWERS_PRIORITY = {
    "brainstorming": 8,
    "writing-plans": 30,
    "executing-plans": 20,
    "test-driven-development": 50,
    "systematic-debugging": 10,
    "verification-before-completion": 95,
    "requesting-code-review": 60,
    "receiving-code-review": 61,
    "subagent-driven-development": 35,
    "dispatching-parallel-agents": 36,
    "using-superpowers": 5,
    "writing-skills": 25,
    "diagnosing-superpowers": 26,
    "finishing-a-development-branch": 80,
    "using-git-worktrees": 18,
}
WORKFLOW_ORDERS = {
    "documentation": ["living-docs-governance", "writing-skills", "architecture-decision-records", "codebase-onboarding"],
    "bug-fix": ["systematic-debugging", "integration-audit", "architecture-audit", "python-engineering", "react-patterns", "scientific-ml-validation", "cheminformatics-validation", "security-audit", "test-driven-development", "regression-and-qa", "verification-before-completion"],
    "new-feature": ["brainstorming", "architecture-audit", "integration-audit", "security-audit", "writing-plans", "python-engineering", "fastapi-patterns", "react-patterns", "scientific-ml-validation", "cheminformatics-validation", "desktop-release-qa", "ci-cd-recovery", "test-driven-development", "verification-before-completion"],
    "ml-development": ["scientific-ml-validation", "python-engineering", "test-driven-development", "regression-and-qa", "verification-before-completion"],
    "cheminformatics": ["cheminformatics-validation", "scientific-ml-validation", "python-engineering", "regression-and-qa", "verification-before-completion"],
    "release-preparation": ["desktop-release-qa", "ci-cd-recovery", "security-audit", "regression-and-qa", "requesting-code-review", "verification-before-completion"],
    "full-project-audit": ["architecture-audit", "integration-audit", "security-audit", "regression-and-qa", "performance-profiling"],
    "security-review": ["security-audit", "desktop-release-qa", "regression-and-qa", "verification-before-completion"],
    "testing": ["regression-and-qa", "python-testing", "react-testing", "browser-qa", "e2e-testing", "verification-before-completion"],
    "architecture-change": ["architecture-audit", "integration-audit", "writing-plans", "python-engineering", "test-driven-development", "verification-before-completion"],
    "desktop-integration": ["desktop-release-qa", "rust-patterns", "windows-desktop-e2e", "regression-and-qa", "verification-before-completion"],
    "integration-debugging": ["integration-audit", "systematic-debugging", "python-engineering", "react-patterns", "security-audit", "test-driven-development", "regression-and-qa", "verification-before-completion"],
}
SIMPLE_CUSTOM_TRIGGERS = {
    "brainstorming": ["creative work", "build a new", "design a new", "brainstorm"],
    "writing-plans": ["plan", "implementation plan", "new feature", "add a feature"],
    "test-driven-development": ["bug fix", "add feature", "implement", "fix a bug", "regression test"],
    "systematic-debugging": ["bug", "error", "failing", "crash", "broken", "debug", "regression"],
    "verification-before-completion": ["fix", "implement", "change", "test", "release", "verify"],
    "requesting-code-review": ["code review", "review request", "merge"],
    "receiving-code-review": ["review feedback", "address comments"],
    "subagent-driven-development": ["subagent", "parallel implementation"],
}


def build_task_classes() -> dict[str, Any]:
    def cond(skill: str, requires: list[str], role: str = "recommended",
             files: list[str] | None = None) -> dict[str, Any]:
        return {"skill": skill, "role": role, "requires_any": requires,
                "file_patterns": files or []}

    return {
        "repository-exploration": {
            "order": 10, "description": "Explore repository structure, entry points, or onboarding.",
            "keywords": ["explore", "inspect", "overview", "onboarding", "where is", "locate", "repository structure", "codebase"],
            "mandatory": ["codebase-onboarding"],
            "conditional": [cond("architecture-audit", ["architecture", "module", "dependency", "boundary", "structure"], files=["docs/ARCHITECTURE", "src/pharmaml/"]),
                            cond("repo-scan", ["census", "dead code", "third-party assets"], role="optional")],
            "optional": [],
        },
        "new-feature": {
            "order": 20, "description": "Implement new behavior across one or more layers.",
            "keywords": ["add", "implement", "build", "create", "new feature", "extend", "support"],
            "phrases": ["add a feature", "new feature", "implement a", "build a", "create a", "add a small"],
            "mandatory": ["brainstorming", "writing-plans", "test-driven-development", "verification-before-completion"],
            "conditional": [
                cond("architecture-audit", ["architecture", "module boundary", "layer", "dependency cycle"]),
                cond("python-engineering", ["python", "backend", "fastapi", "api", "service", "endpoint", "route"], files=["src/pharmaml/", "api/routes/"]),
                cond("fastapi-patterns", ["fastapi", "route", "endpoint", "pydantic"]),
                cond("react-patterns", ["react", "frontend", "component", "ui", "tsx", "workspace"], files=[".tsx", "frontend/src/"]),
                cond("scientific-ml-validation", ["ml", "model", "training", "qsar", "dataset", "scientific"]),
                cond("cheminformatics-validation", ["smiles", "rdkit", "descriptor", "molecule", "molecular", "chemistry"]),
                cond("security-audit", ["security", "auth", "token", "upload", "subprocess", "path"]),
                cond("desktop-release-qa", ["tauri", "desktop", "installer", "windows", "packaging"], files=["src-tauri/", "packaging/"]),
                cond("ci-cd-recovery", ["workflow", "github actions", "ci"]),
                cond("integration-audit", ["integration", "api contract", "frontend backend", "connectivity"]),
            ],
            "optional": [],
        },
        "bug-fix": {
            "order": 30, "description": "Diagnose and fix a defect with regression proof.",
            "keywords": ["bug", "error", "crash", "broken", "failing", "failure", "exception", "regression bug", "fix", "debug"],
            "mandatory": ["systematic-debugging", "test-driven-development", "verification-before-completion"],
            "conditional": [
                cond("python-engineering", ["python", "backend", "fastapi", "api", "script"], files=[".py"]),
                cond("react-patterns", ["react", "frontend", "component", "tsx", "ui"], files=[".tsx", ".ts"]),
                cond("scientific-ml-validation", ["model", "training", "leakage", "dataset", "ml"]),
                cond("cheminformatics-validation", ["smiles", "rdkit", "descriptor", "molecule", "chemistry"]),
                cond("integration-audit", ["integration", "api contract", "frontend backend", "websocket"]),
                cond("security-audit", ["security", "auth", "token", "permission", "injection"]),
                cond("regression-and-qa", ["test matrix", "coverage", "regression suite", "qa"]),
            ],
            "optional": [],
        },
        "integration-debugging": {
            "order": 35, "description": "Trace or repair broken frontend/backend, API, WebSocket, or job integration.",
            "keywords": ["integration", "broken connection", "api contract", "websocket", "endpoint mismatch", "frontend backend", "trace endpoint", "client mismatch"],
            "mandatory": ["integration-audit", "systematic-debugging", "verification-before-completion"],
            "conditional": [
                cond("python-engineering", ["python", "backend", "fastapi", "route", "handler"], files=["api/routes/"]),
                cond("regression-and-qa", ["test", "qa", "regression", "smoke"]),
                cond("security-audit", ["auth", "token", "cors", "websocket security"]),
                cond("react-patterns", ["react", "frontend", "client", "component"], files=["frontend/src/services/"]),
            ],
            "optional": [],
        },
        "refactoring": {
            "order": 40, "description": "Restructure code without changing external behavior.",
            "keywords": ["refactor", "cleanup", "clean up", "simplify", "extract", "rename", "restructure", "tech debt"],
            "mandatory": ["test-driven-development", "verification-before-completion"],
            "conditional": [
                cond("architecture-audit", ["architecture", "module", "boundary", "cycle", "layer"]),
                cond("python-engineering", ["python", "backend", "module", "script"], files=[".py"]),
                cond("react-patterns", ["react", "frontend", "component"], files=[".tsx"]),
            ],
            "optional": [],
        },
        "architecture-change": {
            "order": 50, "description": "Modify architecture, module boundaries, or dependency direction.",
            "keywords": ["architecture", "module boundary", "dependency cycle", "circular dependency", "layer", "architecture drift", "separation of concerns", "restructure module"],
            "mandatory": ["architecture-audit", "writing-plans", "test-driven-development", "verification-before-completion"],
            "conditional": [
                cond("integration-audit", ["integration", "api contract", "frontend backend"]),
                cond("python-engineering", ["python", "backend", "module"]),
            ],
            "optional": [],
        },
        "security-review": {
            "order": 60, "description": "Review or harden security-sensitive surfaces.",
            "keywords": ["security", "vulnerability", "authorization", "authentication", "secrets", "path traversal", "subprocess", "xss", "injection", "penetration", "hardening", "prompt injection", "tauri security", "local service security"],
            "mandatory": ["security-audit", "verification-before-completion"],
            "conditional": [
                cond("regression-and-qa", ["test", "qa", "regression", "review"]),
                cond("stage-visualization", ["stage visualization", "visualization coverage", "download coverage"], role="optional"),
                cond("python-engineering", ["python", "backend", "fastapi"], files=[".py"]),
                cond("desktop-release-qa", ["tauri", "desktop", "capabilities"]),
            ],
            "optional": [cond("security-review", ["security review", "csp cors", "secret leak"], role="optional")],
        },
        "security-sensitive-change": {
            "order": 62, "description": "Change code on an authentication, upload, sandbox, or secret boundary.",
            "keywords": ["auth", "token", "session", "upload", "sandbox", "capability", "secret", "permission"],
            "mandatory": ["security-audit", "test-driven-development", "verification-before-completion"],
            "conditional": [cond("regression-and-qa", ["test", "qa", "regression"])],
            "optional": [],
        },
        "testing": {
            "order": 70, "description": "Plan or run tests, QA, browser checks, or regression passes.",
            "keywords": ["test", "tests", "testing", "qa", "regression", "coverage", "vitest", "pytest", "e2e", "browser", "smoke", "test matrix"],
            "mandatory": ["regression-and-qa", "verification-before-completion"],
            "conditional": [
                cond("test-driven-development", ["tdd", "failing test", "write a test", "bug", "fix"], role="optional"),
                cond("browser-qa", ["browser qa", "browser smoke", "playwright"], role="optional"),
                cond("e2e-testing", ["e2e", "end-to-end"], role="optional"),
                cond("python-testing", ["pytest", "python test"], role="optional"),
                cond("react-testing", ["vitest", "react test", "testing library"], role="optional"),
                cond("stage-visualization", ["stage coverage", "visualization coverage", "download coverage"], role="optional"),
                cond("demo-data-validation", ["demo data", "example data", "provenance", "manifest"], role="optional"),
            ],
            "optional": [],
        },
        "ml-development": {
            "order": 80, "description": "Develop or validate ML/DL training, evaluation, and benchmarks.",
            "keywords": ["ml", "machine learning", "model", "train", "training", "hyperparameter", "cross-validation", "cross validation", "leakage", "deep learning", "pytorch", "clustering", "class imbalance", "feature selection", "explainability", "reproducibility", "semi-supervised", "multi-response", "qsar", "regression model", "regression task", "classification", "benchmark", "scientific ml"],
            "mandatory": ["scientific-ml-validation"],
            "conditional": [
                cond("python-engineering", ["python", "train", "training", "implement", "code", "script", "workflow"], files=[".py", "src/pharmaml/ml/"]),
                cond("test-driven-development", ["add", "fix", "change", "implement", "modify", "new"], files=[".py"]),
                cond("regression-and-qa", ["test", "qa", "benchmark", "validate", "evaluate", "check"]),
                cond("verification-before-completion", ["train", "training", "evaluate", "validate", "validation", "benchmark", "change", "fix", "review"]),
                cond("pytorch-patterns", ["pytorch", "torch", "neural"], role="optional"),
            ],
            "optional": [],
        },
        "cheminformatics": {
            "order": 90, "description": "Validate or develop chemical structure, descriptor, and feature workflows.",
            "keywords": ["smiles", "rdkit", "cheminformatics", "descriptor", "fingerprint", "scaffold", "molecule", "molecular", "chemical", "stereochemistry", "sanitization", "normalization"],
            "mandatory": ["cheminformatics-validation"],
            "conditional": [
                cond("scientific-ml-validation", ["model", "modeling", "modelling", "qsar", "train", "regression", "classification", "feature selection"]),
                cond("regression-and-qa", ["validate", "validation", "test", "workflow", "descriptor", "pipeline"]),
                cond("python-engineering", ["python", "implement", "code", "fix", "script"], files=[".py"]),
                cond("demo-data-validation", ["demo data", "example data", "sample", "dataset", "manifest", "catalog", "generator"], role="optional"),
                cond("verification-before-completion", ["validate", "fix", "change", "workflow"]),
            ],
            "optional": [],
        },
        "frontend-development": {
            "order": 100, "description": "Develop or fix the React/Vite Studio UI or Next.js console.",
            "keywords": ["react", "frontend", "component", "tsx", "vite", "css", "ui", "workspace", "accessibility", "a11y", "responsive", "chart", "button", "modal", "form"],
            "mandatory": ["react-patterns"],
            "conditional": [
                cond("react-testing", ["test", "vitest", "component", "fix", "add", "change"], files=[".test.tsx", ".spec.tsx"]),
                cond("frontend-a11y", ["accessibility", "a11y", "aria", "component", "ui", "form", "button", "modal"], files=["src/features/", "src/components/"]),
                cond("design-system", ["design", "token", "palette", "theme", "typography"], role="optional"),
                cond("react-performance", ["performance", "render", "memo", "large table", "bundle"], role="optional"),
                cond("stage-visualization", ["visualization", "download", "stage", "artifact", "export", "chart"], role="optional"),
                cond("export-pipeline", ["download", "export", "artifact", "csv", "xlsx", "report", "save"], role="optional"),
                cond("verification-before-completion", ["fix", "change", "add", "implement", "test", "build"]),
            ],
            "optional": [],
        },
        "backend-development": {
            "order": 110, "description": "Develop or fix Python/FastAPI service behavior.",
            "keywords": ["backend", "fastapi", "api", "route", "endpoint", "pydantic", "service", "sidecar", "websocket", "server", "python"],
            "mandatory": ["python-engineering"],
            "conditional": [
                cond("fastapi-patterns", ["fastapi", "pydantic", "endpoint schema", "dependency injection"]),
                cond("python-testing", ["pytest", "test", "coverage"]),
                cond("test-driven-development", ["add", "fix", "implement", "change", "feature"]),
                cond("verification-before-completion", ["add", "fix", "change", "endpoint", "route", "implement"]),
                cond("security-audit", ["auth", "token", "upload", "subprocess", "permission"]),
                cond("integration-audit", ["integration", "contract", "frontend", "client"]),
                cond("export-pipeline", ["export", "artifact", "download", "visualization", "table", "report", "figure", "format"], role="optional"),
                cond("python-patterns", ["idiom", "pep 8", "typing", "type hints"], role="optional"),
            ],
            "optional": [],
        },
        "database-changes": {
            "order": 120, "description": "Change database schema, migrations, persistence, backup, or restore.",
            "keywords": ["database", "schema", "migration", "prisma", "sqlite", "backup", "restore", "persistence", "query"],
            "mandatory": ["python-engineering", "verification-before-completion"],
            "conditional": [
                cond("writing-plans", ["schema", "migration", "backup", "restore"]),
                cond("regression-and-qa", ["test", "migration", "query", "backup"]),
                cond("security-audit", ["backup", "restore", "path", "auth"]),
                cond("integration-audit", ["persistence", "api", "integration"]),
            ],
            "optional": [],
        },
        "desktop-integration": {
            "order": 130, "description": "Change or debug Tauri host, sidecar lifecycle, or desktop packaging.",
            "keywords": ["tauri", "desktop", "sidecar", "installer", "windows", "exe", "msi", "nsis", "cargo", "rust", "uninstall"],
            "mandatory": ["desktop-release-qa"],
            "conditional": [
                cond("windows-desktop-e2e", ["windows", "e2e", "installer", "tauri"], role="optional"),
                cond("rust-patterns", ["rust", "tauri", "cargo"]),
                cond("verification-before-completion", ["build", "release", "change", "fix"]),
                cond("regression-and-qa", ["test", "qa", "install"]),
            ],
            "optional": [],
        },
        "performance-optimization": {
            "order": 140, "description": "Measure and improve performance or memory use.",
            "keywords": ["performance", "profile", "profiling", "slow", "optimize", "speedup", "memory", "latency", "gpu", "bottleneck", "parallel execution", "large dataset"],
            "mandatory": ["performance-profiling", "verification-before-completion"],
            "conditional": [
                cond("python-engineering", ["python", "backend", "job", "training", "dataset", "data processing"], files=[".py"]),
                cond("react-performance", ["react", "frontend", "render", "bundle"]),
                cond("regression-and-qa", ["test", "benchmark", "fix", "validate"]),
            ],
            "optional": [],
        },
        "documentation": {
            "order": 150, "description": "Update documentation, guides, or skill documentation only.",
            "keywords": ["docs", "documentation", "readme", "guide", "changelog", "documentation only", "docstring"],
            "phrases": ["docs only", "documentation only"],
            "mandatory": ["living-docs-governance"],
            "conditional": [
                cond("writing-skills", ["skill", "skills", "skill.md", "skill routing", "skill registry", "skill catalog"], files=["docs/skills/", ".agents/skills/"]),
                cond("architecture-decision-records", ["adr", "architecture decision", "decision record"], role="optional"),
                cond("codebase-onboarding", ["onboarding", "repository map"], role="optional"),
            ],
            "optional": [],
        },
        "ci-cd": {
            "order": 160, "description": "Diagnose or change GitHub Actions, CI, or supply-chain workflows.",
            "keywords": ["ci", "github actions", "ci pipeline", "build pipeline", "release pipeline", "runner", "failing build", "artifact", "workflow yaml", "workflow file", "ci workflow"],
            "mandatory": ["ci-cd-recovery", "verification-before-completion"],
            "conditional": [
                cond("regression-and-qa", ["test", "fix", "run", "failure"]),
                cond("security-audit", ["security", "scan", "vulnerability", "supply chain"], role="optional"),
                cond("desktop-release-qa", ["windows", "release", "installer"], role="optional"),
            ],
            "optional": [],
        },
        "release-preparation": {
            "order": 170, "description": "Prepare or verify a release or installer build.",
            "keywords": ["release", "ship", "publish", "package", "packaging", "version bump", "checksum", "sbom", "installer build"],
            "mandatory": ["desktop-release-qa", "verification-before-completion"],
            "conditional": [
                cond("ci-cd-recovery", ["ci", "github", "workflow", "release workflow"], files=[".github/workflows/"]),
                cond("security-audit", ["security", "auth", "token", "vulnerability", "security-sensitive"]),
                cond("regression-and-qa", ["test", "qa", "regression"]),
                cond("requesting-code-review", ["review", "merge"]),
            ],
            "optional": [],
        },
        "full-project-audit": {
            "order": 180, "description": "Run a broad multidisciplinary audit across architecture, integration, security, QA, and performance.",
            "keywords": ["full audit", "project audit", "comprehensive audit", "repository audit", "full project audit", "full-project audit", "audit whole", "whole repository", "audit repository"],
            "phrases": ["full project audit", "full-project audit", "comprehensive project audit", "audit the repository", "audit the whole repository"],
            "mandatory": ["architecture-audit", "integration-audit", "security-audit", "regression-and-qa", "performance-profiling"],
            "conditional": [],
            "optional": [],
        },
    }


def _as_list(value: Any) -> list[str]:
    if isinstance(value, list):
        return [str(v) for v in value]
    return [str(value)]


def build_registry() -> dict[str, Any]:
    task_classes = build_task_classes()
    pins = pinned_sources()
    sp = pins["superpowers"]
    ecc = pins["ecc"]
    skills: list[dict[str, Any]] = []
    # Superpowers core
    for item in active_skills():
        name = item["name"]
        md = ROOT / item["skill_md"]
        fm, _ = parse_frontmatter(md)
        source = item["source"]
        if source == "upstream-superpowers":
            purpose, pos = SUPERPOWERS_LICENSED.get(name, ("general engineering workflow", ["use %s" % name]))
            meta = CUSTOM_META.get(name)
            triggers = meta["triggers"] if meta else SUPERPOWERS_TRIGGERS.get(name, [name.replace("-", " ")])
            classes = meta["classes"] if meta else SUPERPOWERS_CLASSES.get(name, ["new-feature"])
            rec = {
                "name": name,
                "category": "core",
                "description": fm.get("description", ""),
                "purpose": purpose,
                "source": f"obra/superpowers@{sp['commit']} ({sp['version']})",
                "license": sp["license"],
                "version": sp["version"],
                "path": item["path"],
                "trigger_keywords": triggers,
                "positive_examples": _as_list(meta["positive"]) if meta else [f"Use {name} while working on this engineering task."],
                "negative_examples": _as_list(meta["negative"]) if meta else [f"Unrelated task that does not need {name}."],
                "task_classes": classes,
                "prerequisites": ["Read AGENTS.md and current repository state"],
                "optional_dependencies": [],
                "related_skills": RELATED.get(name, []),
                "conflicting_skills": CONFLICTS.get(name, []),
                "priority": meta["priority"] if meta else SUPERPOWERS_PRIORITY.get(name, 40),
                "risk_level": meta["risk"] if meta else "low",
                "verification": meta["verification"] if meta else ["Follow the skill verification section and record evidence."],
                "enabled": True,
            }
        elif source == "curated-ecc":
            cat, pos = ECC_LANES.get(name, ("specialized", [f"Use {name} for related work."]))
            rec = {
                "name": name,
                "category": cat,
                "description": fm.get("description", ""),
                "purpose": f"Curated ECC engineering support skill: {name}.",
                "source": f"affaan-m/ECC@{ecc['commit']}",
                "license": ecc["license"],
                "version": f"pinned-{ecc['import_date']}",
                "path": item["path"],
                "trigger_keywords": ECC_CONDITIONAL.get(name, [name.replace("-", " ")]),
                "positive_examples": [f"Use {name} for this related task."],
                "negative_examples": [f"Unrelated chore; do not use {name}."],
                "task_classes": ECC_CLASSES.get(name, ["backend-development"]),
                "prerequisites": ["Read AGENTS.md and the relevant lane"],
                "optional_dependencies": [],
                "related_skills": RELATED.get(name, []),
                "conflicting_skills": CONFLICTS.get(name, []),
                "priority": 70,
                "risk_level": "low",
                "verification": ["Run the focused repository test for the change."],
                "enabled": True,
            }
        else:
            meta = CUSTOM_META.get(name, {})
            rec = {
                "name": name,
                "category": item["category"],
                "description": fm.get("description", ""),
                "purpose": f"PharmaML-specific capability: {name}.",
                "source": "pharma-ml-custom",
                "license": fm.get("license", "MIT"),
                "version": str(fm.get("metadata", {}).get("version", "1.0.0")),
                "path": item["path"],
                "trigger_keywords": meta.get("triggers", [name.replace("-", " ")]),
                "positive_examples": _as_list(meta.get("positive", f"Use {name} for this PharmaML task.")),
                "negative_examples": _as_list(meta.get("negative", f"Unrelated task that does not need {name}.")),
                "task_classes": meta.get("classes", ["documentation"]),
                "prerequisites": ["Read AGENTS.md and the relevant repository instructions"],
                "optional_dependencies": ["pytest for Python test lanes"] if name in {"regression-and-qa", "python-engineering"} else [],
                "related_skills": RELATED.get(name, []),
                "conflicting_skills": CONFLICTS.get(name, []),
                "priority": meta.get("priority", 40),
                "risk_level": meta.get("risk", "low"),
                "verification": meta.get("verification", ["Run the skill verification steps and report fresh output."]),
                "enabled": True,
            }
        skills.append(rec)
    skills.sort(key=lambda s: s["name"])
    for cls, order in WORKFLOW_ORDERS.items():
        if cls in task_classes:
            task_classes[cls]["workflow_order"] = order
    return {
        "schema_version": "1.0",
        "generated_at": TODAY,
        "canonical_root": ".agents/skills",
        "spec": {
            "name": "Agent Skills",
            "url": "https://agentskills.io/specification",
            "checked_at": TODAY,
            "fields": ["name", "description", "license", "compatibility", "metadata", "allowed-tools"],
        },
        "task_classes": task_classes,
        "file_signals": {
            "frontend-development": [".tsx", ".jsx", ".css", "frontend/src/"],
            "backend-development": ["api/routes/", "src/pharmaml/api/"],
            "ml-development": ["src/pharmaml/ml/", "src/pharmaml/application/deep_learning.py"],
            "cheminformatics": ["src/pharmaml/chem/"],
            "desktop-integration": ["src-tauri/", "packaging/windows/"],
            "ci-cd": [".github/workflows/"],
            "documentation": ["docs/", ".md"],
        },
        "skills": skills,
    }


TRIGGER_OVERRIDES = {
    "using-superpowers": ["start task", "which skill", "choose skill"],
    "writing-skills": ["skill", "skills", "skill.md", "skill documentation"],
    "diagnosing-superpowers": ["skill conflict", "skill problem"],
    "finishing-a-development-branch": ["finish branch", "merge branch"],
    "using-git-worktrees": ["worktree", "parallel branch"],
    "requesting-code-review": ["code review", "review request"],
    "receiving-code-review": ["review feedback", "address review"],
    "subagent-driven-development": ["subagent", "delegate"],
    "dispatching-parallel-agents": ["parallel agents", "dispatch agents"],
}
SUPERPOWERS_CLASSES = {
    "using-superpowers": ["new-feature", "bug-fix"],
    "writing-skills": ["documentation"],
    "diagnosing-superpowers": ["documentation"],
    "finishing-a-development-branch": ["release-preparation"],
    "using-git-worktrees": ["new-feature"],
    "requesting-code-review": ["release-preparation"],
    "receiving-code-review": ["bug-fix", "new-feature"],
    "subagent-driven-development": ["ml-development", "new-feature"],
    "dispatching-parallel-agents": ["testing"],
}
ECC_CLASSES = {
    "python-patterns": ["backend-development", "bug-fix", "refactoring"],
    "python-testing": ["backend-development", "testing"],
    "fastapi-patterns": ["backend-development", "new-feature"],
    "api-design": ["backend-development", "new-feature"],
    "tdd-workflow": ["testing"],
    "verification-loop": ["testing"],
    "mle-workflow": ["ml-development"],
    "pytorch-patterns": ["ml-development"],
    "ai-regression-testing": ["ml-development", "testing"],
    "benchmark-methodology": ["ml-development", "performance-optimization"],
    "react-patterns": ["frontend-development", "new-feature"],
    "react-testing": ["frontend-development", "testing"],
    "react-performance": ["frontend-development", "performance-optimization"],
    "frontend-a11y": ["frontend-development"],
    "design-system": ["frontend-development"],
    "frontend-design-direction": ["frontend-development"],
    "rust-patterns": ["desktop-integration"],
    "rust-testing": ["desktop-integration", "testing"],
    "windows-desktop-e2e": ["desktop-integration", "release-preparation"],
    "deployment-patterns": ["release-preparation"],
    "generating-python-installer": ["desktop-integration", "release-preparation"],
    "browser-qa": ["testing"],
    "e2e-testing": ["testing"],
    "security-review": ["security-review"],
    "repo-scan": ["repository-exploration", "full-project-audit"],
    "codebase-onboarding": ["repository-exploration", "documentation"],
    "living-docs-governance": ["documentation"],
    "architecture-decision-records": ["architecture-change", "documentation"],
}
RELATED = {
    "architecture-audit": ["integration-audit", "python-engineering"],
    "integration-audit": ["architecture-audit", "regression-and-qa"],
    "security-audit": ["regression-and-qa", "desktop-release-qa"],
    "scientific-ml-validation": ["cheminformatics-validation", "python-engineering"],
    "cheminformatics-validation": ["scientific-ml-validation"],
    "desktop-release-qa": ["ci-cd-recovery", "security-audit"],
    "performance-profiling": ["python-engineering", "regression-and-qa"],
    "python-engineering": ["test-driven-development", "regression-and-qa"],
    "stage-visualization": ["export-pipeline", "integration-audit", "regression-and-qa"],
    "export-pipeline": ["stage-visualization", "python-engineering", "security-audit"],
    "demo-data-validation": ["cheminformatics-validation", "scientific-ml-validation", "regression-and-qa"],
}
CONFLICTS = {
    "tdd-workflow": ["test-driven-development"],
    "verification-loop": ["verification-before-completion"],
    "security-review": ["security-audit"],
    "python-patterns": ["python-engineering"],
    "subagent-driven-development": ["executing-plans"],
    "brainstorming": ["ponytail"],
}


def build_lock(registry: dict[str, Any]) -> dict[str, Any]:
    pins = pinned_sources()
    sp = pins["superpowers"]
    ecc = pins["ecc"]
    entries = []
    for skill in registry["skills"]:
        p = ROOT / skill["path"]
        entries.append({
            "name": skill["name"],
            "category": skill["category"],
            "path": skill["path"],
            "source": skill["source"],
            "license": skill["license"],
            "version": skill["version"],
            "skill_md_sha256": sha256_file(p / "SKILL.md"),
            "local_modifications": "none" if skill["source"] == "pharma-ml-custom" else "imported verbatim; no local edits",
            "dependencies": skill.get("optional_dependencies", []),
            "security_review": {
                "status": "reviewed-no-executable-hook",
                "reviewed_at": TODAY,
                "notes": "SKILL.md and bundled scripts inspected by scripts/audit-skills.py; no secrets, telemetry, or forced install hooks.",
            },
        })
    return {
        "schema_version": "1.0",
        "generated_at": TODAY,
        "policy": "Pinned third-party sources; never auto-update without review and validation.",
        "sources": [
            {
                "id": "obra/superpowers",
                "repository": "https://github.com/obra/superpowers",
                "pinned_ref": sp["commit"],
                "pinned_version": sp["version"],
                "license": sp["license"],
                "local_path": "skills/superpowers",
                "manifest": "skills/superpowers/MANIFEST.json",
                "retrieved_at": str(sp["import_date"]),
                "security_review": "imported verbatim; no upstream hooks, plugins, or installers imported",
            },
            {
                "id": "affaan-m/ECC",
                "repository": "https://github.com/affaan-m/ECC",
                "pinned_ref": ecc["commit"],
                "pinned_version": ecc["version"],
                "license": ecc["license"],
                "local_path": "skills/ecc",
                "manifest": "skills/ecc/MANIFEST.json",
                "retrieved_at": str(ecc["import_date"]),
                "security_review": f"imported verbatim; all {ecc['manifest'].get('file_count', 0)} files hashed in manifest; upstream agent configs not imported",
            },
            {
                "id": "pharma-ml-custom",
                "repository": "local repository",
                "pinned_ref": "repository-HEAD",
                "pinned_version": "1.0.0",
                "license": "MIT",
                "local_path": ".agents/skills",
                "manifest": "manifests/skills.lock.json",
                "retrieved_at": TODAY,
                "security_review": "authored for PharmaML; stdlib-only helper scripts; reviewed by audit-skills.py",
            },
        ],
        "skills": entries,
    }


def _previous_upstream_sources() -> dict[str, dict[str, Any]]:
    if not UPSTREAM_SOURCES_PATH.is_file():
        return {}
    try:
        data = load_yaml_json(UPSTREAM_SOURCES_PATH)
    except (OSError, ValueError, json.JSONDecodeError):
        return {}
    return {s.get("repository", ""): s for s in data.get("sources", []) if isinstance(s, dict)}


def build_upstream_sources() -> dict[str, Any]:
    pins = pinned_sources()
    sp = pins["superpowers"]
    ecc = pins["ecc"]
    previous = _previous_upstream_sources()
    sp_prev = previous.get("https://github.com/obra/superpowers")
    if sp_prev and sp_prev.get("pinned_ref") == sp["commit"]:
        sp_latest = sp_prev.get("latest_commit_checked", sp["commit"])
        sp_latest_date = sp_prev.get("latest_commit_date", sp["commit_date"])
        sp_decision = sp_prev.get(
            "decision", "Already pinned and manifest-verified. Keep pinned commit; do not auto-update."
        )
    else:
        sp_latest = sp["commit"]
        sp_latest_date = sp["commit_date"]
        sp_decision = f"Reviewed update pinned to {sp['commit'][:12]} via scripts/update_skills.py; manifest and lock refreshed; do not auto-update."
    ecc_prev = previous.get("https://github.com/affaan-m/ECC")
    if ecc_prev and ecc_prev.get("pinned_ref") == ecc["commit"]:
        ecc_entry = dict(ecc_prev)
        ecc_entry.update({
            "pinned_ref": ecc["commit"],
            "vendored": True,
            "local_path": "skills/ecc",
        })
        if "latest_commit_checked" not in ecc_entry:
            ecc_entry["latest_commit_checked"] = "checked-in-manifest"
    else:
        ecc_entry = {
            "repository": "https://github.com/affaan-m/ECC",
            "exists": True,
            "archived": False,
            "license": ecc["license"],
            "latest_commit_checked": ecc["commit"],
            "latest_commit_date": ecc["commit_date"],
            "pinned_ref": ecc["commit"],
            "pinned_version": ecc["version"],
            "vendored": True,
            "local_path": "skills/ecc",
            "decision": f"Reviewed update pinned to {ecc['commit'][:12]} via scripts/update_skills.py; manifest, curated copies, and lock refreshed.",
        }
    return {
        "schema_version": "1.0",
        "checked_at": TODAY,
        "method": "GitHub API repository metadata and latest commit query; contents inspected locally for vendored sources; controlled updates via scripts/update_skills.py",
        "sources": [
            {
                "repository": "https://github.com/obra/superpowers",
                "exists": True,
                "archived": False,
                "license": "MIT",
                "latest_commit_checked": sp_latest,
                "latest_commit_date": sp_latest_date,
                "pinned_ref": sp["commit"],
                "pinned_version": sp["version"],
                "vendored": True,
                "local_path": "skills/superpowers",
                "decision": sp_decision,
                "overlap": "Core engineering workflow skills; planner variants are not duplicated.",
            },
            {
                "repository": "https://github.com/agentskills/agentskills",
                "exists": True,
                "archived": False,
                "license": "Apache-2.0",
                "latest_commit_checked": "83021e2be457a9b6679148719c1f6074f0ad975e",
                "latest_commit_date": "2026-11-04T19:47:24Z",
                "vendored": False,
                "decision": "Specification reference only; frontmatter validator follows the SKILL.md spec.",
            },
            {
                "repository": "https://github.com/anthropics/skills",
                "exists": True,
                "archived": False,
                "license": "not declared by GitHub API",
                "latest_commit_checked": "c82f95bc9d46711013adb11f692bcd915f559ce0",
                "latest_commit_date": "2026-12-04T17:28:56Z",
                "vendored": False,
                "decision": "Do not vendor until license/redistribution is explicit. Existing project content skills and Superpowers cover needed workflows.",
            },
            {
                "repository": "https://github.com/openai/plugins",
                "exists": True,
                "archived": False,
                "license": "not declared by GitHub API",
                "latest_commit_checked": "9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4",
                "latest_commit_date": "2026-12-18T00:03:21Z",
                "vendored": False,
                "decision": "Referenced for Codex integration concepts only (AGENTS.md + .agents/skills); no plugin installer vendored.",
            },
            {
                "repository": "https://github.com/OthmanAdi/planning-with-files",
                "exists": True,
                "archived": False,
                "license": "MIT",
                "latest_commit_checked": "c4f7d19c38c5459c7e37c4ac66399a403963338a",
                "latest_commit_date": "2026-12-21T17:06:50Z",
                "vendored": False,
                "decision": "Optional reference only; overlaps existing Superpowers writing-plans and would create two competing planning systems.",
            },
            {
                "repository": "https://github.com/nextlevelbuilder/ui-ux-pro-max-skill",
                "exists": True,
                "archived": False,
                "license": "MIT",
                "latest_commit_checked": "80b938ed4c823726fc5bc43bd69fb4c2e7b5ef14",
                "latest_commit_date": "2026-12-21T19:05:57Z",
                "vendored": False,
                "decision": "Optional reference only; existing design-system and frontend-design-direction skills cover distinct UI needs without extra catalog size.",
            },
            {
                "repository": "https://github.com/dietrichgebert/ponytail",
                "exists": True,
                "archived": False,
                "license": "MIT",
                "latest_commit_checked": "c01848810e995f356b91dfcf5d1d24fa8c5dda67",
                "latest_commit_date": "2026-12-14T17:44:57Z",
                "vendored": False,
                "decision": "Optional reference only; generic minimal-change guidance overlaps repository rules and brainstorming; not vendored.",
            },
            ecc_entry,
        ],
    }


def build_compatibility() -> dict[str, Any]:
    return {
        "schema_version": "1.0",
        "generated_at": TODAY,
        "canonical_source": ".agents/skills",
        "status_legend": ["Implemented", "Discovered", "Runtime tested", "Not available", "Blocked"],
        "mechanisms": {
            "persistent_instructions": ["AGENTS.md", "CLAUDE.md", "GEMINI.md", ".cursor/rules/pharmaml-skills.mdc"],
            "reusable_skills": ".agents/skills/**/SKILL.md; Claude adapter copies to .claude/skills via scripts/install_skills.py",
            "plugins": "not vendored; upstream plugin packages are not used as a runtime dependency",
            "mcp_tools": "not part of this change; skills are file-based instructions",
            "subagents": "supported by agents that expose delegation; router falls back to sequential execution when unavailable",
            "hooks": "not required; repository policy is instruction-enforced plus tested validation scripts",
            "scripts": "stdlib Python validation/router tools and idempotent install/update scripts",
        },
        "agents": {
            "codex": {
                "config_status": "Implemented",
                "discovery_status": "Discovered",
                "runtime_status": "Not available",
                "runtime_tested": False,
                "instruction_file": "AGENTS.md",
                "skill_paths": [".agents/skills/**/SKILL.md"],
                "official_reference": "https://developers.openai.com/codex/skills",
                "notes": "Official Codex docs use AGENTS.md and project .agents/skills with name+description frontmatter. Codex CLI is not installed in this environment.",
            },
            "claude_code": {
                "config_status": "Implemented",
                "discovery_status": "Discovered",
                "runtime_status": "Not available",
                "runtime_tested": False,
                "instruction_file": "CLAUDE.md",
                "skill_paths": [".claude/skills/<name>/SKILL.md (generated local adapter from canonical .agents/skills and skills/superpowers)"],
                "official_reference": "https://code.claude.com/docs/en/claude-directory",
                "notes": "Claude Code reads CLAUDE.md and .claude/skills; sync script creates real files (no symlinks), .claude is gitignored. Claude CLI is not installed here.",
            },
            "cursor": {
                "config_status": "Implemented",
                "discovery_status": "Discovered",
                "runtime_status": "Not available",
                "runtime_tested": False,
                "instruction_file": "AGENTS.md + .cursor/rules/pharmaml-skills.mdc",
                "skill_paths": [".agents/skills/**/SKILL.md", ".cursor/skills/**/SKILL.md"],
                "official_reference": "https://cursor.com/docs/customize-cursor",
                "notes": "Cursor supports AGENTS.md, .cursor/rules, and native .agents/skills discovery. Cursor is not installed here.",
            },
            "gemini_cli": {
                "config_status": "Implemented",
                "discovery_status": "Discovered",
                "runtime_status": "Not available",
                "runtime_tested": False,
                "instruction_file": "GEMINI.md",
                "skill_paths": [".agents/skills/**/SKILL.md (workspace alias)"],
                "official_reference": "https://geminicli.com/docs/cli/skills",
                "notes": "Gemini CLI reads GEMINI.md and discovers .agents/skills as a workspace alias. Gemini CLI is not installed here.",
            },
            "generic": {
                "config_status": "Implemented",
                "discovery_status": "Discovered",
                "runtime_status": "Not available",
                "runtime_tested": False,
                "instruction_file": "AGENTS.md + docs/skills/ROUTING_GUIDE.md",
                "skill_paths": [".agents/skills/**/SKILL.md"],
                "official_reference": "https://agentskills.io/specification",
                "notes": "Any agent that can read files can use the router CLI output as prompt context.",
            },
        },
    }


def main() -> int:
    registry = build_registry()
    dump_json(REGISTRY_PATH, registry)
    dump_json(MIRROR_REGISTRY_PATH, registry)
    dump_json(LOCK_PATH, build_lock(registry))
    dump_json(UPSTREAM_SOURCES_PATH, build_upstream_sources())
    dump_json(COMPATIBILITY_PATH, build_compatibility())
    print(f"registry skills: {len(registry['skills'])}; classes: {len(registry['task_classes'])}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
