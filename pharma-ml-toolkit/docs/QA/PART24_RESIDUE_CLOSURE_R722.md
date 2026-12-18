# Part24 Residue Closure — r722 (parts 1–28 gap close-out)

This record closes the actionable gaps carried from parts 1–28 on the
`synchronized main tree`. It states what shipped, what was already
closed on main, and what remains honestly owner-blocked.

## 1. Part24 taxonomy / AWaRe verification sync — CLOSED

- **Module**: `pharma-ml-toolkit/src/pharmaml/amr/aware_sync.py`
  (`AWARE_SYNC_VERSION = "1.0.0-part24-aware-sync"`).
- Offline, owner-supplied CSV/TSV extract parser with byte/record caps,
  per-row rejection reasons and conflicting-duplicate refusal.
- Match by generic name or alias; report matched, mismatched,
  missing-in-extract and unknown-in-extract entries; the seed catalog
  stays immutable (`verify_aware_sync`).
- `apply_aware_sync` returns a NEW catalog tuple with verified groups
  and the source version recorded in each updated entry's provenance.
- The taxonomy half of the lane already shipped in part25 Phase 16
  (`taxonomy_sources.py`, `POST /api/v1/amr/taxonomy/import`,
  `GET /api/v1/amr/taxonomy/imports`).
- `MODULE_STATUS["antibiotic_catalog"]` and the workspace audit
  item-102 notes updated to state the implemented lane.
- Tests: `tests/test_amr_aware_sync.py` (6), plus the updated
  `tests/test_amr_workspace_audit.py`.

## 2. Part24 AMR PDF report lane — CLOSED

- **Module**: `pharma-ml-toolkit/src/pharmaml/amr/report.py`
  (`build_amr_pdf_report`).
- `POST /api/v1/amr/export/report` now renders the session payload into
  a real PDF through `save_pdf_report` and registers it as an artifact
  (`kind="report"`, `content_type="application/pdf"`, digest-verified
  download). The JSON manifest + sha256 response is unchanged; the
  response adds the registered `artifact` view.
- The report carries: isolate cohort, AST observations and
  interpretations (standard + table version per row), resistance gene
  calls, methods/standards/source citations, limitations, software
  version, research boundary and the payload sha256. Empty sessions
  render an explicit "no rows in this session" note.
- Frontend: the Reports stage shows **Download PDF report** and saves
  through the existing digest-verified save lane (`saveArtifact`);
  `parseExportReport` parses the optional artifact view.
- Tests: `tests/api/test_amr_report_pdf.py` (2);
  `BacteriologyPage.test.tsx` (the PDF download case);
  `tests/test_amr_workspace_audit.py`.

## 3. Part24 G-8 full-app keyboard audit — CLOSED (source + guard + interaction)

See `docs/QA/KEYBOARD_ACCESSIBILITY_AUDIT.md`. The static guard is
`frontend/src/features/workflows/__tests__/keyboardAccessibilityAudit.test.ts`
(4 tests), and the real keyboard interaction suite
`frontend/src/features/workflows/__tests__/keyboardInteractionAudit.test.tsx`
(1 test) drives Tab / Escape / Enter through the shared shell. The
live browser walk on the packaged Windows app remains an owner
acceptance check.

## 4. Part24 G-7 / G-9 UX residue — already CONNECTED on main (r426)

`RunLineage.tsx` consumes both `POST /api/v1/runs/compare` and
`GET /api/v1/runs/{run_id}/environment-card`; the gap report's old
"open UX residue" sentence was stale and is corrected.

## 5. Part27 REQ-16 paper plotting style — CLOSED

- **Decision**: yes — a scoped style is supported, Matplotlib only.
- **Files**: `src/pharmaml/viz/paper.mplstyle` (bundled via package-data)
  and `src/pharmaml/viz/paper_style.py` exposing `paper_style()`, a
  `matplotlib.rc_context` wrapper whose rcParams are restored on exit.
  It never touches Plotly, CSS or the GUI.
- **Tests**: `tests/test_viz_paper_style.py` (4).

## 6. Part28 scratch cleanup — already closed on main (r713/r714)

The referenced duplicates were classified `KEEP_EVIDENCE`, the three
unreferenced extras were removed under the proof chain, and the
batchc/wave family manifest landed
(`scratch/batchc_wave_manifest_r714.json`). No further action was owed.

## 7. QA record reconciliation

- F-356-02 is a phantom defect (`RESOLVED`, never broken in bytes).
  The r714 "FIXED" wording is corrected to "RESOLVED (phantom)" where
  it appears in the QA reports; the main register already carries the
  byte-level proof (`DEFECT_AND_GAP_REGISTER.md` P-2,
  `SECURITY_REMEDIATION_REGISTER.md`).
- `DEFECT_REGISTER.md` carries the r722 closure addendum.

## 8. Honestly NOT closed (owner-side / by design)

These are not code gaps and are not claimed as executed:

- licensed breakpoint known-answer tables (owner-licensed data);
- CARD/RGI license-gated adapter; FASTQ not implemented (by design);
- code signing (owner certificate); real GPU/CUDA desktop legs;
  Figma editing; owner physical Windows clean install and packaged-app
  R05/R06/R13/R22 checks; the live browser keyboard walk;
- real owner datasets (the `n_jobs=14` config and Vina `01_cco`
  inputs were never supplied);
- the next tag-ship merge-aware sums workflow (takes effect at the
  next authorized release).
