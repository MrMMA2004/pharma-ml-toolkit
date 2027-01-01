---
name: python-engineering
description: "Use when writing, reviewing, or fixing Python in PharmaML: package structure, type hints, exceptions, logging, async code, packaging, dependency management, memory, or parallel processing. Targets Python >=3.10 and the pinned requirements stack. Do not use for root Next.js TypeScript work or docs-only edits."
license: MIT
compatibility: "PharmaML repository; Python 3.10+; uses repository tools and optional science dependencies"
metadata:
  source: pharma-ml-custom
  category: python
  version: "1.0.0"
  owner: pharma-ml-engineering
---

# Python Engineering

Follow the actual package layout and dependency policy of `pharma-ml-toolkit/`.

## Ground Rules

- Python floor is 3.10 (`pyproject.toml`), tested/pinned core is 3.12
  (`requirements.txt`). Do not use 3.12-only syntax in library code.
- Core dependencies stay minimal (`numpy`, `pandas`, `scikit-learn`, `scipy`,
  `joblib`, `openpyxl`, `tqdm`). Optional extras (`chem`, `docking`, `deep`,
  `api`, `reports`, `explain`, `mdanalysis`, `selfies`, boosting) are lazy
  imported with honest `DependencyError` messages.
- Keep domain modules free of FastAPI imports. API routes live in
  `pharmaml/api/routes/`, use cases in `pharmaml/application/`, domain logic
  in `pharmaml/{ml,chem,pkpd,md,docking,amr,biology,viz}`.
- Use type hints on public functions and `from __future__ import annotations`
  in new modules. Prefer stdlib; do not add a dependency without need.
- Never use shell execution for scientific binaries without an allowlisted
  command and explicit arguments. Do not use `eval`/`exec` on data.
- Log through module loggers, not `print`, in library code. Catch specific
  exceptions; do not swallow broad errors.
- Parallel work must respect available CPU/RAM. Bound thread/process pools and
  release large arrays promptly.

## Procedure

1. Read `pharma-ml-toolkit/pyproject.toml`, the relevant package module, and
   existing tests before editing.
2. Match local style (dataclasses, Pydantic models at API boundary, helper
   modules with leading underscore for internals).
3. Add or update a focused test first for behavior changes.
4. Run the focused pytest file and a type/import check if configured. Measure
   performance claims before stating a speedup.
5. Check optional dependency paths still work without the wheel installed.

## Required Output

- Minimal diff with type hints and specific error handling.
- Tests and commands run with results.
- Dependency or compatibility impact stated.

## Verification

- `python3 -m pytest <focused test> -q` passes.
- Importing core modules without optional wheels does not fail.
