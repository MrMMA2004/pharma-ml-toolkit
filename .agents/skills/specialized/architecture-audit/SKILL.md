---
name: architecture-audit
description: "Use when reviewing PharmaML repository structure, module boundaries, dependency cycles, separation of concerns, technical debt, or architecture drift. Covers the FastAPI backend, pharma-ml-toolkit modules, React/Vite frontend, Tauri host, and root Next.js console. Do not use for a one-line bug fix or a docs-only edit that does not change architecture."
license: MIT
compatibility: "PharmaML repository; Python 3.10+; uses repository tools and optional science dependencies"
metadata:
  source: pharma-ml-custom
  category: specialized
  version: "1.0.0"
  owner: pharma-ml-engineering
---

# Architecture Audit

Audit the repository as it exists now. Evidence comes from code, tests, and
dependency graphs, not from old roadmap prose.

## Scope

- Root Next.js 16 console: `src/`, `src/app/page.tsx`, `prisma/`, `tests/`.
- Desktop app: `pharma-ml-toolkit/` with Python package `src/pharmaml/`,
  FastAPI routes in `src/pharmaml/api/`, React+Vite in `frontend/`, Tauri in
  `src-tauri/`, packaging in `packaging/`, tests in `tests/`.
- Skills and shared automation: `.agents/skills/`, `skills/`, `scripts/`,
  `.github/workflows/`.

## Procedure

1. Read `AGENTS.md`, `pharma-ml-toolkit/pyproject.toml`, and current
   architecture docs under `pharma-ml-toolkit/docs/ARCHITECTURE/`.
2. List top-level packages and route modules. Use
   `python3 .agents/skills/specialized/architecture-audit/scripts/import_graph.py`
   to build a deterministic internal import graph and detect cycles.
3. Check layer boundaries against the pinned tests:
   `python3 -m pytest pharma-ml-toolkit/tests/test_architecture_boundaries_r441.py pharma-ml-toolkit/tests/test_architecture_hygiene.py`.
4. Compare frontend services to backend routes and note orphaned modules,
   duplicate helpers, layer violations, and dead entry points.
5. Classify gaps as P1 (breaks a boundary or runtime flow), P2 (maintainability
   or drift), or P3 (documentation/naming).
6. Write the report using `references/report-template.md`. Update navigation
   docs only when the repository map truly changed.

## Guardrails

- Do not propose a new framework, service, or orchestration layer.
- Do not treat `legacy/` or retired PySide6 files as active entry points.
- Do not refactor code during an audit; separate findings from changes.
- Keep all output in English.

## Required Output

- Architecture report with scope, commands run, and evidence paths.
- Component dependency map (module -> internal dependencies).
- Ranked gaps with file references and impact.
- Prioritized recommendations, each with a verification command.

## Verification

- Import graph script exits 0 and reports cycle count.
- Boundary tests either pass or their failures are listed as findings.
- Every recommendation names an owner path and a concrete check.
