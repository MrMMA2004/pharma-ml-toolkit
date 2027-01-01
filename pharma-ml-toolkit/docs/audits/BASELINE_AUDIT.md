# BASELINE_AUDIT.md — PharmaML Studio master-prompt part29, Phase A

- **Timestamp (audit-freeze):** 2026-12-17 21:30 UTC (2026-12-18 00:00 Asia/Tehran).
- **Auditing session:** the 511th recorded run (r716), the sixteenth-rollback recovery
  window of the standing `MASTER_PROMPT-2h-sync-100x` job (ID 533878), executing the
  owner's part29 directive ("all requests are approved").
- **Exact commit audited:** `559f61a9bd9baa1b1022d813a7fbe683649d3957` (= `origin/main`,
  the r715 close). Local `HEAD` was reset ff-only onto it after the rollback parked it at
  the absorbed ghost `2eb0ede` (verified an ancestor; ledger verified byte-identical before
  the reset). VERSION `1.2.296`; the NO-RELEASE rule stands.
- **Method:** source-code-first, live-API-verified, reproduction-gated (part29 §0 rules).
  Nothing below is inferred from worklogs or prior summaries: every claim in this file was
  re-measured against the live tree or the live GitHub API during this window.

## 1. Live repository facts (re-fetched, not remembered)

| Fact | Verified value | Evidence |
| --- | --- | --- |
| `origin/main` HEAD | `559f61a9bd9baa1b1022d813a7fbe683649d3957` | `git fetch` + `git rev-parse origin/main`, this window |
| Default branch | `main` | remote refs |
| Non-main remote refs | 9: `audit/project-health-20261215` (38 behind / 1 ahead) + 8 `dependabot/*` (each 11 behind / 1 ahead) | `git rev-list --left-right --count origin/main...<ref>` |
| Open PRs | 8 — all Dependabot (#69 ruff, #70 rust-toolchain, #71 npm pack, #72 npm frontend, #73 npm root, #74 pyinstaller-hooks, #75 rdkit, #76 polars) | GitHub API `GET /pulls?state=open` (HTTP 200, PAT-authenticated via the 600-mode credential file, token never printed) |
| Open issues (non-PR) | 0 | GitHub API `GET /issues?state=open` |
| CI at the audited SHA | `CI` run 50138467358 (push) — completed/**success**; `Push on main` 50138466976 — completed/**success**; `ci.yml` #805 @ `559f61a9` — success | GitHub API `actions/runs?head_sha=559f61a9…` (HTTP 200); links: `github.com/MrMMA2004/pharma-ml-toolkit/actions/runs/50138467358`, `…/50138466976` |
| Zero `arena/*` refs | confirmed (the standing absorb-by-merge lane has nothing to absorb) | `git branch -r \| grep arena` — empty |

All nine non-main branches are stale/diverged from `main` (1 unique commit each, 11–38
behind). Per part29 §13 these are **the owner's lanes** — merge/recreate/disposition
decisions belong to the owner's window, not to a housekeeping firing; this audit records
their state and leaves them untouched (the standing protocol, unchanged since r712).

## 2. The three product surfaces (boundaries verified)

- **Python Toolkit** — `pharma-ml-toolkit/src/pharmaml/` (editable-installable, pins in
  `requirements.txt`; live venv: `pharmaml 1.2.296`).
- **Desktop Studio** — `pharma-ml-toolkit/frontend/` (React/TypeScript, Vite, port 5174) +
  `src-tauri/` (Tauri 2/Rust).
- **Web Console** — the repository root Next.js 16 app (`src/`, its own API routes), served
  on port 3000 (dev server live, HTTP 200, this window).

The part29 §1 file inventory was re-verified against the live tree — all 13 named files
exist with current content (`MLPage.tsx` 11,373 lines; `en.ts` 5,364 / `fa.ts` 4,421 lines;
`ResourceMonitor.tsx` 769; `routes/system.py` 1,512; `ml/training.py` 1,182; etc.).

## 3. Verification battery actually run this window (the honest gate)

- **Ten-chunk pytest gate — ALL TEN LEGS GREEN, rc=0 × 10** (run foreground in batches,
  evidence `scratch/r716_gate_<leg>.txt` × 10): a-c 64 files/192 s; d-e 35/136 s; f-g
  78/153 s; h-l 15/20 s; m-o 19/77 s; p 22/92 s; q-s 44/116 s; t-v 16/51 s; w-z 7/177 s;
  api solo 590 s. Timing signature matches the r715 precedent within noise. The m-o and p
  legs required a make-up after a genuine OOM strike (two concurrent cadences of the same
  ritual doubled memory against the 3.9 GB box — kernel `Out of memory: Killed process`
  captured in dmesg; the orphaned joblib loky workers were swept and both legs re-proven
  green solo; recorded honestly, no hidden retry).
- **Vitest battery — GREEN FIRST-FLIGHT: 294 test files / 2,041 tests, 394 s** (evidence
  `scratch/r716_vitest_fg.txt`), matching the pinned component-test carrier exactly.
- **Registry carrier:** `len(MODEL_REGISTRY) == 33` — pinned by
  `tests/test_algorithm_catalog.py:221`, green inside the gate.
- **Venv pins:** `numpy 1.26.4 / torch 2.14.1+cpu / matplotlib 3.10.9 / openpyxl 3.1.5 /
  pharmaml 1.2.296 / fastapi 0.166.0 / uvicorn 0.56.0`, `STUDIO-REPAIR-DONE` (PySide6 OK,
  pyqtgraph 0.13.7) — repaired foreground this window (`scratch/venv_repair.sh`, rc=0).
- **Zip ritual state:** six homes (root `download/`, root `dist-archive/`,
  `pharma-ml-toolkit/dist-archive/`, `pharma-ml-toolkit/download/`, `upload/`, offsite
  `~/pharma-ml-toolkit-zips/`) hold `pharma-ml-toolkit-v1.2.296.zip` **byte-identical** at
  34,208,113 B, sha-256 `697486d0…` (testzip OK) — the offsite rebuilt this window after
  the rollback wiped it.
- **Web-console carriers (by identity, tree == r715 close):** `SHIPPED_TEST_COUNT` 10,785 /
  `SHIPPED_FILE_COUNT` 2,529 / `SHIPPED_SOURCE_LINES` 745,507 / component 2,041 / registry
  33 (`src/lib/toolkit-stats.ts`). *This round's docs delta re-ships the same-version zip
  and re-trues the file/line carriers — see the r716 CHANGELOG addendum.*

## 4. Roadmap-item statuses (part29's five-state vocabulary)

| Item | Status | Evidence / outstanding acceptance |
| --- | --- | --- |
| Phase A baseline audit | **Verified Working** (this document) | live re-fetch: SHA, branches, PRs, CI, gates — §1 and §3 |
| Phase B ML execution (GUI) | **Not Verifiable in Current Environment** (code surfaces verified present) | `MLPage.tsx` train/predict flow, `routes/ml.py`, `ml/training.py`, `n_jobs` memory-aware resolver, JobManager persistence all present in the live tree; the GUI/E2E reproduction (classification + regression from the actual GUI, model reload, cancel/restart) requires the Desktop Studio on real Windows — outstanding acceptance: `windows-desktop-e2e` |
| Phase C export (GUI) | **Not Verifiable in Current Environment** (chain verified present) | `handleExport` (MLPage.tsx:4609) → `buildPredictionExportRows` → `/api/v1/visualization/table` registration → artifacts download path with digest verification (`services/artifacts/download.ts`, 243 lines; `save_artifact` Tauri command) all present; the reported "clicking Export does nothing" needs the GUI reproduction — not yet reproduced here (no fabricated verdict) |
| Phase D alternative themes | **Partially Working** | `ThemeSetting = "light" \| "dark" \| "system"` + density `comfortable/compact` verified live (`settings/types.ts:34/37`); the Design System alternative-theme registry is **Not Implemented** (no theme registry beyond light/dark/system exists in the live tree) |
| Phase E CPU temperature | **Partially Working** (code-level) | `routes/system.py` guards `psutil.sensors_temperatures` with `getattr` + `NotImplementedError` handling and explicit provider/reason fields (lines 312–340) — no crash path; but no Windows-native provider adapter exists (**Not Implemented**); real sensor reading needs owner Windows hardware |
| Phase F Persian localization | **Partially Working** | key-line parity measured 3,341 = 3,341 (`en.ts`/`fa.ts`); the vitest i18n lane green (294-file battery includes the i18n parity suite); full nested-tree diff + human Persian review outstanding |
| Phase G GUI copy cleanup | **Not Implemented** (no audit pass yet) | needs the systematic string classification sweep (essential/scientific/advanced/diagnostic/obsolete) — queued |
| Phase H performance baseline | **Not Implemented** (baseline exists only for the gates above) | cold/warm start, sidecar handshake, first render, import/train durations not yet measured — queued with targets set after baseline |
| Phase I scratch organization | **Partially Working** (governance exists, layout unchanged) | `SCRATCH_CLEANUP_AUDIT.md` + the sweep drills (33 ghosts swept this window under the full proof chain) govern deletions; the part29-style directory restructure (`active/ audits/ evidence/ …`) **Not Implemented** — owner decision pending (the existing audit's referenced-evidence rules bind) |
| Phase J focused skills | **Partially Working** (inventory exists) | `.agents/skills/` + `skills/` tree live; the 8 `pharmaml-*` packs + `PHARMAML_SKILLS_INDEX.md` **Not Implemented** — queued |
| Phase K roadmap audit | **Partially Working** (per-item audit pending) | architecture docs + ADRs live under `docs/ARCHITECTURE/`; item-by-item proof audit queued |
| Phase L branch consolidation | **Blocked (owner's lanes)** | all 9 non-main branches stale/diverged (§1); part29 §13 forbids wholesale merges; disposition requires the owner's decision window |

## 5. Confirmed issues (code-level, re-verified this window)

1. **Theme registry limited to light/dark/system** — confirmed at
   `frontend/src/services/settings/types.ts:34` (see Phase D above). No alternative-theme
   selector, no chart-palette picker, no theme preview UI exists in the live tree.
2. **CPU temperature depends on psutil's platform coverage** — confirmed at
   `src/pharmaml/api/routes/system.py:312–340`: the route degrades honestly (provider +
   reason fields) but cannot produce a real CPU-temperature reading on Windows hosts where
   psutil raises `NotImplementedError`. No LibreHardwareMonitor/OpenHardwareMonitor/WMI
   provider adapter exists.
3. **`MLPage.tsx` is an 11,373-line component** — confirmed by line count; part29 Phase H
   flags this shape for the profiling pass (re-render/state-factor risk), unmeasured here.
4. **i18n dictionary sizes asymmetric** — `en.ts` 5,364 vs `fa.ts` 4,421 total lines with
   key-line parity 3,341 = 3,341 (comments/prose differ, key trees measured equal by the
   parity suite inside the green battery); the authoritative nested-tree CI parity gate is
   the vitest i18n lane (green this window).

Suspected causes for the owner-reported GUI defects (Phase B/C) cannot be honestly assigned
from this environment — the code paths exist and their unit/API/contract tests are green;
the defects are reported against the Desktop Studio on Windows, whose reproduction window
is the outstanding acceptance test. No fabricated diagnosis is recorded.

## 6. Environment limitations (explicit, per part29 §0.6)

- Linux cloud sandbox (no Windows, no WebView2, no Tauri GUI, no real sensors, no
  signing certificate, no GPU/CUDA). Everything above marked "Not Verifiable in Current
  Environment" needs the owner's physical Windows machine.
- 3.9 GB RAM box: heavy ML legs are memory-bound (the m-OOM strike recorded above); no
  scientific claim here depends on concurrent execution.
- No release is published from this window; no branch is merged or deleted; no force-push;
  no branch protection touched. The standing security constraints held throughout (the PAT
  never printed, never in a URL, argv, or log; stored 600-mode only).

## 7. What this round actually changed

Documentation only (no code paths touched): this audit file, the CHANGELOG r716 addendum,
the RELEASE_READINESS R716 addendum, the web-console carrier re-true — plus the round's
gate/vitest evidence and scripts under `scratch/` and `scripts/`. The same-version zip
re-ship (v1.2.296, fresh bytes) rides this close. Tests: no new pytest/vitest tests this
round (no code changed — part29 §0.2's regression-test rule binds the fix phases, not the
baseline audit).
