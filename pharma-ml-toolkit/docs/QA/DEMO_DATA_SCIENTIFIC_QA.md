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
