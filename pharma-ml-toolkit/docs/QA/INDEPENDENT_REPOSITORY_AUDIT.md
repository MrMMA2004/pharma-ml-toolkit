# Independent Repository Audit — part28 (2026-12-16)

> Auditor: the part28 window (the interactive MASTER_PROMPT part28 session).
> Method: source-based verification against the live tree, live GitHub API,
> live CI run results, local test gates, and browser-rendered evidence —
> not worklog claims. Every row below carries its own verification method.

## 1. Baseline state

| Item | Observed value | Verification |
|---|---|---|
| Repository | `MrMMA2004/pharma-ml-toolkit` (public) | GitHub API |
| Default branch | `main` | GitHub API |
| main at task start | `7aaf43f7` ("r708 addendum …") — the exact SHA the part28 brief cites | `git rev-parse` + API |
| Local checkout at session start | rolled back to a round-186-era HEAD (`2eb0ede`) with round-708-era working files (2,687 dirty entries) — the documented sandbox-rollback class | `git status`, counter note |
| Recovery drill executed | PAT re-extracted to the 600-mode file (validated 200 OK, never printed) → remote re-added → fetch → `git reset --hard origin/main` → worktree pruned → `venv_repair.sh` green → dev server up (port 3000, HTTP 200) | this session's commands |
| Remote branches at start | `main`, `audit/project-health-20261215` (`4dd6f9fe`), `freebuff/followups-r706` (`f38fb4fd`, an unrecorded r709) | `git ls-remote` |
| Latest release | `v1.2.296` (published 2026-12-06T23:39:24Z): zip 41,732,631 B · wheel 2,770,940 B · sdist 3,883,438 B · EXE 571,047,342 B · MSI 724,070,548 B · RELEASE_MANIFEST.json · sbom.cdx.json · SHA256SUMS.txt | GitHub API |
| Open PRs | 0 | GitHub API |
| Open branches disposition | `freebuff/followups-r706` absorbed by a documented true merge (merge commit `acc67cea` — content-identical re-creation of the window's original `bcd78868` merge after the ninth sandbox rollback ate it un-pushed; parents `7aaf43f7` + `f38fb4fd`); `audit/project-health-20261215` **PRESERVED** untouched per the part28 rule (its Prisma 7 migration awaits owner reconciliation — see §4) | git merge + API |
| Latest CI on main | Run #787 at `7aaf43f7` — completed/success; #786 at `ce6a6d45` — success; #785 at `154b8e54` — failure (the absorbed branch's mypy class, closed by `ce6a6d45`) | GitHub Actions API |
| CI on the audit branch | Run #788 at `4dd6f9fe` (event `workflow_dispatch`) — completed/success | GitHub Actions API |
| Counter | `scratch/100runs-counter.json`: 503 runs, last_run 2026-12-16, round 708 | file read |

## 2. Scope map (re-verified)

| Scope | Paths | State verified |
|---|---|---|
| Root web app | `src/`, root `package.json`, `prisma/`, root `.github/workflows/` | tsc initially 3 errors (2 code + 1 env), lint 1 warning; after this window's fixes: tsc **clean**, lint 0 errors / 1 pre-existing warning (`src/components/explorer/command-palette.tsx:354` `window.location.assign`) |
| Desktop app | `pharma-ml-toolkit/src/`, `frontend/`, `src-tauri/`, `packaging/`, `tests/` | venv repaired to the pinned stack (pharmaml 1.2.296, fastapi 0.166.0, uvicorn 0.56.0, torch 2.14.1+cpu); ten-chunk gate re-run (see §3); frontend tsc clean; vitest re-run (environmental reap noted in DEFECT_AND_GAP_REGISTER) |
| Shared automation | `scripts/`, `tools/`, `AGENTS.md`, `worklog.md`, `scratch/`, `skills/` | router re-run; 2 real gaps found and fixed (design-system route, AGENTS.md scratch description); scratch census re-measured (1,860 tracked files / 408.2 MB) |

## 3. Independent verification performed this window

| Lane | Command / method | Result |
|---|---|---|
| Gate leg a-c | `pytest` 63 files (via `scratch/hk387_flight.py gate r709`) | rc=1 initially → 2 real findings (one environmental remote-form, one code regression — both fixed this window; see the register); re-verified after fix |
| Gate legs d-e … w-z | 9 legs, 235 files | all rc=0 (d-e 35, f-g 78, h-l 15, m-o 19, p 22, q-s 43, t-v 16, w-z 7) |
| Gate leg api | `pytest tests/api` | first pass SIGKILLed at 519 s under concurrent memory pressure (rc=-9, not a timeout kill — the leg budget is 2700 s); make-up re-run launched standalone (prior-window baseline: rc=0 at 603 s) |
| Frontend typecheck | `npx tsc --noEmit` (frontend) | exit 0, zero errors |
| Frontend vitest | `npx vitest run` | first detached run degraded mid-run by the node_modules reaper (`Cannot find module 'dequal/lite'`, 194 unhandled errors) — environmental; in-call re-run performed at close (prior-window baseline: rc=0, 408 s) |
| Root lint | `bun run lint` | initially 2 errors (introduced by this window's own ECC copy — fixed via the `.agents` eslint ignore for verbatim upstream content) → 0 errors / 1 pre-existing warning |
| Root typecheck | `bunx tsc --noEmit` | initially 2 code errors + 1 env error → **clean** after this window's fixes + `prisma generate` |
| Trigger contract | `od -c` byte-level + `git log -S` history sweep + Actions API events | **F-356-02 disproved as a phantom defect** (see the register) |
| Skill router | `python3 scripts/skill_router.py` (3 task classes) + routing tests | gap found (no design route) → fixed; 18 routing/parity tests green |
| Design System part2 | zip extraction, SVG fill-histogram, 3 full-board renders, VLM board analysis | see docs/design/DESIGN_SYSTEM_PART2_AUDIT.md |

## 4. The Prisma 7 audit branch (`audit/project-health-20261215`) — preserved, not merged

- One commit: `4dd6f9fe` "fix: migrate Prisma client to v7 SQLite adapter".
- Diff vs main (stat): `.env.example`, `.github/dependabot.yml` (+24), `.github/workflows/ci.yml` (+6), `.gitignore`, `eslint.config.mjs`, `package.json` (+20), **`package-lock.json` (+1573)**, `prisma.config.ts` (+11), `prisma/schema.prisma` (+4), `src/lib/db.ts` (+11), `tests/prisma-client-smoke.ts` (+16).
- Its CI (#788, `workflow_dispatch`) is green on the branch.
- Disposition per the part28 rules: **NOT merged.** The migration moves the root app to `@prisma/adapter-better-sqlite3` (Prisma 7.10.1) with `DATABASE_URL=file:./db/custom.db` and a generated client under `src/generated/prisma`. Merging would need: (a) full verification that the relative database URL resolves identically from every supported execution directory, (b) the native adapter's Windows/offline story, (c) the 1,573-line lockfile delta reviewed against the owner's dependency policy, and (d) the owner's explicit authorization. None of those are satisfiable in this window; the branch stays untouched and open for the owner. The same facts were checked for `freebuff/followups-r706` — that branch is this repository's own ritual lineage (one 2-line stats re-true), was absorbed by a documented true merge, and its content conflicts with nothing in the Prisma lane.

## 5. Traceability matrix

| ID | Prior claim | Source location | Independent verification method | Observed result | Status |
|---|---|---|---|---|---|
| B-01 | main at `7aaf43f7`; CI #787 green | GitHub | API + git | confirmed exactly | VERIFIED |
| B-02 | v1.2.296 latest release, same-version re-ship | GitHub | API | confirmed; 8 assets listed | VERIFIED |
| B-03 | counter at 503 / round 708 | `scratch/100runs-counter.json` | file read | confirmed | VERIFIED |
| B-04 | audit branch carries a Prisma 7 migration, CI in progress | branch `4dd6f9fe` | API: run #788 completed/success | confirmed; branch preserved | VERIFIED |
| B-05 | F-356-02: ci.yml reads `branches: ain]`, OPEN | `docs/QA/SECURITY_REMEDIATION_REGISTER.md` | `od -c` bytes; `git log -S`; printf reproduction | **live file has always read `[main]`; the recorded corruption was a viewing-pipeline artifact** | **FAILED (claim disproved) → register trued** |
| B-06 | mypy red #785 closed by the `ce6a6d45` None-guard | worklog | CI API #786 success; source inspected | confirmed | VERIFIED |
| B-07 | "scratch/ is untracked" | `AGENTS.md` line 21 | `git ls-files scratch/` = 1,860 paths | **wrong — scratch is tracked** | FAILED → AGENTS.md trued |
| B-08 | curated routing set = 26 skills | `AGENTS.md` | `ls .agents/skills/` | was 26; now 28 after this window's design-route fix (documented) | PARTIALLY_VERIFIED (count drift trued) |
| D-01 | (new) logistic hypermodel shows penalty | `tests/test_cli_features.py::TestMLTuneCommand` | ten-chunk gate leg a-c | **failed at 7aaf43f7's tree — a shipped regression** | FAILED → FIXED this window (see the register) |
| D-02 | (new) root tsc clean | worklog "pre-existing errors recorded" | `bunx tsc --noEmit` | 2 code errors + 1 env (prisma client ungenerated) | FAILED → FIXED this window |
| D-03 | (new) router routes design-system guidance | part28 §4.3 premise | router run on a design task | **gap confirmed (no design route existed)** | FAILED → FIXED this window |

## 6. Honest not-done / blocked ledger

- Signing (Authenticode OV/EV): `BLOCKED_EXTERNAL` — no owner certificate; unchanged.
- GPU/CUDA desktop legs: `BLOCKED_EXTERNAL` — hosted runners never prove Quadro/CUDA; unchanged.
- Figma design review: `BLOCKED_EXTERNAL` — no Figma access this window (the part2 boards carried their own guidance).
- Owner physical-machine clean install: `BLOCKED_EXTERNAL` — hosted Windows smoke #19 remains the only machine-verified evidence class.
- Full Windows/Rust lanes on the final candidate: relies on CI at the pushed SHA (the push lands after this document is written; run IDs recorded in the worklog at close).
- Harness² upstream execution: NOT RUN as an external service — the methodology (baseline → propose → probe → compare → regression-lock) was applied locally per part28 Phase 3's allowance; recorded in the defect register's method column.
