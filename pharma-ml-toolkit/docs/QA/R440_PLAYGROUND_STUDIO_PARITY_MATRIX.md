# Round 440 — the Playground/Studio parity matrix, machine-readable (part27 Phase 1)

Phase 1's mandate: recover the legacy GUI capabilities from **Git
history, not the filesystem alone**, build the machine-readable parity
matrix BEFORE any migration decision, and keep the retired roots
absent. This document is the human-readable companion to
**`R440_PLAYGROUND_STUDIO_PARITY_MATRIX.json`** (the deliverable); the
guard suite `tests/test_parity_matrix_r440.py` (15 tests) pins both.

## The two legacy surfaces (the archaeology)

1. **The Tk playground** — `pharma-ml-toolkit/playground.py`, final
   version recovered from Git history at **`3d64ad86^`** (the parent
   of the round-304 retirement commit): **30,047 lines**, 13 tabs
   (`_build_tabs` at lines 3752–3765: Home, Chemistry, PK/PD, Cell
   Lines, Docking, Data & ML, Unsupervised, Deep Learning,
   Foundations, Best of ML, ResponseAI, Generative, Utilities). The
   file is absent from every worktree (the round-304 pins); history
   keeps the final version, which is where this round read it.
2. **The PySide6 Studio** — quarantined under `legacy/` (the part18
   §10 directive): the launcher-only `legacy/studio.py` (the RETIRED
   banner), `legacy/ui/` with **29 page/dialog modules** across the
   **18 sections** the capability registry records, and the 74-file
   archival suite `legacy/tests_ui/` (outside the default pytest
   gate). Its `README.md` declares UNSUPPORTED; the sidecar excludes
   the whole Qt stack.

The Rosetta Stone between them and the current product is
`src/pharmaml/studio/capability_registry.py` — the 62-row capability
inventory (every row: engine module, public API, card, section,
status, tests), projected live by `GET /api/v1/capabilities`.

## The matrix (the method)

82 rows = **13 playground tabs + 62 studio capabilities + 7
cross-cutting comparisons** (the spec's own checklist: suggested
inputs, resource controls, help, the Tk chrome, the flat Top-K, the
bad-residue fallback, the report bundle). Columns are exactly the
spec's nine: legacy feature, historical source/commit, underlying
engine, current backend API, current React workflow, tests, status,
scientific validity, migration decision.

Every machine-checkable column is **measured, never asserted**:

* the backend-API column is parsed from `src/pharmaml/api/routes/*.py`
  (the router prefixes that actually import each capability's engine
  module — the guard re-derives the prefix set and refuses any claim
  not covered by a real router; the first run of that guard caught a
  hyphenation typo in a hand-written claim, exactly as designed);
* the React-workflow column rides the curated 18-section bridge, every
  surface path existence-checked at build time AND in the guard;
* the studio rows are exactly the live registry's 62 capability ids
  (set-equality in the guard);
* the retirement stays re-asserted here (no root `playground.py` /
  `studio.py` / `test_playground.py`, the quarantine banner, no active
  PySide6 pin — `requirements.txt`'s lines 93–101 are the commented
  archival install recipe, and the guard parses only active pins).

## The verdict

| Status | Rows |
|---|---|
| already-present | 78 |
| superseded-by-safer-method | 3 |
| not-applicable (Tk chrome) | 1 |
| **missing-but-valid** | **0** |

The three supersessions, each naming its safer method:

1. **The playground's flat Top-K-with-target feature ranking** →
   `FoldAwareTopK` (supervised ranking fitted inside training folds
   only — a deliberate scientific correction, the R433 record).
2. **The automatic bad-residue auto-remove docking fallback** → the
   opt-in `allow_bad_res` (default OFF, every removed residue ID
   displayed, the typed 422 near-binding-site confirmation).
3. **`viz.images` (the PySide6 image-inspection viewer)** → the engine
   functions (`export_image`/`sniff_format`) live on in the four-format
   artifact export lane (incl. TIFF); a standalone image viewer is
   outside the current product's scientific scope — re-open only on a
   concrete owner requirement.

**Zero missing-but-valid rows**: every recovered capability is already
present in the current React/Tauri workflows (the evidence carriers:
the R433 20-family matrix, the R436 connection audit — 236 ops
connected / 0 backend-only / 0 contract-gap — and the per-lane
suites), superseded by a named safer method, or not-applicable Tk
chrome. No migration implementation was required this round; none was
invented.

## Honest limits

* The "already-present" claims are connection-level and lane-level
  (the audit + the suites); per-control parameter parity inside each
  lane is the R433 matrix's chemistry scope and the per-lane Stage-D
  suggested-input/params tables — a full parameter-by-parameter audit
  of all 62 capabilities is not claimed here.
* The studio's archival suite (`legacy/tests_ui/`, 74 files) stays
  outside the default gate by design; this round did not resurrect it.
* The part27 Phase 5+ lanes (the shared WorkflowDefinition contract,
  global subsection search, the Persian locale) are the queue's next
  entries; the matrix's bridge column gives each its surface anchor.
