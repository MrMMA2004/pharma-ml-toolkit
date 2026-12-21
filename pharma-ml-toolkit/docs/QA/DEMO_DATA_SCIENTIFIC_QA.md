# Demo Data Scientific QA

Audit date: 2026-12-21. Scope: `examples/data/`, `examples/samples_manifest.json`,
the samples catalog in `src/pharmaml/api/routes/samples.py`, generators under
`examples/`, `tools/build_example_data.py`, and audit fixtures under
`tests/data/`. Evidence was checked against the current working tree, not
older reports.

## Summary of Findings and Fixes

| Dataset | Original defect (verified before change) | Correction |
|---|---|---|
| `examples/data/qsar_classification.csv` | 420 rows but only 3 unique SMILES (ethanol, phenol, aspirin); descriptors randomized independently of the structures; labels were 3 classes (active/weak/inactive) while the sample catalog described a binary label — a misleading QSAR claim | Rebuilt as 420 unique RDKit-valid molecules (deterministic scaffold + substituent enumeration), 8 RDKit descriptors computed directly from each structure, and a clearly labelled SYNTHETIC three-level activity rule. Labels remain active 118 / weak 155 / inactive 147. Catalog description corrected to synthetic three-level activity. |
| `examples/data/walkthrough_compounds.csv` | 180 rows with only 12 unique SMILES; repeated structures carried different activity labels | Rebuilt as 180 unique RDKit-valid molecules, 6 structure-derived RDKit descriptors, one consistent synthetic label per structure. Labels remain active 39 / weak 53 / inactive 88. |
| `examples/data/cellline_screen.csv` | 185 rows / 23 cell lines / 11 tissues with 1 duplicate pair and 1 missing `LN_IC50`, no `AUC` column; `examples/make_synthetic_cellline_data.py` documents 24 cell lines and both `LN_IC50` + `AUC` | Shipped clean workflow-ready file regenerated from the shared generator: 192 rows (24 cell lines × 8 compounds, 10 tissues), `LN_IC50` + `AUC`, no missing values, no duplicate pairs. Planted hygiene issues preserved separately in `tests/data/audit_cellline_screen_issues.csv` (193 rows, 1 duplicate pair, 1 missing `LN_IC50`). `cellline_expression.csv` regenerated for the same 24-line panel (24 × 300). |
| `examples/data/ligand_library.csv` | 10 rows including `not_a_smiles` and an empty SMILES row in the default docking ligand library | Clean file now holds 8 RDKit-valid ligands. The two malformed rows are preserved in `tests/data/audit_ligand_library_invalid.csv`. Catalog description updated. |
| `examples/data/selection_metadata.json` | `method` field was empty although the file described variance ranking | `tools/build_example_data.py` now passes `method="variance"` to `select_top_features`; file records `method: "variance"` and the same frozen top-24 feature set. |
| Bacteriology / AMR demo data | Sample catalog had no Bacteriology/AMR entry and `tests/api/test_samples.py` did not require that workflow | Added `examples/data/amr_demo_cohort.csv` (16 rows, 12 synthetic isolates, EUCAST synthetic demo interpretation, every row marked `data_status = SYNTHETIC_DEMO`), added catalog entry `amr-demo-cohort` with workflow `bacteriology-amr`, and rendered `DemoDataSection` in the Bacteriology & AMR overview. |
| `examples/data/docking_campaign/` | Incomplete `08_benzocaine` (MISSING_LOG) and `10_nicotine` (INCOMPLETE) were already documented in `README.md` | Kept as documented audit cases; tally unchanged 12 OK / 1 MISSING_LOG / 1 INCOMPLETE. |

## Corrected Schema and Counts

| File | Rows | Columns / key fields | Missing | Duplicates | Unique structures | Labels / ranges |
|---|---|---|---|---|---|---|
| `qsar_classification.csv` | 420 | `descr_00..07`, `activity`, `SMILES`, `compound_id` | 0 | 0 | 420 RDKit-valid SMILES | active 118 / weak 155 / inactive 147 (synthetic rule) |
| `walkthrough_compounds.csv` | 180 | `descr_0..5`, `activity`, `SMILES` | 0 | 0 | 180 RDKit-valid SMILES | active 39 / weak 53 / inactive 88 (synthetic rule) |
| `cellline_screen.csv` | 192 | `cell_line`, `compound`, `tissue`, `LN_IC50`, `AUC` | 0 | 0 pairs | 24 cell lines / 10 tissues / 8 compounds | `LN_IC50` within −7..7; `AUC` within 0..1 |
| `cellline_expression.csv` | 24 | `cell_line` + 298 GENE + EGFR + KRT8 | 0 | 0 | 24 cell lines joining the screen | log2-scale synthetic expression, EGFR/KRT8 planted |
| `ligand_library.csv` | 8 | `name`, `SMILES` | 0 | 0 | 8 valid SMILES | all RDKit-valid |
| `amr_demo_cohort.csv` | 16 | isolate/organism/specimen/AST/interpretation + `data_status` | 0 | 0 | 12 synthetic isolates | all rows `SYNTHETIC_DEMO` |
| `tests/data/audit_cellline_screen_issues.csv` | 193 | same schema as screen | `LN_IC50`: 1 | 1 duplicate pair | 24 cell lines | intentional audit fixture |
| `tests/data/audit_ligand_library_invalid.csv` | 2 | `name`, `SMILES` | `SMILES`: 1 | 0 | 0 valid in fixture | `not_a_smiles` + empty SMILES |

## Scientific Validity Decisions

- Molecular descriptors are computed with RDKit from the actual structures
  (`MolWt`, `MolLogP`, `TPSA`, `NumHDonors`, `NumHAcceptors`,
  `NumRotatableBonds`, `LabuteASA`, `RingCount` where applicable). No random
  descriptor vectors are attached to unrelated structures.
- Activity labels are explicitly synthetic. The rule is a reproducible linear
  score over the rounded descriptors; ranking assigns fixed label counts. It is
  a demo decision boundary, not an experimental assay result.
- Repeated structures with contradictory labels were removed by making every
  structure unique in the molecular tables.
- The clean cell-line screen includes the `AUC` companion generated by the
  shared generator. `AUC` is derived from potency and must be treated as a
  companion response, not an independent feature, when modeling `LN_IC50`.
- The `amr_demo_cohort.csv` values come from the engine's deterministic demo
  cohort and synthetic EUCAST demo breakpoint table; they are not clinical
  data and carry `SYNTHETIC_DEMO` on every row.
- The AMR panel intentionally includes `NO_BREAKPOINT` and `R`/`S` rows so the
  honest status vocabulary remains visible.

## Generator and Provenance Behavior

- `examples/make_synthetic_qsar_data.py` gains `molecule_library` and
  `make_molecular_activity_table`: deterministic, no network, RDKit-validated,
  canonicalised and deduplicated, drug-like size window 60–700 Da.
- `examples/make_synthetic_cellline_data.py` remains the single source for the
  cell-line demo panel; the builder calls `make_response_screen(seed=42,
  plant_issues=False)` and `make_expression_matrix(seed=43)`, and writes the
  planted-issue fixture with `plant_issues=True`.
- `tools/build_example_data.py` still owns every file under `examples/data/`
  and the audit fixtures under `tests/data/`; `--check` reports 47
  byte-identical files, 49 owned paths, no orphans, and content pins passing
  (the `examples/data/` tree itself has 46 files, plus the audit fixture).
- `examples/samples_manifest.json` was regenerated with
  `tools/build_samples_manifest.py` (18 entries, including `amr-demo-cohort`).
- Sample catalog entries for QSAR classification, walkthrough compounds,
  cell-line screen and docking ligand library were updated to match the real
  files; the `bacteriology-amr` workflow tag was added to the filter allowlist.

## Tests and Verification

Executed on this tree with a temporary Python environment (RDKit 2026.09.3,
pandas 2.3.3, numpy 1.26.4, scikit-learn 1.7.2, pytest 9.0.2):

- `python tools/build_example_data.py --check` → exit 0:
  `47 file(s) byte-identical to the builder output, 49 owned, no orphans`,
  verify pins passed.
- `python tools/build_samples_manifest.py` → wrote 18 entries.
- `python -m pytest tests/test_database_audit.py tests/test_data_provenance.py
  tests/test_cellline_examples.py -q` → 50 passed (with the sampling-packaging
  targeted-load test also passing in the combined run).
- `tests/api/test_samples.py` and `tests/api/test_samples_packaging.py` →
  86 passed, 1 failed only because Meeko is not installed in this environment
  (`test_docking_ligand_preparation_over_the_demo_library`; dependency error,
  not a data defect). That test is environmental and remains unverified here.
- Frontend verification after installing dependencies with `npm ci` (217
  packages): `npm run typecheck` exit 0; `npm run build` exit 0; the
  Bacteriology and DemoDataSection Vitest suites passed (12 files, 113
  tests, including the new overview page test). The figures test now targets
  the figure card's exact `Download` button, because the shared stage download
  card adds a second download control.
- The full frontend Vitest suite passed after fixing 4 failures: 296 files,
  2051 tests. A new shared serializer/DOM-order lane
  (`StageVisualizationDownload.serializers.test.tsx`, 7 tests) also passes with
  the WorkflowShell suite (2 files, 35 tests) and `npm run typecheck` passes;
  the full suite was not rerun after adding that new test file.
- Browser check of the Bacteriology & AMR overview: the `Demo data` card
  rendered the `bacteriology-amr` catalog entry `Bacteriology & AMR demo
  cohort (synthetic)`; Preview displayed `16 rows × 13 columns` of the raw
  file head; no horizontal overflow at the 500 px preview viewport; no
  application page errors.

## Remaining Limitations

- Notebook markdown prose in `examples/*.ipynb` still contains historical
  count wording (for example 185 rows / 10 ligand rows) from the pre-remediation
  outputs; notebook code loads the shipped files correctly and the executed
  outputs were not re-run in this environment.
- The `AUC` companion column in `cellline_screen.csv` is visible to dataset
  loaders; modeling docs/tests should keep treating it as a companion response.
- The ten-workspace Playwright QA script (`frontend/scripts/qa-smoke.mjs`)
  remains unrun here. Local Playwright Chromium cannot launch without
  `libglib-2.0.so.0`; the browser check used the cloud preview browser and
  covered the Bacteriology overview only. The preview proxy also returned 404
  on the WebSocket `/api/v1/events` handshake, so the live event-stream
  connection needs a local Chromium run.
