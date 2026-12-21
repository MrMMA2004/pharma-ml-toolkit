#!/usr/bin/env python3
"""skill_router — the tested skill-selection command router (part23 Stage E, §8.2).

Selects the relevant skills BEFORE an engineering action, per the routing
table documented in AGENTS.md. This is the HOOK-ENFORCED half of the skill
system; the mandatory workflow itself (read the complete SKILL.md, follow
its workflow, use its testing requirements, record what was used) is
INSTRUCTION-ENFORCED through AGENTS.md.

Usage:
  python3 scripts/skill_router.py "task description ..."
  python3 scripts/skill_router.py --list
  python3 scripts/skill_router.py --lanes

Output: the matched lane(s), the ECC skills to read (path = the
Windows-compatible .agents/skills/ real-file copy; the verbatim upstream
source of truth lives at skills/ecc/<name>/), the relevant Superpowers
process skills (part27 Phase 3; verbatim upstream v7.0.2 import at
skills/superpowers/<name>/ — read directly from the import tree), any
relevant project skills, and the workflow reminder. Selection is
keyword-based and deterministic.
"""
from __future__ import annotations

import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent

# task lane -> (keywords, ecc skills, superpowers skills, project skills)
# The ECC skills listed here are exactly the curated .agents/skills/ copies.
# The superpowers skills (part27 Phase 3) are the upstream process
# methodology (brainstorm → plan → implement TDD → debug systematically →
# verify before claiming done) imported verbatim at skills/superpowers/;
# they ride ALONGSIDE the ECC/project skills and never replace them.
LANES: dict[str, dict] = {
    "python-backend": {
        # part29 Phase J: the export-pipeline and performance-profiling
        # project skills join the backend lane (export/CSV/TSV/XLSX and
        # startup/profiling recall words added).
        "keywords": ["python", "backend", "fastapi", "api", "route", "schema",
                     "pydantic", "service", "sidecar", "pytest",
                     " export ", "csv", "tsv", "xlsx", "digest",
                     "startup", "profil", "cold start", "import time"],
        "ecc": ["python-patterns", "python-testing", "fastapi-patterns", "api-design"],
        "superpowers": ["brainstorming", "writing-plans", "executing-plans",
                        "test-driven-development", "systematic-debugging"],
        "project": ["pharmaml-export-pipeline", "pharmaml-performance-profiling"],
    },
    "ml-scientific": {
        # r734 (part31 Phase 8): the demo-data-validation project skill
        # joins the lane (demo-data / sample-catalog recall words added).
        "keywords": ["ml", "machine learning", "model", "training", "dataset",
                     "torch", "pytorch", "regression", "classification", "docking",
                     "molecular", "descriptor", "qsar", "benchmark", "scientific",
                     "predict", "split", "overfit", "leakage", "cancel",
                     "demo data", "sample catalog", "smiles validation", "data audit"],
        "ecc": ["mle-workflow", "pytorch-patterns", "ai-regression-testing",
                "benchmark-methodology"],
        "superpowers": ["brainstorming", "writing-plans",
                        "subagent-driven-development",
                        "test-driven-development", "systematic-debugging",
                        "verification-before-completion"],
        "project": ["pharmaml-ml-debugging", "pharmaml-demo-data-validation"],
    },
    "react-frontend": {
        # part28 Phase 2 — the smallest useful route fix: the design-system
        # and frontend-design-direction ECC skills join the react lane (a
        # design/visual task previously matched react-frontend only through
        # the "frontend" keyword and never surfaced its design guidance).
        # Keywords "design", "visual", "palette", "typograph", "token"
        # scope the lane to explicit design work.
        # part29 Phase J: the i18n-fa-rtl and design-themes project skills
        # join the lane (persian/rtl/i18n/theme recall words added).
        "keywords": ["react", "frontend", "component", "vitest", "tsx", "vite",
                     "chart", "plotly", "css", "responsive", "ui", "workspace",
                     "design", "visual", "palette", "typograph",
                     "persian", "farsi", " fa ", "rtl", "localization",
                     "i18n", "translation", "bilingual", "theme",
                     "dom order", "download section", "stage-level",
                     "coverage matrix", "visualization coverage"],
        "ecc": ["react-patterns", "react-testing", "react-performance",
                "frontend-a11y", "design-system", "frontend-design-direction"],
        "superpowers": ["brainstorming", "writing-plans", "executing-plans",
                        "test-driven-development", "systematic-debugging"],
        "project": ["pharmaml-i18n-fa-rtl", "pharmaml-design-themes",
                    "pharmaml-stage-visualization"],
    },
    "tauri-rust": {
        # part29 Phase J: the tauri-windows-debugging and hardware-telemetry
        # project skills join the lane (telemetry/sensor recall words added).
        "keywords": ["tauri", "rust", "cargo", "desktop", "window", "sidecar",
                     "inno", "installer", "exe", "msi",
                     "telemetry", "temperature", "sensor", "cpu", "wmi",
                     "hardware"],
        "ecc": ["rust-patterns", "rust-testing", "windows-desktop-e2e"],
        "superpowers": ["brainstorming", "writing-plans", "executing-plans",
                        "test-driven-development", "systematic-debugging"],
        "project": ["pharmaml-tauri-windows-debugging",
                    "pharmaml-hardware-telemetry"],
    },
    "testing-qa": {
        "keywords": ["test", "testing", "qa", "e2e", "end-to-end", "verification",
                     "gate", "acceptance", "regression", "browser"],
        "ecc": ["tdd-workflow", "verification-loop", "e2e-testing", "browser-qa"],
        "superpowers": ["test-driven-development", "systematic-debugging",
                        "verification-before-completion",
                        "receiving-code-review",
                        "dispatching-parallel-agents"],
        "project": ["agent-browser"],
    },
    "security": {
        "keywords": ["security", "csp", "cors", "token", "secret", "leak",
                     "vulnerability", "threat", "penetration"],
        "ecc": ["security-review"],
        "superpowers": ["systematic-debugging"],
        "project": [],
    },
    "release-packaging": {
        "keywords": ["release", "publish", "package", "packaging", "zip",
                     "deployment", "ship", "version", "checksums", "sbom"],
        "ecc": ["deployment-patterns", "generating-python-installer",
                "windows-desktop-e2e"],
        "superpowers": ["verification-before-completion",
                        "requesting-code-review",
                        "finishing-a-development-branch",
                        "using-git-worktrees"],
        "project": [],
    },
    "docs-repository": {
        # part29 Phase J: the scratch-hygiene project skill joins the lane
        # (scratch/dedup recall words added).
        "keywords": ["docs", "documentation", "repository", "audit", "inventory",
                     "census", "worklog", "changelog", "onboarding", "adr",
                     "decision", "reorganiz", "traceability",
                     "scratch", "hygiene", "dedup", "duplicate"],
        "ecc": ["repo-scan", "codebase-onboarding", "living-docs-governance",
                "architecture-decision-records"],
        "superpowers": ["writing-skills", "using-superpowers",
                        "diagnosing-superpowers"],
        "project": ["pharmaml-scratch-hygiene"],
    },
    "content": {
        "keywords": ["document", "docx", "pdf", "xlsx", "spreadsheet", "slides",
                     "pptx", "chart", "image", "transcribe", "speech", "voice",
                     "chatbot", "summar"],
        "ecc": [],
        "project": ["docx", "pdf", "xlsx", "pptx", "charts", "image-generation",
                    "image-search", "ASR", "TTS", "LLM", "VLM"],
    },  # (no superpowers process skills: the content lane is document/media
        # production, not engineering methodology — the part27 Phase 3 rule
        # is "only relevant Superpowers skills" along each lane)
    # part24 Stage 14 — the tenth workspace's dedicated lane. Keywords
    # use space-padded short forms (" ast ", " mic ", " amr ") so the
    # substring match stays word-scoped (no "dynamic"-style false
    # positives on the mic/ast abbreviations).
    "bacteriology-amr": {
        "keywords": ["bacteriology", "microbiology", "organism", "isolate",
                     "antibiotic", " antibiogram", "antibiogram", "breakpoint",
                     "resistome", "amrfinder", "resfinder", "mdr", "xdr", "pdr",
                     "mrsa", "vre", "esbl", "cre", "crab", "crpa",
                     " ast ", " mic ", " amr ", "eucast", "clsi"],
        "ecc": ["python-patterns", "python-testing", "fastapi-patterns",
                "api-design", "mle-workflow", "ai-regression-testing",
                "benchmark-methodology", "react-patterns", "react-testing",
                "frontend-a11y", "security-review", "verification-loop",
                "repo-scan", "living-docs-governance"],
        "superpowers": ["brainstorming", "test-driven-development",
                        "systematic-debugging",
                        "verification-before-completion"],
        "project": ["microbiology-amr"],
    },
}

WORKFLOW_REMINDER = (
    "MANDATORY WORKFLOW (AGENTS.md): (1) identify the current task; "
    "(2) select the relevant skill(s) — this router's output; "
    "(3) read the COMPLETE relevant SKILL.md before acting; "
    "(4) follow its workflow and constraints; "
    "(5) use its testing and verification requirements; "
    "(6) RECORD which skills were used for the task."
)


def select(task: str) -> list[str]:
    t = " " + task.lower() + " "
    matched = []
    for lane, spec in LANES.items():
        if any(k in t for k in spec["keywords"]):
            matched.append(lane)
    return matched


def render(task: str) -> str:
    lanes = select(task)
    out = [f"task: {task!r}"]
    if not lanes:
        out.append("no lane matched — describe the task with domain keywords, "
                   "or run --list for the routing table")
        out.append(WORKFLOW_REMINDER)
        return "\n".join(out)
    out.append(f"matched lane(s): {', '.join(lanes)}")
    ecc_seen: list[str] = []
    sp_seen: list[str] = []
    proj_seen: list[str] = []
    for lane in lanes:
        for s in LANES[lane].get("ecc", []):
            if s not in ecc_seen:
                ecc_seen.append(s)
        for s in LANES[lane].get("superpowers", []):
            if s not in sp_seen:
                sp_seen.append(s)
        for s in LANES[lane]["project"]:
            if s not in proj_seen:
                proj_seen.append(s)
    for s in ecc_seen:
        p = REPO / ".agents" / "skills" / s / "SKILL.md"
        src = REPO / "skills" / "ecc" / s
        status = "READY" if p.is_file() else f"MISSING ({p})"
        # (r407: .as_posix() — pathlib's str() renders backslashes on
        # Windows, and the CLI end-to-end guard pins the forward-slash
        # path contract; the runner-caught Windows defect, fixed at
        # source. Output identical on POSIX.)
        out.append(f"ECC skill: {s} — read completely: {p.relative_to(REPO).as_posix()} "
                   f"[{status}] (verbatim source: {src.relative_to(REPO).as_posix()})")
    for s in sp_seen:
        p = REPO / "skills" / "superpowers" / s / "SKILL.md"
        status = "READY" if p.is_file() else f"MISSING ({p})"
        out.append(f"superpowers skill: {s} — read completely: "
                   f"{p.relative_to(REPO).as_posix()} [{status}]")
    for s in proj_seen:
        p = REPO / "skills" / s / "SKILL.md"
        status = "READY" if p.is_file() else f"MISSING ({p})"
        out.append(f"project skill: {s} — read completely: {p.relative_to(REPO).as_posix()} [{status}]")
    out.append(WORKFLOW_REMINDER)
    return "\n".join(out)


def main(argv: list[str]) -> int:
    if "--list" in argv or "--lanes" in argv:
        for lane, spec in LANES.items():
            print(f"{lane}:")
            print(f"  keywords: {', '.join(spec['keywords'])}")
            print(f"  ecc: {', '.join(spec['ecc']) or '(none)'}")
            print(f"  superpowers: {', '.join(spec.get('superpowers', [])) or '(none)'}")
            print(f"  project: {', '.join(spec['project']) or '(none)'}")
        return 0
    task = " ".join(a for a in argv if not a.startswith("-")).strip()
    if not task:
        print(__doc__)
        return 2
    print(render(task))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
