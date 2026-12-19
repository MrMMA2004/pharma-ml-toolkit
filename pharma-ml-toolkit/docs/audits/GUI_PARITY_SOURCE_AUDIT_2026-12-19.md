# GUI_PARITY_SOURCE_AUDIT_2026-12-19.md — PharmaML Studio master-prompt part30, Phase 2 §2.1 (the historical sources; the parity record re-validated)

- **Timestamp (audit-freeze):** 2026-12-19 14:51 UTC (2026-12-19 18:21 Asia/Tehran). Same window as `REPO_BASELINE_R726.md` (the 521st recorded run, r726).
- **Scope:** part30 §2.1 whole — the historical-source recovery, the quarantined-legacy inventory, and the re-validation of the shipped R440 parity matrix against the live tree and the live CI receipts. The §2.2 end-to-end action traces and the §2.3 Next.js Web Console audit are the queued next lanes; the §2.3 first finding is recorded in section 5.

## 1. The historical Playground (recovered from the git object store, verified)

| Anchor | Value | Evidence |
| --- | --- | --- |
| Final historical file | `pharma-ml-toolkit/playground.py` — 30,047 lines | `git show 3d64ad86^:pharma-ml-toolkit/playground.py`, this window |
| The parent commit | `3d64ad86^` = `199280ad0ee5c49650b4d6d0e68ad2e52e94f60a` (the round-303 true-up) | `git log --oneline -3 3d64ad86` |
| Blob SHA | `5f102ebe2ffdfe4ca12cddb6388222641b491670` | `git rev-parse 3d64ad86^:pharma-ml-toolkit/playground.py` |
| Retirement | commit `3d64ad86` (round 304, part12 Phase 3) deleted it: `playground.py | 30047 -----` | `git show --stat 3d64ad86` |
| Shape | Tk (a `ttk.Notebook` app; 3 classes, 74 top-level functions, 502 methods) | the recovered blob |
| The 13 tabs | Home, Chemistry, PK/PD, Cell Lines, Docking, Data & ML, Unsupervised, Deep Learning, Generative, Foundations, Best-of ML, Response AI, Utilities | the recovered blob |
| Decoy warning | `scratch/r337-wip/playground.py` (30,026 lines) is the PRE-r297 variant — 21 lines older than the git blob (missing the r297 clipboard-race fix `_cancel_idle_reset`); the git blob is authoritative and this audit used it | diff-verified this window |

## 2. The quarantined PySide6 Studio (inventory)

- `legacy/` = 150 `.py` files, 32,904 lines total. `studio.py` = the 66-line retired launcher banner (NOT an entry point).
- `legacy/ui/pages/` = **29 files, 22,078 lines** (18 page modules + 11 dialogs). Page modules by size: ml_workbench 3,998; deep_learning 1,773; model_analysis 1,732; utilities 1,263; bestofml 1,210; generative 1,200; responseai 1,170; image_lab 1,129; docking 1,011; unsupervised 825; biology 734; pkpd 707; foundations 692; table_tools 687; chemistry 681; data_explorer 642; molecular_dynamics 409; dashboard 264; campaign_wizard 244; settings_page 216. Dialogs: uncertainty 238; reproducibility 212; preparation 208; validation 197; file_split_audit 189; calibration 168; declared_manifest 166; campaign_status 113.
- `legacy/ui/widgets/` = 27 modules (job_center, resource_monitor, workflow_templates, search_palette, plot_widget, data_table, ...); `legacy/ui/workers/` = `job_worker.py`; the top-level `legacy/ui/` also carries main_window, nine_cards, card_workspace, theme_manager, studio_theme, design_tokens, search_palette, search_index, qt_import_guard, qt_noise_filter, font_loader, doctor, headless, introduction, app_settings, home + `native/` (the EGL stub).
- `legacy/tests_ui/` = 74 files (archival; outside the default pytest gate — run explicitly when PySide6 is installed).
- Quarantine contract: `legacy/README.md` (part18 §10) — status UNSUPPORTED, excluded from production packaging (the Windows sidecar spec excludes PySide6/shiboken6/pyqtgraph/qt_material/qdarkstyle). Retirement pins: `tests/test_legacy_retirement.py` (13 pins). The retired GUIs are never to be resurrected as production entry points (part30 rule 8).

## 3. The current surfaces (the map for the §2.2 trace work)

- Desktop Studio (React/Tauri): `frontend/src/features/` = 11 workspaces (bacteriology, datasets, dl, docking, generative, introduction, md, ml, pkpd, visualization, workflows) each with a Page + lane components + tests; the shared shell (`App.tsx`, `StartupGate.tsx`, `workspaces.ts`); `src-tauri/src/` = `backend_manager.rs`, `commands.rs`, `security.rs`, `lib.rs`, `main.rs`.
- Backend: `src/pharmaml/api/routes/` = 39 route modules.
- Web Console (the distinct product, not to be merged with the Studio): root `src/` Next.js + Prisma — the §2.3 audit lane.

## 4. The parity record — re-validated, not rebuilt

The shipped machine-readable matrix `docs/QA/R440_PLAYGROUND_STUDIO_PARITY_MATRIX.json` (r440 / part27 Phase 1; generated 2026-12-07; 1,586 lines) is anchored to exactly the anchors this audit re-derived independently from the git object store (section 1): `playground_final_commit 3d64ad86^`, 30,047 lines, 29 studio pages, the 74-file legacy suite. Its 82 rows = 13 playground tabs + 62 studio capabilities + 7 cross-cutting features; the status vocabulary is the spec's own (already-present 78 / superseded-by-safer-method 3 / not-applicable 1 / missing-but-valid 0).

Re-validation performed this round:
1. **The guard suite** `tests/test_parity_matrix_r440.py` (15 tests) pins the schema, the row counts, the vocabulary, and cross-checks every machine-derived column against the live tree: the 62 studio rows must equal the live capability registry's ids; every claimed React surface file must exist under `frontend/src/`; every claimed backend prefix must be a real router prefix in `src/pharmaml/api/routes/`; the evidence carriers must exist; the retired roots must stay absent. CI run `50492889748` at the audited tip `1138529e` — the Python 3.10 / 3.11 / 3.12 lanes completed SUCCESS: the guard is green at the audited tree, live-verified by the runner, not by worklog claim.
2. **The anchor re-derivation**: section 1's numbers were re-derived from the git object store this window and match the matrix's `historical_sources` block exactly.
3. **The row-level re-verification beyond the guard** (the part30 rule "do not trust an old parity matrix without verifying each row against current implementation and tests"): the guard itself performs the machine-verifiable row checks — the rows' load-bearing claims (registry ids, surface files, router prefixes, retirement pins). The rows' scientific-behavior claims ride the suites the matrix cites (the R433 20-family feature-factory matrix, the R436 connection audit — 236 ops connected / 0 backend-only / 0 contract-gap — and the legacy-retirement pins). **Honest limit:** the per-row interactive-behavior verification (each control's live rendering / UX equivalence in the shipped Studio) is NOT re-proven this round — it is exactly the queued §2.2 trace work; the web-console-side parity (the R723/R724 gap closures + the studio bridge) is documented in `docs/WEB_CONSOLE_GUI_GAP_REVIEW.md`.

## 5. Findings + queued lanes

1. **`next.config.ts:35` — `typescript.ignoreBuildErrors: true` remains** (the part30 §2.3 named defect class). The repair lane: surface the underlying TypeScript errors, fix them, remove the bypass, and add an explicit typecheck gate to the Web console CI lane. OPEN — the next §2.3 round. (No eslint ignore is present in the config; ESLint is configured at the repo root only.)
2. **§2.2 end-to-end traces** (`visible control -> React handler/state -> typed service -> HTTP/WS/IPC -> FastAPI route -> domain engine -> job/artifact store -> response -> rendered result`): the map is inventoried (11 workspaces, the services layer, the 39 route modules); the per-action trace pass is queued. Targets named by part30 §2.2: missing/decorative actions, wrong routes, DTO drift, duplicate business logic, stale OpenAPI types, broken state persistence, error/loading/empty states, untranslated strings, hidden workflows, keyboard/RTL/a11y defects, oversized page components, unbounded polling.
3. The physical Windows GUI acceptance items remain the owner's lanes (the standing list).
