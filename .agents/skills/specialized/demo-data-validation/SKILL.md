---
name: demo-data-validation
description: "Use when auditing, regenerating, or testing PharmaML demo and example datasets, generators, sample catalogs, manifests, audit fixtures, or provenance. Checks schema, counts, missing/duplicate values, SMILES validity, descriptor/activity scientific coherence, reproducibility, and synthetic labeling. Do not use for user-uploaded clinical data analysis."
license: MIT
compatibility: "PharmaML repository; Python 3.10+; uses repository tools and optional science dependencies"
metadata:
  source: pharma-ml-custom
  category: specialized
  version: "1.0.0"
  owner: pharma-ml-engineering
---

# Demo Data Validation

Treat the shipped example inventory as auditable scientific data, not filler.

## Procedure

1. Read `docs/DATA_AUDIT.md`, `docs/QA/DEMO_DATA_SCIENTIFIC_QA.md`, and
   `tools/build_example_data.py`.
2. Audit every shipped table and fixture for:
   rows, columns, missing cells, duplicates, unique structures, invalid
   SMILES, target/class distributions, units, cell-line consistency, and
   workflow loadability.
3. Keep workflow-ready files clean and scientifically coherent. Move planted
   malformed/duplicate/missing cases into explicit fixtures under
   `tests/data/audit_*.csv` and add tests that pin them.
4. Compute molecular descriptors from actual structures (never attach random
   descriptors to unrelated SMILES). Mark synthetic activity rules, synthetic
   cell-line panels, and AMR demo rows clearly (`SYNTHETIC_DEMO`) and document
   why the demo values are scientifically plausible.
5. Regenerate deterministically:
   - `python tools/build_example_data.py`
   - `python tools/build_example_data.py --check`
   - `python tools/build_samples_manifest.py`
6. Keep sample catalog descriptions in sync with file shape and semantics;
   update provenance tests and the QA report with fresh evidence.

## Guardrails

- Do not silently delete failing tests or hide malformed data.
- Do not claim experimental validity for synthetic demo labels.
- Preserve pre-existing unrelated changes.
- Keep all documentation and UI text English.

## Verification

- `tools/build_example_data.py --check` exits 0.
- Focused `pytest` for database audit, data provenance, cell-line examples,
  and sample catalog/packaging lanes.
