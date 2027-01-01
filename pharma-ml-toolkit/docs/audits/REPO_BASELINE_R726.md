# REPO_BASELINE_R726.md — PharmaML Studio master-prompt part30, Phase 1 (the live repository, branch, CI and release baseline)

- **Timestamp (audit-freeze):** 2026-12-19 14:51 UTC (2026-12-19 18:21 Asia/Tehran).
- **Auditing session:** the 521st recorded run (r726), executing the owner's part30 directive — the gateway message "MASTER_PROMPT part29 / Use GitHub actions if needed / Answer in English / Push" carrying the `MASTER_PROMPT part30.md` attachment. part29 itself was verified closed whole at r725 (its twelve phases A-L all landed on the durable remote), so the actionable window is the attached part30 master prompt; this interpretation is recorded here, honestly, instead of assumed silently.
- **Exact commit audited:** `1138529e2ec97a37da94801d7541165074eaf10c` (= `origin/main`, the r725 close). The sandbox arrived rolled back (HEAD parked at the round-186-era ghost `2eb0ede`, the remote config wiped, ~1,383 tracked mods plus untracked stale residue); the recovery ran the standing drill this window: the remote re-added, `origin/main` fetched, the stale working tree preserved whole as the stash `sandbox-rollback-residue-preserved-r726` (nothing deleted), and main rebuilt onto `1138529e` after the merge-base proof showed the parked HEAD was an ancestor (a rebuild-forward — nothing unique discarded). VERSION `1.2.297`; the NO-RELEASE rule stands this round.
- **Method:** source-code-first, live-API-verified (part30 mandatory rule 1). Every claim below was re-measured against the live tree, the live GitHub REST API, or the downloadable release bytes during this window. Historical worklogs were used only to locate lanes, never as proof.

## 1. Live repository facts (re-fetched, not remembered)

| Fact | Verified value | Evidence |
| --- | --- | --- |
| `origin/main` HEAD | `1138529e2ec97a37da94801d7541165074eaf10c` | `git fetch` + `git rev-parse`, this window; REST `list_commits` |
| Default branch | `main` | remote refs; the v1.2.297 release `target_commitish` |
| Branches on the remote | `main` ONLY — protected | REST branch list, this window |
| Latest tag | `v1.2.297` -> `9a88de44235b40828f4e5dcf3bef323c8c8021e2` (lightweight; `git describe` = `v1.2.297-1-g1138529e`) | REST tags + local git |
| Latest stable release | `v1.2.297` (published 2026-12-19T12:11:41Z; not draft, not prerelease) | REST release API |
| CI at the audited tip | run `50492889748` (CI) and `50492888950` (Push on main) — both completed SUCCESS; check-runs at `1138529e`: 26/26 completed/success | REST Actions runs + check-runs, this window |
| Working tree | clean (`git status --porcelain` = 0) at audit-freeze | local git |

## 2. Pull-request dispositions (merged_at evidence, not closed-state guessing)

| PR | Title | State | merged | Disposition |
| --- | --- | --- | --- | --- |
| #79 | chore(deps-dev): root npm minor-and-patch (2 updates) | closed 2026-12-18T12:09:38Z | false | closed-unmerged — the r719 absorption landed the same bumps as true merges; branch ref deleted |
| #78 | chore(deps): /packaging/windows (3 updates) | closed 2026-12-18T12:09:41Z | false | closed-unmerged — absorbed at r719 (fastapi 0.168.1 / uvicorn 0.57.0 true-ups) |
| #77 | chore(deps-dev): /frontend (2 updates) | closed 2026-12-18T12:09:40Z | false | closed-unmerged — absorbed at r719 |
| #76 | polars >=1.0,<3 | closed 2026-12-18T09:21:45Z | false | closed-unmerged — the r718 absorption |
| #75 | rdkit >=2023.9,<2026.9.4 | closed 2026-12-18T09:21:47Z | false | closed-unmerged — the r718 absorption |
| #74 | ruff 0.17.6 -> 0.17.7 | closed 2026-12-18T09:21:39Z | false | closed-unmerged |
| #73 | root npm minor-and-patch (2) | closed 2026-12-18T09:21:36Z | false | closed-unmerged — the r718 absorption |
| #72 | pyinstaller-hooks-contrib >=2026.11 | closed 2026-12-18T09:21:43Z | false | closed-unmerged — the r718 absorption |
| #71 | /packaging/windows minor-and-patch (4) | closed 2026-12-18T09:21:41Z | false | closed-unmerged — the r718 absorption (the scipy 1.18.1 leg REVERTED with pip ResolutionImpossible evidence: needs numpy>=2.0 against the stack's numpy==1.26.4) |
| #70 | dtolnay/rust-toolchain 1.92.0 -> 1.120.0 | closed 2026-12-18T09:21:34Z | false | closed-unmerged — the re-landed corruption the r725 fix-up re-repaired to @1.92.0 (a nonexistent rust version; the windows lane is tags/dispatch-only so CI never caught it) |
| #69 | /frontend minor-and-patch (4) | closed 2026-12-18T09:21:38Z | false | closed-unmerged — the r718 absorption |
| #68 | fix(api): skip kernel sentinel readings in CPU temperature telemetry | closed 2026-12-15T22:10:52Z | false | closed-unmerged — the branch's lane was superseded by the r722 Phase E provider adapter (the 9-field contract + the sentinel handling) that reached main through the r724 Phase L absorption |
| #67 | Freebuff/evidence followups | closed 2026-12-15T19:44:54Z | **true** | MERGED (merged_at 2026-12-15T19:44:54Z, head 8e015865) |
| #66 | /packaging/windows (23 updates) | closed 2026-12-13T16:08:08Z | **true** | MERGED |
| #65 | minor-and-patch (6 updates) | closed 2026-12-13T08:05:50Z | **true** | MERGED |

Zero open PRs at fetch time; zero open issues at fetch time; every non-`main` remote ref deleted (the r718/r719 absorb-all + the r724 Phase L consolidation — re-verified live this window: the branch list is `main` only).

## 3. Release + installer evidence (v1.2.297)

| Asset | Bytes | SHA-256 (GitHub asset digest) | SHA256SUMS.txt parity |
| --- | --- | --- | --- |
| PharmaML_Studio_Setup_v1.2.297.exe | 570,636,074 | 35333331dbcfb0ff04ca6d1604f99fba74d0e12fe3e8241d9061a1bab9b8166a | MATCH |
| PharmaML_Studio_v1.2.297.msi | 723,140,724 | 94b05b9c6a439bf6c73e9ecb63b0bc8cd81c5a0a6dafea245750de553c41cbcf | MATCH |
| pharma-ml-toolkit-v1.2.297.zip | 41,927,796 | 12821a132ac800d7fedbd0eaa2d54e494e3815dfdcf258a4042ef85305663784 | MATCH |
| pharmaml-1.2.297-py3-none-any.whl | 2,795,680 | 240095d1c8d1319d13d3027d3dc3e53f97dad84b673f67c70e88cf4891c7ac61 | MATCH |
| pharmaml-1.2.297.tar.gz | 3,918,272 | 55813f1484494916388ce60d62c6871f494e45160764ca214293b071b464079c | MATCH |
| RELEASE_MANIFEST.json | 510 | 7ae533c95d689e19984d4f298bb187f2738e54cdeeb57f5874963114991cf2b1 | MATCH |
| sbom.cdx.json | 24,677 | ddd1c6a1e8261cfb49c88ef1fc725b32c921e98ac604a465d22e9cb31120d65e | MATCH |
| SHA256SUMS.txt | 655 | 7284c7d0bbd955069cceb1d315c32f82bfcdad0dfdb58171a33717135b089493 | (the file itself) |

- The downloadable SHA256SUMS.txt (fetched and parsed this window; 7 lines) matches the GitHub asset digests **7/7**.
- Both installers correspond to the same source/version: RELEASE_MANIFEST.json (downloaded and parsed this window) records version `1.2.297`, commit `9a88de44235b40828f4e5dcf3bef323c8c8021e2` (the tag commit), runner `windows-2022`, python `3.12`, node `22`, rust `1.92.0`, pyinstaller `6.22.3`, webview2 offline-installer bundled, and the two artifacts at the exact live sizes (570,636,074 B / 723,140,724 B). Check-runs at `9a88de44`: 29/29 completed/success (both installer-build jobs, the clean-runner install smoke, and the source Release lane).
- The Windows Install Smoke lane dispatched on the fresh tag: run `50491910612` completed SUCCESS (20/20 steps) — the MSI silent install exit 0 with the installed sidecar's live handshake answering `version=1.2.297`, the uninstall clean, and the 1.2.296 -> 1.2.297 upgrade leg with the user-data marker retained. The Defender scan stays honestly INCONCLUSIVE on the runner image (MpCmdRun absent). A hosted-runner smoke is NOT an owner-machine acceptance.

## 4. Version-carrier reconciliation (12 carriers, all at 1.2.297)

| Carrier | Location | Verified value |
| --- | --- | --- |
| VERSION | `pharma-ml-toolkit/VERSION` | `1.2.297` |
| pyproject | `pharma-ml-toolkit/pyproject.toml` | `version = "1.2.297"` |
| Python package | `src/pharmaml/__init__.py` | `__version__ = "1.2.297"` |
| Tauri config | `src-tauri/tauri.conf.json` | `"version": "1.2.297"` |
| Cargo | `src-tauri/Cargo.toml` | `version = "1.2.297"` |
| Frontend package | `frontend/package.json` | `"version": "1.2.297"` |
| Frontend app | `frontend/src/lib/version.ts` | `APP_VERSION = "1.2.297"` |
| Web console pin | root `src/lib/toolkit-version.ts` | `SHIPPED_TOOLKIT_VERSION = "1.2.297"` |
| Windows version resource | `packaging/windows/version_info.txt` | FileVersion `1.2.297.0` / ProductVersion `1.2.297` |
| Root README | badge + "Source version in this checkout: v1.2.297" | verified |
| Toolkit README | `VERSION # the release version (1.2.297)` | verified |
| FEATURES stamp | `docs/FEATURES.md` | "with v1.2.297" verified |

(The shipped zip / wheel / sdist and the GitHub Release metadata all read 1.2.297 — section 3.)

## 5. Workflow-lane classification (10 workflows, `.github/workflows/`)

| Workflow | Trigger | Class (per part30 rule 3) | Note |
| --- | --- | --- | --- |
| ci.yml | push/PR/dispatch -> main | source CI + Python matrix + API integration + web console + packaging gates | the 21-lane main gate; the 7 required checks documented in `docs/CI_REQUIRED_CHECKS.md` |
| release.yml | tags `v*` | source release lane | zip + wheel + sdist attach; runner-built |
| windows-release.yml | tags `v*` / dispatch | Windows packaging lane | PyInstaller sidecar, Tauri 2, NSIS EXE + WiX MSI, manifest/SBOM/SHA256SUMS, attach — tags-only, never run by CI (the r725 fix-up lesson) |
| windows-install-smoke.yml | release published / dispatch | packaged-Windows acceptance (BLK-1) | clean-runner install / uninstall / upgrade on the published assets |
| uninstaller-matrix.yml | dispatch only | packaged-Windows data-policy matrix | keep-default vs purge |
| nightly.yml | schedule 02:00 | the whole Python suite daily | |
| security-scan.yml | schedule Sunday 03:30 | dependency/SBOM scanning (CI-only, non-blocking) | |
| penetration-test.yml | schedule Monday 04:30 | OWASP ZAP isolated ephemeral backend | |
| schedule-watchdog.yml | schedule 06:00 | nightly-liveness (not greenness) | |
| dependency-freshness.yml | monthly | newest-resolution probe of the API suite | |

Physical-hardware acceptance (the owner's Windows-machine legs — real sensor telemetry, the real export dialog, real CUDA/GPU) is OUTSIDE every lane above and remains OUTSTANDING per the standing honest-blocked list.

## 6. Baseline evidence table (part30 Phase 1 acceptance)

| Item | Verdict | Evidence |
| --- | --- | --- |
| Repository / branch / PR state | PASS | sections 1-2 |
| CI green at the audited tip | PASS | runs 50492889748 + 50492888950; 26/26 check-runs |
| Tag / release / assets present + digest parity | PASS | section 3 (7/7) |
| EXE + MSI same source/version | PASS | RELEASE_MANIFEST.json: both at commit 9a88de44 / 1.2.297 |
| Windows install smoke on the published release | PASS (hosted runner — not an owner-machine acceptance) | run 50491910612, 20/20 steps |
| Version carriers | PASS | section 4, 12/12 |
| Workflow classification | PASS | section 5 |
| Local dev gates (the QA venv battery / vitest) | NOT TESTED (this window) | the rollback wiped the QA venv and the frontend node_modules; the local ten-leg battery is deferred to the recovery lane — the CI runner ran the full suite at the audited tip (receipt-linked above) as the honest substitute |
| Web console dev server (this sandbox) | PARTIAL | the sandbox dev server was found wedged at the post-reset `next.config.ts` restart; restarted and verified at the round close — see the round receipt in the worklog R726 rows |
| `next.config.ts` typescript bypass | **FAIL (finding, opened)** | `typescript.ignoreBuildErrors: true` remains at `next.config.ts:35` — the part30 §2.3 repair lane is OPEN (surface + fix the underlying errors, remove the bypass, add the explicit typecheck gate); recorded in GUI_PARITY_SOURCE_AUDIT_2026-12-19.md |
| Physical Windows / GPU acceptance | BLOCKED (owner hardware) | the standing list |

## 7. Part30 phase map (what this round opened)

- Phase 1: CLOSED by this audit.
- Phase 2: OPENED — §2.1 (the archaeology + the R440 parity-matrix re-validation) lands this round in `GUI_PARITY_SOURCE_AUDIT_2026-12-19.md`; the §2.2 end-to-end action traces and the §2.3 Next.js Web Console audit (including the `ignoreBuildErrors` repair) are the queued next lanes.
- Phases 3-16: queued per the part30 execution order.
