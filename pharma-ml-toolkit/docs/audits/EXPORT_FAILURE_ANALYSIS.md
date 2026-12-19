# EXPORT_FAILURE_ANALYSIS.md — PharmaML Studio master-prompt part29, Phase C

- **Timestamp (audit-freeze):** 2026-12-18 22:51 UTC (2026-12-19 02:21 Asia/Tehran).
- **Auditing session:** the 517th recorded run (r722), the twenty-first-rollback recovery
  window, executing the owner's part29 continuation directive ("multiple phases, not the
  housekeeping; all requests are approved; use GitHub actions if needed; push").
- **Baseline audited:** `3fab6100c4b9c0235cae972003c8fa1a1ac29239` (= `origin/main`,
  the r721 receipt-addendum close). VERSION `1.2.296`; the NO-RELEASE rule stands.
- **Method:** source-code-first, live-API-reproduced, failing-test-first (part29 §0
  rules). Every claim below was measured against the live tree or the live route in
  this window — nothing is inferred from worklogs.

## 1. The reported defect and its reproduction verdict

The part29 §1 report: *"MLPage export registers an artifact through
`/api/v1/visualization/table`, then exposes a separate Download button. The user
reports that clicking Export does nothing."*

**Status: `Verified Working` at the API surface; `Partially Working` at the GUI
contract; the Windows GUI acceptance is `Not Verifiable in Current Environment`.**

Evidence for the verdict:

1. **The full chain was reproduced end-to-end at the API level** (the new
   `tests/api/test_ml_export_e2e.py`, 9 tests, all green in this window): dataset
   upload → train → predict → `POST /api/v1/visualization/table` with the EXACT rows
   the GUI's `buildPredictionExportRows` builds → `GET
   /api/v1/artifacts/{id}/download` → the bytes parsed back (csv/tsv via the stdlib
   csv module, xlsx via openpyxl) with columns, row counts, values, and SHA-256
   parity (registry view == `X-Artifact-SHA256` == `ETag` == downloaded bytes)
   verified. No step of the chain silently fails in this environment.
2. **The frontend click path was traced and re-pinned** (`MLExport.i18n.test.tsx`,
   now 7 tests green): the Export button is wired (`onClick={() => void
   handleExport()}`), disabled only without a prediction result or while busy;
   every failure lane renders through the `ErrorBanner`; the artifact line and the
   Download button render from the parsed route answer.
3. **The defect class that survives:** the pre-this-round UX was the part29 §4
   "separate actions" flavor — create, then a SECOND click to save. A user who
   clicks Export once and waits for a FILE to appear sees nothing land: the
   artifact registers (a quiet status line), but no dialog opens, no browser
   download starts. That is the honest shape of "clicking Export does nothing" as
   experienced from the desktop host — fixed this round by implementing §4's
   PREFERRED contract (§3 below).

## 2. The traced call chain (every hop inspected this window)

| Hop | File / function | Verdict |
| --- | --- | --- |
| Export button + busy/disabled logic | `frontend/src/features/ml/MLPage.tsx` (`handleExport`, stage-13 card) | Wired; disabled states honest |
| Row builder | `frontend/src/components/evaluation/exportRows.ts` (`buildPredictionExportRows`) | Prediction column + one `probability_*` per class; `null` cells preserved |
| The raw POST | `MLPage.tsx` → `api.post("/api/v1/visualization/table")` | Token-header lane; errors surface through `describeError` → `ErrorBanner` |
| Request DTO | `src/pharmaml/api/routes/visualization.py` (`VisualizationTableRequest`) | `rows` 1..5000, `format` in {csv,tsv,xlsx,md,json,html}, `filename` |
| Table route | `routes/visualization.py::table` | `pd.DataFrame(rows)` → `export_table` → artifact store register; 422 on DataValidationError/DependencyError |
| Export engine | `src/pharmaml/viz/report.py::export_table` | csv/tsv `to_csv(index=False)`; xlsx openpyxl single sheet, no index |
| Artifact registry | `store.register` → `record.view()` | id/filename/sha256/size/meta returned |
| Download | `frontend/src/services/artifacts/client.ts::download` | Raw lane + `X-Artifact-SHA256`/`ETag` consumed + local `crypto.subtle` re-computation (null on insecure context, honestly) |
| Save lane | `frontend/src/services/artifacts/download.ts::saveArtifact` | view+download+digest-verify+save; mismatch REFUSES the write (`ArtifactDigestMismatchError`); cancelled dialog is neutral |
| Tauri broker | `src-tauri` `commands::save_artifact` (pinned by `download.test.ts`, read-only inspection this round) | Native dialog + write + read-back byte count |

The per-hop unit contracts are pinned by `frontend/src/services/artifacts/__tests__/download.test.ts`
(digest refusal, registry disagreement, insecure-context honesty, URL revocation on the
next macrotask, filename sanitization).

## 3. The UX contract chosen (part29 §4's preferred lane) — implemented this round

**Export now registers the artifact AND immediately saves it in ONE click**: after
`POST /visualization/table` returns, `handleExport` feeds the parsed artifact into the
full `saveArtifact` lane (registry view → download → digest verify → the native save
dialog inside the Tauri host / a browser download otherwise). A cancelled dialog is a
NEUTRAL state line (nothing written, the artifact stays registered, the Download button
remains the retry lane). The saved line renders from the live locale (the outcome
object, not a baked string) with filename, byte count, and save channel; the digest
status surfaces from the save's own verification. The busy state spans create+save.

The strings: `mlExport.savedLineTemplate` / `mlExport.saveCancelledLine` / the
re-trued `mlExport.exportNote`, in BOTH dictionaries (the frozen anchors re-frozen:
`tests/test_frontend_i18n.py::test_the_ml_export_branch_is_bilingual`, 7-key parity).

**Red-first evidence:** the new vitest cases (the preferred-contract drive + the
cancel-neutral drive) were run against the stashed (pre-fix) page — 3 failing — then
re-run against the implementation: `MLExport.i18n.test.tsx` 7/7 green. The first
green run caught and fixed a live-locale defect in the first implementation (the
saved line baked as a pre-formatted string did not follow the runtime Persian
switch; reworked to the outcome-object + inline-template pattern the page's other
lines ride).

## 4. The §4 edge-case matrix — measured this window

| Case | Result | Evidence |
| --- | --- | --- |
| CSV/TSV/XLSX after a real prediction | Round-trip verified: columns, row counts, values, SHA-256 parity | `test_ml_export_e2e.py::TestRegressionExportRoundTrip` (9 green) |
| The classification probability columns | `prediction` + `probability_{cls}`; probabilities real (0..1, sum 1) | `TestClassificationProbabilitiesExport` |
| No prediction result | Button disabled (honest); handler no-ops | `MLExport.i18n.test.tsx` chrome case |
| Zero rows | 422 by the route's own schema (min_length=1) + the GUI's explicit error banner | `TestExportEdgeContracts::test_zero_rows_refused_422` |
| Row cap and cap+1 | Exactly 5000 accepted; 5001 refused 422 | `test_over_cap_refused_422`, `test_at_cap_exactly_5000_accepted` |
| Unicode values | Persian + `β-blocker ✓` cells round-trip in csv/tsv/xlsx | `test_unicode_and_none_cells_round_trip` |
| `None` cells | csv/tsv → empty string; xlsx → empty cell; counts hold | same test |
| Repeated exports / filename collisions | Two distinct artifacts, both parse back | `test_repeated_export_registers_distinct_artifacts` |
| Filename traversal | `../../evil-name` → stem-only registered filename, no directory component | `test_filename_cannot_smuggle_a_directory` |
| Digest mismatch | REFUSES the save (nothing lands) — pinned at the unit lane | `download.test.ts::REFUSES the save on a digest mismatch` |
| Unknown artifact download | 404 | `test_unknown_artifact_download_404` |
| Disk full / permission denied | NOT reproduced in this environment (no writable-path failure injection on this host) — the Tauri broker's write/read-back lanes carry them; the Windows acceptance below covers them | §6 |
| Cancelled native dialog | Neutral state line (implemented + pinned) | `MLExport.i18n.test.tsx` cancel case |
| Expired session | The raw client's 401 lane surfaces through `describeError` → banner (traced; the session-expiry E2E belongs to the desktop lane) | §6 |
| Tauri desktop / browser mode | `saveDownloadedBlob`'s two channels traced + unit-pinned; the REAL Windows dialog is the outstanding acceptance | §6 |

## 5. The implementation landed (r722)

- `frontend/src/features/ml/MLPage.tsx` — `handleExport` extended to the one-click
  create+save contract; `exportSaveOutcome` state (the outcome object); the saved
  line rendered inline from the live template; resets on dataset/model change.
- `frontend/src/services/i18n/en.ts` + `fa.ts` — the `mlExport` branch re-trued to
  7 keys.
- `frontend/src/features/ml/__tests__/MLExport.i18n.test.tsx` — the two new drives
  (red-first; see §3).
- `tests/api/test_ml_export_e2e.py` — NEW, 9 tests: the §4 acceptance matrix
  (parse-back, digests, edges).
- `tests/test_frontend_i18n.py` — the `mlExport` bilingual pin re-frozen to the
  7-key contract.

## 6. Outstanding acceptance (honest, per part29 §0.6 and §14)

- **Windows GUI acceptance — Not Verifiable in Current Environment:** the real
  Tauri host's native save dialog, the write/read-back on a real disk, the
  cancelled-dialog UX, the disk-full/permission-denied lanes, and the browser-mode
  download all need the owner's physical Windows machine. The exact outstanding
  test: train + predict + Export on the Desktop Studio, confirm a readable file at
  the user-selected destination for CSV/TSV/XLSX, cancel mid-dialog, and confirm the
  neutral retry state.
- **The DL twin:** `frontend/src/features/dl/DLPage.tsx` carries the IDENTICAL
  two-step export pattern (create → separate Download). The preferred one-click
  contract should be mirrored there — recorded as the queued follow-up (its own
  i18n branch + its own test twin; not silently folded into this round's ML lane).
- **Session-expiry E2E on the export lane** rides the same Windows lane.

## 7. Prior-round context (discovery aid only, not proof)

The r717 Phase-B round fixed the ML execution surface the same export chain depends
on (the mid-fit cancel discard, the predict rows contract). Nothing in this file
relies on those claims; the E2E above re-verified the chain whole at the r722
baseline.
