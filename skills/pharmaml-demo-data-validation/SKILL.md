---
name: pharmaml-demo-data-validation
description: Audit and repair PharmaML's shipped demo data scientifically — unique RDKit-valid molecules, real descriptors, honest binary labels, deterministic generators, and clean defaults separated from explicit data_audit negative fixtures.
---

# Skill: pharmaml-demo-data-validation

Project-specific skill for the **scientific and technical validation
of the shipped demo data** (the part31 Phase-8 program over
`pharma-ml-toolkit/examples/data/`). Written from the r734
remediation evidence
(`pharma-ml-toolkit/docs/QA/DEMO_DATA_SCIENTIFIC_QA.md`) and the
standing guards (`pharma-ml-toolkit/tests/test_database_audit.py`).

## Triggers

- Demo-data quality questions: invalid/duplicate SMILES, descriptors
  that disagree with RDKit recomputation, labels inconsistent with
  the catalog's task claim.
- Generator/data drift: a shipped CSV that no longer matches its
  builder path (`tools/build_example_data.py --check` red).
- Sample catalog/manifest work: descriptions, task labels, hashes,
  workflow tags, AMR coverage gaps.
- New demo-data requests: a workspace needs representative data, or
  an audit fixture needs a documented home.

## Non-triggers

- ML job execution defects (→ `pharmaml-ml-debugging`).
- Export lane behavior (→ `pharmaml-export-pipeline`).
- Scratch/inventory hygiene outside examples/data (→
  `pharmaml-scratch-hygiene`).

## Source inspection (read first, in order)

1. `pharma-ml-toolkit/docs/QA/DEMO_DATA_SCIENTIFIC_QA.md` — the
   before/after findings and the scientific-validity decisions.
2. `pharma-ml-toolkit/docs/DATA_AUDIT.md` — the standing audit
   verdict, the designed plants, and the r734 clean/fixture split.
3. `pharma-ml-toolkit/tools/build_example_data.py` — the idempotent
   byte-identical builder every CSV regenerates from.
4. `pharma-ml-toolkit/tests/test_database_audit.py` — the regression
   guards pinning shapes, censuses, validity, and descriptor
   agreement.
5. `pharma-ml-toolkit/src/pharmaml/api/routes/samples.py` and
   `pharma-ml-toolkit/examples/samples_manifest.json` — the catalog
   + manifest contract.

## Step-by-step workflow

1. **Reproduce red**: run
   `python3 tools/build_example_data.py --check` and the
   database-audit guards; record the exact drift/defect before
   touching data.
2. **Classify every finding** against the two lanes the repo keeps:
   CLEAN workflow-ready demo data (scientifically coherent, valid,
   reproducible, correctly described) versus EXPLICIT data_audit
   negative fixtures (intentionally malformed, documented, never a
   clean default). Never delete a useful negative fixture to go
   green.
3. **Fix through the builder, never by hand**: every CSV
   regenerates byte-identically from `tools/build_example_data.py`
   (deterministic seeds, documented rules). For molecular tables,
   compute descriptors from the actual structures (RDKit through the
   package's `compute_descriptors`) — never random vectors attached
   to repeated SMILES.
4. **Label honestly**: the catalog description must state what the
   data IS (synthetic, binary, unique molecules, rule-based labels)
   and the shipped labels must match the claimed task.
5. **Re-pin the guards**: update the censuses/shapes in
   `tests/test_database_audit.py` to the repaired reality and add
   descriptor-agreement coverage where the table claims real
   descriptors.
6. **Regenerate the manifest**
   (`python3 tools/build_samples_manifest.py`) and run the full
   affected batch: database audit, samples API, packaging, data
   provenance, workflow pipelines.

## Safety constraints

- Never present synthetic values as experimental results.
- Never silently drop invalid molecular records — report counts and
  move them to a documented data_audit fixture when they are
  intentional, or regenerate clean when they are not.
- Never leave an empty `method` (or equivalent) metadata field in a
  shipped example — describe what actually produced it.
- Generator defaults and shipped files must agree; a builder change
  rewrites the file, a file change without a builder change is a
  defect.

## Tests

- `pharma-ml-toolkit/tests/test_database_audit.py` (validity,
  censuses, descriptor agreement, clean-vs-planted split).
- `pharma-ml-toolkit/tests/api/test_samples.py` +
  `tests/api/test_samples_packaging.py` (catalog + manifest).
- `pharma-ml-toolkit/tests/test_data_provenance.py` (builder
  round-trip + notebook/catalog load coverage).

## Deliverables

- The repaired data + builder code + re-pinned guards, all green.
- A before/after QA record (rows, unique structures, label censuses,
  the scientific decision) in
  `pharma-ml-toolkit/docs/QA/DEMO_DATA_SCIENTIFIC_QA.md`.

## Links

- `pharma-ml-toolkit/docs/DATA_AUDIT.md`
- `pharma-ml-toolkit/examples/make_synthetic_qsar_data.py`
- `pharma-ml-toolkit/examples/make_synthetic_cellline_data.py`

## Limitations

- Notebook committed outputs that still embed a pre-repair producer
  cell need the notebook re-execution lane (documented in
  REMAINING_GAPS.md until executed).
- RDKit-dependent checks skip when the venv lost rdkit — repair the
  venv first (`scratch/shell/venv_repair.sh`, foreground).

## Escalation rules

- ML-scientific validity questions beyond data shape (leakage,
  split design) escalate to `pharmaml-ml-debugging` + the
  mle-workflow ECC skill.
- Repository-wide inventory/census questions go to the
  docs-repository lane.
