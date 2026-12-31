# Demo Data — Scientific QA (r734, part31 Phase 8)

The part31 master prompt audited the shipped demo data against the
scientific and technical dimensions its §9.2 requires.  This record
holds the verified findings, the remediation decisions, and the
resulting state — every claim below was reproduced against the
checked-out tree this round (not carried forward from a historical
PASS).

## The findings (before)

| # | File | The verified defect | The part31 lead |
|---|------|--------------------|-----------------|
| 1 | `examples/data/qsar_classification.csv` | 420 rows over only **3 unique SMILES** (phenol, aspirin, benzene-of-the-file's-own-three); descriptors were RANDOM vectors independently drawn per row (`descr_00..07`, rng(11)) so the same molecule carried unrelated descriptor values; activity carried **3 labels** (active 118 / weak 155 / inactive 147) while the sample catalog described the file as a "binary activity label" QSAR set. | §9.3 A |
| 2 | `examples/data/walkthrough_compounds.csv` | 180 rows over only **12 unique SMILES** (the seed universe resampled); the SAME structure carried contradictory labels across its ~15 rows (labels drawn per-row, not per-molecule); six random descriptor columns unrelated to structure. | §9.3 B |
| 3 | `examples/data/cellline_screen.csv` | 185 rows = 23 lines x 8 drugs + 1 duplicated assay row + 1 missing `LN_IC50`, all INSIDE the clean default; no `AUC` column although the generator lane documents one; the separate `make_synthetic_cellline_data.py` generator describes a 24-line/AUC panel, so "generator defaults vs shipped file" was unanswerable from the tree. | §9.3 C |
| 4 | `examples/data/ligand_library.csv` | The clean-default library shipped `not_a_smiles` + an empty SMILES row. | §9.3 D |
| 5 | `examples/data/selection_metadata.json` | The `method` field was empty although the file describes a variance-ranking selection. | §9.3 E |
| 6 | Bacteriology/AMR demo coverage | Verified present, not a gap this round: the AMR workspace's own sample fixtures and tests stand (see `tests/test_amr_*`); the catalog's AMR lane stays covered by the microbiology-amr skill + the AMR sample set. | §9.3 F |
| 7 | The docking campaign | The two planted audit cases (`08_benzocaine` MISSING_LOG, `10_nicotine` INCOMPLETE) are DOCUMENTED audit cases with per-folder READMEs + pinned statuses — already the honest pattern this round generalized. | §9.3 G |

## The remediation (after) — through the builder, never by hand

All changes regenerate from `tools/build_example_data.py`
(idempotent, byte-identical; `--check` stays clean):

1. **`qsar_classification.csv` — chemically real now.** 420 UNIQUE
   RDKit-valid molecules from a deterministic decorated library
   (aromatic cores x a substituent pool, canonicalised, drug-like
   filtered).  Every descriptor column (MolWt, MolLogP, TPSA,
   NumHDonors, NumHAcceptors, NumRotatableBonds, LabuteASA, RingCount)
   is RDKit's own value for that structure.  BINARY activity from the
   documented rule `score = 1.5*MolLogP + 1.0*NumHDonors +
   0.5*RingCount; active iff score > median` — census
   {active: 210, inactive: 210}, exactly matching the catalog's
   "binary" claim, labelled synthetic in the catalog description.
2. **`walkthrough_compounds.csv` — chemically consistent now.** The
   12 seed molecules verbatim (rows 1-12, the vocabulary linkage
   kept) + 168 unique decorated derivatives; the same real-descriptor
   discipline; BINARY activity from
   `score = MolLogP + NumHDonors; active iff score > median`
   (census {active: 90, inactive: 90}).  One row, one molecule, one
   label.
3. **`cellline_screen.csv` — clean default now.** All 23 x 8 = 184
   measurements complete (no missing, no duplicate) plus the
   correlated `AUC` column (follows LN_IC50 with noise, clipped to
   (0.05, 1.0)).  The planted 185-row variant moved to
   `examples/data/data_audit/cellline_screen_planted.csv`.
4. **`ligand_library.csv` — 8 clean rows.** The two planted invalid
   rows moved to `examples/data/data_audit/ligand_library_planted.csv`
   (an explicit catalog-served negative fixture).
5. **`selection_metadata.json` — method filled.**
   `select_top_features(..., method="variance")` records the honest
   ranking method in the metadata file.
6. **Catalog + manifest trued.** The samples catalog descriptions
   now state the synthetic/unique/binary reality; the two data_audit
   fixtures ship as catalog entries (`ligand-library-planted`,
   `cellline-screen-planted`); `samples_manifest.json` regenerated
   (19 entries).
7. **The two-lane discipline formalized** (§9.4): CLEAN workflow-ready
   defaults vs. EXPLICIT `data_audit/` negative fixtures — never
   mixed, both pinned by tests.

## The guards that now pin this state

- `tests/test_database_audit.py` — censuses, UNIQUE SMILES, binary
  labels, RDKit descriptor agreement (spot rows for both repaired
  tables), clean-default invariants (no planted missing/duplicate),
  the planted fixtures' invariants, first-12-rows seed linkage.
- `tools/build_example_data.py verify()` — the same pins inside the
  builder's own round-trip audit (plus `selection_metadata.method ==
  "variance"`).
- `tests/test_data_provenance.py` — the orphan rule now counts
  catalog-served entries as loaded (the fixtures' honest load
  contract).
- `tests/api/test_samples.py` + `tests/api/test_samples_packaging.py`
  — the catalog + manifest parity, green over the new reality.

## Part 36 — installable-GUI demo asset improvements

The shipped Windows GUI demo set was extended without changing any
byte-pinned notebook default:

- **`examples/data/ligand_library_extended.csv`** — 24 named drugs
  (the starter eight plus 16 chemically diverse drugs such as
  metformin, warfarin, fluconazole, ciprofloxacin, captopril and
  omeprazole). Every row is RDKit-valid with a unique name and unique
  canonical SMILES; served as `docking-ligand-library-extended`.
- **`examples/data/aspirin_demo_ligand.pdbqt`** — a genuine 3D
  aspirin ligand PDBQT generated once with the toolkit's own
  `smiles_to_pdbqt` (RDKit ETKDG + Meeko, seed 0): 14 atoms, 4
  rotatable bonds, Gasteiger charges and AD4 types; served as
  `aspirin-ligand-pdbqt`.
- **`examples/data/lysozyme_1aki_clean.pdb`** — protein-only chain A
  copy of real PDB 1AKI (1,001 atoms, water/HETATM/CONECT records
  removed, coordinates and header unchanged); served as
  `lysozyme-receptor-clean`.
- **Catalog honesty** — `demo-ligand-pdbqt` now names
  `contacts_demo_ligand.pdbqt` as what it is (a SYNTHETIC ten-atom
  contact-geometry fixture, not a bonded molecule) and points to the
  real aspirin ligand; the raw 1AKI entry discloses its 78 crystal
  waters and points to the cleaned variant.
- **GUI handoff** (`DockingPage.tsx`) — loading a demo receptor PDB
  now sets the receptor filename and selects the `pdb` (Meeko) lane
  with a cleared cached result; loading a ligand PDBQT fills the 3D
  ligand viewer rather than overwriting the receptor lane. Only
  `lysozyme_1aki.pdb`, `lysozyme_1aki_clean.pdb` and the ligand PDBQTs
  changed in the catalog/manifest; all prior pins stay green.

Guards: `tests/test_part36_demo_assets.py`, the builder `--check`
round-trip, the samples catalog/manifest suite and the docking
component tests. Windows installer runtime checks remain not runtime
tested in this Linux sandbox.

## Part 35 Phase 2 — catalog honesty and workspace discoverability

A fresh catalog audit (2026-12-25) found no change in the shipped CSV bytes
(`tools/build_example_data.py --check` passes with 47 byte-identical files),
but the catalog text and workflow tags had gaps. Fixed in
`src/pharmaml/api/routes/samples.py` and `examples/samples_manifest.json`:

- **Synthetic disclosure**: `qsar-regression`, `qsar-multiclass`,
  `walkthrough-classification`, `walkthrough-multiclass`,
  `cellline-expression`, `cellline-screen`, and `pk-profile` now state in the
  catalog that their values are seeded/synthetic; the descriptor matrices
  also state the `descr_*` columns are anonymised tabular features, not
  computed from molecular structures.
- **Accurate counts**: the AMR description said "8 isolates x 8
  antimicrobials"; the shipped cohort is 8 isolates with 16 AST observations
  across 8 antimicrobials (variable per-isolate panels). The description now
  says that.
- **Planted rows disclosed**: `screening-library` now states that it includes
  two deliberately invalid SMILES rows for data-quality demos.
- **Visualization demo picker**: nine tabular demos plus the `pk-profile`
  series now carry the `visualization` workflow tag, so the Visualization
  workspace shows real table/series demo data instead of only PDB/PDBQT
  text files. The manifest was regenerated (20 entries).

Pinned by `tests/test_part35_demo_data.py` (4 tests) plus the existing
`tests/test_database_audit.py`, `tests/test_data_provenance.py`,
`tests/test_cellline_examples.py`, and `tests/api/test_samples*.py` lanes.

## Part 35 Phase 2 — full demo-asset audit (2026-12-25)

Audit method: RDKit 2026.09.3 canonicalisation and Bemis-Murcko scaffold
counting over every shipped CSV; structural checks via
`tools/build_example_data.py --check` (47 byte-identical regenerated files,
all verify pins pass); docking folders scanned with
`check_docking_completion` / `scan_docking_directory`; cell-line tables
loaded through `load_response_table` / `audit_response_table`; manifest
checked with `tools/build_samples_manifest.py --check` (20 catalog entries).
The shipped tree holds 48 files under `examples/data/`.

### Generators: canonical vs auxiliary

- **Canonical**: `tools/build_example_data.py` owns every shipped file under
  `examples/data/`. It is deterministic and checkable with `--check`;
  notebooks consume only the checked-in outputs.
- **Auxiliary QSAR tabular generator**: `examples/make_synthetic_qsar_data.py`
  builds the synthetic benchmark tables (`qsar_multiclass.csv` seed 11,
  `qsar_regression.csv` seed 21, plus the walkthrough tabular tables seed
  42/8 through the builder). Its `descr_*` columns are seeded random tabular
  features in this standalone generator; the shipped
  `qsar_classification.csv` / `qsar_multiclass.csv` / `qsar_regression.csv`
  descriptor columns are RDKit-computed (audited by
  `test_qsar_classification_descriptors_match_rdkit`).
- **Auxiliary cell-line generator**: `examples/make_synthetic_cellline_data.py`
  is an intentionally distinct standalone demo generator: 24 cell lines
  across 10 tissues (24 x 8 = 192 rows clean; default `plant_issues=True`
  gives 193 rows with 1 duplicate pair and 1 missing `LN_IC50`). The shipped
  canonical panel built by `tools/build_example_data.py` is 23 cell lines
  across 11 tissues, 184 rows, with `LN_IC50` + `AUC` and the EGFR/KRT8
  biomarker columns (23 x 300 features). The two panels share no cell-line
  set and must not be merged; the catalog serves only the canonical panel,
  and `tests/test_cellline_examples.py` pins the auxiliary generator while
  `tests/test_part35_demo_audit.py` pins the 24/10 vs 23/11 distinction. The
  auxiliary script is not invoked by the builder.

### Shipped CSV assets

| Asset | Rows x cols (bytes) | Missing / dup rows | SMILES: valid / unique canonical / invalid / Murcko scaffolds | Target / labels / units | Generator, seed, provenance | Workflow usability | Tests |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `qsar_classification.csv` | 420 x 11 (31254) | 0 / 0 | 420 / 420 / 0 / **18** | binary: active 210, inactive 210; real RDKit descriptors | builder `build_qsar_classification`, deterministic round-robin decorated pool across 18 aromatic cores (no RNG); synthetic molecules, real descriptors; activity = `MolLogP + NumHDonors` above median | binary classification, descriptor/QSAR, scaffold-aware splits, visualization | `test_database_audit.py`, `test_part35_demo_audit.py`, builder `verify()` |
| `qsar_multiclass.csv` | 360 x 21 (70692) | 0 / 0 | n/a (descriptor-only) | inactive 125, weak 102, moderate 79, strong 54; seeded `descr_*` features, arbitrary units | `examples/make_synthetic_qsar_data.py::make_classification_table(n=360, seed=11)`; **synthetic tabular benchmark**, not molecule-derived | multiclass demo, visualization | `test_database_audit.py`, `test_part35_demo_data.py` |
| `qsar_regression.csv` | 260 x 21 (50945) | 0 / 0 | n/a (descriptor-only) | `pIC50` in [3, 11] (clipped, log units); seeded `descr_*` features | `make_regression_table(n=260, seed=21)`; **synthetic tabular benchmark** | regression demo, visualization | `test_database_audit.py`, `test_part35_demo_data.py` |
| `walkthrough_classification.csv` | 300 x 9 (23079) | 0 / 0 | n/a | `Target` 0:151, 1:149; 8 synthetic `feature_*` features | `sklearn.make_classification(... random_state=42)` in builder; **synthetic tabular** | ML walkthrough, visualization | `test_database_audit.py`, `test_workflow_pipelines.py` |
| `walkthrough_multiclass.csv` | 300 x 9 (23313) | 0 / 0 | n/a | `Target` 0:102, 1:101, 2:97; 8 synthetic `feature_*` features | `make_classification(n_classes=3, random_state=8)`; **synthetic tabular** | multiclass walkthrough | `test_database_audit.py` |
| `walkthrough_compounds.csv` | 180 x 8 (9418) | 0 / 0 | 180 / 180 / 0 / **18** | activity inactive 90, active 90; real RDKit descriptors | builder; first 12 rows = `seed_molecules.csv` verbatim + 168 unique decorated derivatives (disjoint canonical forms) from the same 18-core round-robin pool; activity = `score > median` | ML walkthrough with molecules, scaffold splits | `test_database_audit.py` (first-12 pin), `test_part35_demo_audit.py` |
| `screening_library.csv` | 79 x 2 (2185) | 0 / 0 | **77 / 77 / 2** (`not_a_smiles` row 78, `C1CC` row 79) / 20 | no label column | builder fixed `LIBRARY` list; two deliberately invalid rows **remain in this workflow-facing file** and are disclosed in catalog and QA; `compute_feature_frame` drops them | screening tutorial with a built-in quality demo (not a clean default) | `test_features.py`, `test_part35_demo_audit.py`, `test_database_audit.py` |
| `library_with_descriptors.csv` | 77 x 10 (4406) | 0 / 0 | 77 / 77 / 0 / 20 | activity inactive 39, active 38; real RDKit descriptors | builder; valid subset of `screening_library.csv` with RDKit descriptors; synthetic molecules, real descriptors | descriptor modeling, visualization | `test_database_audit.py`, `test_data_provenance.py` |
| `ligand_library.csv` | 8 x 2 (268) | 0 / 0 | 8 / 8 / 0 / 4 | name/SMILES only | builder fixed list; synthetic molecule collection | docking/ligand demos, visualization | `test_database_audit.py` |
| `seed_molecules.csv` | 12 x 2 (443) | 0 / 0 | 12 / 12 / 0 / 7 | name/SMILES only | builder fixed vocabulary, byte-pinned size, no trailing newline | seed universe for walkthrough/generative demos | `test_database_audit.py`, builder `verify()` |
| `cellline_screen.csv` | 184 x 5 (7746) | 0 / 0 | n/a | 23 lines x 8 compounds; LN_IC50 [-0.178, 4.42] (log IC50); AUC correlated in (0.05, 1.0); complete grid | builder `build_cellline_data`, `np.random.default_rng(42)`; **synthetic biology** with planted EGFR biomarker | drug-response, replicate/audit, biomarker workflows | `test_database_audit.py`, `test_cellline_examples.py` |
| `cellline_expression.csv` | 23 x 301 (64188) | 0 / 0 | n/a | 23 aligned lines x 300 features (298 `GENE_*` + EGFR + KRT8); synthetic normalized expression (log2-like, arbitrary units) | builder, same rng(42) stream as screen; same cell-line universe | expression/biomarker correlation and ML | `test_database_audit.py`, `test_data_provenance.py`, `test_part35_demo_audit.py` |
| `pk_profile.csv` | 49 x 2 (676) | 0 / 0 | n/a | `time_h` (h), `conc_ng_ml` (ng/mL); one-compartment oral model, 24 h every 0.5 h | builder `build_pk_profile`, seed 7, 5% error; **synthetic PK series** | series visualization, PK demos | `test_database_audit.py`, `test_part35_demo_data.py` |
| `amr_demo_cohort.csv` | 16 x 13 (2284) | 0 / 0 | n/a | 8 isolates x 8 antimicrobials (16 AST observations); interpretations S 6, R 6, NO_BREAKPOINT 4; disk mm or broth mg/L; every row `data_status=SYNTHETIC_DEMO` | builder `build_amr_demo_cohort` from demo isolate cohort + versioned EUCAST/CLSI/FDA breakpoint registry (no cross-standard borrowing); **synthetic microbiology + official breakpoints** | AMR AST/breakpoint/resistance demos | `test_database_audit.py`, `test_amr_domain.py`, `test_part35_demo_audit.py` |
| `data_audit/ligand_library_planted.csv` | 10 x 2 (303) | 1 cell / 0 | 8 / 8 / 2 (`not_a_smiles`, empty) / 4 | negative fixture | builder planted twin of ligand library; served in catalog as `ligand-library-planted` | **negative fixture only**; drop-report demo drops rows 8 and 9 verbatim | `test_features.py::test_planted_library_drop_report_contract`, `test_database_audit.py` |
| `data_audit/cellline_screen_planted.csv` | 185 x 5 (7780) | 1 / 1 | n/a | negative fixture: 1 duplicate pair, 1 missing LN_IC50 | builder planted twin of response screen; catalog `cellline-screen-planted` | **negative fixture only**; `audit_response_table` reports both, `collapse_replicates` returns 184 rows | `test_database_audit.py`, `test_part35_demo_audit.py` |
| `docking_campaign/ligands.csv` | 14 x 2 (479) | 0 / 0 | 14 / 14 / 0 / 6 | name/SMILES only | builder fixed list of 14 ligands | input to shipped docking campaign | `test_database_audit.py`, `test_part35_demo_audit.py` |

### Non-CSV assets

| Asset | Size / shape | Audit result | Provenance / role | Tests |
| --- | --- | --- | --- | --- |
| `selection_metadata.json` | 1793 B, 24 selected features (22 descriptors + 2 ECFP bits) | `method=variance`, `n_molecules=8`, `dropped=[]`, family counts consistent (2091 computed features) | builder `build_selection_metadata` over the 8 ligand library molecules; synthetic molecules, real features; consumed by feature-selection notebook | `test_database_audit.py`, builder `verify()` |
| `lysozyme_1aki.pdb` | 116397 B, real PDB 1AKI | companion real-structure fixture; parsed by PDB reader | real Protein Data Bank entry, fetched/embedded by builder `ensure_pdbs` | `test_database_audit.py`, docking/PDB tests |
| `contacts_demo_ligand.pdbqt` | 1303 B, 14 atoms/one pose | valid PDBQT for contact demos; byte/content pinned | builder `build_contacts_demo_ligand` (immutable embedded content, seed 20261111 one-shot at authoring time) | `test_database_audit.py`, conversion tests |
| `docking_campaign/README.md` | 348 B | documents 14 synthetic AutoDock4-style folders and the two planted failures (12 OK / 1 MISSING_LOG / 1 INCOMPLETE) | builder | `test_database_audit.py` |
| `docking_campaign/01..14_*` (28 files: 13 x `r.dlg` + 13 x `r.glg` + 1 README in `08_benzocaine`) | 12 complete folders each 682 B `r.dlg` + 21 B `r.glg`; `10_nicotine` has 65 B interrupted `r.dlg` + 21 B `r.glg`; `08_benzocaine` has README only | ligand folders match `ligands.csv` names; 12 OK; `08_benzocaine` = MISSING_LOG; `10_nicotine` = INCOMPLETE and `scan_docking_directory` does **not** return OK; incomplete/missing runs are never presented as successful poses | synthetic cluster logs from builder `make_dlg(seed=100+i)`; two deliberate audit cases | `test_database_audit.py`, `test_docking.py`, `test_part35_demo_audit.py` |

### Negative fixtures and their validation-behavior tests

| Fixture | Intended failure | Behavior pinned |
| --- | --- | --- |
| `data_audit/ligand_library_planted.csv` | invalid SMILES (`not_a_smiles`) and empty SMILES | `compute_feature_frame` keeps rows 8/9 in `report.dropped` verbatim, `n_valid=8`; `selection_metadata` records the dropped list |
| `data_audit/cellline_screen_planted.csv` | duplicate pair + missing `LN_IC50` | `audit_response_table` reports `duplicate pairs` (rows 2) and `missing metric values` (1); `collapse_replicates` returns 184 rows |
| `screening_library.csv` planted rows | 2 invalid SMILES in a workflow-facing demo | `compute_feature_frame` reports `n_valid=77` and exact dropped rows `(77, 'not_a_smiles')`, `(78, 'C1CC')`; catalog discloses them |
| `docking_campaign/08_benzocaine`, `10_nicotine` | missing log and incomplete run | `check_docking_completion` returns `MISSING_LOG` / `INCOMPLETE`; `scan_docking_directory` never marks them OK; audit tally is 12/1/1 |
| AMR cohort | synthetic data could be mistaken for experimental | every row `SYNTHETIC_DEMO`; interpretations computed from official breakpoint registry with `NO_BREAKPOINT` for absent combinations |

### Diversity, units, and known limitations

- **Molecule-backed sets**: 420/420 unique canonical molecules (18 Bemis-Murcko
  scaffolds), 180/180 walkthrough compounds (18 scaffolds), 77/77 descriptor
  library (20 scaffolds), 14/14 docking ligands (6 scaffolds), 12/12 seed
  molecules (7 scaffolds). Scaffold-aware and group-aware validation APIs are
  pinned in `tests/test_splits_integrity.py`, `tests/test_scaffold_coverage.py`,
  `tests/test_cv_results.py`, and the shared-block guards.
  **Scaffold diversity fixed (Part 35 Phase 3)**: the decorated generator now
  enumerates 18 aromatic cores round-robin (mono- then di-substituted) instead
  of filling the library from benzene/naphthalene first. Both
  `qsar_classification.csv` (420 molecules) and `walkthrough_compounds.csv`
  (180 molecules) now span 18 scaffolds (previously 2 and 7). The builder
  pins >= 10 scaffolds and the regenerated notebook outputs
  (`complete_ml_workflow`, `complete_deep_learning_workflow`,
  `pharmaml_walkthrough`) and no-output twins were refreshed from the new
  files.
- **Cell-line group diversity**: canonical panel has 11 tissues across 23
  lines, each line maps to exactly one tissue, 8 compounds, 23 x 300
  aligned expression features; the auxiliary generator's 24-line/10-tissue
  panel is separate (see above).
- **Synthetic disclosure**: catalog now labels synthetic-molecule,
  descriptor-only, synthetic-biology, negative-fixture, and silk-screened
  demo assets; `SYNTHETIC_DEMO` labels the AMR rows; no synthetic dataset is
  described as experimental.
- **Units**: `cellline_screen.csv` LN_IC50 log IC50 + AUC (dimensionless,
  clipped); `pk_profile.csv` hours and ng/mL; AMR `unit` is method-specific
  (`mm` for disk diffusion, `mg/L` for broth microdilution); descriptor values
  are RDKit-computed dimensionless/logP/TPSA fields as named.
- **Catalogs, manifest, notebooks**: manifest regenerated with 42 entries;
  catalog/manifest parity and synthetic disclosure are pinned by
  `tests/test_part35_demo_data.py`, `tests/test_part37_demo_assets.py`, and
  `tests/api/test_samples*.py`.
  Notebooks consume the shipped files (canonical source-of-truth checks in
  `tests/test_data_provenance.py` and `tests/test_notebook_variants.py`).
  The full notebook re-execution lane was not run in this session; the
  freshness/source/version checks were run and the shipped CSV bytes are
  unchanged in this pass.

## Part 37 — demo-asset follow-ups (2026-12-31)

The catalog grew from 24 to 42 entries; `examples/samples_manifest.json` was
regenerated and `tools/build_example_data.py --check` stays byte-clean. The
builder verifies every immutable source under `tools/demo_sources/` by size
and SHA-256 before copying it into `examples/data/`.

- **Real docking pair**: `lysozyme_1aki.pdbqt` is the Meeko-prepared chain-A
  1AKI receptor (1,262 atoms); `aspirin_docked_1aki_vina.pdbqt` is a real
  AutoDock Vina 1.2.7 run (seed 42, exhaustiveness 8, 9 poses, top score
  -5.204 kcal/mol). Contacts against `lysozyme_1aki_clean.pdb` reproduce 170
  records (155 vdw, 8 hydrophobic, 7 hbond, min distance 2.963 Å). The
  synthetic `contacts_demo_ligand.pdbqt` remains as an audit fixture; the
  catalog description now points to the real docked pose.
- **Docking campaign visibility**: the campaign `README.md`, the ibuprofen
  DLG, the incomplete nicotine log, and the benzocaine MISSING_LOG README
  are catalog entries. The GUI routes only PDB/PDBQT text to the receptor
  lane, ligand PDBQT to the 3D ligand lane, DLG to the log lane, and leaves
  README text copy-only.
- **Real experimental ML data**: `delaney_solubility.csv` holds all 1,144
  Delaney ESOL rows (MIT-licensed `PatWalters/solubility` mirror; original
  Delaney 2004, doi:10.1021/ci034243x), renamed to `compound_id`, `SMILES`,
  `logS_measured`, `logS_esol_predicted`. All values are unchanged; the 21
  repeated SMILES rows (two named measurements for one structure) are kept
  and disclosed rather than silently merged. Every SMILES is RDKit-valid.
- **MD demo files**: `md_demo_topology.pdb` (60 atoms), 
  `md_demo_trajectory.pdb` (8 models x 60 atoms), and `md_demo_colvar.xvg`
  (41 time points, 0–10 ns, C-alpha RMSD and Rg) are deterministic and
  clearly labelled synthetic. The MD page now routes the topology and
  trajectory samples into the real-file lane and the COLVAR sample into
  the XVG paste lane.
- **Ready ligand structures**: `ibuprofen`, `naproxen`, `paracetamol`, and
  `caffeine` PDBQTs (16/18/13/14 atoms) are shipped and catalogued as real
  3D ligand inputs. The existing aspirin and campaign ligands are unchanged.
- **Extended AMR demo**: `EXTENDED_DEMO_AST_PANEL` adds 10 interpreted
  cells to the core 16-row panel (26 rows over 12 isolates; S=13, R=8,
  NO_BREAKPOINT=5) without touching `amr_demo_cohort.csv`. All rows are
  `SYNTHETIC_DEMO`. `amr_demo_amrfinder.txt` is a synthetic three-hit
  AMRFinderPlus-style TSV (TEM-1, CTX-M-15, KPC-2).
- **PK/PD enrichment**: `pk_profile_iv.csv` adds a 49-point IV bolus
  series alongside the unchanged oral profile; `pk_population_covariates.csv`
  adds 12 subjects x 10 times with dose, weight, age, sex, and creatinine
  clearance. The PK/PD page refreshes its dataset bridge after a demo
  tabular load.
- **Tests and checks run in this pass**: builder regeneration + `--check`;
  focused pytest suites `test_part37_demo_assets.py`, `test_part35_demo_audit.py`,
  `test_data_provenance.py`, `test_database_audit.py`,
  `tests/api/test_samples.py`, `tests/api/test_samples_packaging.py`;
  frontend `npx tsc --noEmit` and vitest tests for docking and MD demo
  routing. Not runtime-tested: Windows installer/Tauri/WebView2 packaged
  sidecar, and a live MDAnalysis trajectory decode (MDAnalysis is not
  installed in this sandbox; the MD files were validated structurally).

## Honest remaining work

See `docs/QA/REMAINING_GAPS.md` — the four producer-notebook
conversion gaps are CLOSED (r734, verified live on the r737 tree:
every producer notebook's data cell loads the shipped repaired CSV,
the whole set re-executed at the shipped 1.2.304 with error-outputs 0,
the no-output twins re-synced, and the 119-test freshness gate green).
The canonical source-of-truth model (part32 §3.1): the deterministic
builder (`tools/build_example_data.py`) generates the shipped data;
the notebooks consume the checked-in files; notebook outputs are
reproducibly refreshable from those files. No stale claims remain on
this lane; any residual gap is tracked in `REMAINING_GAPS.md`.
