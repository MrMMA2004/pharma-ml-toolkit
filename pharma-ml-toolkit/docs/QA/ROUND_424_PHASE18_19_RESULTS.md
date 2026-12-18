# ROUND 424 RESULTS — MASTER_PROMPT part25 Phases 18 + 19 (two phases in one round)

Created round 424 (the 217th recorded run). The standing directive:
"Continue MASTER_PROMPT part25 (two phases in a row) / Release new
exe and msi files / Create a report file and in it, thoroughly check
the connection of backend to frontend codes one by one (ignore
previous reports and do the entire check from the beginning) / Answer
in English / Push."

Executed over the twelfth rollback recovery (the recycle before the
round: refs at the Nov-3 `2eb0ede` UUID checkpoint, remote +
`.credentials/` gone, the venv rolled back to a stale snapshot, the
offsite zip home wiped, the ghosts re-materialized as untracked
files).

## §0 The rollback recovery (the honest table)

| Lane | What the recycle did | The recovery |
| --- | --- | --- |
| PAT + remote | `.credentials/` gone; no remote | the r414 splice drill re-run (93-char token, 600-mode, API-validated, never printed); origin re-attached |
| refs | HEAD at the round-186-era `2eb0ede` UUID commit | fetch → origin/main = `b70010be` (the r423 close-out, INTACT — r423's push had landed); the temp-index diff showed the tree byte-identical on every tracked file except two sandbox-drifted ones (`skills/fullstack-dev/SKILL.md` restored the project's committed version; `tsconfig.json`'s session-local `/tmp` includes reverted) → `reset --mixed`, tree clean |
| venv | stale snapshot (numpy 2.1.3, no rdkit/torch/shap/MDAnalysis/PySide6/pyinstaller) | `scratch/shell/venv_repair_r424.sh` — the R423-exact pins restored (numpy 1.26.4 / torch 2.14.1+cpu / rdkit 2026.9.1 / shap 0.46.0 / matplotlib 3.10.9 / MDAnalysis 2.11.0 / PySide6 6.8.3 + the EGL stub / PyInstaller 6.22.3 / the rdkit-stub patch / pharmaml editable) — **verified by re-collecting the pristine tree at exactly 8,890 before any new work was trusted** |
| ghosts | `playground.py` + `test_playground.py` + the nested `.github/` + the retired v103/105/106/288 zips back as untracked files | swept (the r422/r423 precedent) |
| offsite | the offsite zip home (outside the repo) wiped | rebuilt at the ship step below |
| standing checks | CI at `b70010be` green (runs `47321693746` CI + `47321688727` Push, both success); pen-test `46921860735` + `47176803009` both **cancelled = NOT TESTED** (the eleventh ride) | re-verified live via the API before any work |

## §1 The one-by-one connection audit (the owner's headline directive)

`tools/connection_audit.py` + `docs/QA/BACKEND_FRONTEND_CONNECTION_AUDIT_R424.md`
+ `tests/test_connection_audit.py` (7 regression pins). The check was
done FROM THE BEGINNING — no earlier traceability document was read
or imported:

* the live app assembled in-memory: **223 paths / 230 operations /
  167 schemas**;
* the committed `contracts/openapi.json` byte-compared against the
  live schema: **parity VERIFIED**;
* **249 frontend call sites parsed** (quoted, template-literal with
  nesting-aware scanning, method-chained `api.get<T>(...)` forms, and
  the indirect variable-built lanes — the jobs/runs conditional query
  builders — via a comment-stripped expression pass);
* each of the 230 operations checked one by one for: the backend
  anchor (module:line), the frontend caller (client file:line →
  exported function), the generated-type pin (`operations["<id>"]` +
  every referenced schema in `api.d.ts`), the Python drift-guard pin,
  the API-test coverage, and the UI consumers (the reverse import
  map);
* the reverse orphan check: every frontend call site must resolve to
  a live route.

**Result: 217 CONNECTED · 13 BACKEND-ONLY (each with its honest
reason, never laundered) · 0 CONTRACT-GAPS · 0 ORPHANS.** The
backend-only classification lives in the tool's `BACKEND_ONLY_REASONS`
table — a new unclassified lane fails the `--check` gate and the
`test_zero_unclassified_backend_only_lanes` pin.

**The audit's honest findings**: (1) the r423 worklog's "the amr
client's three new lanes" phrasing overcounted — `workspace-audit` +
`taxonomy/import` are called, the `taxonomy/imports` history GET is
NOT (backend-only, classified, never fabricated as connected); (2) 12
further lanes ship backend-side with their reasons recorded (detail
lanes beyond the list lanes the UI consumes, the surveillance import
queue, the report/compare/environment-card lanes whose data reaches
the UI through other lanes).

## §2 Phase 18 — security, release and final acceptance (items 109–116)

| Item | Gate | Deliverable + verdict |
| --- | --- | --- |
| 109 | Threat model over imports/downloads/paths/subprocess/datasets/model-artifacts/deletion | `tests/test_threat_model_surfaces.py` (12 live pins: the AST `shell=True` walk over every source, the vault traversal + ZIP-slip probes, the fpscores digest tamper pin, the bare-pickle refusal, the upload allowlist + 64 MiB cap, the bulk-delete per-ID honesty, the taxonomy caps) + `THREAT_MODEL.md` §7 (the dated seven-surface table). **PASS** |
| 110 | Pen-test to final verdict | the standing runs stay cancelled = NOT TESTED; the r424 dispatch executed at the terminal commit — its FINAL verdict recorded verbatim in the worklog (never upgraded without evidence) |
| 111 | Responsive 390/768/1280/1920 + keyboard-only + screen reader + reduced motion + chart a11y | the browser walk over the web console at the four widths + the keyboard/reduced-motion passes — evidence in §6 |
| 112 | Performance: large CSV, descriptor matrices, parallel models, charts, disk/CPU/RAM | `tools/performance_benchmark.py` + `docs/QA/PERFORMANCE_BASELINE_R424.md` — seven measured lanes ALL inside the fences (csv 150k 0.05s · wide 5k×512 0.70s · sequential CV 38.18s · parallel n_jobs=2 26.45s with the policy advisory · 150k predict 0.68s · scatter 0.30s · heatmap 0.07s) + the standing stress suite. **PASS** |
| 113 | Actions: Windows build, Tauri compile, sidecar freeze, EXE/MSI, install/uninstall/upgrade, hashes | the **v1.2.291 tag build** (windows-release.yml: NSIS EXE + WiX MSI + RELEASE_MANIFEST + CycloneDX SBOM + SHA256SUMS on windows-2022, all 25 steps) + the uninstaller-matrix/install-smoke lanes — run IDs recorded in the worklog |
| 114 | GPU only on a self-hosted GPU runner; the no-GPU runner validates the honest unavailable path | `tests/test_gpu_honesty.py` (auto→cpu, explicit cuda→the actionable ModelError, the presets never claim a GPU). **PASS** |
| 115 | Offline WebView2/DPI/multi-monitor/sleep-resume/AV/long-stability + owner-side smoke | **NOT TESTED** — no clean-Windows environment exists here; recorded in THREAT_MODEL.md §7, the release notes, and the final audit summary |
| 116 | Code signing BLOCKED until certificate; release only on authorization | signing **BLOCKED** (no certificate — the release ships UNSIGNED, stated in the notes); the v1.2.291 release authorized by the owner's explicit directive this round, recorded verbatim in the worklog |

## §3 Phase 19 — documentation, skills and traceability (items 117–122)

| Item | Deliverable + verdict |
| --- | --- |
| 117 | `ROUND_411_BASELINE_AND_RESULTS.md` (r411) + **`ROUND_411_FINAL_AUDIT_SUMMARY.md`** (r424, new) — the program close-out citing the phase results docs r412–r424, the CI runs, and the test evidence. **PASS** |
| 118 | the five reconciliations (DEFECT_REGISTER, the gap report, RELEASE_BLOCKERS, the roadmap, the chart matrix) — dated r424 notes appended. **PASS** |
| 119 | `skills/microbiology-amr/SKILL.md` verified PRESENT (tracked, with the boundary + terminology safeguards) + its routing/manifest tests verified live (`tests/test_skill_routing.py`, `tests/test_ecc_manifest.py`, the AMR audit's item-93 lane). **PASS** (the conditional "create if missing" did not fire — the skill exists) |
| 120 | the R01–R25 matrix refreshed at the r424 terminal state — every request connected to source, API, UI, tests, evidence, status (the FINAL_AUDIT_SUMMARY §2 table). **PASS** |
| 121 | deliverables: source changes + tests + CI evidence + screenshots (§6) + docs + the dependency/license/SBOM lanes (the release SBOM rides the tag build) + `DRAFT_RELEASE_NOTES_v1.2.291.md`. **PASS** |
| 122 | the part25 verdict vocabulary applied precisely — no status upgraded without evidence; the NOT TESTED/BLOCKED lanes recorded everywhere they apply. **PASS** |

## §4 The version ship (1.2.290 → 1.2.291)

The quadruples bumped FIRST (the r417/r421/r422 lesson): all twelve
carriers in one atomic sweep — VERSION, pyproject, `__init__`
dunder, the web `toolkit-version.ts`, `frontend/package.json` +
`lib/version.ts`, `tauri.conf.json`, `Cargo.toml`, the SBOM
component, `version_info.txt` (filevers/prodvers `(1, 2, 291, 0)` +
both strings), the FEATURES freeze stamp, and the CHANGELOG lead in
the same sweep.

## §5 The gates (measurement-last)

| Gate | Verdict |
| --- | --- |
| ruff over `src/pharmaml/` + `tests/` + the two new tools | **clean** (after the standing 85-file exec-bit sweep the rollback restored + the new-file fixes) |
| mypy over the source tree | **Success: no issues found in 348 source files** (the stub patch applied venv-side) |
| The collection | **8,912 backend + 963 doctests = 9,875** (the +22 over the r423 pin reconciled exactly: the connection-audit pins 7 + the threat-surface pins 12 + the GPU-honesty pins 3) |
| The ten-chunk gate (`scratch/scripts/chunk_gate_r424.py`, double-forked, state at `/tmp/chunkgate_r424_state.txt`) | first pass **8/10 green** — the two red legs (m-o, q-s) shared ONE cause: the notebooks still printed 1.2.290 at the pre-battery tree (`test_notebook_variants` + the `_notebook_freshness_problems` ship gate inside the release-portability profile). The 8-notebook battery re-executed at 1.2.291 (216s, zero error-outputs, zero home-path survivors, the twins stripped), and the re-run of both legs came back **rc=0** — the gate's final verdict **10/10 green** (the api leg green first-pass in 740s) |
| The frontend gates (from the outside-the-tree escape copy `~/fe-r424`, recreated after the rollback ate `~/fe-r423`) | **vitest 949/949 over 135 files + tsc --noEmit exit 0** (no frontend source changed this round — the counts stand at the r423 baseline) |
| The contract | **223 paths / 230 operations / 167 schemas, unchanged this round** — no route changed; the byte-parity between `contracts/openapi.json` and the live schema re-verified by the connection audit itself |
| The version-carrier lockstep | all twelve carriers bumped in one atomic sweep (§4); the letter legs' consistency guards green |
| The dev server | restarted after the battery (the round-209 ritual); GET / 200 |

## §6 The browser walk (item 111 — the evidence)

The web console at `/` (the only user-visible route), walked with the
headless browser after the ship (dev server live, GET / 200):

| Check | Evidence |
| --- | --- |
| 390×844 (mobile) | no horizontal overflow; footer bottom 7,798.5 of 7,799 doc px (last pixel); screenshot `download/r424-viewport-390.png` |
| 768×1024 (tablet) | no overflow; footer 5,421.75/5,422; screenshot `download/r424-viewport-768.png` |
| 1280×800 (desktop) | no overflow; footer 3,967/3,967; the version banner renders **v1.2.291**; screenshot `download/r424-desktop-1280.png` |
| 1920×1080 | no overflow; footer 3,967/3,967; screenshot `download/r424-viewport-1920.png` |
| Keyboard-only | the FIRST Tab stop is the "Skip to content" link; the nav tabs (Overview / Code Explorer / API Reference / Playground / Download) all reachable with visible focus |
| Screen reader | `lang="en"`; `main`/`nav`/contentinfo landmarks present; 7 headings; 16 aria-labelled/role elements; **0 buttons without an accessible name; 0 images without alt**; 58/59 SVGs `aria-hidden` (decorative icons), the one content SVG carries `role="presentation"` |
| Reduced motion | 3 live `prefers-reduced-motion` CSS rules in the stylesheet |
| Chart accessibility | the console's SVG figures are decorative/presentational (screen-reader-skipped); the scientific charts' a11y contract (titles, axes, units, legend, text alternatives) is pinned by the frontend suites (the uiuxEcosystem + chart-contract vitest lanes) |
| Console errors | **zero** across the whole walk (only Fast Refresh logs) |
| The golden path | every tab renders (Overview 13,110 chars of content; Code Explorer; API Reference; Playground; **Download: the panel serves the archive with the UNCOMPRESSED 222.60 MB stat + the download button live**) |

## §7 The ship

| Lane | The fact |
| --- | --- |
| Version | 1.2.290 -> **1.2.291** across every carrier (§4) |
| The zip | built by the canonical `tools/build_zip.py` (the re-build at the true terminal -- the first build had swept the rollback-resurrected retired twin; the four fires' findings are in §8): **31,262,806 B, sha256 `7239647d0cbf4f06f99bf9611e827e1c529652c996963f9c41fac66a7f16be22`** |
| Six homes byte-identical | the repo download/ + dist-archive/ (restored — the rollback had gutted it) + the toolkit download/ + dist-archive/ + upload/ + the offsite (rebuilt — the rollback had wiped it); the 289 pair retired everywhere, the 290 + 291 pairs standing |
| No self-reference | no size or sha claim rides inside the archive (the r419 rule — the CHANGELOG's ship line stays size-free; the sha lives in the worklog + the counter, outside the archive) |
| The release | **PUBLISHED — v1.2.291, run `47371966361` (fire 5), all steps green**: the NSIS EXE 564,651,012 B + the WiX MSI 717,191,597 B + RELEASE_MANIFEST + SBOM + SHA256SUMS attached; the release body carries the UNSIGNED disclosure + the notes; authorized by the owner's explicit directive |
| The census | the walk replica at the terminal tree (the pins trued measurement-last from it) |

## §8 The release fires (the honest record — every casualty found and fixed)

The v1.2.291 EXE/MSI release took FOUR pipeline fires; each failure
was a real finding, root-caused and fixed at source (never bypassed):

| Fire | Commit | The failure | The root cause + the fix |
| --- | --- | --- | --- |
| 1 | `82233d7c` | the backend-unit gate: `test_repository_hygiene` — a retired evidence twin re-appeared as a tracked file | the sandbox rollback re-materialized `download/pg131-...-toggles-all-on.png` and the round's `git add -A` swept it in — removed again (the r400 batch-3 retirement holds; the hygiene pin's own catch) |
| 1 (parallel, via CI) | `82233d7c` | the GitHub-page job: README source version 1.2.290 ≠ 1.2.291 | the README's two source-version carriers missed in the atomic sweep — trued (the r421/r423 lesson's lane, the job's own catch) |
| 2 | `056c9190` | the Tauri host compile: `no method 'path' found for struct PathBuf` (E0599) | the r418 `save_artifact` Rust lane assumed rfd's FileHandle API; the fresh resolution (rfd 0.15.4, no committed Cargo.lock) returns `Option<PathBuf>` — and the code had ridden UNCOMPILED since r418 (no Windows release fired between; CI compiles no Rust) — fixed to use the PathBuf directly |
| 3 | `9b87d239` | the NSIS bundler: `Error in macro NSIS_HOOK_PREUNINSTALL` — makensis rejects the modeflag | the r419 uninstaller hook's `MB_DEFBUTTON2` is a Win32-ism (NSIS's MessageBox has NO default-button modeflag family) — also uncompiled since r419 — the flag removed (the keep-default rides `/SD IDCANCEL`), the static validator now FORBIDS the family, and the UNINSTALLER_DATA_POLICY carries the dated correction |
| 4 | `89fe2174` | makensis again: the same MessageBox usage error (macro line 25 — the comment shift) | the r419 draft's SECOND argument-order bug: NSIS's `/SD` clause belongs AFTER the message text, before the return checks — reordered; the fix is now PROVEN by a real makensis (the portable 3.13 harness reproduced both fire errors exactly, the current hook compiles clean) and the harness is permanent (`hook-check.nsi` + the new CI `nsis-hook-syntax` lane — the class fix: the hooks can never ride uncompiled again) |

The class finding, recorded honestly: **Rust and NSIS lanes that CI
never compiles ride unverified between release fires** — the r395
"the Rust compile rides the next windows-release fire" pattern has a
real cost (two casualties this round). The r418/r419 code shipped
through three rounds of green gates (the Python/vitest suites never
compile the host) before its first real compile. The mitigation
recorded: the windows-release pipeline remains the ONLY compile gate
for those lanes, and every future lane that touches `src-tauri/` or
the NSIS hooks must fire (or explicitly defer) a release build in the
same round it lands.

## §9 The published release (fire 5 — the verdict)

Run `47371966361` at `da722922` completed **success** on
windows-2022 (all 26 steps: the version validation, the pinned stack,
the frontend typecheck + contract guards, the backend unit + api
gates, the PyInstaller freeze + the live sidecar verification, the
Tauri host compile, the NSIS EXE + WiX MSI with the WebView2 offline
bootstrapper, the installer validation, the manifest, SHA256SUMS, the
SBOM, the artifact upload, and the release attach):

| Asset | Bytes |
| --- | ---: |
| PharmaML_Studio_Setup_v1.2.291.exe | 564,651,012 |
| PharmaML_Studio_v1.2.291.msi | 717,191,597 |
| RELEASE_MANIFEST.json | 510 |
| sbom.cdx.json | 24,103 |
| SHA256SUMS.txt | 368 |

The install-smoke + uninstaller-matrix lanes were dispatched over the
published release at the close (their verdicts ride the worklog's
close-out commits). The pen-test dispatch's final verdict is recorded
in the worklog the moment it resolves — in_progress is never PASS.
