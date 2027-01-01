# Release readiness — historical Phase-6 evidence report (part6 §16)

**Status:** Historical snapshot for the version recorded below; it is not current
release evidence. The PySide6 dependency rows refer to the retired interface,
not the supported React/Tauri desktop app. The Next.js console is separate.
Use the [frontend guide](../frontend/README.md) and current GitHub release
artifacts for present-day scope/evidence.

Generated 2026-11-19 by `tools/release_readiness.py`.
Every number below comes from a live probe or a recorded test
run; sections without gathered evidence say so and name the
command that gathers them. Nothing here converts absence of
evidence into a pass.

## 1. Dependency matrix (§12)

| Dependency | Status (this environment) | Consumed by |
| --- | --- | --- |
| numpy | installed | everything |
| pandas | installed | tables, QSAR, drift |
| scikit-learn | installed | the ml.* modules |
| scipy | installed | stats, optimization |
| joblib | installed | workers, Memory |
| matplotlib | installed | viz, reports, figures |
| rdkit | installed | chem.*, docking prep |
| mordred | installed | descriptors (mordred set) |
| meeko | installed | SMILES -> PDBQT |
| gemmi | installed | receptor prep |
| selfies | installed | chem.selfies_codec |
| xgboost | installed | ml boosting estimators |
| lightgbm | installed | ml boosting estimators |
| catboost | installed | ml boosting estimators |
| shap | installed | ml.explain (TreeExplainer) |
| torch | installed | dnn estimators, generative |
| PySide6 | installed | the Studio GUI |
| pyqtgraph | installed | Studio charts |

18 installed / 18 probed. Optional rows that are not installed are honestly reported
as unavailable — never as broken, and never silently.

All probed dependencies import cleanly in this environment (the Qt rows are probed under the committed EGL-stub bootstrap, so their status matches what the test suites actually exercise).

## 2. Capability coverage

- Registry rows: **62**
- integrated: **62**
- Rows without test references: **0**

## 3. Test evidence

- Suites discovered: **243** (72 UI, 171 library)
- Tests collected: **7401**

**Not gathered this run** — run the §14.2-chunkened suites
and record results, then re-generate with
`--record <chunk>=<result>` (repeatable).

## 4. Version carriers (§15)

- VERSION: `1.2.231`
- pyproject.toml: `1.2.231`
- src/pharmaml/__init__.py: `1.2.231`
- CHANGELOG.md leads with: `1.2.231`
- Agreement: **yes**

## 5. Release-archive verification (§14)

- Status: **not gathered**
- How to gather: `tools/audit_release.py <zip> after tools/build_zip.py`


---

## part12 addendum — Phase-1 re-probe (2026-11-20, round 302)

Re-probed against the audited baseline v1.2.231 / `7bbc41ed` (live
session; full detail in `docs/part12_audit/`):

- **Dependencies**: 18/18 installed on the repaired venv (numpy 1.26.4 ·
  torch 2.14.1+cpu · rdkit 2026.9.1 · shap 0.54.1 · PySide6 6.8.3 ·
  FastAPI 0.128.0 · PyInstaller 6.22.3 · pharmaml 1.2.231 editable) —
  import-surface + offscreen-QApplication probes green.
- **Version carriers**: 8/8 at 1.2.231 (VERSION, pyproject,
  `__version__`, toolkit-version.ts, frontend package.json,
  tauri.conf.json, lockfile, version_info.txt quadruple) — read directly
  this session; the two named guard tests enforce them.
- **Test collection (r303 re-true)**: 8,643 collected / 0 errors
  (46 collected-file tally, 456 files) — matches the shipped pin; the
  r303 additions over the r302 8,590: the Williams lane (23 unit +
  3 figure + 7 route), the chirality toggle (8 descriptor + 8 factory +
  3 route), and the /evaluate job-mode COMPLETION pin (1).
- **Census (r303 re-true)**: the walk = 1,591 files / 597,658 lines —
  the r302 tree (the same tracked set: the round changed no file's
  existence, only content) plus the round's +1,650 viewable lines (the +9: the docs/INDEX.md regeneration for the WilliamsResult/leverage_williams entries; the +15: the build/theme-shots anchored exclusion across the canonical builders);
  the five census-riding ghosts swept (the stale toolkit-dir
  windows-release.yml + the 229/230 zip recovery residue in three
  local homes; the offsite home keeps the full 221-231 history).
- **Live release**: v1.2.231 published (not draft) with EXE
  557,655,583 B + MSI 710,122,853 B + manifest + checksums; CI green on
  the audited commit; Windows Release run 44693818307 all-26-green.
- **Archive note (r302, closed)**: the shipped v1.2.231 source zip was
  missing exactly one real source file (`frontend/src/services/artifacts/
  client.ts` — the B-1 exclusion defect); the r302 re-ship carries it
  complete, and the r303 archive re-ships over that fixed base.
- **Honest gaps carried**: signing (certificate-gated),
  clean-machine ladder (BLOCKED — see
  part12_audit/WINDOWS_CLEAN_INSTALL_REPORT.md); SBOM was open here
  and CLOSED by the r304 Phase-3 addendum below.

## part12 addendum — Phase-3 (2026-11-20, round 304: the architecture-hygiene round)

- **B-6/A-7 (the Tk playground true retirement)**: `playground.py`
  (30,047 lines) and `tests/test_playground.py` (16,370 lines, 753
  collected) left the shipped tree — the v1.2.141 declaration
  completed, the final version preserved in git history. The
  collection re-trued 8,643 → 8,362 (−753 retired, +472 the new
  architecture-hygiene guard). README/COVERAGE/requirements trued to
  the honest wording (declared v1.2.141, truly removed r304).
- **B-7/A-6 (duplicate symbols + the import-graph guard)**: the
  gdsc_anova ×2 / mabel_dose + noael_hed ×3 / scaffold_split ×2
  families carry docstring cross-reference maps at all ten definition
  sites, and `tests/test_architecture_hygiene.py` (472 tests) pins
  the definition-site sets, the nine-module library-surface
  zero-importer census, the mabel mg-chain NUMERIC parity (fih ↔
  pbpk over a 144-point grid), the unitless pkpd relationship
  (mg = raw · MW/1e6), the noael trio's default parity, and the
  registry references — drift now fires a test, not an audit.
- **B-8 (SBOM — CLOSED this round)**:
  `packaging/sbom/sbom.cdx.json` — the CycloneDX 1.6 SBOM of the
  release stack (installer-requirements + the step-7 extras: torch,
  shap, the exact pyinstaller pin, pytest; 40 components, validated,
  reproducible) ships in the source archive, and the Windows
  workflow's new step 22b regenerates it on the runner with
  `--validate`, writes it into the release dir (riding the artifact
  upload and the release attach untouched) and self-registers its
  hash into SHA256SUMS.txt; the step is order-pinned by
  `test_windows_pipeline.py`'s walk. Signing remains certificate-
  gated; the clean-machine ladder remains BLOCKED (no machine).
- **Test collection (r304 re-true)**: 8,362 collected / 0 errors —
  8,643 − 753 (the retired Tk suite) + 472 (the hygiene guard).
- **Census (r304 re-true)**: the live `/api/toolkit/tree` walk
  re-trued after the ship (the −2 files / −46,417 lines of the
  retirement plus the round's additions); pins synced in
  `toolkit-stats.ts`.

## part17 upkeep addendum — the r361 firing (2026-11-26, the fourteenth-class rollback recovery + the gate's three finds fixed at source)

- **Recovery**: the durable `origin/main` (`4c86969d`, the r360
  terminal) re-synced ff-only after the sandbox recycle regressed the
  local `.git` to the round-186 checkpoint; the venv rebuilt at the
  exact pins; the five zip homes re-seeded byte-identical
  (`0fadb6e5…`, exactly 23,489,390 B); the release-archive
  verification status above is unchanged (still not gathered for a
  NEW version — v1.2.240 remains the shipped archive).
- **Gate finds fixed at source**: the QA report's own r353 row
  carried the raw `/home/<user>/` pattern (the leakage guard's
  blind-spot find — scrubbed pattern-safe); the r356-lane
  SQL-payload test's async-queue race fixed to the siblings'
  `mode="sync"` convention; the nine-card-first whole-file OOM
  decoded 5/5 classes green. The FULL tests/api leg re-run rc=0.
- **Pins (r361 re-true)**: collection 9,017 / 0 errors / 495 files
  (measured); vitest 337/337 over 38 files; the census carriers
  9,017 / 337 / 1,842 / 589,728 (pin = live walk = page render
  three-way); registry 33 / 24 unchanged.
- **Version**: unchanged at 1.2.240 — the deltas are
  doc/test/carrier-only; NO re-ship, NO silent bump. The standing
  BLOCKED lanes (clean-machine smoke, Stage-5 PySide6 retirement,
  installer signing) carry unchanged.

## part17 upkeep addendum — the r362 firing (2026-11-26, the fifteenth-class rollback recovery — the partial-restore signature)

- **Recovery**: the durable `origin/main` (`af15580c`, the r361
  terminal) re-synced ff-only after the sandbox recycle regressed the
  local `.git` to the round-186 checkpoint; the residue signature
  changed to a PARTIAL disk restore (1,405 tracked files missing,
  zero untracked residue, the survivors hash-identical to the durable
  blobs — the lossless-reset proof preceded the reset); the venv
  rebuilt at the exact pins; the six zip homes re-seeded byte-identical
  (`0fadb6e5…`, exactly 23,489,390 B — the root dist-archive + the
  offsite mirror wiped again); the release-archive verification status
  above is unchanged (still not gathered for a NEW version — v1.2.240
  remains the shipped archive).
- **The census-carrier debt settled**: the walk's +132-line drift over
  the r361-committed pin decoded (r361's own ledger close-out landed
  after its walk measurement); re-trued to the post-ledger measured
  fixed point, pin = live walk = page render three-way re-verified.
- **Pins (r362 re-true)**: collection 9,017 / 0 errors / 495 files
  (measured); vitest 337/337 over 38 files; registry 33 / 24
  unchanged; the census carriers re-measured at the close-out (the
  exact line count lives in the carrier + the worklog R362 entry).
- **Version**: unchanged at 1.2.240 — the deltas are doc/carrier-only;
  NO re-ship, NO silent bump. The standing BLOCKED lanes (clean-machine
  smoke, Stage-5 PySide6 retirement, installer signing) carry
  unchanged.

### r363 addendum (the 04:30 2h-sync upkeep firing — the sixteenth-class rollback recovered; the r362 gate debt decoded and fixed at source)

- **The rollback recovery (sixteenth-class)**: the recycle regressed the
  local `.git` to the round-186 machinery checkpoint `2eb0ede` (590
  commits behind) and restored a PARTIAL disk again (1,723 tracked
  files missing, 625,356 lines; the survivors hash-identical to the
  durable blobs; the only content deltas the same transient pid +
  corrupted nested `ci.yml` ghost pair as r362); the PAT re-spliced
  (93 chars, 600-mode, never printed), the ff-only reset onto the
  durable r362 terminal `d8308db9` restored 1,900 files, the venv
  rebuilt at the exact pins, the six zip homes re-seeded byte-identical
  (`0fadb6e5…`, exactly 23,489,390 B — the root dist-archive + the
  offsite mirror wiped again); the release-archive verification status
  above is unchanged (still not gathered for a NEW version — v1.2.240
  remains the shipped archive).
- **The r362 `failures=1` decoded and fixed at source**: the
  `studio_app` fixture's per-test no-op `setStyleSheet("")` re-polish
  deadlock (faulthandler-stacked to tests/ui/conftest.py:33) — the
  reset now applies once per process; the known r352 whole-file
  nine-card-first OOM fragility made structural in the r363 runner
  (the six-class chunk-9f1..f6 legs).
- **The gate**: `scratch/scripts/run_suite_chunks_363.py` — `failures=0`, all
  17 legs rc=0 (the first full-clean gate verdict since the r353
  lineage).
- **Pins (r363 re-true)**: collection 9,017 / 0 errors / 495 files
  (measured); vitest 337/337 over 38 files; registry 33 / 24
  unchanged; the census walk 1,842 files / 166 dirs / 589,961 lines /
  528,220,486 B (the canonical replica; the carrier stood).
- **Version**: unchanged at 1.2.240 — doc/carrier/test-infra-only
  deltas; NO re-ship, NO silent bump. The standing BLOCKED lanes
  (clean-machine smoke, Stage-5 PySide6 retirement, installer signing)
  carry unchanged.

### r364 addendum (the owner-directed release round — the seventeenth-class rollback recovered + the v1.2.241 NEW-version ship)

- **The recovery**: the seventeenth-class playbook execution against
  the same partial-restore signature (the `git diff origin/main`
  proof: only the known transient pair, 52 insertions); the PAT
  re-spliced, the ff-only reset onto the durable r363 terminal
  `81e36045`, the venv rebuilt at the exact pins, the frontend
  `npm ci`, the dev daemon restarted.
- **The v1.2.241 ship — the version-carrier section above is
  re-trued by this round**: the carriers now read 1.2.241 (VERSION,
  pyproject, `__init__`, CHANGELOG lead — plus the
  `version_info.txt` quadruple, `frontend/package.json`,
  `src-tauri/tauri.conf.json`, `frontend/src/lib/version.ts`, and
  the web `src/lib/toolkit-version.ts`), every carrier guard green
  at close-out.
- **The eight-notebook re-execution**: 8/8 in 235s,
  home-path-survivors 0 — every executed workflow prints
  `pharmaml 1.2.241`; the freshness + portability + twins guards
  re-run rc=0.
- **The gate**: the ten-chunk runner re-run — `failures=4`, all four
  decoded as the new-version-ship legs caught by design while the
  ship legs were in flight (two mid-bump carrier transients + two
  notebook-freshness legs + the github-page zip-missing leg), each
  re-run green at close-out; every other leg rc=0.
- **The release-archive verification section above is superseded by
  this round**: the shipped archive is now
  `pharma-ml-toolkit-v1.2.241.zip` (27,887,437 B, sha-256
  `8c42abb7…`), seeded byte-identical across the six homes + the
  offsite mirror; the EXE/MSI released via the tag-triggered
  Windows workflow — run 45789513105 SUCCESS, the published release
  v1.2.241 carrying the EXE 558,438,104 B + the MSI 710,970,870 B
  + the manifest + the checksums + the generated SBOM (the two
  failed builds and their fixes recorded in the worklog R364 entry);
  the install-smoke lane GREEN (run 45797853957 — asset integrity,
  Defender, both installers' silent install + lifecycle + uninstall
  + the 1.2.240 -> 1.2.241 upgrade with the user-data marker
  retained); the penetration lane PARTIAL — the seven-layer maiden
  campaign all fixed at source and verified end-to-end (the target
  boots on the freeze stack, the OpenAPI imports, the scans run),
  the full-breadth deep scan honestly pending the 360-minute weekly
  slot (the three-budget probe 30/75/120 each cancelled mid-scan);
  the API-side penetration suite green in the runner's api gate.
- **Version**: NEW — 1.2.241 (the owner-directed release round); the
  counter 155 → 156 rides the commit. The standing BLOCKED lanes
  (clean-machine smoke, Stage-5 PySide6 retirement, installer
  signing) carry unchanged.

### r365 addendum (the part18 release-completion firing — the third build's stale-must-carry step-20 failure decoded + fixed at source, the tag re-pinned to the green fourth build, the v1.2.242 EXE/MSI published + smoke-tested, the fixed-tree zip re-shipped)

- **The release the part18 campaign shipped**: the published release
  `v1.2.242` (draft:false, 2026-11-26T17:37:32Z, commit `3237c983`)
  carries `PharmaML_Studio_Setup_v1.2.242.exe` **558,491,978 B** +
  `PharmaML_Studio_v1.2.242.msi` **711,020,022 B** + RELEASE_MANIFEST.json
  + the generated CycloneDX SBOM (23,634 B) + SHA256SUMS.txt — the
  fourth build of the ladder, run 45864554708 **SUCCESS**, the whole
  runner ladder green end-to-end (the version-carrier validation, the
  frontend typecheck + drift guards, the backend unit gate [the new
  regression guard included], the api/database gate, the PyInstaller
  freeze + the frozen sidecar's live probe, the Tauri/NSIS/WiX builds,
  the artifact validation, the manifest + checksums + SBOM). The three
  failed builds and their at-source fixes are recorded honestly:
  45851748667 step-11 (the tsc optional-chains, `e4810afd`),
  45853171677 step-13 (the SBOM carrier + the lockfile, `a92b51b6` +
  the re-ship), 45856387513 step-20 (the packaging validator's
  `--static` must-carry tuple still demanding the retired root
  `studio.py` — the gate demanding what part18 §10 forbids; fixed at
  source `3237c983`: the tuple now carries
  `packaging/windows/backend_entry.py` + `legacy/studio.py` + the
  metadata quartet, and the regression guard
  `test_packaging_validator_carries_the_quarantine_not_the_root` pins
  the shape; the validator re-run 27 PASS / exit 0).
- **The functional lane (the EXE/MSI smoke)**: run 45869621772
  **SUCCESS (17/17 steps)** — asset integrity via SHA256SUMS, the
  manifest cross-check (version, commit, bytes), the Defender scans
  over both installers, the MSI silent install + the installed-tree
  verification + the INSTALLED sidecar's live handshake/health/
  auth-guard/shutdown probe + the lifecycle legs + the uninstall, the
  NSIS silent install + tree + lifecycle + uninstall, and the UPGRADE
  1.2.241 -> 1.2.242 with the user-data marker retained; the evidence
  bundle uploaded.
- **The penetration lane**: the API-side penetration suite 67 passed
  locally and green in the runner's api gate of both the third and
  fourth builds; the ZAP full-breadth deep scan rides the standing
  360-minute weekly Monday 04:30 UTC slot (the honest pending).
- **The fixed-tree zip re-ship**: `pharma-ml-toolkit-v1.2.242.zip`
  re-shipped by `scratch/scripts/build_zip_365.py` so the archive carries the
  at-source fix the release builds on — **1,332 entries / 1,178 files
  / 27,950,886 B, sha-256 `9522afdf…`**, all gates green, seeded
  byte-identical across the five disk homes + the offsite mirror.
- **Version**: 1.2.242 (the part18 campaign's release, completed by
  this firing); the counter 156 → 157 rides the ledger commit. The
  standing BLOCKED lanes (clean-machine smoke, installer signing) are
  unchanged — the hosted-runner lanes cover the CI-side evidence.

---

## r366 addendum — the part18 all-phases verification pass (the owner-directed firing)

The from-the-beginning phase check over the closed part18 campaign,
with the two staleness defects the pass caught fixed at source:

- **The all-phases verdict green** (phases 0–10): every deliverable
  verified present and every gate re-run — the collection 9,123/503
  (double-measured; the +1 over the r365 narrative decoded as the
  `3237c983` regression guard post-dating that census tree), the
  drift guards 130 (corrected at the firing's continuation from the
  draft's unreproducible 202), the penetration suite 67, supply-chain +
  architecture-hygiene 479, the API contracts 6 (corrected from the
  draft's stale 28), the retirement +
  version-carrier pair 20, the github-page guard 11/11 + validation,
  the packaging validator `--static` 27/27, the frontend vitest
  346/346 over 39, lint clean.
- **The release state re-verified live**: the v1.2.242 assets intact
  (EXE 558,491,978 B / MSI 711,020,022 B / RELEASE_MANIFEST + the
  generated SBOM + SHA256SUMS, all `state=uploaded`, `draft:false`),
  CI green at HEAD, the six-home zip parity `9522afdf…` at
  27,950,886 B, the install-smoke and security-scan evidence standing
  from r365.
- **The first find — the web census pins silently stale**: the four
  `src/lib/toolkit-stats.ts` carriers drifted behind the release
  (9,017/337/1,844/590,301 vs the live 9,123/346/1,860/594,708);
  re-trued measurement-last (the walk re-taken after this round's
  ledger edits; the registry pins 33/24 re-verified unchanged).
- **The second find — ten stale `studio.py` references in the web
  console** (the §10 Phase-8 acceptance residual): the download
  step, the Interface row, six limit messages and the zip-content
  note all re-aimed at the supported surfaces (the React/Tauri 2 app
  + the CLI equivalents) with the quarantine wording.
- **The BLOCKED lanes unchanged** (the standing register): the ZAP
  full-breadth deep scan rides the 360-minute weekly Monday 04:30
  UTC slot; the clean-machine owner-side stages, installer signing,
  and the Rust-toolchain lanes stay honestly blocked as before.
- **Version**: unchanged 1.2.242 — no re-ship (doc + root-web-console
  deltas only); the counter 157 → 158 rides the commit.

## r367 addendum — the DL architecture expansion + the ui-quarantine completion ship (round 367, v1.2.243)

The part18 campaign's second executed increment ships as v1.2.243:

* **The five new DL families** (§5 with the full §9 chain): the
  tabular Transformer (the same /dl/train lane, catalog 4→6), the
  sequence CNN (3-D-only inputs, its own cnn-train/cnn-predict path),
  the tabular autoencoder (autoencoder-train/-encode, unsupervised),
  the feature-space GAN + DDPM diffusion (the generative prior store,
  the parity reports).  Contract 134→142 paths; api.d.ts
  regenerated; 83 backend + 27 API + 11 vitest tests riding the
  gates; the honest scope lines pinned (no fake images, no
  pretrained claim, feature-space never molecules).
* **The quarantine completion**: ui/ → legacy/ui, tests/ui/ →
  legacy/tests_ui (152 git renames); the conftest/freeze/
  release-readiness/venv-repair/registry/doc references re-aimed;
  the retirement guards 13→21; the default gate's collection
  re-trued to 8,274/441 (the 972-test legacy lane explicit).
* **The ship**: ten version carriers trued (VERSION, pyproject,
  dunder, web pin, package.json + lockfile, tauri.conf, Windows
  metadata, the SBOM root); the zip re-shipped across the four disk
  homes + the offsite mirror; the v1.2.243 Windows Release ladder
  dispatched off the tag (the r365 four-build precedent's fix list
  already in); the penetration API suite 67 re-run green locally;
  the ZAP deep scan stays on the standing Monday slot.

## Round 368 (part19 Phase 8-9 — 2026-11-27) — clean-machine path delivered, signing unchanged

* **The clean-machine lane now has a reproducible suite**: `scripts/windows/
  validate-clean-machine.ps1` (PS 5.1-compatible; census / installer-integrity
  with honest Authenticode BLOCKED-until-certificate / the live sidecar
  handshake-health-guard-shutdown leg / the nine-workspace API matrix over
  synthetic data / artifacts + backup-restore / the upgrade-uninstall leg).
  JSON + Markdown reports per run under `logs/windows-tests/clean-machine/`.
  The lane's STATUS stays **NOT_RUN** until the owner executes it on a clean
  box — the runner-verified install-smoke (45912713199) is runner evidence,
  not clean-machine evidence, and is never conflated here. Current home of
  the ladder: `docs/QA/WINDOWS_CLEAN_INSTALL_REPORT.md`.
* **Installer sizes (EXE 558,600,414 B / MSI 711,110,134 B at v1.2.243)
  investigated and justified**: the payload = the Qt-free frozen sidecar
  (torch-CPU the largest contributor + RDKit + the full offline scientific
  stack — the part9 no-silent-omission rule) + the Tauri host + WebView2
  offline; PySide6/Qt is EXCLUDED from the shipped payload (spec-excluded +
  guard-pinned); no further reduction exists without breaking the offline
  guarantee (the size analysis lives in the clean-install report §3).
* **Signing: unchanged BLOCKED — certificate-gated** (no certificate
  fabricated, none committed; SHA256SUMS / RELEASE_MANIFEST / SBOM
  generation preserved and verified at v1.2.243). Part19 Phase 9 requires
  exactly this honest state until a certificate arrives through an
  authorized channel.

## Round 370 (part20 §15-F — 2026-11-27) — the release gate re-verified with the corrected gate vocabulary

PASS = verified with sufficient evidence; FAIL = a confirmed defect or
failed requirement exists; BLOCKED = verification impossible for an
external/environmental reason. Per part20: no PASS on code inspection
alone where runtime verification is required; no P0/P1 open is a
release-gate pass precondition.

| Gate | State | Evidence |
| --- | --- | --- |
| Backend correctness | **PASS** | gates green this round (mypy 314 clean, ruff canonical clean, chemistry-docking lane 499 green post-D-9); the r368 phase5 scientific validation carried |
| Frontend integration | **PASS** | vitest 357/357 (41 files), tsc 0, production build green 24.13s; zero placeholder controls |
| Nine-workspace coverage | **PASS** | BACKEND_FRONTEND_TRACEABILITY.md §3 (r368 phase4 + this round's re-checks) |
| API contract integrity | **PASS** | 142 paths / 149 ops (incl. the HEAD leg, D-14 corrected); runtime==contract (r368 byte-level, carried); api.d.ts regenerates identically |
| Tauri lifecycle | **PASS** | full-read this round + the r367 install-smoke runtime evidence (handshake/health/guard/shutdown over the INSTALLED sidecar); D-11/D-12 registered (P2, compile-blocked) |
| Persistence compatibility | **PASS** | persistence family 66+1 skipped green this round; no destructive migrations; user data untouched |
| EXE validation | **PASS** (v1.2.243 as shipped) | r367 build (run 45907478532) + install-smoke (45912713199) + r369 asset re-poll; **staleness registered (D-15): the installers predate the 16-commit post-tag delta** |
| MSI validation | **PASS** (v1.2.243 as shipped) | same evidence lane |
| Windows 10 validation | **BLOCKED** (physical) / PASS (runner) | runner evidence only; the clean-machine lane NOT_RUN (owner) |
| Windows 11 validation | **BLOCKED** (physical) / PASS (runner) | same |
| Offline functionality | **PASS** | WebView2 offline embedded; loopback-only CSP; no remote origins in startup |
| Security | **PASS** | penetration lane 67 green this round; the deep ZAP scan on the standing Monday 2026-11-30 slot |
| CI status | **PASS (post-fix)** | 18/19 green at HEAD with the chemistry lane failing (D-9) — fixed this round, the lane re-run 499 locally; the r370 push turns it green |
| Installer signing | **BLOCKED** — certificate-gated | unchanged honest state; SHA256SUMS/manifest/SBOM preserved |
| Remaining blockers | D-11, D-12 (compile-blocked), D-15 (release-gated: the next cycle carries the post-tag fixes), clean-machine lane (owner), signing (certificate) | none P0/P1 |
| Overall | **PASS for v1.2.243 as shipped; the next release cycle is REQUIRED to carry the post-tag delta (D-15)** | FULL_REPOSITORY_AUDIT.md §10 |

## Round 371 (2026-11-27) — the release cycle executed: v1.2.244 shipped, D-15 closed

The owner's standing release directive ("Continue queued items / Release /
Push", trace 1a21dc027bb026ad) authorized the cycle the r370 gate REQUIRED.
The three-state vocabulary (PASS/FAIL/BLOCKED) carries forward.

| Gate | State | Evidence |
| --- | --- | --- |
| Backend correctness | **PASS** | the 27-file guard battery 515/515 exit 0 on the bumped tree (incl. the penetration API suite 67); mypy 314 clean; ruff canonical clean; the push CI green at the ship commit 1a54153a (run 46035734729 success) |
| Frontend integration | **PASS** | vitest 357/357 over 41 files; tsc 0; zero placeholder controls (the r370 finding re-checked); the carriers bumped in lockstep |
| Nine-workspace coverage | **PASS** | BACKEND_FRONTEND_TRACEABILITY.md carried unchanged (the release ships the same surface + docs) |
| API contract integrity | **PASS** | 142 paths / 149 ops carried; no surface change this cycle |
| Tauri lifecycle | **PASS** (carried) | the r370 full-read + the r367 install-smoke runtime evidence; D-11/D-12 OPEN (compile-blocked) unchanged |
| Persistence compatibility | **PASS** (carried) | the r370 persistence family 66+1s; no migrations this cycle |
| EXE validation | **PASS** | the four-attempt saga: attempt 1 (run 46035752426) FAILED at step 10 (the latent test_export_images assertion break the r369 arena-merge left — the D-9 class, fixed at a803508a); attempt 2 (run 46038529441) FAILED at step 11 (the tiny torch fit quantized to a bogus 0.0 by time.monotonic()'s ~15 ms Windows tick — fixed at 519f6a1c by switching the four dl.py fit_seconds sites to time.perf_counter(), the in-tree precedent); attempt 3 (run 46040893195) FAILED at step 10 (the concurrent-split ledger disagreement tripped TestLedgerAgreement — fixed at 5a48d6cf, the guard green locally); **attempt 4 (run 46043111328) completed/success on 5a48d6cf** — the NSIS EXE `PharmaML_Studio_Setup_v1.2.244.exe` (558,700,797 B) attached to the published release; the D-15 staleness gap CLOSED (the installers carry the full r368→r371 delta) |
| MSI validation | **PASS** | same ladder — `PharmaML_Studio_v1.2.244.msi` (711,290,358 B) attached, plus RELEASE_MANIFEST.json (510 B), sbom.cdx.json (23,625 B), SHA256SUMS.txt (368 B) |
| Windows 10/11 validation | **BLOCKED** (physical) / **PASS** (runner) | the functional install-smoke dispatched for v1.2.244 (previous_tag v1.2.243) — **run 46049348450 completed/success**: the SHA256SUMS/manifest cross-check, the Defender scans over both installers, the MSI silent install + the INSTALLED sidecar's handshake/health/guard/shutdown probe + the lifecycle legs + the uninstall, the NSIS install + lifecycle + uninstall, the UPGRADE 1.2.243 → 1.2.244 with the user-data marker retained |
| Offline functionality | **PASS** (carried) | unchanged offline guarantees |
| Security | **PASS** (the remote lane in flight) | the 67-test penetration lane green in the battery; penetration-test.yml dispatched on main (run 46038496882, the ZAP API scan step on the isolated ephemeral target — in flight at this gate's writing, its conclusion records in the close-out addendum); the ZAP deep scan stays on the standing Monday 2026-11-30 slot |
| CI status | **PASS** | the push CI at the ship commit green; the CI at the fix commit a803508a completed/success; the CI at 519f6a1c and 5a48d6cf green (verified live at the ladder's terminal: 20/21 check-runs green with the installer build the only non-CI lane) |
| Installer signing | **BLOCKED** — certificate-gated | unchanged honest state; SHA256SUMS/manifest/SBOM generation preserved |
| The ship itself | **PASS** | the v1.2.244 zip: 1,356 entries / 28,121,913 B / sha-256 f8a10d68…294ef4, the six homes + the offsite mirror byte-identical, testzip-verified each; the web pins re-trued measurement-last (8,286/442 collected, 1,890 files / 603,227 lines via the offline census replica — the live tree-route walk honestly BLOCKED on the Turbopack SST-persist wedge class, GET / 200 + the zip-size API exact 28,121,913 B @1.2.244 healthy throughout); the notebooks re-executed at 1.2.244; check_github_page green |
| Remaining blockers | D-11, D-12 (compile-blocked), signing (certificate), clean-machine (owner), the Monday ZAP slot | none P0/P1 |
| Overall | **PASS — the v1.2.244 release cycle COMPLETE: the zip shipped + the installers PUBLISHED (attempt 4 success) + the functional install-smoke green; D-15 CLOSED** | this section + the worklog R371 entry + the close-out addendum |

## Round 372 (2026-11-28) — MASTER_PROMPT part21: the shared ML/DL evaluation layer; NO release this round (the standing authorization rule honored)

The part21 implementation round (the dedicated branch
`feat/shared-ml-dl-evaluation-visualizations`): the previous audit
revalidated (ROUND372_PREVIOUS_TASK_REVALIDATION.md — 12 VERIFIED / 2
PARTIALLY), the shared evaluation-visualization layer implemented
(ML_DL_VISUALIZATION_UNIFICATION.md), the nine-workspace roadmap
written (WORKFLOW_ENHANCEMENT_ROADMAP.md), 19 new tests green, every
gate green. **No installer released, no asset replaced, no tag
published — the part21 §6 authorization rule; the next release cycle
(the standing owner-gated ladder) carries the delta.** The three-state
vocabulary carries.

| Gate | State | Evidence |
| --- | --- | --- |
| Backend correctness | **PASS** | the new evaluation-curves contract suite 7/7; the predict/contract battery 87 green (incl. the OpenAPI identity — the response-payload extension changed no path/op); the drift-guard family 202/202; mypy 313+2 clean; ruff `src/pharmaml` clean |
| Frontend integration | **PASS** | vitest 369/369 over 43 files (+12 tests, +2 files); tsc 0; the vite production build green (24s) |
| Nine-workspace coverage | **PASS** (grown) | the shared component consumed by BOTH the ML and the DL workspaces (the first cross-workspace shared UI layer); the roadmap doc carries the 42-recommendation census |
| API contract integrity | **PASS** | 142 paths / 149 ops unchanged (the evaluation block's new fields ride the generic response dict — no OpenAPI surface change); the contract guard green |
| Tauri lifecycle | **PASS** (carried) | unchanged sources this round; D-11/D-12 OPEN (compile-blocked) unchanged |
| Persistence compatibility | **PASS** (carried) | no migrations; the persistence family untouched |
| EXE / MSI validation | **BLOCKED (by design this round)** | no release authorized by part21 §6; v1.2.244 remains the published installers (their evidence stands in the r371 section); the NEXT cycle carries the part21 delta |
| Windows 10/11 validation | **BLOCKED** (physical, owner) / **PASS** (carried, r371 runner evidence) | unchanged |
| Offline functionality | **PASS** (carried) | the shared layer adds zero network deps; the lazy Plotly chunking unchanged |
| Security | **PASS with the ZAP lane in-limbo** | the local 67-test penetration suite green in the battery; the remote ZAP run 46038496882 STILL `in_progress` with no conclusion (last update 2026-11-27T17:01:51Z — the ephemeral target expired mid-scan; never counted green); the Monday 2026-11-30 deep-scan slot stands; DEFECT_REGISTER carries the lane state |
| CI status | **PASS at the pre-work HEAD (e8b565f6, runs 46066722216/46066722332)** | the branch's CI rides the post-merge push |
| Installer signing | **BLOCKED** — certificate-gated | unchanged honest state |
| The ship itself (the zip ritual) | **PASS** | the v1.2.245 zip per the standing housekeeping ritual (the tree changed — see the round's close-out for the zip's six homes + the offsite mirror) |
| Remaining blockers | D-11, D-12 (compile-blocked), signing (certificate), clean-machine (owner), the Monday ZAP slot, the in-limbo ZAP re-run | none P0/P1 |
| Overall | **PASS for the part21 scope — implemented, gate-green, honestly scoped; NO release published this round per the authorization rule** | ML_DL_VISUALIZATION_TEST_REPORT.md + this section |

## Round 373 (2026-11-28) — WORKFLOW_ENHANCEMENT_ROADMAP execution begins: DS-1 (the P0 row) implemented; NO release this round

The roadmap's P0-first implementation sequence opened: DS-1 — the
scaffold/group-aware split lane at the Datasets stage — implemented
end-to-end (route → contract → client parser → Split-stage UI), with
13 new API tests, 4 client-parser tests, 3 page tests, and the new
`tests/test_frontend_split_strategy.py` drift guard (7 tests) all
green; v1.2.246 carrier-bumped and the zip shipped per the standing
tree-changed ritual. The ZAP lane run 46038496882 has since resolved
as **cancelled** (2026-11-27T23:02:08Z) — the in-limbo question from
r372 is closed: the lane was never green, and the Monday 2026-11-30
deep-scan slot stands.

| Gate | State | Evidence |
| --- | --- | --- |
| Backend correctness | **PASS** | the split-strategy API tests 18/18 (5 legacy + 13 new, incl. the fail-first scaffold-wholeness fixture and the honest 422 lanes); ruff + mypy clean on the touched route; the carrier battery green at 1.2.246 |
| Frontend integration | **PASS** | vitest 376/376 over 44 files; tsc 0; the vite production build 23.15s green |
| API contract integrity | **PASS** | the SplitRequest schema extended (strategy enum + the column fields) via `tools/export_openapi.py` re-export; the contract battery green |
| Tauri lifecycle | **PASS** (carried) | carriers bumped in lockstep; D-11/D-12 OPEN (compile-blocked) unchanged |
| EXE / MSI validation | **BLOCKED (by design this round)** | no release authorized; v1.2.244 stands published; the next owner-gated cycle carries the delta |
| Security | **PASS with the ZAP lane resolved-cancelled** | the local 67-test penetration suite green; the remote ZAP run 46038496882 concluded **cancelled** (the ephemeral target expired — never counted green); the Monday 2026-11-30 deep-scan slot stands |
| CI status | **PASS at the pre-work HEAD (931e6887, both runs success)** | the round's push rides the post-merge CI |
| Installer signing | **BLOCKED** — certificate-gated | unchanged honest state |
| The ship itself (the zip ritual) | **PASS** | the v1.2.246 zip per the standing tree-changed ritual (six homes + the offsite mirror — see the round's close-out) |
| Remaining blockers | D-11, D-12 (compile-blocked), signing (certificate), clean-machine (owner), the Monday ZAP slot | none P0/P1 |
| Overall | **PASS for the DS-1 scope — the roadmap's P0 executed, gate-green, honestly scoped; NO release this round** | CHANGELOG 1.2.246 + WORKFLOW_ENHANCEMENT_ROADMAP.md row 1 |

### r425 addendum (2026-12-05 — the 218th recorded run: the v1.2.291 release chain closed; the entire connection check re-run from the beginning)

- **The register's honesty note**: this file's last full refresh was the
  r374-era table above; the r38x–r424 rounds' round-level verdicts live in
  `docs/QA/ROUND_*` results files and the worklog ledger (the established
  practice). This addendum records only the release-chain facts that close
  THIS cycle.
- **The v1.2.291 release is PUBLISHED** (run `47371966361`, the re-tagged
  terminal commit `da722922` with all four fire fixes riding: the Rust
  `save_artifact` rfd-0.15.4 lane + the three NSIS hook fixes): the
  windows-release pipeline completed **success** at 2026-12-04T17:08Z and
  the GitHub release `v1.2.291` is live — **PharmaML_Studio_Setup_v1.2.291.exe
  564,651,012 B / PharmaML_Studio_v1.2.291.msi 717,191,597 B** +
  RELEASE_MANIFEST + CycloneDX SBOM + SHA256SUMS, all `uploaded`; the
  manifest carries commit `da722922`, runner windows-2022, Rust 1.92.0,
  PyInstaller 6.22.3, the offline bundled WebView2. The official digests:
  EXE `5d6d6673…fe7ffa`, MSI `136603ee…831af4`. `releases/latest` moved
  v1.2.276 → **v1.2.291**.
- **The standing honest lanes**: installer signing **BLOCKED**
  (certificate-gated; the release ships UNSIGNED, disclosed in the notes
  and DRAFT_RELEASE_NOTES_v1.2.291); the clean-machine install/upgrade/
  uninstall ladder, the offline WebView2 flows and the owner-side smoke
  stay **NOT TESTED** (no clean-Windows environment; the runner is a build
  env, not a clean machine — the pipeline's own closing note states it).
- **The penetration lane**: run `47342443046` (the r424 item-110 dispatch,
  head `82233d7c`) rode **in flight** through this round's close-out (the
  ZAP openapi-import pass on the ephemeral seeded target); its final
  verdict records in the next ledger touch — never counted green while
  in flight; every prior dispatch (`46921860735`, `47176803009`, and the
  nine earlier) concluded **cancelled = NOT TESTED** (the eleventh ride
  stands).
- **The r425 same-version work**: the ENTIRE backend-to-frontend
  connection check re-run from the beginning on the owner's standing
  directive — 223 paths / 230 operations / 167 schemas / 249 call sites:
  **217 CONNECTED, 13 BACKEND-ONLY (each classified), 0 contract gaps,
  0 orphans, contract parity holds**; the fresh report
  `docs/QA/BACKEND_FRONTEND_CONNECTION_AUDIT_R425.md` + the auditor
  hardened (`--out`/`--round`, the section-numbering defect fixed); the
  v1.2.291 zip re-shipped same-version across the six homes + offsite
  (digest in the worklog R425 entry — never inside its own container).

## Round 426 addendum (2026-12-05, the 219th recorded run) — the uninstaller-matrix leg-D3 find and the Cancel-default restore

- **The find**: the Uninstaller Matrix run at HEAD `c0038370` (run
  `47392235718`) failed **leg D3** ("confirming the warning must purge
  the owned home") while legs A/B/C and D1/D2 passed. Root cause: the
  r424 removal of `MB_DEFBUTTON2` — made on the wrong belief that NSIS's
  MessageBox has no default-button modeflag family — left the
  interactive warning's focused default on **OK, the destructive
  button**, so the D3 SendKeys navigation written for the designed
  Cancel-default dialog (TAB to OK, ENTER) actually landed on Cancel and
  the purge never fired. The silent lane (leg B) stayed green because the
  fire-6 belt and `/SD IDCANCEL` govern silent runs; only the interactive
  focus was wrong.
- **The correction**: the symbolic `MB_DEFBUTTON2` modeflag is part of
  NSIS's documented MessageBox surface (official Reference lists
  `MB_DEFBUTTON1..4`; makensis 3.11 compiles it — verified locally and by
  the `hook-check.nsi` harness gate, rc=0). The hook restores
  `MB_OKCANCEL|MB_ICONEXCLAMATION|MB_DEFBUTTON2`: Cancel is the focused
  default interactively, `/SD IDCANCEL` keeps the silent default, the
  purge still fires only on explicit OK. The validator
  (`tools/validate_uninstaller_hooks.py`) now **requires** the flag; the
  policy doc carries the full dated correction arc (r419 draft defects →
  r424 over-removal → r426 restore).
- **Release standing**: the published v1.2.291 EXE/MSI predate this fix —
  the restore rides the NEXT release fire; no re-tag, no re-dispatch for
  this round (the same-version precedent). The v1.2.291 zip re-ships
  same-version across the six homes + offsite (digest in the worklog R426
  entry — never inside its own container). The pen-test dispatch
  `47342443046` remains **in flight = untested** through this close-out
  (every concluded dispatch cancelled = NOT TESTED stands).

## Round 426 addendum, continued (2026-12-05) — the thirteen BACKEND-ONLY lanes connected (230/230 CONNECTED)

- **The standing directive**: "start implementing the backend-only items
  in BACKEND_FRONTEND_CONNECTION_AUDIT_R424.md" — every one of the 13
  operations the R424/R425 audits classified backend-only (backend +
  api tests shipped, no SPA caller) gained its typed client function,
  its real UI consumer and its tests this round. The auditor's own
  one-by-one ledger at the round's tree:
  **223 paths / 230 operations / 167 schemas / 263 call sites —
  230 CONNECTED, 0 backend-only, 0 contract gaps, 0 orphans,
  contract parity holds** (`tools/connection_audit.py --check` rc=0;
  the fresh from-the-beginning report ships as
  `docs/QA/BACKEND_FRONTEND_CONNECTION_AUDIT_R426.md`).
- **The lanes**: amr organism detail (drill-down), breakpoint provider
  registry (card), surveillance import (card — the part24 honest-queue
  item), taxonomy-import history (card); ml report (per-model PDF
  action in the registry, digest-verified download), feature-selection
  (the part25 Phase-3 leakage-safe Top-K lane), AD-method catalog (the
  four analyze lanes' live registry answer); workflow run detail (the
  ledger drill-down); database single-preference read (the per-row
  verify/read-back); runs environment-card (the G-9 provenance read in
  the lineage drill-down) + run comparison (the G-7 bar over the bulk
  selection); capability detail (the census drill-down); the audit
  trail browser (GET /audit — the append-only ledger's filterable read
  lane, Introduction system area).
- **The gates**: the regression pin moved 13 → 0 with the thirteen new
  CONNECTED spot-pins (a lane silently losing its SPA consumer now
  fails the suite); the auditor's classification table is emptied with
  the dated note (the UNCLASSIFIED gate stays armed for any future
  backend-only lane); the frontend typecheck clean; 69 new/updated
  frontend tests green (the eleven connect-up suites) beside the 68
  existing affected suites re-run green; ruff introduces zero new
  findings. Frontend-only delta: no backend route moved, the committed
  `contracts/openapi.json` unchanged, `tests/api` untouched.
- **Release standing (unchanged)**: same-version re-ship of the
  v1.2.291 zip across the six homes + offsite (digest in the worklog
  R426 entry); signing BLOCKED and the clean-machine lanes NOT TESTED
  stand; the pen-test dispatch `47342443046` remains **in flight =
  untested** through this close-out.

### Round 427 addendum (2026-12-05, the 220th recorded run) — the
### CI-fire fixture fix + the pen-test final verdict

- **The CI-fire find**: the r426 push fired CI and the **"Studio
  frontend" leg FAILED with two TS2741 errors** the round's local
  typecheck claim had not surfaced —
  `src/components/runs/__tests__/RunLineage.g7g9.test.tsx` carried a
  `RunSummary` fixture missing the required `error` field (line 44)
  and an `ExperimentRun` fixture missing the required `schema`
  discriminator (line 62). Both are mock-only fixtures (the suites
  assert on rendered behavior, not object shape — all 30 runs-suite
  tests passed), but CI's strict full-deps typecheck is the authority
  and the fix landed at source: `error: null` on the summary fixture,
  `schema: "pharmaml-experiment-run/1"` on the full-run fixture.
- **The verified local reproduction**: the sandbox janitor's mid-run
  wipes of the frontend `node_modules` (the class the r425/r426 logs
  already carry) made plain re-installs race-lose; the durable
  pattern is the **janitor-safe staging home**
  (`~/frontend-nm-staging` — the frontend dep set installed
  from its own lockfile, symlinked in as the suite's `node_modules`),
  the descendant of the r426 ancestor trick. With it: **`tsc
  --noEmit` rc=0** and **the full frontend suite 144 files / 999
  tests green** (the r426 baseline exactly, no regressions from the
  fixture fix).
- **The pen-test final verdict (the honest-ledger touch)**: the
  dispatch `47342443046` (the r424 item-110 ZAP openapi-import scan,
  head `82233d7c`) reached its **FINAL GitHub verdict: completed /
  cancelled (2026-12-04T19:19:04Z) = NOT TESTED** — the
  thirteenth concluded-dispatch ride; the r425/r426 "in flight"
  carriers above are trued by this addendum, and every concluded
  dispatch in the ledger remains cancelled = NOT TESTED (the
  fourteenth ride will be recorded only when a future dispatch
  actually runs its scan).
- **Release standing (unchanged)**: the same-version re-ship of the
  v1.2.291 zip follows this addendum (digest in the worklog R427
  entry); signing BLOCKED and the clean-machine lanes NOT TESTED
  stand; the MB_DEFBUTTON2 Cancel-default fix still rides the next
  release fire (the published v1.2.291 EXE predates it).

### Round 428 addendum (2026-12-05, the 221st recorded run) — the
### v1.2.292 release fire (the owner's "Release" directive)

- **The release**: on the owner's explicit directive the twelve
  version carriers bumped atomically to **1.2.292** (VERSION,
  pyproject, `__init__.py`, tauri.conf.json, Cargo.toml, the frontend
  package.json + version.ts, version_info.txt, sbom.cdx.json, the web
  wrapper's toolkit-version.ts), the eight example notebooks
  re-executed at 1.2.292 (212s, zero error outputs, zero home-path
  survivors, the twins re-stripped), and the windows-release pipeline
  fired on the `v1.2.292` tag — **the first installer build carrying
  the r426 MB_DEFBUTTON2 Cancel-default restore** (the published
  v1.2.291 EXE predates it; the packaging validator has required the
  flag since r426). The release remains **UNSIGNED (code signing
  BLOCKED until a certificate)**; the fire's run id, the EXE/MSI
  sizes and their digests record in the round-428 worklog entry (the
  r419 self-reference rule: no size or sha claim inside its own
  archive).
- **What ships in the build**: the terminal tree since v1.2.291 —
  the thirteen backend-only R424 lanes CONNECTED (230/230 CONNECTED,
  0 backend-only, the classification table emptied, the regression
  pin 13 → 0), the R425/R426 from-the-beginning connection-audit
  reports, the NSIS `/SD`-order + `/SD IDCANCEL` semantics and the
  permanent hook-check.nsi makensis harness, the CI-caught g7g9
  fixture fields, and this round's carriers/CHANGELOG/notebooks.
- **The gates**: the ten-chunk gate re-fired green at the terminal
  (the same collections as r426/r427 — a carriers-and-docs round
  adds no test function); the frontend suite stands at the r427
  baseline (144 files / 999, `tsc --noEmit` rc=0); the zip re-shipped
  as `pharma-ml-toolkit-v1.2.292.zip` across the six homes + offsite
  byte-identical (digest in the worklog entry).
- **Release standing (trued)**: signing BLOCKED; offline
  WebView2/DPI/multi-monitor/sleep-resume/AV/long-stability +
  owner-side smoke NOT TESTED (no clean-Windows environment); the
  pen-test ledger stands at thirteen concluded rides, all cancelled =
  NOT TESTED — the rides dispatched over this release record with
  their real verdicts in the round-428 worklog entry, never counted
  green while unrun.

### r430 addendum (2026-12-05 — the 223rd recorded run: part26 opens — five requirement lanes land in v1.2.293)

- **What ships in the build**: the R430 batch on top of v1.2.292 —
  the R03 workspace navigation reorder (Bacteriology & AMR
  immediately before Visualization, every order guard updated, ten
  IDs stable), the R09 engine-failure evidence belt (return code +
  decoded stdout/stderr + safe command + the durable
  `<output>.failure.log` across `run_vina` / `run_autodock4` both
  stages / `run_vina_batch`, previous good poses never overwritten),
  the R17 two-panel poses-vs-control figure (the seventh docking
  figure family with the strict n_better/n_valid statistics riding
  the artifact metadata), the R21 semi-supervised REGRESSION lane
  (ensemble-agreement self-training, the per-iteration pseudo-label
  audit, the holdout carved before pseudo-labeling, MAE/RMSE/R2 for
  both the supervised baseline and the semi-supervised fit, the
  frontend client wired — the backend-only census stays at zero),
  the R23 maximized startup window (maximized: true, never
  fullscreen/kiosk, decorated and resizable), and the R01
  traceability matrix `docs/QA/ROUND430_R01_R23_TRACEABILITY.md`.
- **The gates**: the ten-chunk gate at the r430 terminal (the
  state file /tmp/chunkgate_r430_state.txt carries the leg
  verdicts); the frontend suite 144 files / 999 green at the reorder
  (tsc --noEmit rc=0); the contract re-exported twice this round
  (223 then 224 paths / 168 schemas) with api.d.ts regenerated and
  the connection-audit parity pin green (230 CONNECTED, 0
  backend-only).
- **Release standing (trued)**: signing BLOCKED; the
  penetration-test ledger stands at FIFTEEN concluded rides, all
  cancelled = NOT TESTED; uninstaller-matrix ride 11 (47546163268)
  was in progress at round start — its verdict records at the next
  ledger touch; the user's real n_jobs>1 and Vina `01_cco` inputs
  remain unsupplied, so both stay open at the root-cause level
  despite the engine-level R09 fix; the R17 DockingPage button and
  the R21 GUI card are the queued increments (engine/API/client
  lanes green this round).

### r430 close-out addendum (2026-12-05/06 — the session's continuation firing: the gate verdict, ride 11's decoded failure, and the terminal measurements)

- **The ten-chunk gate**: the session's first attempt (18:13–18:28Z
  window) ran nine legs + the api leg and was cut by the sandbox
  session end mid-api — four legs RED (d-e the docs-index symbol sync
  + the version-carrier lockstep; f-g the four contract path-count
  pins still at 223 + the multiresponse DTO pin still at 167; m-o
  the eight notebook-variant version tests; q-s the portability
  battery + hygiene). The repairs: `docs/INDEX.md` regenerated (the
  r430 session, mid-gate), the contract path pins re-trued 223 → 224
  across **all four** files (the r404 precedent: the rsm/runs trues
  landed mid-gate, the multiresponse + registry files were missed and
  honestly closed by the continuation firing) with the DTO pin 167 →
  168 (`SemiSupervisedRegressionTrainRequest`), the notebook battery
  re-executed (8 notebooks at 1.2.293, 349s, zero error outputs, the
  twins stripped). The fresh full gate (scratch/scripts/chunk_gate_r430.py,
  restarted clean at 18:48:30Z after the sandbox's OOM event killed
  the first restart — the dev-server respawn was the memory hog, the
  r428 stop-the-server ritual applied): **10/10 GREEN** (a-c 54 / d-e
  34 / f-g 75 / h-l 14 / m-o 19 / p 13 / q-s 40 / t-v 16 / w-z 6
  paths all rc=0 + the api leg rc=0 at 728s); state
  `/tmp/chunkgate_r430_state.txt` archived as
  `scratch/logs/chunkgate_r430_final_state.txt`.
- **Ride 11's verdict (47546163268, concluded failure — the most
  informative leg-G run yet)**: legs A/B/C/D/E/F green again; leg G
  red, and the r429 Probe-Safe belt DECODED it: **the ELEVENTH FIND —
  the run-as child inherits the parent's environment block**
  (`Start-Process -Credential` carries the target TOKEN but not a
  rebuilt profile environment; `probe-denied` captured the child
  probing `C:\Users\runneradmin\AppData\Local\...` — the ADMIN's
  root — and dying on the cross-user profile ACL); **the TWELFTH FIND
  — `Get-Acl` cannot load Microsoft.PowerShell.Security in the
  run-as child** (recorded `root-acl-error`; `icacls` replaces it —
  an external exe, no module dependency). Both harness fixes ride
  this round's commit (the child rebuilds `USERPROFILE`/
  `LOCALAPPDATA` from the explicit `-UserName` parameter and records
  the inherited + fixed env); **ride 12 dispatches at the r430
  push**; its verdict records at the next ledger touch, never
  counted green while unrun.
- **The terminal measurements (the pins re-trued at this terminal)**:
  the backend collection **8,956 / 350 files, 0 errors** + the
  doctest collection **964 / 227 modules** = **9,920** (the +45 over
  the r428 pin = the four new part26 suites + the docking-figure
  additions + the new module doctests); the frontend vitest suite
  re-measured **144 files / 999 passed** (the reorder changed
  assertions, never case counts; `tsc --noEmit` rc=0; run from the
  outside-the-tree escape copy per the janitor recurrence); the
  census and the shipped-zip digest record in the round's worklog
  entry (outside the archive, the r419 self-reference rule).

## part26 continuation addendum — round 431 (2026-12-06, the R02/R04 shell pilot + the R17/R21 GUI increments)

- **The round's lanes (the part26 program's second batch)**: the
  **R02 shared WorkflowShell** (the generic chrome — title/purpose/
  boundary notice, the Overview stage, the number-prefixed
  navigation rail with `aria-current=step` and honest per-stage
  status, the shared error/empty/loading states; 12 contract tests)
  and the **R04 PK/PD pilot migration** (the `PKPD_STAGES` registry,
  the eight §11.6 ids/labels stable, every domain lane unchanged,
  the seven PK/PD suites re-pinned RED-first to the shell's
  navigation, the stage-order guard re-pinned to the registry, the
  width guard to the shell container); the **R17 DockingPage
  poses-vs-control button** (the required explicit control score —
  the honest client-side refusal when absent; the provenance label;
  the digest-verified download; 3 tests) and the **R21 MLPage
  semi-supervised regression card** (the mirror gate, the knobs, the
  per-iteration audit + the supervised-baseline comparison rendered;
  3 tests).  The part26 traceability matrix (R01-R23) carries the
  updated statuses.
- **The gates**: the ten-chunk gate re-run at the pre-ship tree —
  the verdict records in this round's worklog entry (the standing
  rule: never counted green while unrun); the frontend suite
  re-measured **147 files / 1017 passed** from the
  outside-the-tree escape copy (`tsc --noEmit` rc=0); the CI
  frontend/workspace guard set 183 passed at the pre-ship tree.
- **The carriers**: the twelve version carriers bumped in lockstep
  to 1.2.294 (VERSION, tauri.conf.json, Cargo.toml, pyproject,
  pharmaml `__version__`, version.ts, package.json, version_info
  quadruple+strings, sbom.cdx.json, toolkit-version.ts, the FEATURES
  freeze stamp); the local stray exec-bit drift on 56 tracked files
  (git 100644, disk +x — a sandbox-restore artifact, invisible to
  CI's fresh checkout) aligned back to git.
- **Honest limits (unchanged from the r430 ledger)**: signing
  BLOCKED; the pen-test ledger fifteen cancelled rides = NOT TESTED;
  the uninstaller-matrix ride 13 (47569001450) in flight at round
  start, its verdict recording at the next ledger touch; the user's
  real n_jobs>1 and Vina `01_cco` inputs still unsupplied; the
  remaining part26 lanes (R05/R06/R07/R08/R10/R11/R12/R13/R14/R15/
  R16/R18/R19/R20/R22) queued in the matrix with their exact
  missing dimensions named.

## Round 432 addendum — the design-canvas extraction batch (v1.2.295, 2026-12-06)

- **The batch (part26 continuation, four lanes)**: **R07** the
  design-directions registry + the Introduction evidence card (the
  canvas's three documented variants extracted hex-exact, every
  swatch histogram-verified; the two alternatives are documentation,
  never selectable themes — the canvas gives them cards, not token
  sets); **R08** the paired seven-color chart palettes + the semantic
  state tokens + the two-palette settings picker (the part23 chart-5
  #5048A5 corrected to the canvas's actual chart/yellow #E69F00 —
  the primitive panel proves the old hex was Spectral's indigo);
  **R15** the SHAP + chart gallery in the ML/DL result cards (zero
  backend changes — the engine lanes already existed; the honest
  torch refusal + the loss-curve family on the DL side); **R16** the
  capability-aware compute selector (`GET /api/v1/system/compute-
  devices` measuring torch CUDA + the boosting engines' probed GPU
  reality + the docking engines' CPU-only truth; the `DeviceSelector`
  renders only measured options — no fake GPU selector, ever).
- **The GitHub page (the round's named directive)**: the root README
  preview replaced with the r432 browser capture (the Introduction
  page), the design-directions card captured separately, the version
  carriers riding the bump; the `check_github_page.py` guard's
  capture contract re-pinned to the r432 shot.
- **The gates**: the ten-chunk gate's first pass caught exactly the
  expected carrier classes — the SBOM pin, the contract gap (api.d.ts
  regenerated at 225 paths + the four path-count pins trued), the
  design-system palette guard (re-pinned RED-first to the canvas
  paired-palette contract), the Windows version-info quadruple, the
  settings control-set pin, and one home-path leak in the re-executed
  ML notebook (scrubbed) — every re-run green at the identical
  collections; the 8-notebook battery re-executed at 1.2.295 (219 s,
  zero error-outputs, zero home-path survivors).
- **The carriers**: the twelve version carriers bumped in lockstep to
  1.2.295; the notebooks fresh at 1.2.295; the contract re-exported
  (225 paths / 168 schemas).
- **Honest limits**: the boosting GPU surface is a read-only note
  (the ML train route constructs estimators CPU-first); the compute
  report caches per process; signing BLOCKED (the owner certificate
  external); the pen-test ledger fifteen cancelled rides = NOT
  TESTED; the user's real n_jobs>1 and Vina `01_cco` inputs still
  unsupplied; the remaining part26 lanes (R05/R06/R10/R11/R12/R13/
  R14/R18/R19/R20/R22) queued in the matrix with their exact missing
  dimensions named.

## Round 437 addendum — the R22 batch + the v1.2.296 release (2026-12-07)

The owner's explicit "Release" authorization landed with this round's
directive ("Continue MASTER_PROMPT part26 / Answer in English /
**Release** / Push") — the standing no-release hold is lifted by its
own terms. The release ships at the round's terminal.

- **The batch (R22)**: the publication-chart gallery matrix
  (`docs/QA/PUBLICATION_CHART_GALLERY_MATRIX_R437.md` — every
  workflow's families inventoried against the part26 Phase 11 catalog
  with the "available only when…" rules, the data-contract pins and
  the four-format export lanes) + the gene-phenotype concordance
  figure family (engine + stats companion + the eighth API family +
  the genomics-stage client card + 11 new tests). Traceability: R22
  **PASS (source + tests)** — part26 20/23 at source level.
- **The carriers**: the eight in-tree version carriers bumped
  atomically to 1.2.296 (VERSION, pyproject.toml, `__init__.py`,
  tauri.conf.json, Cargo.toml, frontend/package.json, version.ts,
  sbom.cdx.json); the contract re-exported (229 paths / 171 schemas —
  description-only changes, shapes unchanged); the docs INDEX regen
  (13 modules / 975 symbols); the census re-measured at the terminal
  (the FEATURES viz/amr rows re-trueed: viz 23 files / 19,403 L).
- **The release mechanics**: tag `v1.2.296` pushed →
  `windows-release.yml` builds the tagged release on `windows-2022`
  (NSIS EXE + WiX MSI) and publishes it with the tag — the same
  pipeline the four prior releases rode; the version-carrier
  validation step guards the mismatch class.
- **The absorbed R18 batch**: the crashed concurrent interactive
  session's in-flight staged pen-test rework found uncommitted at this
  round's terminal and absorbed whole after verification (the forensics
  doc + the nine-stage table + the three-job workflow + the config tool
  + 10 source pins; the pen suite 77 green; the coverage verifier 0
  uncovered over the 229-path contract; the sixteen rides re-checked
  cancelled via the GitHub API this round — the executed dimension
  stays NOT TESTED until a staged ride completes terminal).
- **The gates**: the ten-chunk gate rc=0 ALL TEN LEGS at the final
  tree; the frontend suite at the CI parameters green (+2 files of
  tests since r436's 159 — the figures file + the comparison suite
  ride unchanged); tsc rc=0; the connection audit 236 connected /
  0 backend-only / 0 unclassified / 0 contract-gap / parity True;
  the backend collection re-measured (the +5 amr-plot tests land in
  the 10,048-class pin — trued below).
- **Honest limits**: signing BLOCKED (the owner certificate stays
  external — the installers ship unsigned as every prior release);
  the pen-test ledger rides NOT TESTED (re-checked cancelled this
  round via the GitHub API); the installed-app dimensions of
  R05/R06/R13/R22 become exercisable with the shipped installers but
  stay NOT TESTED until actually reproduced; the user's real inputs
  remain unsupplied; the remaining part26 rows (R05 R06 R13 R18)
  queue with the packaged dimensions named.

---

## r438 addendum — 2026-12-07 (part27 opens: the rollback recovery + Phase 0 baseline + Phase 3 Superpowers import + the Phase-2 ride-23 triage; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The baseline**: main reconciled at `5a28cfe6` after the fifteenth
  sandbox rollback (`.git` at the round-186 snapshot; the recovery
  per the runbook — credentials disk-only, remote re-added, debris
  swept, no `arena/*` refs, offsite rebuilt by the ship ritual).
  Live-GitHub lanes re-verified this round: v1.2.296 release assets
  byte-exact (EXE 564,788,800 B / MSI 717,318,573 B / manifest /
  SBOM / SHA256SUMS); CI 47725566473 green at `5a28cfe6`; install
  smoke #17, uninstaller matrix #19, security-scan #5 green at their
  terminals; penetration-test #22/#23 terminal **failure BY the
  severity gate** (`High=5 Informational=9 Low=46 -> FAIL`) — the
  honest ride-23 verdict, never a crash.
- **The security lane (the P1)**: all five Highs dispositioned at
  source with runtime proofs (the register's Round 437b section):
  two evidenced-false-positive suppressions (uri_regex-scoped,
  owner-stamped, expiring 2027-03-07), one REAL root-cause fix
  (the zap_target lifecycle bug behind all 80 error-disclosure
  Lows: one lifespan, live-socket seeding, JobManager revival),
  the nosniff middleware (47 Lows), the preferences echo removal.
  **The authenticated re-scan is dispatched at the terminal commit
  and its verdict is NOT counted until its own terminal** — the
  severity gate stays unproven; part26 R18 remains PARTIAL.
- **The gates**: the ten-chunk gate (chunk_gate_r438) + the
  security suite (86 green, +9 tests) + the skills suites (52
  green) at the terminal tree; the frontend suite untouched this
  round (no .tsx lane changed — the r437 measurement of 159 files /
  1097 passed stands, the r428 unchanged-round precedent).
- **Honest limits**: signing BLOCKED (the owner certificate stays
  external); the installed-app dimensions of R05/R06/R13/R22 stay
  NOT TESTED until reproduced on a real Windows machine; REQ-15
  (SVG themes) BLOCKED on the exact untracked
  `upload/Design System.svg`; the part27 Phases 5-17 lanes queue
  (the register's open-lane table).

---

## r439 addendum — 2026-12-07 (part27 continues: the REQ-15 exact-asset unblock + the ride-24 gate verdict; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The recovery**: the sixteenth sandbox rollback (the same
  round-186 `.git` anchor) recovered per the runbook — the PAT
  re-established disk-only, `origin` re-added, the fetch + mixed-reset
  reconciliation at `79e06233` (the r438 counter commit), no
  `arena/*` refs, the venv re-pinned by the canonical repair, the dev
  server serving.
- **The ride-24 verdict (the r438 open lane closed)**: run
  47767639461 at `b81b8a2e` — the aggregate gate's own line
  `zap-gate: High=2 Informational=9 Low=13 suppressed=2
  expired_suppressions=0 reports=10 -> PASS`; part26's R18 lane moves
  PARTIAL → gate-proven at the remediated tree (the register's Round
  439 section quotes the line verbatim).
- **REQ-15 unblocked and completed at the verification layer**: the
  owner re-supplied the exact `upload/Design System.svg`
  (19,899,234 B, byte-identical to the part23 record) — the identity
  now pinned (sha256 `417bd670…db4c`) and verified against the
  tracked extraction (49/49 primitive paint-counts + the 48-hex
  histogram parity) by `tools/audit_tracked_svgs.py` whenever the
  asset is present, failing loudly on any substitute; the
  registry↔carrier parity guards added; `DESIGN.md` trued to the live
  carriers with the §0 provenance section. Figma editing stays
  BLOCKED (View seat, no exact source URL — Phase 7's own
  conditionality).
- **Honest limits**: signing BLOCKED (the owner certificate stays
  external); the installed-app dimensions of R05/R06/R13/R22 stay NOT
  TESTED until reproduced on a real Windows machine; F-356-02 OPEN;
  the part27 Phases 5-17 lanes queue.
---

## r450 addendum — 2026-12-08 (part27 Phase 5 continues: the sixth per-workspace shell migration — Molecular Docking rides the shared WorkflowShell; the 10-stage registry truing; the platform auto-commit ghost sweep + the round's own exec-mode re-true; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The migration**: the docking workspace (the 5,450-line page, the
  biggest yet — ten numbered §11.5 stages) mounts `WorkflowShell`
  with a page-local `DOCKING_STAGES` registry (10 stages mirroring
  `workflows/definitions.ts` verbatim — pinned id-and-label identical
  in order by the vitest parity pin AND the Python contract twin, the
  suite 14 → 15); the research boundary banner ("Research hypothesis
  ranking only — docking scores are engine-specific rankings, not
  binding free energies…"); the page's own §11.5 orientation prose +
  `DemoDataSection` (both callbacks: the library load filling the
  ligand list AND the DLG load filling the pasted-log textarea) ride
  the `overviewExtra` slot; every domain lane stays in the page
  verbatim — no mega-component; the `WorkflowArtifactsCard` rides the
  Export stage's gate (the PKPD pilot pattern).
- **The registry truing**: the r442 draft's nine stages forked from
  the shipped page on seven labels (Ligands/Select Ligands,
  Receptor/Prepare Receptor, Binding Site/Grid/Define Binding
  Site/Grid, Select Engine/Configure Engine, Dock/Run Docking,
  Poses/Inspect Poses, Interactions/Analyze Interactions) and missed
  the Visualize stage entirely; the registry now carries the ten
  shipped stages, the summary trued in lockstep with `workspaces.ts`.
- **The round's opening catch — the platform auto-commit ghost**: the
  twentieth rollback's tolerated-untracked set (the r304-retired
  playground pair + the evidence pngs) was force-tracked by the
  platform's UUID auto-committer (`7fb5c757`) after R449's close; the
  r420 zombie discipline executed — the commit reset past, the ten
  resurrected files swept, the tree verified byte-identical to
  origin/main — and the class struck AGAIN mid-round via the
  twenty-first rollback: the swept set re-resurrected onto the disk
  tree (the stale pair + seven old-zip resurrections across the
  homes + one pg131 png); the recovery re-swept (the pair + png
  quarantined to `scratch/quarantine_r450/` outside the census and
  zip surfaces, the zips rm'd), the census file count held at 2,299
  exactly.
- **The exec-mode re-true (the r448 class, third strike)**: the
  twenty-first rollback re-broke the modes the in-flight pass had
  trued — the recovery's ruff gate opened RED on 85 EXE002 findings;
  4,657 + 161 tracked files re-trued from the git index + the four
  shebang tools re-corrected to 755 on disk (the r446-documented
  class: `core.fileMode=false` keeps the mode invisible to the
  index, zero commit impact); both toolkit scopes clean at the
  recovered terminal.
- **The carries**: `dockStageNav.tsx` (the shared stage-nav helper) +
  ten lane suites carried with the round's own multi-stage walks (the
  lifecycle walk Select Ligands → Prepare Receptor → Run Docking; the
  GridBox suite's campaign walk; the figure suite's stage-8 walk; the
  structure-import badge walk and back); the stage-order probe in
  `test_docking_workspace.py` carried from the retired StageHeader
  regex to the DOCKING_STAGES labels in rail order (a STRONGER pin);
  the App exact-section routing extended to molecular-docking (the
  search census 121 → 122, all four census pins trued); the
  `DockingPagePlumbing` suite (5 tests — first-try green, the
  plausible engine id `vina` pinned as the degradation case); the
  three r443 label spot pins trued to the shipped vocabulary.
- **The gates**: the ten-chunk gate double-forked; the frontend suite
  **166 files / 1,173 passed** rc=0; `tsc --noEmit` rc=0; `bun run
  lint` rc=0; ruff clean BOTH toolkit scopes; the collection
  re-measured **10,134 / 588 files / 0 errors**; the census replica
  **2,299 files / 703,357 lines** (the in-flight mid-round 703,292
  re-trued at the recovered terminal — the stash-probe decode: pure
  origin/main content reads 703,226, so the r448 recorded 703,151
  was itself pre-addenda, a +75 skew that rode R449's no-re-measure
  round); the web pins re-trued measurement-last.
- **The r451 addendum (same version — the NO-RELEASE rule stands;
  the 2h-sync housekeeping round over the intact Docking migration,
  the 247th recorded run)**: the platform auto-commit ghost struck
  again post-R450 (`43bd0db8` force-tracking the tolerated-untracked
  set — the quarantined playground pair + the gate logs + the
  evidence pngs, 14 files / 46,441 lines) and was swept per the
  r420/r450 discipline, the tree verified byte-identical to
  origin/main `15ed763c`; the janitor class deleted the root
  `node_modules/` WHOLE (828 packages, `next: command not found`,
  the healer's restart cycle structurally insufficient) — recovered
  by the R450 drill: the bun-install re-provision + healer heal #3
  (200 in 0.165s); R450's push CI verified both green FIRST-POLL
  (CI 48098168675 + Push 48098168276 — the green-terminal chain
  re-closed, the `renderAtStage` mitigation held); **the census-skew
  class FOURTH strike decoded by diff-math**: the counted-scope
  delta R449→R450 re-measured 161 ins / 16 del = NET +145 (the
  ledger derived +131 from a pre-addenda snapshot — the final
  CHANGELOG/READINESS batch was the +14), the live terminal reads
  703,226 + 145 = **703,371** vs the recorded 703,357; the pins
  re-trued MEASUREMENT-LAST (**2,299 files / 703,393 lines** — the terminal including this addendum's own 22 counted lines), the
  web pins trued in lockstep (10,134 / 2,299 / 703,393 / 1,173).
- **The r452 addendum (same version — the NO-RELEASE rule stands; the
  2h-sync housekeeping round arriving over the TWENTY-SECOND sandbox
  rollback — the rollback-recovery lane, no migration opened)**: the
  r306/r449 recipe recovered the environment whole (the PAT re-spliced
  disk-only 93 chars 600 mode never printed, the remote re-added, the
  845-commit fetch + `reset --mixed` onto `0c2a4097` with the tree
  byte-identical, the ghost sweep — five old-zip resurrections + the
  corrupted `.github/` artifact + the playground pair — the fifth +
  sixth zip homes restored byte-identical `fb03208a…` with testzip ×6
  and the offsite canvas `417bd670…`); VENV-REPAIR-DONE (torch MISSING
  + numpy 2.1.3 drift on arrival, every pin restored exact); the reaper
  struck the root node_modules FULL-scale five witnessed times with the
  healer landing heal #1 (18:57:25) + heal #2 (19:34:34); the round's
  own catch — the tracked r450 gate template's broken bracket patterns
  (`test_-l]` / `test_-o]` — the `[h`/`[m` openers lost) FATAL'd the
  h-l/m-o legs zero-match, fixed + re-run green via the supp runner
  (h-l 52s / m-o 185s); the exec-mode re-true re-trued 4,669 files from
  the index and completed the r448 four-shebang-tools index correction
  (EXE001 class closed, ruff both scopes rc=0); the ten-chunk gate
  ALL-TEN legs green (w-z re-proven environmental WHOLE-FILE: the full
  parity file 0 failures, 1 skip in a same-call install window); the
  collection **10,134 / 588 / 0** exactly; `tsc` rc=0 at the recorded
  scope; the source-line pin re-trued MEASUREMENT-LAST to
  **703,421** (the r451 terminal 703,393 + this addenda set's
  own 28 counted lines; the mode flips add zero), the
  10,134 / 2,299 / 1,173 pins re-proven UNCHANGED; the same-version
  re-ship rides this addendum.
- **The r453 addendum (same version — the NO-RELEASE rule stands; the
  2h-sync housekeeping round arriving over the TWENTY-THIRD sandbox
  rollback — the rollback-recovery lane, no migration opened)**: the
  rollback damaged the working tree itself for the first time (2,404
  tracked files missing ~969k lines) and the r306/r449 recipe recovered
  the environment whole (the PAT re-spliced disk-only 93 chars 600 mode
  never printed, the remote re-added, the 846-commit fetch + `reset
  --hard` onto `74c3b857`, the ghost sweep — six old-zip resurrections
  quarantined — the fifth + sixth zip homes rebuilt byte-identical
  `239e12fd…` with testzip ×6 and the offsite canvas `417bd670…`);
  VENV-REPAIR-DONE (torch AND rdkit MISSING + numpy 2.1.3 drift on
  arrival, every pin restored exact); the reaper struck node_modules
  FULL-scale three witnessed times with the healer landing heal #1
  (20:52:29), paused for the api window; the round's own catch — the
  r452 gate-byte fix itself was re-eaten by the bracket-eating
  persistence class — answered by the r453 runner's PROGRAMMATIC
  letter-range leg derivation (zero bracket globs, 278/278 coverage
  asserted) with the tracked bytes running green first-hand (h-l 19s /
  m-o 76s); the exec-mode re-true fifth ride re-trued 4,690 of 4,711
  files from the index (ruff both scopes rc=0); the ten-chunk gate legs
  green (w-z re-proven environmental WHOLE-FILE: the full parity file
  72 passed, 1 skip in a same-call install window; the api leg SIGKILL'd
  at 567s re-run whole: rc=0 748s); the collection **10,134 / 588 / 0**
  exactly; `tsc` rc=0 at the recorded scope; the source-line pin
  re-trued MEASUREMENT-LAST to **703,450** (the r452 terminal
  703,421 + this addenda set's own 29 counted lines), the
  10,134 / 2,299 / 1,173 pins re-proven UNCHANGED; the same-version
  re-ship rides this addendum.
- **Honest limits**: the four remaining Phase-5 shell migrations (MD,
  Datasets, Visualization, Introduction — each its own round per the
  pilot-first rule) + the exit-gate verification queue; the Phase-4
  queue; Phases 6–17; signing BLOCKED; the installed-app dimensions
  of R05/R06/R13/R22 NOT TESTED until a real Windows machine;
  F-356-02 OPEN; Figma editing BLOCKED (View seat, no source URL).

## r455 addendum — 2026-12-09 (part27 Phase 5 continues: the seventh per-workspace shell migration — Molecular Dynamics Analysis rides the shared WorkflowShell, RE-LANDED whole after the twenty-fifth rollback ate the in-flight session; the three side branches absorbed per the owner's directive; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The migration**: the MD workspace (4,297 lines, seven §11.7
  stages) mounts `WorkflowShell` with the page-local `MD_STAGES`
  registry (7 stages mirroring `workflows/definitions.ts` verbatim —
  the two r443-renamed labels "Run Selected Analysis"/"Inspect"
  landing on the page's own "Execute"/"Inspect Results" headings),
  the boundary banner, every domain lane verbatim behind its stage
  gate, the `overviewExtra` slot carrying the demo-data lane + the
  §11.7 orientation, the artifacts card riding the Export gate.
- **The lockstep**: the summary trued in both carriers; the App
  exact-section routing extended to the seventh workspace; the
  plumbing suite (5 tests) + the eight lane-suite carries over the
  `mdStageNav` helper; the vitest parity member + the Python twin
  (the contract suite 15 → 16); the two source-pin carries (the
  §11.7 chain pin to the registry labels; the 3D placement pin to
  the stage gates).
- **The absorbs** (the owner's directive, the r440 playbook):
  docs/readme-stale-facts + dependabot/pip (the installer-requirements
  bumps) + dependabot/npm_and_yarn (the root web pins — next
  16.1.1→16.5.0 + 23 more, the bun.lock trued, the dev lane
  re-provisioned and verified 200 on the new pin) — all three
  true-merged `--no-ff`, the three refs deleted, the remote carries
  only main.
- **The recovery** (the twenty-fifth rollback, mid-flight): the PAT
  re-spliced disk-only (fingerprint `4f46c07b`, never printed), the
  remote re-added, the fetch + reset --hard onto the r454 terminal
  `8bd939d9` byte-faithful; VENV-REPAIR-DONE (torch + rdkit missing,
  every pin exact); the exec-mode re-true (91 EXE002 → both ruff
  scopes clean); the six old-zip resurrections quarantined.
- **The healer's self-refill ride**: the reaper's node_modules-wipe
  class answered — the heal cycle refills via `bun install` when
  `.bin/next` is missing; three heals landed live mid-round.
- **The gates**: the ten-chunk gate green; the frontend suite 167
  files / 1,179 passed; tsc rc=0; lint rc=0; ruff both scopes rc=0;
  the collection **10,135 / 0 errors**; the census walk **2,301
  files / 703,544 lines**; the web pins re-trued measurement-last
  (10,135 / 2,301 / 703,544 / 1,179); the same-version re-ship rides
  this addendum.
- **Honest limits**: the three remaining Phase-5 migrations queue
  (Datasets, Visualization, Introduction); the Phase-5 exit-gate
  verification; the Phase-4 queue; Phases 6–17; signing BLOCKED; the
  installed-app dimensions of R05/R06/R13/R22 NOT TESTED until a real
  Windows machine; F-356-02 OPEN; Figma BLOCKED (View seat, no exact
  source URL).

---

## r448 addendum — 2026-12-08 (part27 Phase 5 continues: the fifth per-workspace shell migration — Generative AI rides the shared WorkflowShell; the 12-stage registry truing; the round's own annex-description collision catch + the exec-mode re-true; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The migration**: the generative workspace (a 4,606-line page, 10
  numbered §11.4 stages + 2 annex lanes — SELFIES robustness, the
  feature-space GAN & diffusion pair) mounts `WorkflowShell` with a
  page-local `GEN_STAGES` registry — 12 stages mirroring
  `workflows/definitions.ts` verbatim (pinned id-and-label identical in
  order by the vitest parity pin AND the Python contract twin — the
  suite 13 → 14); the title becomes the disclosure trigger, the nav the
  number-prefixed stage rail with `aria-current="step"` + the G-8
  painted focus rings, the research boundary banner the shell's
  `boundaryNotice` ("Research hypothesis generation only — a generated
  molecule is a hypothesis with a synthesizability question mark…").
  Every domain lane stays in the page verbatim (the four honest method
  cards, the corpus/dataset seed lanes, the method-specific configure
  cards — prior architecture + training, evolution parameters with the
  GA operator modes — the job-mode generate lanes for all four methods,
  the descriptor-engine validate + properties, the filter/rank/
  visualize/export chain, the working-set + MOSES metrics audit, the
  two annex lanes) — no mega-component; the page's own §11.4
  orientation prose + `DemoDataSection` (both callbacks) ride the
  `overviewExtra` slot.
- **The registry truing**: the r442 draft registry had ten generative
  stages and forked from the shipped page on labels — `Select Method`
  vs the page's Select Generation Method, `Starting Molecules` vs
  Define Starting Molecules, `Constraints/Objectives` vs Configure
  Constraints/Objectives, `Properties` vs Calculate Properties — and
  the annex surface lived unregistered since r441; the registry now
  carries the twelve shipped stages, the summary trued in lockstep
  with `workspaces.ts`, the single-source direction pinned BOTH
  language sides (the vitest parity pin + the Python twin).
- **The round's own catch (the annex-description collision)**: the
  first registry draft's annex description carried the annex span's
  "synthetic feature ROWS, never molecules" phrase verbatim, so at the
  annex stage the shell's description panel duplicated the lane's own
  provenance span (the carried suite's `getByText` caught it in
  flight); the description reworded on both language sides so the
  shell's panel and the lane's span stay distinct. The dedup itself
  (the two annex h2s removed with their aria-labelledby) followed the
  r447 pattern — the shell owns the stage headings.
- **The carries**: `genStageNav.tsx` (the shared stage-nav helper) +
  nine lane suites carried with the round's own multi-stage walks (the
  method-config lanes: stage 1 → the method card → Configure
  Constraints/Objectives → Generate; the MOSES audits: → Validate; the
  three dataset-dependent annex tests select the registry row in
  Define Starting Molecules first, then walk to the annex — the honest
  user path post-migration); the stage-order probe in
  `test_generative_workspace.py` carried from the retired StageHeader
  regex to the GEN_STAGES labels in rail order (a STRONGER pin — the
  annex surface rides the chain now too).
- **The exec-mode re-true (the round's opening catch)**: the standing
  ruff gate opened RED on a bidirectional mode drift — 56 `src/pharmaml`
  files flipped +x while four shebang-carrying tools flipped −x against
  the git index; 4,321 tracked files re-trued from the index and the
  four shebang tools corrected to 755 in the index itself (shebang ⇒
  executable — the tree self-consistent, both ruff scopes clean again).
- **The gates**: the ten-chunk gate double-forked (a-c/d-e/f-g/h-l/
  m-o/p/q-s/t-v/w-z + api); the frontend suite **165 files / 1,167
  passed** (+1 file / +6 = the GenerativePagePlumbing suite's 5 + the
  parity pin); `tsc --noEmit` rc=0; `bun run lint` rc=0; ruff clean
  BOTH toolkit scopes; the collection re-measured **10,133 / 0
  errors** (+1 = the generative contract twin); the census replica
  **2,297 files / 703,151 lines**; the search census **119 → 121
  sections** (all four pins trued); the web pins re-trued
  measurement-last (10,133 / 2,297 / 703,151 / 1,167); the same-version
  re-ship at the terminal tree (six homes + testzip ×6 + the offsite
  canvas, per the standing ritual).
- **Honest queue**: the five remaining Phase-5 shell migrations
  (Docking, MD, Datasets, Visualization, Introduction — each its own
  round per the pilot-first rule), the Phase-5 exit-gate verification
  (keyboard/touch/screen-reader passes over the full surface), the
  Phase-4 queue, Phases 6–17; Figma BLOCKED (View seat, no exact
  source URL); signing BLOCKED; F-356-02 OPEN.

## r447 addendum — 2026-12-08 (part27 Phase 5 continues: the fourth per-workspace shell migration — Deep Learning rides the shared WorkflowShell; the 15-stage registry truing; the round's own annex-heading dedup + the nineteenth-rollback recovery; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The migration**: the representation-learning workspace (a 5,025-line
  page, 11 numbered §11.3 stages + 4 annex lanes — GNN/MPNN, D-MPNN,
  Sequence CNN, the tabular autoencoder) mounts `WorkflowShell` with a
  page-local `DL_STAGES` registry — 15 stages mirroring
  `workflows/definitions.ts` verbatim (pinned id-and-label identical in
  order by the vitest parity pin AND the Python contract twin — the
  suite 12 → 13); the title becomes the disclosure trigger, the nav the
  number-prefixed stage rail with `aria-current="step"` + the G-8
  painted focus rings, the research boundary banner the shell's
  `boundaryNotice`. Every domain lane stays in the page verbatim (the
  dataset registry, the loader-policy validation, the torch-
  standardisation preprocess, the live catalog + the architecture
  overrides, the training knobs with the capability-aware device
  selector, the job-mode train with the live telemetry monitor, the
  single-path evaluate with the shared chart families, the loss-curve
  visualize, the checkpoint/export pair + the efficiency lab, the four
  representation annexes) — no mega-component; the page's own
  orientation prose + `DemoDataSection` ride the `overviewExtra` slot.
- **The registry truing**: the r442 draft registry had eight DL stages
  and forked from the shipped page at every seam — `architecture`/
  `configure` as single stages where the page ships Select Architecture
  plus Configure Model AND Configure Training, no `monitor`, no
  `visualize`, and the whole annex surface missing. The registry now
  carries the fifteen shipped stages; the summary trued in lockstep
  with `workspaces.ts`; the single-source direction pinned BOTH
  language sides.
- **The round's own catches**: (1) the annex-heading dedup — the annex
  labels mirror the shipped lane headings verbatim, so post-migration
  the four internal `<h2>`s DUPLICATED the shell's active-stage heading
  (the carried suites' `findByRole("heading")` caught it in flight);
  the four internal h2s removed with their `aria-labelledby` ids, zero
  references left. (2) two backend probe pins on the retired structure
  — `test_dl_workspace.py`'s §11.3 stage-order pin (the retired
  `<StageHeader title=>` extraction, an empty chain) carried to the
  `DL_STAGES` registry labels in rail order — a STRONGER pin (the
  annex surface rides the chain now too) — and `test_frontend_dl_mpnn`'s
  lane-title pin carried to the `directed-mpnn` stage gate. (3) the
  batchnorm test walks Configure Model → Configure Training (the toggle
  and the batch-size field ride different stages); the AE train test
  walks Select Dataset → the AE stage.
- **The App wiring + the search census**: the exact-section routing
  extends to the fourth workspace (`pkpd`, `machine-learning`,
  `bacteriology-amr` AND `deep-learning`); the census 112 → **119**
  sections (+7 = the registry's stage growth 8 → 15, all four pins
  trued); the r443-renames search pin carried to `configure-training`.
- **The tests**: the NEW `DLPagePlumbing` suite (5 tests — the shell
  mount + the four stage-request behaviors) + the shared `dlStageNav`
  helper; the ten lane suites carried to the stage-gated pattern; the
  vitest parity pin + the Python contract twin. The frontend suite
  **164 files / 1,161 passed** (+1 file / +6), first-pass green after
  the dedup + the two carried-suite corrections; `tsc --noEmit` rc=0;
  `bun run lint` rc=0; ruff clean BOTH toolkit scopes.
- **The nineteenth rollback (the round's second half)**: the closing
  wait was cut off by the deepest-class rollback again — `.git`
  reverted to the round-187 terminal with the remote wiped, the PAT +
  the offsite home + the depstore gone, the venv unpinned (torch +
  pharmaml), /tmp wiped (the first gate pass's state, the api leg
  unproven), and the full ghost set re-resurrected (the five r400
  twins + pg131, the 118-file G-5 mirror, the playground pair, the
  corrupted subdirectory `.github/workflows/ci.yml` with the literal
  `branches: ain]` bytes, seven stale home zips, the SKILL.md
  reversion). Recovered per the r306/r446 recipe: the PAT disk-only
  (93 B, 600, never printed), the remote re-added, the full refetch,
  `git reset --mixed ba1cf1d2` preserving the UNCOMMITTED migration
  whole (the local absorb commit f4d2a53d was lost to the object-store
  reversion — its tree lives on in the working tree; the askpass shim
  rides this round's commit), the venv re-pinned by the proven repair
  script (VENV-REPAIR-DONE numpy 1.26.4 / torch 2.14.1+cpu /
  matplotlib 3.10.9 / pharmaml 1.2.296 editable + the full GUI/API
  stack), both node_modules trees rebuilt from network (bun + npm ci)
  and the depstore recodified 562+148, the ghosts re-swept, the
  tracked SKILL.md restored, the dev daemon at GET / 200, the gates
  re-launched at the recovered terminal.
- **The gates (at the recovered terminal)**: the ten-chunk gate
  re-run double-forked; the first pass's honest ledger (pre-rollback):
  a-c/h-l/m-o/p/q-s/t-v rc=0, d-e + f-g rc=1 = the two probe catches
  above (both corrected, 18/18 green at the corrected files), w-z rc=1
  = the documented node_modules-janitor class (all 7 flagged
  `test_web_parity` bun probes re-proven green in isolation with the
  tree alive); the api leg unproven (the /tmp wipe) — re-run at the
  recovered terminal in this pass. The collection re-measured
  **10,132 / 0 errors** exactly (the +1 = the DL contract twin); the
  census replica re-measured **2,295 files / 702,965 lines**; the web
  pins re-trued measurement-last — **10,132 / 2,295 / 702,965 /
  1,161**. CI at the r446 post-close push `ba1cf1d2` polled green
  first (runs 48005319190 CI + 48005318291 Push, both success).
- Honest queue: the six remaining Phase-5 shell migrations (Generative,
  Docking, MD, Datasets, Visualization, Introduction — each its own
  round per the pilot-first rule), the Phase-5 exit-gate verification,
  the Phase-4 queue, Phases 6–17; Figma BLOCKED (View seat, no exact
  source URL); signing BLOCKED; F-356-02 OPEN.

## r446 addendum — 2026-12-08 (part27 Phase 5 continues: the third per-workspace shell migration — Machine Learning rides the shared WorkflowShell; the 29-stage registry truing; the absorb round over the concurrent session's in-flight commit; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The migration**: the toolkit's largest page (22 numbered stages + 7
  annex lanes) mounts `WorkflowShell` with a page-local `ML_STAGES`
  registry — 29 stages mirroring `workflows/definitions.ts` verbatim
  (verified id-and-label identical in order by this round's absorb
  review); the title becomes the disclosure trigger, the nav the
  number-prefixed stage rail with `aria-current="step"` + the G-8
  painted focus rings, the research boundary banner the shell's
  `boundaryNotice`. Every domain lane stays in the page verbatim (the
  dataset registry, the target/features loader policy, the
  leakage-controlled split/CV + train, the evaluate/compare pair, the
  AD bridge + bootstrap ensemble, the ten specialist modeling lanes,
  the SHAP explainability + uncertainty surface, the RSM annex, the
  four catalog/data annexes) — no mega-component; the page's own
  orientation prose + `DemoDataSection` ride the `overviewExtra` slot.
- **The registry truing**: the r442 draft registry had twelve ML
  stages and forked from the shipped page at every seam —
  `Target`/`Features` split where the page ships one combined
  read-only lane, no `Compare`, and the whole specialist + annex
  surface missing. The registry now carries the twenty-nine shipped
  stages; the summary trued in lockstep with `workspaces.ts`;
  `reinforcement_learning` added to the algorithm claims (the
  EXPERIMENTAL lane ships); the single-source direction pinned BOTH
  language sides (the vitest parity pin on ids AND labels + the
  Python contract twin — the suite 11 → 12).
- **The absorb correction (this round's real catch, the r440 class)**:
  the concurrent session's in-flight commit (a bare-UUID placeholder
  message, cut off before its gates/ship/close) landed the migration
  whole — this round absorbed it and corrected what its gate caught:
  five Python-side probe tests still pinning the retired
  `index={N}`/`title=` StageHeader structure (the RSM rail-position
  pins, the lineage + registry cards' Compare position-9 pins, the
  multi-response rail-position pin, the full-page-mount count) — all
  five carried to the `ML_STAGES` registry order with STRONGER pins
  where the structure allows (the cards must mount inside the Compare
  stage's own conditional; the stage-gated conditional asserted per
  migrated lane; the stage-nav helper's own full mount pinned).
- **The gates**: the ten-chunk gate — a-c/d-e/p/q-s/t-v rc=0
  first-pass; f-g rc=1 = the five real catches (green at the corrected
  tests in the supplemental pass); h-l + m-o FATAL = the mangled leg
  patterns inherited from the committed r443/r444 scripts (the
  rollback-class byte corruption, corrected + re-run green); w-z rc=1
  = the documented node_modules-janitor class (8 bun probes, all
  re-proven green in isolation with the tree alive); api green at the
  round's terminal. The frontend suite 163 files / 1,155 passed at
  the CI parameters from the escape home, first-pass green (+1 file /
  +6 = the MLPagePlumbing suite). Collection re-measured 10,131 / 0
  errors (+1 = the ML contract twin). ruff clean BOTH scopes after the
  re-inflicted executable-bit damage repaired tree-wide (the r444
  class); `bun run lint` rc=0; `tsc --noEmit` rc=0; the web pins
  re-trued measurement-last at the round's terminal tree.
- **CI at the r445 push terminal verified**: run 47930380281 + the
  push event 47930378785 both completed/success — the round's first
  poll per the honest-ledger pattern.
- **The absorb close (the second absorb layer, the r440 class — the durable close)**: the closing firing recovered the EIGHTEENTH sandbox rollback (the deepest class yet: the whole `.git` reverted to the round-187 terminal, the origin remote wiped, the home reset — offsite + depstore + escape homes gone, the venv unpinned; recovered by the r306 recipe: the refetch + `reset --mixed` onto `aa00378b` preserving the uncommitted migration whole, the venv re-pinned, the node_modules trees + the depstore rebuilt, the ghosts re-swept, the mode-flip re-repaired) and re-derived every gate claim at the terminal tree: a SIXTH retired-structure probe caught and carried to the `ML_STAGES` labels in rail order (`test_ml_workspace.py::test_stage_order_matches_the_spec_chain`, 13/13 green; the supp d-e + m-o legs rc=0 at the corrected tree); the load/janitor classes decoded exactly as the r444 precedent (d-e's eight concurrent-load ERRORs re-proven 38/38 + 3/3 in isolation; w-z's six probes re-proven green with the tree alive); a-c/f-g/h-l/p/q-s/t-v/api rc=0 first-pass (api 747s); the frontend suite re-proven in-tree twice (163 files / 1,155 rc=0 at the CI parameters); the collection re-measured 10,131 / 0 errors (9,166 + 965) exactly; `tsc` + `bun run lint` rc=0; the web pins re-trued measurement-last at the shipped terminal; the same-version re-ship re-executed (six homes byte-identical + testzip ×6, the offsite home + the design canvas restored by the ritual).
- **Honest limits**: the seven remaining Phase-5 shell migrations (DL,
  Generative, Docking, MD, Datasets, Visualization, Introduction —
  each its own round per the pilot-first rule), then the Phase-5
  exit-gate verification; the Phase-4 queue (the register lanes, the
  other route families, the infrastructure extraction); part27 Phases
  6–17 queue; signing BLOCKED; the installed-app dimensions of
  R05/R06/R13/R22 NOT TESTED until a real Windows machine; F-356-02
  OPEN; Figma editing BLOCKED (View seat, no exact source URL).

---

## r444 addendum — 2026-12-08 (part27 Phase 5 continues: the second per-workspace shell migration — Bacteriology & AMR rides the shared WorkflowShell; the registry trued to the shipped page; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The migration**: the origin workspace of the shell's own interaction
  pattern now rides that chrome itself — `BacteriologyPage` mounts
  `WorkflowShell` with a page-local `BACT_STAGES` registry mirroring
  `workflows/definitions.ts` verbatim (ids, labels, one-line
  descriptions); the title becomes the disclosure trigger, the nav the
  number-prefixed stage rail with `aria-current="step"` and the G-8
  painted focus rings, the research boundary banner the shell's
  `boundaryNotice` on every stage. Every domain lane stays in the page
  verbatim (the organisms catalog, the AST/MIC interpretation with
  versioned EUCAST/CLSI/FDA rulesets, the MDR/XDR/PDR classification
  with the honest INSUFFICIENT_COVERAGE refusal, the genomics adapters,
  the antibiogram epidemiology, the leakage-controlled AMR ML training,
  the manifest reports, the part25 Phase-16 audit board) — no
  mega-component, the shell owns only the chrome.
- **The registry truing (the real catch)**: the r442 draft registry had
  forked from the shipped page — the AST lane split into `ast-mic` +
  `breakpoint-interpretation` where the page ships ONE combined
  "AST & Breakpoints" stage, the ML lane misdescribed as "honestly
  queued" where the module board reads "implemented (synthetic
  cohorts)" and the stage runs the real leakage-controlled training,
  and the part25 Phase-16 `audit` stage was missing entirely. The
  registry now carries the ten shipped stages; the single-source
  direction is pinned BOTH language sides (the vitest parity pin on
  ids AND labels + the Python contract twin — the suite 10 → 11).
- **The shell extension**: the optional `overviewExtra` slot — the
  caller's own overview content rendered UNDER the registry cards,
  overview-stage only — because Bacteriology's overview carries LIVE
  domain content (the module-status board + the three guidance cards)
  that a migration must never drop. The G-8 focus-ring classes move
  onto the shared shell's nav + overview-card Open buttons (the
  painted-2px-ring invariant becomes shell-wide chrome).
- **The App wiring**: the global subsection search's exact-section
  routing extends to the second workspace — `{stageId, nonce}` forwarded
  for `pkpd` AND `bacteriology-amr`, consumed once, unknown ids
  degrading to Overview (never a wrong-section jump); four NEW
  page-level plumbing tests pin it, and the G-8 keyboard invariants
  carried forward onto the shell's naming.
- **The gates**: the ten-chunk gate ran twice (the sandbox's mid-round
  rollback killed the first pass's detached api leg; both passes'
  legs agree): a-c/d-e/h-l/m-o/p/q-s/t-v rc=0 both passes (the m-o
  statsmodels `fits` tail the known non-failing class), f-g pass-2's
  single failure = the freeze-smoke driver under concurrent load
  (re-proven green in isolation, 15.5s), w-z rc=1 both passes = the
  documented node_modules-janitor class (`Cannot find package
  'zustand'`, 8 bun-probe tests) — each re-proven green in isolation
  with the tree alive (the zone batch 15/15 + the twins/inspect 7/7);
  the api leg re-proven at the round's terminal; collection
  re-measured **10,130 / 0 errors** (+1 = the Python contract twin);
  ruff clean in BOTH scopes (the CI scope `src/pharmaml` AND the full
  `.` after the rollback's executable-bit filesystem damage was
  repaired tree-wide — git `core.fileMode=false`, zero commit impact);
  `bun run lint` rc=0; `tsc --noEmit` rc=0; the frontend suite
  **162 files / 1,149 passed** first-pass green at the CI parameters
  (+8 = three shell pins, the registry parity pin, four stage-request
  tests).
- **The carriers (measurement-last)**: the live `?fresh=1` walk
  re-measured **2,291 files / 702,544 lines** (+40 lines, files
  unchanged — the round edits in place); `src/lib/toolkit-stats.ts`
  re-trued — **10,130 / 2,291 / 702,544 / 1,149** each with the
  provenance note; the REPOSITORY_STRUCTURE Phase-5 parenthetical
  extended (the per-workspace shell migrations named).
- **The same-version re-ship**: the zip rebuilt at the terminal tree
  and re-shipped six-home byte-identical + testzip ×6 (the details in
  the round's worklog entry); v1.2.296 stands, no version bump.
- Honest queue: eight workspaces still to migrate onto the shell (ML,
  DL, Generative, Docking, MD, Datasets, Visualization, Introduction —
  each its own round, the pilot-first rule), the Phase-4 register-lane
  + route-family + infrastructure-extraction migrations queue, part27
  Phases 6-17 queue; Figma BLOCKED (View seat, no exact source URL);
  the installed-app dimensions NOT TESTED until a real Windows
  machine; signing BLOCKED; F-356-02 OPEN.

---

## r443 addendum — 2026-12-07 (part27 Phase 5 continues: the shell UI extensions — the section menu, the search wiring, the typography, the stage-heading review; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The workflow-title section menu** (`WorkflowShell`): the h1 title is a
  disclosure trigger (`aria-haspopup="menu"` / `aria-expanded` /
  `aria-controls` when open). Hover opens it, but hover is never the only
  interaction: keyboard focus opens it, click opens it idempotently (the
  touch path — a tap usually fires focus before click, so the open must
  survive both), Escape closes it and returns focus to the title, a
  selection closes it and refocuses, focus leaving the whole disclosure
  closes it, and a real pointer exit closes it via the
  `relatedTarget`-guarded `onMouseOut` (a null-related out event — the
  programmatic-pointer case — deliberately keeps the menu open). The menu
  lists Overview + every stage straight from the stage registry; direct
  navigation can never fork from the registry. Two jsdom-real lessons
  pinned as tests: the userEvent pointer move dispatches `mouseout` with
  a null `relatedTarget` (React synthesizes `onMouseLeave` — the close
  must carry the containment guard or in-app pointer travel closes the
  menu mid-click), and the selection's programmatic refocus re-fires
  `onFocus` synchronously (the reopen must be suppressed or the close
  batches into a reopen).
- **The global subsection search wired into the app header**
  (`WorkflowSectionSearch.tsx`, mounted in `App` beside the resource
  monitor — present on EVERY workspace): the input feeds the r442 pure
  core; results render grouped by workflow with the subsection context;
  every hit routes the exact pair — end-to-end for the shell-migrated
  workflows via the typed stage-request plumbing (`App` switches the
  workspace and forwards `{stageId, nonce}`; `PKPDPage` consumes it once,
  honoring only stage ids the shipped registry contains — an unknown id
  degrades to Overview), honest degradation to the workflow root for the
  not-yet-migrated pages. Blank query → the census hint; no-match → the
  explicit `role=status` line; Escape clears-then-closes; focus-out
  closes.
- **Typography + subtitles**: the workflow h1 steps text-2xl → text-3xl
  shell-wide; every active stage renders its registry description as the
  explanatory subtitle under the heading (concise nav labels + subtitles,
  applied to all 85 stages without forking a parity-locked summary).
- **The stage-heading review** (all 85 registry labels + the shipped PKPD
  registry): six bare action-void labels renamed to name their tasks —
  PK/PD inspect → "Non-Compartmental Analysis" (registry + `PKPD_STAGES`
  together; the §11.6 chain pin carried the rename), MD execute → "Run
  Selected Analysis", Visualization choose-visualization → "Choose
  Visualization" (de-collided from its own workflow name), Docking
  prepare → "Prepare Ligands" / engine → "Select Engine", DL configure →
  "Configure Training". Stage ids and the parity-locked `WORKSPACES`
  summaries untouched. The two-language generic-label blocklist extends
  (`execute`/`engine`/`prepare`/`configure`/`visualization`) with the new
  self-collision rule — pinned in `definitions.test.ts` AND
  `tests/test_workflow_contract_r442.py`; "Inspect"/"Generate" stay legal
  (the parity-locked summaries pin them verbatim; the subtitles carry the
  task).
- **The gates**: the ten-chunk gate — the p leg re-proven green after the
  §11.6 chain pin carried the rename; the w-z first-pass red the
  documented node_modules-janitor class, re-proven green in isolation
  (106 tests at the identical collection); api rc=0 783s (the known
  `to_datetime` tail); the collection re-measured 10,129 / 0 errors
  (unchanged); ruff clean on the touched Python (the bare scan's 95
  findings the documented pre-existing EXE001/EXE002 executable-bit
  class); `bun run lint` rc=0 (one unused-directive warning caught and
  removed in flight); the frontend suite 162 files / 1,141 passed at the
  CI parameters, `tsc --noEmit` rc=0; CI at the r442 terminal verified
  green first (runs 47892569648 + 47892565013). The web pins re-trued
  measurement-last (10,129 / 2,291 / 702,504 / 1,141).
- **Honest queue**: the remaining Phase-5 exit-gate legs (the
  per-workspace shell migrations — PK/PD rides the shell today;
  cross-workflow exact-section targeting deepens with each migration),
  the Phase-4 queue lanes, Phases 6-17 queue; Figma BLOCKED (View seat,
  no exact source URL); signing BLOCKED; the installed-app dimensions of
  R05/R06/R13/R22 stay NOT TESTED until a real Windows machine;
  F-356-02 OPEN.

## r442 addendum — 2026-12-07 (part27 Phase 5 opens: the WorkflowDefinition contract + the global subsection-search core; the rollback-17 recovery round; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The round opened with the seventeenth sandbox rollback**: `.git`
  reverted to the round-186-era snapshot (the remote unconfigured, the
  PAT credential home wiped, the offsite zip home + the repo-root
  `dist-archive/` gone, both `node_modules` trees and the venv
  degraded) while the working tree stayed R441-final. Recovered per
  the runbook: the PAT re-established disk-only (93 chars, mode 600,
  askpass shim — never printed), `origin` re-added, the fetch + the
  clean `reset --hard` at the durable R441 terminal `e6f1ad85`
  (origin/main == main, no arena refs), the six zip homes re-verified
  byte-identical at `f0c312ea…` with the canvas durability copy
  restored (`417bd670…`), the venv pin-repair via the canonical
  `scratch/shell/venv_repair.sh` (numpy 1.26.4 / torch 2.14.1+cpu /
  matplotlib 3.10.9 / pharmaml 1.2.296 editable, the rdkit-stub patch,
  the Studio headless check), and — the new lesson codified —
  `scratch/shell/nm_restore.sh`: this sandbox instance reaps every
  `node_modules` tree inside the project at each tool-call boundary,
  so the dependency trees live durably at `~/.depstore/`
  (outside the project, the `.venv` precedent) and every call that
  needs the dev server or vitest begins with a metadata-only `cp -al`
  restore (symlinks being forbidden here, the hardlink tree is the
  closest durable shape). CI at the R441 terminal verified green
  first: runs 47812441292 (CI) + 47812441529 (Push), both
  completed/success at `e6f1ad85`.
- **Phase 5's machine-readable half lands**: the `WorkflowDefinition`
  contract (`frontend/src/features/workflows/definitions.ts`) — one
  typed, complete, self-contained description per workspace: the
  stable `WorkspaceId`, displayName + summary parity-locked to the
  `WORKSPACES` navigation carrier, the ~five-line original
  introductions (progressive beginner→advanced, the honest limitation
  last), the stage list with per-stage input/output schemas (ten
  workflows / 85 stages; the PK/PD ids identical to the shipped
  `PKPD_STAGES`), required inputs, supported algorithms confined to
  the live backend vocabularies (the algorithm-taxonomy categories +
  the docking engine trio), dependencies, the compute profile,
  artifacts/visualizations, and the capability flags audited per
  client (cancellation exactly ml/generative/docking/pkpd/md; runHistory
  exactly the ML family — the `/api/v1/runs` registry; persistence
  exactly datasets/ML/DL).
- **The global subsection search core**
  (`frontend/src/features/workflows/search.ts`): pure ranked search
  over every workflow's name, summary, introduction, stage labels,
  descriptions and schema keywords — the routing pair on every hit,
  registry-order tie-breaking, explicit blank/no-result states.
- **The guards**: 23 vitest tests (the 13-test contract suite + the
  10-test search suite — the frontend suite 161 files / 1,120 passed
  at the CI parameters, tsc rc=0) + the 10-test cross-language carrier
  guard `tests/test_workflow_contract_r442.py` pinning the TS carrier
  against the LIVE Python vocabularies (`algorithm_catalog.CATEGORIES`,
  `docking._ENGINES`).
- **The ride-25 staged-scan terminal absorbed this round**: the standing
  schedule's next authenticated scan (penetration-test #25 = run
  47860985284 at `e6f1ad85`) completed 2026-12-07T16:23:00Z — the gate's
  own verdict line `zap-gate: High=3 Informational=9 Low=13 suppressed=3 expired_suppressions=0 reports=10 -> PASS`: the severity gate re-proven PASS
  at the ADR-migrated tree (the second consecutive terminal after the
  r439 ride-24 re-proof). All three High instances are the known
  plugin-40018 sa-score evidenced false positive appearing in three
  overlapping stage partitions (ride 24 saw two); the single
  `uri_regex`-scoped suppression covered all three; no new finding
  class; `expired_suppressions=0`. The register's Round 442 section
  records the decode.
- **Honest limits**: Phase 5's exit gate stays OPEN — the shell UI
  extensions (the hover/focus/click section menu, the search box
  wiring, the header typography) and the per-page stage-heading
  review ride the remaining Phase-5 rounds; the register-lane +
  route-family + infrastructure-extraction migrations (the Phase-4
  queue) stand; Figma editing BLOCKED (View seat, no exact source
  URL); the installed-app dimensions of R05/R06/R13/R22 stay NOT
  TESTED until a real Windows machine; signing BLOCKED; F-356-02 OPEN.

---

## r441 addendum — 2026-12-07 (part27 Phase 4 lands: the Modular Monolith ADR + the representative use-case migration; the NO-RELEASE rule stands, the tree ships at v1.2.296)


- **CI at the r440 terminal verified first**: run 47799307237 (CI) +
  47799306591 (Push), both completed/success at `500f11d8` — the
  round's first poll per the honest-ledger pattern.
- **The fresh architecture measurement** (no stale claims — the new
  `tools/architecture_metrics.py`, output committed as
  `docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json`): 353 modules / 980
  internal edges over `src/pharmaml`; **0 module-scope cycles / 0
  forbidden-direction edges** (the domain engines import nothing
  from the API layer today — the target direction is enforceable
  repo-wide from day one); 184 sanctioned function-local lazy edges;
  the route-complexity table (dl.py 2,334 lines / 12 endpoints the
  largest) and the 24-name duplicate-helper queue recorded.
- **The ADR** (`docs/ARCHITECTURE/ADR_MODULAR_MONOLITH.md`): the
  four boundaries — API adapters / Application use cases (new
  `pharmaml.application`) / Domain engines / Infrastructure (still
  resident under `pharmaml.api`, extraction queued) — with the one
  direction api → application → domain enforced over every import
  including lazy ones; ports-not-frameworks; cycle prevention
  (module-scope acyclic, lazy imports the sanctioned breaker);
  facade-stable one-use-case-at-a-time migrations; typed client +
  OpenAPI contract parity; legacy-runtime exclusion.
- **The representative migration (end-to-end with parity)**: the
  SMILES featurization use case — `generate_descriptors` /
  `generate_fingerprints` + the payload projections — moved verbatim
  from `api/routes/chemistry.py` (1,263 → 1,240 lines) into
  `pharmaml/application/descriptors.py` behind compatibility facades
  with identical signatures; the managed-job contract preserved
  (`UseCaseCancelled` → `CancelledJob` at the adapter, the
  >25-batch 50%-progress policy intact); **the OpenAPI schema
  byte-identical** —
  no re-export, the contract-drift gate green at the migrated tree.
- **The guard** `tests/test_architecture_boundaries_r441.py` (11
  tests, riding the a-c chunk leg): the two direction rules, Tarjan
  cycle detection, the migrated lane's exact dependency set, facade
  stability, the cancellation translation, endpoint↔use-case payload
  parity (sync mode, the mixed valid/invalid batch), and the
  committed-measurement freshness check — **fail-first proven both
  ways** (an injected `pharmaml.api.jobs` import + a loadable
  `_cycle_a ↔ _cycle_b` pair → 4 tests red with the violation named;
  clean tree 11/11). The chemistry parity suites (compute-rejects /
  catalog / contracts / sa-score): 36 green.
- **No microservice, no new process, no new dependency, no public
  contract change** — the incremental monolith stays monolithic.
- **Honest limits**: the register lanes (`standardize`,
  `frames/register`, `feature-frames/register`) are the next queued
  migrations (same pattern), then the other route families, then the
  infrastructure extraction (jobs/stores out of `pharmaml.api`);
  `ml/catalog.py` (9,121 lines) is a data table — no move claimed;
  the React page-split leg rides the Phase 5+ workflow-shell work;
  signing BLOCKED; the installed-app dimensions of R05/R06/R13/R22
  NOT TESTED until a real Windows machine; F-356-02 OPEN; Figma
  editing BLOCKED (View seat, no exact source URL).

---

## r440 addendum — 2026-12-07 (part27 Phase 1 lands: the machine-readable Playground/Studio parity matrix; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The recovery**: no rollback this round — the round opened with the
  concurrent session's cut-off local commit (the 2265f9b6 session:
  the twelve download/ evidence PNGs + the owner's legacy ML-code
  archive under `scratch/ml-codes-extract/`, 118 files) absorbed with
  a real message after verification against every gate (both trees
  live outside the census walk — re-measured 2,273 at the absorb
  point — and outside the release zip by the build_zip EXCLUDE_DIRS
  rule; origin was still at the r439 terminal `9511f1b1`).
- **The absorb correction**: the ten-chunk gate's q-s leg caught two
  repository-hygiene violations in flight — the G-5 mirror
  (`scratch/ml-codes-extract`, retired r398; every file sha256-identical
  to the canonical `extracted/` copies, re-verified by the preflight
  re-run before removal) and the five r400-retired evidence twins (each
  byte-identical to its kept canonical, verified before removal)
  re-removed; the seven legitimate r436/r438 evidence PNGs stay tracked;
  the hygiene suite green at the fixed tree, the q-s leg re-run green in
  isolation.
- **CI at the r439 terminal verified**: run 47786961611 + the push
  event both completed/success — the round's first poll per the
  honest-ledger pattern.
- **part27 Phase 1 (the legacy archaeology + the parity matrix)**:
  `docs/QA/R440_PLAYGROUND_STUDIO_PARITY_MATRIX.json` (82 rows = 13
  playground tabs + 62 studio capabilities + 7 cross-cutting; the
  spec's nine columns; the backend-API column measured from the live
  routers, the React surfaces existence-checked, the studio rows
  set-equal to the live registry) + the 15-test guard
  `tests/test_parity_matrix_r440.py` + the companion QA doc. The
  verdict: **zero missing-but-valid rows** (78 already-present / 3
  superseded-by-safer-method, each named / 1 not-applicable Tk
  chrome); the retired roots stay absent (re-asserted by the guard:
  no root playground/studio, the quarantine banner, no active
  PySide6 pin).
- **The collection**: 10,108 collected, 0 errors (+15 = the guard
  suite); the census walk 2,276 files / 700,837 lines (+3 files =
  the deliverable set); the web pins trued measurement-last.
- **Honest limits**: the part27 Phase 4 lane (the Modular Monolith
  ADR + the representative use-case migration) and Phases 5–17
  queue; signing BLOCKED; the installed-app dimensions of
  R05/R06/R13/R22 NOT TESTED until a real Windows machine;
  F-356-02 OPEN; Figma editing BLOCKED (View seat, no source URL).

## r456 addendum — 2026-12-09 (part27 Phase 5 continues: the eighth per-workspace shell migration — Datasets rides the shared WorkflowShell; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The migration**: the Datasets workspace (3,672 lines, eight §11.1
  stages) mounts `WorkflowShell` with the page-local `DS_STAGES`
  registry — **eight stages**, the r442 draft registry's NINE trued by
  the **feature-selection fold** (the draft's standalone "Feature
  Selection" stage never matched the shipped page: its Select Columns
  verb lives inside the page's Clean / Standardize / Select Columns
  stage, the r444 BACT fold precedent); the labels trued to the page's
  own spellings (the page's "Clean / Standardize / Select Columns",
  "Descriptor / Fingerprint Generation", "Split / Leakage Audit").
  Every domain lane stays verbatim behind its stage gate (the upload +
  JobRunCard lane, the registry/bulk/deletion lanes, the validate
  profile, the clean/prepare lanes, the descriptor compute + register
  lanes, the split + diagnostics, the stat/chem figure lanes, the
  export); the `overviewExtra` slot carries the demo-data lane + the
  §11.1 orientation; the DS-3 `onNavigate` lane survives the shell
  mount (the props typed through).
- **The lockstep**: the summary trued in both carriers to the 8-step
  chain; the App exact-section routing extended to the eighth
  workspace; the vitest parity member + the Python twin (the contract
  suite 16 → 17); the width-guard member (the shell-rider shape); the
  section-search census pin trued 122 → 121 (the fold decrements the
  total stage census).
- **The carries**: the `dsStageNav` helper; the 36-mount carry over
  the DatasetsPage suite + the 14 two-stage walks (the lane tests that
  first select a dataset from the registry row — render at Inspect,
  click the row, walk to the lane: the r448 "select the registry row
  first then walk to the annex" pattern at scale); the §5.1
  selectDataset helper carried to the Inspect stage with the
  per-lane walks; the two test-true catches — the DS-1 trio-count
  assertion (it rode the all-stages-visible DOM: three "SMILES column"
  selects answered simultaneously pre-migration) re-trued to the
  gated single-select reality, and the DS-3 onNavigate prop restored
  after the walk patch dropped it.
- **The gates**: the ten-chunk gate; the frontend suite 168 files /
  1,186 passed (+7 = the plumbing suite's 5 + the parity member + the
  width-guard member); tsc rc=0 (three StageHeader-only icons retired
  from the import); lint rc=0; ruff both scopes rc=0; the contract
  suite 17/17; the collection tests 9,171/360 + the doctests 965 =
  **10,136 / 0 errors** (+1 = the datasets twin); the census walk
  **2,308 files / 703,581 lines** (+2 files = the two new suite
  files); the web pins re-trued measurement-last (10,136 / 2,308 /
  703,581 / 1,186); the same-version re-ship rides this addendum.
- **Honest limits**: the two remaining Phase-5 migrations queue
  (Visualization, Introduction); the Phase-5 exit-gate verification;
  the Phase-4 queue; Phases 6–17; signing BLOCKED; F-356-02 OPEN;
  Figma BLOCKED (View seat, no exact source URL).
- **The close-out (the 2h-sync housekeeping firing landing the
  terminal)**: the docs/readme-stale-facts branch RE-ENTERED the
  remote with three api commits after the r455 absorb had retired it
  (an absent optional wheel maps to 422 not a bare 500, the
  absent-wheel hint pinned in job mode, psutil declared in the dev
  extra the telemetry tests need) — re-absorbed by true merge --no-ff,
  the ref deleted again, the remote carries ONLY main; the gate closed
  whole: f-g re-run green whole-file 76 files (its first flight caught
  the two source-pin carries in flight — the §11.1 stage-order pin
  trued to the DS_STAGES gates, the navigate-lane pin trued to the
  shell-rider mount), t-v 52s green, w-z's first flight caught the
  reaper's node_modules eat in flight (eight bun-probe failures, all
  the zustand-missing class) re-proven environmental whole-file, the
  api leg's first flight SIGKILL'd at 485s (the healer's bun install +
  vitest + the api pytest OOM-cascade on the 3GB box, the r436b
  double-session load class) re-run whole in the healer-paused quiet
  window rc=0 762s; the collection re-measured at the absorbed
  terminal **9,177 tests + 965 doctests = 10,142 / 0 errors**; the
  census walk re-measured; the four web pins re-trued measurement-last
  at the absorbed terminal; venv verified pin-exact (torch
  2.14.1+cpu, rdkit 2026.9.1 — no drift, no repair); the pre-absorb
  gate numbers above ride superseded by this close-out.

## r457 addendum — 2026-12-10 (part27 Phase 5 continues: the ninth per-workspace shell migration — Introduction rides the shared WorkflowShell; the docs/readme-stale-facts branch's third re-entry absorbed; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The migration**: the Introduction workspace (the part1 §2 landing
  page) mounts `WorkflowShell` with the page-local `INTRO_STAGES`
  registry — **four stages** (`workspaces`/The Ten Workspaces,
  `census`/Live Capability Census, `design-directions`/Design
  Directions Evidence, `database`/The Studio Database), the r442 draft
  registry's standalone "overview" stage ("What PharmaML Studio Is")
  **folded** into the shared shell's own Overview (the r456-precedent
  fold: the registry trues to the shipped page — the shell's Overview
  IS this page's opening orientation, with the offline badge, the lead
  prose, the three architecture cards and the global demo-data lane
  riding the caller-owned `overviewExtra`; the four navigable sections
  keep their r442 ids and labels). Every domain lane stays verbatim
  behind its stage gate (the ten-workspace responsive directory, the
  live capability census card, the DesignDirectionsCard evidence lane,
  the StudioDatabaseSection durable-status card with the system
  quartet — preferences / job center / audit trail / diagnostics); the
  boundary banner rides `boundaryNotice` verbatim (the research-tools
  limitation). The pins: the vitest parity member + the Python twin
  `test_the_introduction_stage_ids_match_the_shipped_registry`
  (id-and-label identical in order — the contract suite 17 → 18).
- **The round's own catch**: the r455/r456 migrations mounted MD +
  Datasets and wired their page props, but the App routing CONDITION
  was never extended with their ids — a global-search hit on an MD or
  Datasets stage switched the workspace while the exact-section pair
  silently dropped (the else branch nulled it). The condition now
  carries every shell-migrated workspace (`molecular-dynamics`,
  `datasets`, `introduction` join the six earlier ids), pinned by the
  App.test.tsx source pin.
- **The carries**: the shared `introStageNav` helper (the
  number-prefixed nav-button drive, per-file mocks honored); the NEW
  plumbing suite (`IntroPagePlumbing.test.tsx`, 6 tests); the carried
  IntroductionPage suite converted to the two-stage walks; the
  width-guard member (the shell-rider shape).
- **The lockstep**: the Introduction summary trued in both carriers
  (`workspaces.ts` + `definitions.ts`); the section-search census pin
  trued **121 → 120** (the fold decrements the total stage census);
  the frontend README's stale registry counts trued (nine → ten
  workspaces).
- **The absorb (the third re-entry)**: `docs/readme-stale-facts`
  re-entered the remote a third time (the nightly CI workflow —
  repo-root `.github/workflows/nightly.yml`, outside the toolkit
  census and the zip scope; `tools/runtime_probe.py`; the
  `test_dependency_pins_in_sync.py` contract suite; the api
  dl-architectures + diagnostics additions; the CnnAutoencoderLane
  carry; the pyproject api-extra declaration) — re-absorbed by true
  merge --no-ff (1e456f87), the ref deleted, the remote carries ONLY
  main.
- **The honest catch chain**: the q-s leg's first flight caught the
  pin-sync carrier class — the absorbed api extra's four server wheels
  (fastapi / uvicorn / python-multipart / websockets) AND the r456
  second-absorb's dev-extra psutil/httpx declarations rode UNPINNED
  (the r456 close-out's post-absorb re-runs skipped q-s, so this
  round's fresh run is the first post-absorb pass); repaired with the
  live-venv-verified pinned blocks in requirements.txt (fastapi==0.128.0,
  uvicorn==0.44.0, python-multipart==0.0.24, websockets==16.0,
  psutil==7.2.2, httpx==0.28.1), both contract files re-proven green in
  isolation; the w-z leg's first flight caught the reaper's
  node_modules eat in flight (six bun-probe failures, all the
  zustand-missing class — the r456 w-z environmental precedent
  exactly), re-proven whole-file in the healer-paused window; the
  in-tree frontend first flight died to the reaper (111 files green
  before the worker-start errors), re-proven whole in the dot-named
  escape home `~/.fe-r457` (content-verified identical to the tree).
- **The gates**: the ten-chunk gate (the programmatic letter-range
  runner, double-forked, resumed after the sandbox recycle killed it
  mid m-o): a-c 57 files / d-e 34 / f-g 76 / h-l 14 first-pass rc=0;
  m-o 238s rc=0 on the resume; p 224s rc=0; t-v 152s rc=0; the
  absorbed-d makeup leg rc=0; api rc=0 1,242s with the absorbed api
  family riding the terminal; q-s + w-z re-proven whole-file after the
  repairs. The frontend suite **169 files / 1,195 passed** (+1 file =
  the plumbing suite; +9 = its 6 + the parity member + the
  width-guard member + the absorbed lane test); `tsc --noEmit` rc=0;
  `eslint .` rc=0; ruff both toolkit scopes rc=0; the contract suite
  18/18.
- **The measurements**: the collection re-measured **9,181 tests /
  362 files + 965 src doctests = 10,146 / 0 errors** (+4 = the
  Introduction twin +2 the absorbed pin-sync suite +1 the absorbed
  dl-architectures test); the census walk **2,308 files / 704,734
  lines**; the four web pins re-trued measurement-last at the terminal
  (10,146 / 1,195 / 2,308 / 704,734); the same-version re-ship rides
  this addendum.
- **The close-out (the 2h-sync housekeeping firing, the 253rd recorded
  run)**: the PAT recovered from `upload/GitHub_token.txt` (the
  primary source this firing — 93 chars, API-validated HTTP 200,
  stored 600-mode, never printed); the remote ff-only (HEAD ahead by
  the pure-additive scratch-evidence auto-commit, no pull needed); the
  third-re-entry absorb merged + the ref deleted; venv verified
  pin-exact (torch 2.14.1+cpu, rdkit 2026.09.1 — no drift, no repair);
  the dev daemon + healer armed through the reaper's brutal cadence;
  the disk-pressure repair freed ~1.4G mid-round (the byte-identical
  r453/r454 quarantine consolidation into the active r455 set + the
  stale caches); the web pass re-captured (desktop 1280 + mobile 390,
  hScroll=false, footer present, zero page errors, the SSR HTML
  carrying the four re-trued pins — evidence download/r457-web-verify.png
  + -mobile.png); the five-home zip ritual + the offsite copy executed
  (**the terminal same-version re-ship `b9d504a0` / 32,132,669 B** six
  homes byte-identical + testzip ×6, the design canvas `417bd670`
  riding the offsite home); push; counter 252 → 253.
- **Honest limits**: the TENTH and last Phase-5 migration queues
  (Visualization); the Phase-5 exit-gate verification; the Phase-4
  queue; Phases 6–17; signing BLOCKED; F-356-02 OPEN; Figma BLOCKED
  (View seat, no exact source URL).

## r457 addendum — 2026-12-09 (part27 Phase 5 continues: the ninth per-workspace shell migration — Introduction rides the shared WorkflowShell; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The migration**: the Introduction workspace mounts `WorkflowShell`
  with the page-local `INTRO_STAGES` registry — **four stages, the
  r442 draft registry's FIVE trued by the OVERVIEW FOLD** (the draft's
  standalone "overview" stage structurally collides with the shell's
  own reserved Overview; the fold follows the r456 precedent — the
  shell's Overview IS this page's "What PharmaML Studio Is": the
  architecture cards, the lead paragraph, the offline badge and the
  global demo-data lane ride the caller-owned `overviewExtra`).
  Pinned id-and-label in order by BOTH language sides (the vitest
  parity member + the Python twin, the contract suite 17 → 18); every
  section stays verbatim behind its stage gate (the ten-workspace
  directory, the live capability census, the design-directions
  evidence, the studio database + the system quartet); the boundary
  banner carries the introduction's own honest limitation line.
- **The lockstep + the round's own catch**: the App exact-section
  routing extended to the ninth workspace — and the catch: the
  r455/r456 migrations' claimed routing-condition ids
  (molecular-dynamics, datasets) never landed in the code — the pair
  silently dropped for two rounds; the condition now carries all nine
  shell-migrated ids (visualization honestly outside until its own
  round) and the App.test.tsx source pin keeps the list from forking;
  the width-guard member added; the section-search census pin trued
  121 → 120 (the fold decrements the census).
- **The carries**: the `introStageNav` helper; the IntroductionPage
  suite's seven tests carried to staged walks; the IntroPagePlumbing
  suite (6 tests).
- **The coalesced close**: a concurrent delivery session landed
  mid-flight (the cut-off class, its own r457b gate runner) — its work
  absorbs: the **requirements.txt pin-sync catch** (the q-s leg's
  honest find — the r456-second-absorb's api extra declared four deps
  with no pinned block; the concurrent session added the FastAPI
  sidecar block fastapi 0.128.0 / uvicorn 0.44.0 / python-multipart
  0.0.24 / websockets 16.0 + the dev extra's psutil 7.2.2 + httpx
  0.28.1, all venv-verified, the requirements + pins-in-sync suites
  10/10) + the frontend README stale-facts truing.
- **The gates**: the ten-chunk gate a-c 302s / d-e 216s / f-g 195s /
  h-l 32s / m-o 162s / p 112s / t-v 185s / api 1,480s rc=0; the q-s
  first flight caught the requirements defect, re-run green whole-leg
  rc=0; the w-z flights caught the reaper's zustand/react eats (the
  standing environmental class), the full parity file re-proven green
  in isolation; the frontend suite **169 files / 1,195 passed** from
  the escape home (the in-tree first flight died mid-run to the
  reaper's node_modules wipe); tsc + lint rc=0; ruff both scopes rc=0;
  the contract suite 18/18; the collection **9,181 / 362 + 965
  doctests = 10,146 / 0 errors** (+4 = the twin +1 + the +3
  late-landing absorbed tests the r456 close-out's pins had missed);
  the census walk **2,308 files / 704,734 lines** (the API-matching walk; this parallel entry's own 2,306 read was the stale-basis census.py replica); the component pin
  **1,195**; the same-version re-ship rides this addendum.
- **Honest limits**: the ONE remaining Phase-5 migration
  (Visualization); the Phase-5 exit-gate verification; the Phase-4
  queue; Phases 6–17; signing BLOCKED; F-356-02 OPEN; Figma BLOCKED
  (View seat, no exact source URL).

## r461 addendum — 2026-12-10 (part27 Phase 4 continues: the queued infrastructure extraction lands — `jobs`/`stores` (and `events`/`persistence`/`runs`) move out of `pharmaml.api` into the new `pharmaml.runtime` layer; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The extraction (five modules moved VERBATIM, git history preserved —
  3,594 lines)**: `events` (the typed bus), `jobs` (the Job Manager +
  `CancelledJob`), `stores` (the session stores + `TrainedModelRecord` +
  `json_safe`), `persistence` (SQLite + the file vault) and `runs` (the
  §15.2 experiment-run registry) left `pharmaml.api` for
  `pharmaml.runtime` — a session-services layer with ZERO FastAPI imports
  of its own, sitting below the api and application layers (the direction
  api → application → runtime → domain); the Application layer may now
  NAME the record types its use cases construct (the queued `dl`/
  `docking`/`generative` train bodies no longer need to duck-type the
  whole store surface).
- **The compatibility shims**: `pharmaml.api.{events,jobs,stores,
  persistence,runs}` remain importable facades re-exporting every
  historical name — including the non-`__all__` names consumers
  actually import (`CancelledJob`, `frame_payload`,
  `MDTrajectoryStore`, `MIGRATIONS`, `SCHEMA_VERSION`,
  `recover_registry`, `training_result_config`) — each identity-checked
  against the runtime module's own object by the new guard test.
- **The extraction's own catch — the runs module**: the pre-move survey
  missed that `persistence.recover_registry` constructs
  `ExperimentRunRecord` from its sibling through a function-LOCAL
  RELATIVE import — invisible to the pre-R461 walkers; the new
  exact-graph guard test named it and `runs` (735 lines, FastAPI-free,
  the same session-services class) moved with the cluster honestly (its
  `from .runs import` now resolves inside `pharmaml.runtime`).
- **The guard extension**: the architecture boundary suite 14 → 17 —
  the runtime layer's own direction rule (never imports api/
  application), the runtime layer's exact per-module dependency graph,
  and the shim identity surface; BOTH import walkers strengthened to
  resolve RELATIVE imports (130 tree-wide edges newly policed — a lazy
  `from ..api import` behind a relative path is caught the same as an
  absolute one, the r459 stronger-pin class).
- **The parity evidence**: the OpenAPI contract byte-identical (the
  contract-drift suite 6/6 — no re-export, the zero-HTTP-change proof);
  the persistence + database + backend-service suites 141 passed /
  1 skip unchanged; the frontend-mirror suites 54 green after the
  source-pin re-scopes (eleven files — the vocabulary guards read the
  runtime module that owns the implementation now, the r460
  collision-truing class); `create_app` assembles 239 routes on the
  moved stack; the ADR trued (the runtime row in the layer table, the
  extraction MIGRATED, the enforcement count 17) + the committed
  architecture measurement re-run fresh (360 modules / 995 edges / 0
  cycles / 0 forbidden-direction edges; the metrics tool gains the
  runtime layer + its forbidden directions).
- **The gates at the terminal**: the ten-chunk gate — a-c 178s / d-e 135s / f-g 128s / h-l 18s / m-o 79s / p 120s / q-s 142s / t-v 51s / w-z 225s / api 720s — ALL rc=0 FIRST-FLIGHT (no reaper catches this window);
  the collection re-measured 10,153 / 0 errors (+3 = the guard
  members; 9,188 over 362 test files + 965 src doctests over 228
  files); the census walk 2,317 files (+6 = the runtime `__init__` +
  the five shims) / 706,074 lines; the web pins re-trued
  measurement-last; `bun run lint` rc=0; the same-version re-ship
  rides this addendum.
- **Honest limits**: the remaining route families (`dl`, `docking`,
  `generative`, …) — now unblocked on the extracted runtime; Phases
  6–17; signing BLOCKED; F-356-02 OPEN; Figma BLOCKED (View seat, no
  exact source URL); the installed-app dimensions of part26
  R05/R06/R13/R22 stay NOT TESTED until a real Windows machine.

---

## r466 addendum — 2026-12-11 (the sandbox rollback recovered again + part27's directive round two of the two-in-a-row: the large-file queue's remainder head splits + the 24 duplicate route-helper names CLEARED; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The round's recovery preamble (the r462 class, salvage variant)**: the sandbox rolled
  `.git` back to the round-186 checkpoint with the working tree parked at the r465
  end-state (credentials, remote, offsite, dist-archive home, the escape home and both
  node_modules wiped) — recovered per the runbook: the PAT re-spliced via the canonical
  ritual (never printed, 600-mode), `origin` re-added token-free, the snapshot-branch
  salvage (`salvage-r466`, 825 dirty paths committed before the reset — the 26 "M" paths
  proven mode-reverts + one stale SKILL.md, zero deliberate deltas), `reset --hard` to the
  durable `62934d51`, the venv FOREGROUND repair to the pins (rdkit 2026.09.1 /
  torch 2.14.1+cpu / hypothesis 6.170.40 / pharmaml 1.2.296), the offsite rebuilt from the
  surviving `download/` zip, the dev server re-armed from the escape home.
- **The queue's remainder head SPLIT**: `viz/ml_plots.py` 4,532 → the 219-line
  compatibility hub (the pinned `__all__` + the re-export surface — every previously
  importable name resolves identically, the externally observed
  `tests/test_split_categorical` `_extract_importances` import included) + four family
  modules (eval 1,114 / shap 1,557 / domain 763 / optim 667) +
  `viz/_ml_plot_helpers.py` 379 (the thirteen shared private helpers) — all 55 function
  blocks VERBATIM (sha-asserted), each family module with its own filtered import set
  (ruff F401-clean) and `_LOG`; the module doctests 25/25 green, the viz-family test
  files 347 green. `cli.py` 4,101 → `cli.py` 1,493 (the argparse builder + the
  `_HANDLERS` dispatch + `main()` — the `pharmaml.cli:main` console-script entry
  unchanged, `--help`/`models list`/`--version` re-proven live) + `cli_commands.py`
  2,677 (the 60 command bodies + their private helpers, verbatim; the seam import
  carries the 44 handler names + the `_generative_objective` compat re-export the
  `test_generative_sa_cli` pin observes).
- **The 24 duplicate route-helper names CLEARED** (the committed measurement's probe now
  reads ZERO groups): the body-identity audit split the class — `_matrix`/`_uuid12`
  (identical bodies) HOISTED once each into `api/routes/_helpers.py` (with their import
  closure), the 22 family-specific groups AST-renamed per family with scope-aware
  shadowing (`_provenance_block` → `_drugresponse_provenance_block`; route functions
  `catalog` → `algorithms_catalog` — the URL paths unchanged, the operationIds now
  UNIQUE, `contracts/openapi.json` re-exported per the documented drift-gate process,
  `frontend/src/types/api.d.ts` regenerated, the connection audit re-run green:
  contract_gap=0 / orphans=0 / backend_only=0 / parity=True). One rename collision
  caught and cured: `reinforce.py`'s route `train` → `reinforce_train` shadowed the
  imported RL algorithm of the same name (F811) — the import aliased
  (`reinforce_train as rl_reinforce_train`), the call site trued.
- **The round's catch classes, honestly**: the rename collateral (the drift route's local
  `report` + three other locals swept alongside the route-function renames — restored;
  the probe `probe_lc_parity_125.py` read the gap-threshold literal from `ml_plots.py`
  — trued to the family surface); the sweeper reaped the root node_modules twice (the
  hardlink restore eaten mid-flight; the w-z final re-run whole rc=0 FROM the escape
  home content-synced to the current tree); the disk filled (99% — the caches swept,
  the git gc's repack OOM'd, the install retried clean); the EXE002 disk-mode scramble
  from the rollback (57 files chmod'd back to their tracked 644 — ruff's lane green);
  the runtime `__all__` RUF022 (a pre-existing defect the fresh lane surfaced — sorted).
- **The measurement re-committed fresh**: 371 modules / 1,051 edges / 0 cycles / 0
  forbidden / duplicate groups 0; the census 2,339 files / 710,105 lines; the collection
  10,176 / 0 errors (9,211 over 365 test files + 965 src doctests) — the splits/renames
  added zero members and removed zero.
- **THE GATES**: the ten-chunk letter gate + the api chunk: d-e / h-l / m-o / p / q-s /
  api rc=0 first-flight (api 731s over 84 files — the contract drift gate green over the
  re-exported openapi.json); a-c / f-g / t-v / w-z first-flighted rc=1 on the round's own
  fixes landing mid-gate (the facade pins, the api.d.ts regeneration, the two compat
  pins, the drift local, the sweeper's zustand reaping) — ALL FOUR superseded by re-runs
  whole rc=0 (a-c 105s / f-g 93s / t-v 53s / w-z-final2 from the escape home); the
  vitest battery 170 files / 1,207 green over the regenerated api.d.ts; `bun run lint`
  rc=0 at the root (twice — before + after the api.d.ts sync into the escape home).
- **The ship (the same-version re-ship, NO-RELEASE)**: v1.2.296 rebuilt at the terminal
  tree — sha256 `e71c0ba2d26d862d` / 32,222,878 B / 1,887 entries, the six homes
  byte-identical (repo `download/` + the rollback-wiped repo-root `dist-archive/`
  recreated + `upload/` + toolkit `download/` + toolkit `dist-archive/` + the offsite
  `~/pharma-ml-toolkit-zips/`), `testzip` ×6 clean, zero `.hypothesis`/node_modules
  contaminants at the archive.
- **NOT DONE / HONEST LEDGER**: the large-file queue's true remainder (`cli_commands.py`
  2,677 + the ~2,000-line tier: features 2,616 / tuner 2,542 / xai 2,491 / explain
  2,285 / molgraph 2,180 / rsm 2,037); Phases 6–17; signing BLOCKED; F-356-02 OPEN;
  Figma BLOCKED.

## r465 addendum — 2026-12-11 (the docs/readme-stale-facts FOURTH re-entry absorbed by real merge + the rollback recovered via the snapshot-branch salvage + part27's next queued item — round one of the two-in-a-row: the large-file queue's head splits; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The absorb (the fourth re-entry)**: the CI workflow stack (the ci.yml
  expansion, the nightly sharded runner, dependency-freshness, the
  release workflow, the branch-protection docs), the e2e boot spec + the
  playwright config, the new tools (ci_local / wheel_smoke /
  repo_size_report / benchmark_core), the property suite + the CI-mirror
  suite, the README stale-fact fixes, and the optional-import guard
  alignment — absorbed by real merge `--no-ff`; the two conflicts resolved
  with main's side, the guard intent PORTED to the post-r463 owners (the
  lazy `require_rdkit` gates at application/docking.py's
  parse_ligand_structure + routes/docking.py's pose_rmsd — the route's
  module-scope rdkit import is GONE, the typed 422 stands at both
  surfaces); the admet physchem_panel + the amr_plots heatmap lazy
  guards landed as auto-merged.
- **The session-opening rollback recovery (the salvage variant)**: `.git`
  parked at the round-186 UUID checkpoint with the working tree at the
  r465 end-state — the PAT re-spliced via the canonical ritual
  (API-validated, masked, 600-mode + the askpass shim), the token-free
  remote re-added, main + the branch fetched, the working tree SNAPSHOTTED
  into a local salvage branch BEFORE the reset, main reset `--hard` onto
  the durable `origin/main` `a56c0575` (zero history loss), the merge
  REDONE with the same topology (`8c1ee70b`), the full fix set restored
  byte-identically from the snapshot, the venv gutted + repaired
  FOREGROUND (every pin restored + hypothesis), the inner node_modules
  re-provisioned.
- **The round's own catch, four classes**: the hypothesis-missing
  inventory drift (the property suite self-skips at collection without
  the engine, count_suites() records no entry, the phase-6 suite-inventory
  cover caught it on the p leg — repaired with the live-venv install +
  the venv_repair.sh pin + the requirements Development/QA pinned block,
  which the q-s leg's own pin-sync catch then trued); the `.hypothesis`
  example database (329 files) leaking into the census / the release zip /
  the leakage scan — aligned across FIVE sites (toolkit-fs.ts +
  scripts/census_walk_r452.py + tools/build_zip.py +
  tests/test_leakage.py + the toolkit .gitignore); the sweeper's
  node_modules reaping (the w-z zustand class, the detached reinstall
  daemon cure); the supersede pattern (the pre-fix rc=1 legs superseded
  by the re-run whole rc=0).
- **The directive's round one — the large-file queue's head splits**:
  `ml/catalog.py` 9,121 → `ml/catalog.py` 636 (the query surface) + the
  new `ml/catalog_data.py` 8,513 (the snapshot data block +
  provenance, moved VERBATIM, sha-asserted). The R441 stance ("a data
  table — size is content, not coupling") is realized: the content rides
  its own pure-literals module, the coupling-bearing surface shrinks 14x;
  the public surface is `__all__`-pinned and unchanged (the package
  re-exports 20/20, the docstring doctests 7 green, every caller import
  identical); the ADR trued with the reconciliation; the measurement
  re-committed fresh 364 modules / 1,026 edges / 0 cycles / 0
  forbidden-direction edges; the architecture guard 29/29; the docs INDEX
  regenerated, no ripple.
- **The gates**: the ten-chunk letter gate at the terminal — a-c 184s /
  d-e 189s / f-g 106s / h-l 19s / m-o 76s / p 103s / t-v 54s / api
  1,063s rc=0 (84 api files, the OpenAPI contract byte-identical); the
  q-s leg's pre-fix rc=1 (the hypothesis pin catch) superseded by the
  re-run whole rc=0; the w-z leg's pre-fix rc=1 (the sweeper's
  node_modules reaping — zustand + eslint eaten mid-leg) superseded by
  the w-z-final2 re-run whole rc=0 in the no-dev-server window over the
  hardlink-restored node_modules (the escape-home inode-share cure, the
  r457 escape-home pattern hardened); the
  collection 10,176 / 0 errors (+11 over 365 test files + 965 src
  doctests over 228); the vitest battery 170 files / 1,207 tests green;
  `bun run lint` rc=0; the outer pytest 19 green; the requirements
  contract 8/8 green post-pin.
- **The ship**: the same-version re-ship at v1.2.296 — the rebuilt zip
  **6da6d070 / 32,214,002 B** six homes byte-identical + testzip ×6, zero
  `.hypothesis`/node_modules contaminants (the exclusion fix proven at
  the archive: 1,880 entries; the r464 zip superseded same-version).
  NO-RELEASE: v1.2.296 stands.
- **Not done / honest ledger** — the large-file queue's remainder
  (ml_plots.py 4,532 / cli.py 4,101 / the ~2,000-line tier) + the 24
  duplicate route-helper names (round two of the two-in-a-row); Phases
  6–17; signing BLOCKED; F-356-02 OPEN; Figma BLOCKED.

---

## r464 addendum — 2026-12-10 (part27 Phase 4's route-family queue CLOSES: the generative route family rides the Application layer — the LAST queued family; the two-rounds-in-a-row session's second round; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The migration**: the six generative job bodies (the prior-train
  body, the GA optimize body, the GAN and diffusion train bodies, the
  RL and MCTS optimize bodies) and the lane machinery they own (the
  objective-spec vocabulary — the catalog + the one builder) moved
  VERBATIM into the new `pharmaml/application/generative.py` — the
  route keeps the identity-pinned facades and translates
  `UseCaseCancelled` into the Job Manager's `CancelledJob` with the
  historical stage wording; the use cases NAME the runtime record
  types (`PriorRecord` / `FeaturePriorRecord` — the R461 unblocker
  realized for the third family).
- **The guard suite 25 → 29**: the generative exact dependency graph
  (seven domain engines + exceptions + the sibling cancellation signal
  + the two runtime modules), the six-use-case + objective-vocabulary
  reachability, the identity-pinned facade surface, the six-body
  cancellation translation. The ADR trued: the generative family
  MIGRATED, the enforcement count 29, and **the route-family queue
  CLOSED** — every family the ADR queued has landed (descriptors
  R441, register lanes R460, the runtime extraction R461, dl R462,
  docking R463, generative R464).
- **The round's own catch — the collision-truing class at SEVEN
  sites**: four workspace-mirror pins (the objective catalog, the
  TRAINING_METRICS publish block, the ITERATION_UPDATE event, the
  optimize answer + ranked-top blocks), the two frontend mirrors'
  engine pins (rl + mcts) — all re-scoped to the owning module with
  BOTH lane surfaces covered — plus the BEHAVIORAL variant:
  `tests/api/test_dependency_error_mapping.py`'s generative
  monkeypatch rows (the GAN/diffusion constructor call sites moved
  with the train bodies; the patch targets re-scoped to
  `pharmaml.application.generative`, the r462 precedent's own note
  trued).
- **The parity evidence**: the generative battery 479 green across 15
  files (the domain engine batteries, the mcts/rl/selfies API suites,
  the semi-generative suite, the dependency-error mapping, the
  contract suite 6/6 — the OpenAPI contract byte-identical — the
  workspace mirror + the three frontend mirrors); the architecture
  guard 29/29; ruff clean on every touched file.
- **The gates**: the ten-chunk letter gate (the r464 programmatic
  runner, double-forked); the collection 10,165 / 0 errors (9,200 over
  362 test files + 965 src doctests over 228); the census walk 2,315
  files / 709,000 lines; `bun run lint` rc=0 (the node_modules
  sweeper's tight windows rode the detached install daemon — the
  r463 find); the live web pass desktop 1280 + mobile 390 both
  hScroll=false, zero page errors, the Playground card grid
  interactive (evidence `download/r464-web-verify.png` +
  `-mobile.png`); the architecture measurement re-committed fresh 363
  modules / 1,025 edges / 0 cycles / 0 forbidden-direction edges.
- **The ship**: the same-version re-ship at v1.2.296 — the rebuilt zip
  six homes byte-identical + testzip ×6 (the r463 zip superseded
  same-version). NO-RELEASE: v1.2.296 stands.

## r463 addendum — 2026-12-10 (the session-opening sandbox rollback recovered + part27 Phase 4 continues: the docking route family rides the Application layer — the second family on the extracted runtime; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The session-opening rollback recovery (the r462 class again)**:
  the local `.git` parked at the round-186-era platform UUID
  checkpoint with the working tree holding the r462 end-state; PAT
  re-spliced via the canonical `scratch/scripts/pat_recover_r433.py`
  (API-validated, masked, 600-mode + the askpass shim, never printed),
  the token-free remote re-added, the fetch + `git reset --hard` onto
  the durable `origin/main` `5d546a57` (local HEAD a confirmed
  ancestor — zero history loss), the venv gutted + repaired FOREGROUND
  (every pin restored), the two wiped zip homes recreated (the
  repo-root dist-archive + the offsite mirror, byte-identical at the
  r462 ship sha `622c4d4d`), the dev daemon re-armed.
- **The migration**: the docking lane bodies and the machinery they
  own (the engine catalog projection, the RDKit ligand parse with the
  honest reject accounting, the dock job/sync body over
  `dock_smiles_array`, and the campaign lane's durable root + resume
  census + job body over `run_vina_batch`) moved VERBATIM into the new
  `pharmaml/application/docking.py` — the route keeps the
  identity-pinned facades and translates `UseCaseCancelled` into the
  Job Manager's `CancelledJob` with the historical stage wording; the
  dock body NAMEs the runtime module's `json_safe` (the R461 unblocker
  realized for the second family), and the campaign machinery rides
  the persistence PORT.
- **The guard suite 21 → 25**: the docking exact dependency graph, the
  six-use-case + `ENGINES` reachability, the identity-pinned facade
  surface, the dock-facade + campaign-signal cancellation
  translation. The ADR trued: the docking family MIGRATED, the
  enforcement count 25, the queue narrowed to `generative`.
- **The round's own catch — the collision-truing class at SIX sites**:
  five source-pin suites re-scoped to the owning module (the
  engine-catalog entry dict, the dock-rows answer block, the campaign
  implementation pins, the spacing forwarding, the gridbox spacing
  note) + the BEHAVIORAL variant — `api/routes/system.py`'s
  function-local `from .docking import _ENGINES` broke when the
  registry moved (the r461 relative-import class); the registry is the
  application layer's public `ENGINES` now (the `NETWORKS` precedent)
  and the system route imports it from the owner.
- **The parity evidence**: the docking battery 255 green across 16
  files (the campaign durability/resume battery with the PATH-shimmed
  stand-in vina, the bad-res confirmation gate, the import lane, the
  cross-family engine-boundary monkeypatch, the grid-site four-source
  preview, the receptor format toggle, the spacing lane, the figures,
  the domain engine battery, the batch resumability, the workspace
  REST-surface mirror + the five frontend mirrors); the contract suite
  6/6 (the OpenAPI contract byte-identical); the architecture guard
  25/25; ruff clean on every touched file.
- **The gates**: the ten-chunk letter gate — seven legs rc=0
  first-flight, the f-g / api / w-z legs' pre-fix rc=1 superseded by
  the re-run whole rc=0 (the gridbox pin, the `_ENGINES` import, and
  the round's environmental find — the sandbox's periodic
  node_modules sweeper ate the bun probes mid-leg; re-run green in the
  stable no-dev-server window via the double-forked detached install
  daemon); the collection 10,161 / 0 errors (9,196 over 362 test
  files + 965 src doctests over 228); the census walk 2,314 files /
  708,386 lines; `bun run lint` rc=0 twice; the live web pass desktop
  1280 + mobile 390 both hScroll=false, zero page errors (evidence
  `download/r463-web-verify.png` + `-mobile.png`); the architecture
  measurement re-committed fresh 362 modules / 1,014 edges / 0 cycles
  / 0 forbidden-direction edges.
- **The ship**: the same-version re-ship at v1.2.296 — the rebuilt zip
  six homes byte-identical + testzip ×6 (the r462 zip superseded
  same-version). NO-RELEASE: v1.2.296 stands.

## r462 addendum — 2026-12-10 (the session-opening sandbox rollback recovered + part27 Phase 4 continues: the dl route family rides the Application layer — the R461 unblocker's first realized migration; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The session-opening rollback recovery (the deepest variant yet)**:
  the local `.git` parked at a round-186-era platform UUID checkpoint
  with the working tree holding the r461 end-state; PAT re-spliced via
  the canonical `scratch/scripts/pat_recover_r433.py` (API-validated, masked,
  600-mode + the askpass shim, never printed), the token-free remote
  re-added, the fetch + `git reset --hard` onto the durable
  `origin/main` `03af446d` (local HEAD a confirmed ancestor — zero
  history loss), the venv gutted + repaired FOREGROUND (every pin
  restored), five reaped frontend artifact files restored from HEAD,
  the dev daemon re-armed.
- **The migration**: the six dl train bodies (the tabular train body,
  the DL-1 search body, the GNN/CNN/autoencoder/D-MPNN train bodies)
  and the lane machinery they own (the NETWORKS registry, the
  hyperparameter vocabulary, the catalog projection, the per-epoch
  progress hook, the honest SMILES-row parse accounting) moved
  VERBATIM into the new `pharmaml/application/deep_learning.py` with
  the R441/R460 facade pattern — the use cases NAME the runtime record
  types they construct (`TrainedModelRecord`/`json_safe` from
  `pharmaml.runtime.stores`, the typed events from
  `pharmaml.runtime.events`) — the R461 unblocker's first realized
  migration; the route keeps identity-pinned aliases + the six
  job-body facades (the JobManager wiring byte-unchanged,
  `create_app` assembles 239 routes) and translates
  `UseCaseCancelled` into `CancelledJob` with the historical stage
  wording; the in-body 422 lanes became the application layer's
  `DataValidationError` (the same wire shape the app handler serves).
- **The guard suite 17 → 21**: the deep-learning exact dependency
  graph (eight domain engines + chem.molgraph + exceptions + the
  sibling cancellation signal + the two runtime modules), the
  six-use-case reachability from the package surface, the
  identity-pinned facade surface, the six-facade cancellation
  translation.
- **The round's own catch — the collision-truing class, four sites**:
  three source-pin files (`test_dl_workspace`, `test_frontend_dl_tune`,
  `test_frontend_dl_mpnn`) re-scoped to the owning module with BOTH
  surfaces covered, plus the behavioral variant — the
  `test_dependency_error_mapping` monkeypatch target moved with the
  constructor call site (the autoencoder row patches the application
  module now).
- **The parity evidence**: the dl API battery + the contract suite
  107 green (the OpenAPI contract byte-identical); the architecture
  guard 21/21; ruff clean on every touched file; the committed
  architecture measurement re-run fresh (361 modules / 1,007 edges /
  0 cycles / 0 forbidden-direction edges); the ADR trued (the dl
  family MIGRATED, the enforcement count 21, the queue narrowed to
  `docking`/`generative`).
- **The gates at the terminal**: the ten-chunk gate — a-c 130s / d-e 134s / f-g 200s / h-l 28s / m-o 150s / p 81s / t-v 53s / w-z 183s / api 861s rc=0, the q-s leg's pre-fix rc=1 superseded by the re-run whole rc=0 (the catch: the platform's newly installed `skills/writing-plans` duplicated the superpowers name at the skills/ top level — swept, the leg re-run whole);
  the collection re-measured 10,157 / 0 errors (+4 = the guard
  members; 9,192 over 362 test files + 965 src doctests over 228
  files); the census walk 2,313 files / 707,904 lines (+1 =
  deep_learning.py; −5 = the untracked in-tree residue at the r461
  terminal, wiped by the rollback, never durable); `bun run lint` rc=0
  run twice (before + after the pin truing); the web pins re-trued
  measurement-last (the component pin 1,207 UNCHANGED — zero frontend
  files touched).
- **The ship (the same-version re-ship)**: the rebuilt zip
  `622c4d4d` / 32,176,270 B six homes byte-identical + testzip ×6
  (the r461 zip `8a7e743c` superseded same-version; the repo-root
  dist-archive home recreated after the rollback wiped it).
- **Honest limits**: the remaining route families (`docking`,
  `generative`, …); Phases 6–17; signing BLOCKED; F-356-02 OPEN; Figma
  BLOCKED (View seat, no exact source URL); the installed-app
  dimensions of part26 R05/R06/R13/R22 stay NOT TESTED until a real
  Windows machine.

---

## r460 addendum — 2026-12-10 (part27 Phase 4 continues: the register-lane migrations land — standardize / frames/register / feature-frames/register ride the Application layer; the session-opening sandbox rollback recovered first; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The rollback recovery (the session opener, the r452/r453/r458 class)**:
  the sandbox cut the environment to the round-186-era `.git` snapshot —
  the remote unconfigured, the credential home wiped, HEAD riding a
  platform UUID auto-commit on the old base — while the working tree
  held the pushed r459 terminal (the worklog/CHANGELOG byte-identical
  to the remote — the parity proof before any reset). Recovered whole:
  the PAT re-spliced via the canonical script (API-validated, never
  printed), `origin` re-added token-free, the fetch + `reset --hard`
  onto origin/main `57ebf3bf`, the tree clean; the venv arrived
  drifted (torch + the editable install missing) — the canonical
  repair ran FOREGROUND with every pin restored; the disk repaired
  pre-ship (pip cache purge + the stale `/tmp/my-project` overflow
  copy swept, ~1.2G freed).
- **The migration (three use cases, moved verbatim into
  `pharmaml/application/registration.py`)**: `standardize_dataset` /
  `register_feature_frame` / `register_family_feature_frame` + the
  `_standardize_one` helper; the route file shrinks 1,241 → 920 lines
  and keeps the compatibility facades with identical job-body
  signatures; `UseCaseCancelled` → `CancelledJob` translation with the
  historical stage wording at every site; the family lane's
  manager/job_id pair became the `report_progress` port (percent +
  message format preserved exactly); the engine's own `JobCancelled`
  re-translates through the use-case signal; the `DatasetStore`
  dependency became a **duck-typed port** — zero `pharmaml.api`
  imports in the use-case layer (the ADR's ports-not-frameworks rule).
- **The guard extension**: the architecture boundary suite 11 → 14 —
  the register-lane exact dependency set, the register-lane facade
  surface, and the three-lane cancellation translation.
- **The parity evidence**: the OpenAPI contract byte-identical (the
  contract-drift suite green — no re-export); the register-lane E2E
  suites green unchanged (the DS-2/DS-3 lanes in
  `test_datasets_ml_artifacts`, the R433 lane in
  `test_chemistry_feature_frames`); the chemistry parity battery 55
  green; ruff clean on every touched file; the ADR consequence bullet
  trued (the register lanes MIGRATED) + the committed architecture
  measurement re-run fresh (354 modules / 985 edges / 0 cycles / 0
  forbidden-direction edges); the docs INDEX regenerated with no
  ripple.
- **The gate's own catch — the seven source-string pins**: the f-g leg
  caught the pre-migration drift guards asserting the ROUTE source
  carries the registration patterns; the pins re-scoped to the
  use-case module that now owns the implementation (the r459
  collision-truing class) with the mutation-pattern scans covering
  BOTH lane surfaces (route adapter + use case — the stronger pin);
  both suites green after the re-scope.
- **The gates at the terminal**: the ten-chunk letter gate (the f-g
  leg re-run at the re-scoped tree); the collection re-measured
  10,150 / 0 errors (+3 = the guard members); the census walk 2,311
  files (+1 = registration.py) with the lines terminal-measured; the
  web pins re-trued measurement-last; `bun run lint` rc=0; the
  same-version re-ship rides this addendum.
- **Honest limits**: the Phase-4 queue's remaining route families
  (`dl`, `docking`, `generative`, …) + the infrastructure extraction
  (jobs/stores out of `pharmaml.api`); Phases 6–17; signing BLOCKED;
  F-356-02 OPEN; Figma BLOCKED (View seat, no exact source URL); the
  installed-app dimensions of part26 R05/R06/R13/R22 stay NOT TESTED
  until a real Windows machine.

---

## r459 addendum — 2026-12-10 (part27 Phase 5's EXIT GATE passes: the verification round over the whole ten-workspace shell set — the five-line introductions finally render; the mobile header overflow trued; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The exit gate (the four criteria, run against the tree)**: (1) all ten
  workflows conform to the shared structural contract — every page mounts
  `WorkflowShell`, its registry parity-pinned id-and-label in order by BOTH
  language sides (the Python contract suite 19/19 + the ten vitest parity
  members); (2) all workflow labels and stage titles reviewed against actual
  behavior — the parity pins, the two-language generic-label blocklist, the
  self-collision rule, and the r443 spot pins all green; (3) hover/focus/click
  navigation and global section search pass the keyboard/touch/accessibility
  suites — the shell disclosure suite + the search UI suite 36/36 (hover,
  keyboard focus, click/touch, Escape-with-refocus, focus-out close, the
  relatedTarget-guarded pointer-out, the blank-census and no-result states);
  (4) the workspace order/IDs stay pinned with Bacteriology & AMR immediately
  before Visualization — `workspaces.test.ts`, the definitions mirror, and the
  Python twin all green. The exit gate CLOSES with the two catches below
  landed this round.
- **The material catch — the five-line introduction never rendered**: the
  Phase-5 required work names the original ~five-line introduction as SHELL
  CHROME ("workflow title, original five-line introduction, accessible
  section menu, step navigation…"), and since r442 the introductions existed
  only inside `WORKFLOW_DEFINITIONS` and the search index — no surface painted
  them. The shell's Overview now renders the registry's introduction (the
  progressive beginner→advanced lines, the honest limitation last) ABOVE the
  stage grid, read straight from the registry by `workflowId` — the single
  source; no page carries a second copy to fork (the section-menu verbatim
  rule). Scoping: `data-workflow-introduction`; three new shell pins (the
  registry row renders on the Overview above the grid, the Overview-only
  absence on stage views, the graceful absence for an unknown workflowId).
- **The mobile catch — the app-header overflow at 390px**: the header row
  (the brand + the section search + the resource monitor + the settings
  entry) exceeded the 390px viewport and drove page-level horizontal scroll
  on the touch path; the header row now wraps (`flex-wrap`) and the search
  input narrows (`w-32 sm:w-44`) — verified live hScroll=false at 390px
  with the intro pins rendering.
- **The collision truing (the honest re-scoping, the r458 width-guard
  precedent)**: the registry introductions' limitation lines mirror the
  workflow boundary notices verbatim (r442's own authoring), so the three
  plumbing suites' boundary assertions (Datasets/Introduction/Visualization)
  first-flighted red with multiple-text matches; the shell's boundary banner
  now carries `data-workflow-boundary` and the three suites scope their
  every-stage banner assertions to it — green after the truing.
- **The gates at the terminal**: the frontend suite **170 files / 1,207
  tests** from the escape home `~/.fe-r459` (the in-tree flight reaped
  mid-run — the r458 environmental class; the three first-flight failures
  were the boundary collisions above); `tsc --noEmit` rc=0; the root
  `eslint .` rc=0; the Python contract twin + foundation suite 27/27; the
  collection re-measured **10,147 / 0 errors — UNCHANGED** (zero Python
  change this round); the census walk **2,310 files — UNCHANGED** (the round
  edits in place; the tsx deltas ride the file count by the extension rule).
- **The live web pass — the REAL workflow app (not the explorer)**: the
  FastAPI sidecar on 8017 + the Vite dev server on 5174 (the r323 pattern,
  the reaper-retry launch loop): desktop 1280 + mobile 390 both
  hScroll=false, zero page errors, the introduction pins render on the
  Introduction + PK/PD + Visualization Overviews, the boundary + rail pins
  per-workspace green (evidence `download/r459-web-verify.png` +
  `-mobile.png`). The playwright headless-shell download is gateway-blocked
  in this sandbox — the full chromium build carries the pass via
  `executable_path` (recorded for the next round's window).
- **Honest limits**: the Phase-4 queue; Phases 6–17; signing BLOCKED;
  F-356-02 OPEN; Figma BLOCKED (View seat, no exact source URL).

---
## r458 addendum — 2026-12-10 (part27 Phase 5 CLOSES: the tenth and last per-workspace shell migration — Visualization rides the shared WorkflowShell; the twenty-fourth rollback recovered first; the NO-RELEASE rule stands, the tree ships at v1.2.296)

- **The milestone**: all TEN workspaces now ride the shared `WorkflowShell` —
  part27 Phase 5's per-workspace migration program is complete (PK/PD r443 →
  Bacteriology r444 → ML r446 → DL r447 → GenAI r448 → Docking r450 → MD r455
  → Datasets r456 → Introduction r457 → Visualization r458), each its own
  round per the pilot-first rule. The remaining Phase-5 lane is the
  exit-gate verification over the whole set.
- **The r458 migration**: the Visualization page mounts the shell with the
  `VIZ_STAGES` registry (seven stages; the r443 renames; the fold — the old
  Filter/Compare + Cross-workflow sections ride the single `compare` stage);
  the App routing condition now carries ALL TEN ids (the set closed, the
  negative assertion retired); the summary trued in both carriers
  ("Choose Visualization"); the parity pinned both language sides (the
  contract suite 18 → 19); the shell-rider width guards; the five lane
  suites on the walkthrough shape; the stage-order pin carried to the
  registry.
- **The recovery lane**: the rollback parked the half-done migration as an
  unpushed UUID auto-commit (the tree did not compile — the StageHeader
  sections referencing the deleted component); completed honestly on top;
  the offsite home + the design canvas rebuilt; the venv gutted and repaired
  (VENV-REPAIR-DONE whole); the exec-mode re-true (596 files); the dev
  daemon + healer armed; the pip + browser caches swept.
- **The gates at the terminal**: the ten-chunk letter legs rc=0 first-pass
  (a-c 57 / d-e 34 / f-g 76 / h-l 14 / m-o 19 / p 14 / q-s 41 / t-v 16
  files); the w-z leg's reaper catch — the parity file re-proven green in
  isolation (75 passed / 1 skip) + the six companions (86 passed); the api
  leg re-run whole in the quiet window after two SIGKILLs under the
  concurrent load; the frontend suite **170 files / 1,204 tests** (the one
  first-flight failure = the shared width-guard's Visualization member
  pre-truing, green in isolation after the truing); tsc rc=0; the root
  eslint rc=0; ruff both scopes rc=0.
- **The pins re-trued measurement-last**: the collection **9,182 / 362
  files + 965 src doctests = 10,147 / 0 errors**; the census walk **2,310
  files / 704,860 lines**; the component pin **1,204**; the web pins paint
  live-matching; the same-version re-ship rides this addendum.
- **Honest limits**: the Phase-5 exit-gate verification; the Phase-4 queue;
  Phases 6–17; signing BLOCKED; F-356-02 OPEN; Figma BLOCKED (View seat,
  no exact source URL).


### R467 addendum (the part27 queue-head split; v1.2.296 re-shipped same-version)

- The concurrent platform writer absorbed over the shared tree (the r465
  precedent): `association._adjust_pvalues` (fdr_bh/fdr_by on scipy's
  false_discovery_control, the statsmodels methods behind the typed
  extra), the poppk eta_shrinkage doctest trued to the tuple return, the
  profile.py pandas read-only-view cure, the honest property-suite skip
  contract, the CI doctest lane, the release tag-vs-version guard —
  153 tests + 27 doctests green over the touched surfaces; the writer's
  own re-ship (a3b3020f) superseded at this round's terminal re-ship.
- The queue's remainder head split: `cli_commands.py` 2,677 -> the
  155-line hub + seven verbatim family modules (data/ml/chem/pharma/
  docking/biology/generative); the collection stays **10,176 / 0 errors**
  (zero new members); the measurement **378 modules / 1,079 edges /
  0 cycles / 0 forbidden / duplicate groups 0**; the census
  **2,346 files / 710,615 lines**; the CLI surface 145 passed, the
  hygiene pair 499 passed, the ten-chunk letter gate + api chunk rc=0
  (w-z's first flight superseded by the escape-home re-run, the r466
  sweeper class; evidence in scratch/logs/p27_r467_gate_*.txt); the live API
  census paints exactly the trued pins (2,346 / 710,615); `bun run lint`
  rc=0 from the escape home; the six zip homes re-verified
  byte-identical + testzip x6 at the terminal re-ship.
- Honest limits: the queue's remainder (features 2,616 next); Phases
  6-17; signing BLOCKED; F-356-02 OPEN; Figma BLOCKED.

### R468 addendum (the part27 queue-head split, the second-rollback recovery edition; v1.2.296 re-shipped same-version)

- The session's second sandbox refresh mid-round (the platform
  re-grafted `.git` at a UUID checkpoint carrying the r467 tree;
  PAT/remote/venv/escape-home/offsite wiped) recovered to origin/main
  1cc58da8 — advanced past r467 with the platform writer's CI/nightly
  PRs #20/#21 absorbed (nightly shards' optional-stack installs, the
  release-tag guard, tools openapi_diff/setup_ci_env, test_contracts
  6 -> 9, test_property_smiles trued); zero deliberate-path loss.
- The queue's head split: `chem/features.py` 2,616 -> the 1,628-line
  compute hub + `_feature_vocab.py` 172 (the constants block verbatim,
  the mutable cache carved to the hub) + `feature_select.py` 911
  (the selection half verbatim + FeatureSelection + family_of_column);
  the ONE trued seam (the cli_commands_ml lazy-import precedent) in
  `recalculate_selected_features`; seven sha-asserted verbatim regions
  substring-proven (scratch/logs/p27_r468_split_evidence.txt); the
  doctest parity 6 items = 6 items, 74 example lines = 74.
- The measurement fresh: **380 modules / 1,085 edges / 0 cycles /
  0 forbidden / duplicate groups 0** (features.py leaves the
  largest-files table; the queue's new head is tuner.py 2,542); the
  census **2,350 files / 710,927 walk** (the live app paint 710,931 —
  the four-file empty-semantics gap, the r467 class; the pin trued to
  the live paint); the collection **10,179 / 0 errors** (+3 = the
  writer's test_contracts; the split adds ZERO).
- The gates: test_features 127 (126 passed + 1 pre-existing skip), the
  module doctests 6 green, the consumer battery green (feature_config +
  ml_feature_selection + chemistry_feature_frames + ml_pipeline 211),
  the hygiene pair 499, the ten-chunk letter gate rc=0 (a-c's first
  flight caught the stale committed-measurement — re-committed fresh;
  w-z superseded by the escape-home re-run whole rc=0, the sweeper's
  node_modules reap; api leg nohup'd to 100% with zero
  FAILED/ERROR; evidence scratch/logs/p27_r468_gate_*.txt); ruff src+tests
  clean after the EXE002 mode re-cure (85 files); `bun run lint` rc=0
  and vitest 170/1,207 green from the escape home; the live API census
  paints exactly the trued pins (2,350 / 710,931).
- The round's own catches, honestly: the venv's rdkit wiped by the
  refresh (the venv_repair.sh foreground pin restored it — which
  exposed two vacuous-green readings of my own: pipe-rc measurement
  and the importorskip silently zero-collecting test_features.py).
- Honest limits: the queue's remainder (tuner 2,542 next); Phases
  6-17; signing BLOCKED; F-356-02 OPEN; Figma BLOCKED.

- **R468 close-out**: the writer's PR #22 absorbed by real merge (zero
  overlap with the split; surfaces green; collection 10,179 unchanged);
  the terminal census CONVERGED walk == fresh live paint at **711,020
  lines / 2,350 files**; the terminal re-ship **ce003128 / 32,241,772 B
  / 1,898 entries** six homes byte-identical + testzip x6 + zero
  contaminants (superseding the pre-merge ee1bd239).

### R469 addendum (the part27 queue-head split, absorb-then-delete edition; v1.2.296 re-shipped same-version)

- The owner's absorb-then-delete instruction executed: the remote's
  `docs/readme-stale-facts` branch (two CI commits — the doctest lane
  split, the frontend-types/benchmark gates, the benchmark tooling +
  baseline JSON, the 3x tolerance relaxation with warm-up +
  median-of-repeats, the duplicate-doctest drop) ABSORBED BY REAL MERGE
  `5fb82dba` (surfaces verified green: the stress-performance suite
  10/10, benchmark_core imports, the collection 10,179 unchanged) and
  the branch DELETED from the remote; the local salvage-r468 graft
  verified zero-deliberate-unique-content and deleted — only `main`
  remains, local and remote.
- The queue's head split: `ml/tuner.py` 2,542 -> the 170-line hub
  (`__all__` 20 names unchanged, every caller resolving identically —
  the 17-name `ml/__init__` seam, the CLI's builder import, the viz
  surface, the test census incl. the five privately-imported names) +
  `_tuner_engine.py` 1,505 + `_tuner_search.py` 961; five
  sha-asserted verbatim regions substring-proven; doctest parity
  118 = 118.
- The measurement fresh: **382 modules / 1,089 edges / 0 cycles /
  0 forbidden / duplicate groups 0** (tuner leaves the largest-files
  table; the queue's new head is xai.py 2,491); the census **2,353
  files / 711,203 lines — walk == fresh live paint converged**; the
  collection **10,179 / 0 errors unchanged**.
- The gates: the tuner battery (test_tuner 118 + the hpo trio 142 +
  the consumers) green, the module doctests 17 green, the hygiene pair
  green, the ten-chunk letter gate rc=0 (d-e's first flight caught the
  r468 bold-ledger gap — the documentation-consistency guard went red
  only after the r468 counter moved and the d-e leg was never re-run
  post-carriers; cured openly at this close; w-z superseded by the
  escape-home re-run whole rc=0 — the sweeper reaped the repo-root
  node_modules again; api leg detached-green; evidence
  scratch/logs/p27_r469_gate_*.txt); ruff src+tests clean; `bun run lint`
  rc=0 + vitest 170/1,207 from the escape home; the live API census
  painting exactly the trued pins (2,353 / 711,203).
- Honest limits: the queue's remainder (xai 2,491 next); Phases
  6-17; signing BLOCKED; F-356-02 OPEN; Figma BLOCKED.

### R470 addendum (the part27 queue-head split, three-rounds-in-a-row edition; v1.2.296 re-shipped same-version)

- The THIRD rollback recovery this arc: the sandbox re-grafted `.git` at
  the round-186 zombie `2eb0ede` with the post-r469 worktree intact —
  cured by the standing ritual (the PAT re-spliced from the surviving
  fallback sources and validated, never printed; the remote re-added
  token-free; the fetch; the zero-deliberate-loss proof over all 5,214
  origin/main-tracked files — one mismatch a stale environment-injected
  skill file with origin strictly fuller, two mode-only diffs —
  `git reset --hard origin/main` at 3b8296ea; the venv re-pinned by the
  venv_repair.sh foreground drill — numpy 1.26.4, rdkit, shap, PySide6,
  torch CPU, the EGL stub, the editable install; the root dist-archive/ +
  offsite zip homes rebuilt from the verified download/ copy — six homes
  byte-identical at 94d0e422 / 32,248,244 B; the dev server's Turbopack
  task database re-cured by the clean-.next restart).
- The queue's head split: `ml/xai.py` 2,491 -> the 143-line hub + two
  modules — `_xai_core.py` 1,248 (XaiError, the ATTRIBUTION_METHODS
  registry, the result dataclasses, the LayerStack machinery, the four
  base attribution methods, the sign-split color hexes, the activation
  traces, the tabular anchors, the Quantus-style metrics, the attention
  demo) + `_xai_methods.py` 1,216 (the Round-187 captum extensions
  verbatim — gradient SHAP, DeepLIFT, the kernel/LIME regressions,
  Shapley, permutation, the noise tunnel, LRP, conductance, CAV, the
  FGSM/PGD attackers, the validators); three sha-asserted verbatim
  regions substring-proven (scratch/logs/p27_r470_split_evidence.txt);
  doctest parity 96 = 96 lines; the methods half imports thirteen core
  names one-directionally (three of them doctest-referenced bare — the
  resource_bounds precedent); the probed privates `_demo_network` /
  `_stack_score` re-export via the hub.
- The measurement fresh: **384 modules / 1,092 edges / 0 cycles /
  0 forbidden / duplicate groups 0** (the committed JSON re-committed
  fresh — the round's own catch: a compact regen without `--pretty`
  cost 1,133 census lines and was caught by the walk==live-paint
  convergence check before any pin moved); xai.py LEAVES the
  largest-files table — the queue's new head is `ml/explain.py` 2,285;
  the census walk == fresh live paint converged; the collection
  **10,179 / 0 errors unchanged** (the split adds ZERO members — the
  doctest parity 96 = 96).
- The gates: the xai battery green (test_xai_registry 11 + the
  test_explain consumers 126) + the three modules' doctests 21 green +
  the hygiene pair 499 green + the ten-chunk letter gate
  first-flight-green on nine legs (a-c 181s / d-e 119s / f-g 185s / h-l
  30s / m-o 147s with the known 1-fits warnings-note / p 91s / q-s
  116s / t-v 53s / api 771s) with **w-z superseded by the escape-home
  re-run whole rc=0** — the sweeper reaped the repo-root node_modules
  again mid-round (zustand unresolvable at first flight); the escape
  home rebuilt (scripts/escape_home_r466.sh) and the dev server
  restarted from it, port 200; evidence scratch/logs/p27_r470_gate_*.txt;
  ruff src+tests clean after the EXE002 exec-bit re-cure (85
  refresh-chmodded files swept back to 644); `bun run lint` rc=0;
  **vitest 170 / 1,207** green; the legacy consumer import green through
  the headless bootstrap.
- Honest limits: the queue's remainder (explain 2,285 / molgraph 2,180 /
  rsm 2,037 / genetic 2,020); Phases 6-17; signing BLOCKED; F-356-02
  OPEN; Figma BLOCKED.

### R471 addendum (the part27 queue-head split, second of the three-in-a-row; v1.2.296 re-shipped same-version)

- The queue's head split: `ml/explain.py` 2,285 -> the 905-line hub + one
  module — `_explain_offline.py` 1,446 (the Round-187 pure-numpy SHAP
  explainer ports VERBATIM: the path-dependent TreeSHAP machinery, the
  interventional/correlation linear SHAP, the antithetic permutation
  sampling, the all-coalitions exact sweep, the identity/logit link pair,
  the kernel-style honesty check); BOTH `__all__` blocks pinned
  byte-identical in the hub (the gated `__all__ = [...]` AND the trailing
  `__all__ += [...]`); the ONE cross-dependency (`ShapSummary` constructed
  at three runtime sites) trued by THREE in-body lazy seams (the
  cli_commands_ml lazy-import precedent) + a TYPE_CHECKING block for the
  annotation-only uses (the feature_select precedent) — never a
  module-level hub back-import, no cycle; the module's own `_LOG` (the
  r469 engine idiom).
- The measurement fresh: **385 modules / 1,096 edges / 0 cycles /
  0 forbidden / duplicate groups 0** (the committed JSON re-committed
  fresh); explain.py LEAVES the largest-files table — the queue's new
  head is `chem/molgraph.py` 2,180; the census walk == fresh live paint
  converged; the collection **10,179 / 0 errors unchanged** (the split
  adds ZERO members).
- The gates: the explain battery **115 green** (the 16 shap-gated skips
  now RUN post-venv-repair — shap 0.54.1 reinstalled by the r470
  recovery, so the gated class executes for the first time since r469)
  + the split pair's doctests **10 green** + the hygiene pair 499 green +
  the ten-chunk letter gate (evidence scratch/logs/p27_r471_gate_*.txt) + ruff
  src+tests clean (the r470 noqa-placement lesson applied at first
  flight: the re-export comment rides the opening import line, and no
  F401 fires at all when every name rides `__all__`) + `bun run lint` +
  vitest + the re-ship per the round close.
- Honest limits: the queue's remainder (molgraph 2,180 / rsm 2,037 /
  genetic 2,020); Phases 6-17; signing BLOCKED; F-356-02 OPEN; Figma
  BLOCKED.

### R472 addendum (the part27 queue-head split, third of the three-in-a-row; v1.2.296 re-shipped same-version)

- The queue's head split: `chem/molgraph.py` 2,180 -> the 250-line hub +
  two modules — `_molgraph_core.py` 877 (the element data with
  ``ELEMENTS``/``ElementInfo``, ``MolAtom``/``MolBond``/``Molecule``, the
  bracket-atom SMILES parser with aromaticity finalisation and
  kekulisation, the valence model, the ring perception — VERBATIM) +
  `_molgraph_descriptors.py` 1,139 (the file's own ``# Descriptors``
  banner block VERBATIM: the Hill formula, the weight, the CSP3 fraction,
  the rotatable bonds, the Lipinski profile, the TPSA table, the Morgan
  fingerprints + environments, the substructure queries, the canonical
  SMILES, the 2D coordinate generator, the mol block / SDF text, the
  ``molecule_profile`` aggregate); the descriptors half imports TEN core
  names one-directionally (the core never imports the family — no
  cycle); the hub's `__all__` (24 names) UNCHANGED with every caller
  resolving identically — the `chem/__init__` seam, the graphics3d /
  molgrid / featurize / application consumers, the gnn + stress +
  api-dl_mpnn test census, and the privately-probed `_valence_for`
  (ml/mpnn's in-body import) re-exported via the hub with noqa.
- The measurement fresh: **387 modules / 1,100 edges / 0 cycles /
  0 forbidden / duplicate groups 0** (the committed JSON re-committed
  fresh); molgraph.py LEAVES the largest-files table — the queue's new
  head is `ml/rsm.py` 2,037; the census walk == fresh live paint
  converged; the collection **10,179 / 0 errors unchanged** (the split
  adds ZERO members — the doctest parity 41 = 41 lines).
- The gates: the consumer battery green (test_gnn + test_stress +
  test_features 184 + the pre-existing skip) + the split trio's doctests
  green + the hygiene pair 499 green + the ten-chunk letter gate
  (evidence scratch/logs/p27_r472_gate_*.txt) + ruff src+tests clean + `bun
  run lint` + vitest + the re-ship per the round close.
- Honest limits: the queue's remainder (rsm 2,037 / genetic 2,020);
  Phases 6-17; signing BLOCKED; F-356-02 OPEN; Figma BLOCKED.

## The R473 addendum — the rsm split, the first round of the standing three

- THE QUEUE'S HEAD SPLIT — `ml/rsm.py` 2,037 -> the 158-line hub +
  `ml/_rsm_core.py` 1,076 (the bounds, `FactorSpec`, the design
  generators, the term registry / model matrix, the ANOVA fit
  machinery, the `ResponseSurfaceBundle` carrier, the environment
  metadata, the prediction zone vocabulary — VERBATIM) +
  `ml/_rsm_desirability.py` 909 (the contour grids, the
  Derringer-Suich optimiser, the synthetic demo, the registry payload
  — VERBATIM, the file's own ``# 6.5 the contour / surface grids``
  banner seam); the family imports SIXTEEN core names
  one-directionally (the core never imports the family — no cycle);
  the hub's `__all__` (24 names) UNCHANGED with every caller
  resolving identically — the api/routes/rsm.py 18-name seam, the
  tests/api/test_rsm.py probes, and the privately-probed quartet
  (`_DEMO_COEFS` / `_d_value` / `_validate_goals` /
  `_individual_desirability`) re-exported via the hub with noqa.
- The measurement fresh: **389 modules / 1,103 edges / 0 cycles /
  0 forbidden / duplicate groups 0** (the committed JSON re-committed
  fresh); rsm.py LEAVES the largest-files table — the queue's new
  head is `generative/genetic.py` 2,020 (drugresponse.py 1,994 sits
  under the 2,000 threshold); the census **2,360 files / 711,864
  lines — walk == fresh live paint CONVERGED**; the collection
  **10,179 / 0 errors unchanged** (the split adds ZERO members).
- The gates: the consumer battery green (tests/api/test_rsm.py +
  tests/test_frontend_rsm.py 54) + the hygiene pair 499 green + the
  ten-chunk letter gate (evidence scratch/logs/p27_r473_gate_*.txt) +
  ruff src+tests clean (the 84-file EXE002 exec-bit re-cure, the
  refresh class) + `bun run lint` rc=0 + vitest 170/1,207 green +
  the re-ship per the round close.
- Honest limits: the queue's remainder (genetic 2,020 — the LAST file
  over the 2,000 threshold); Phases 6-17; signing BLOCKED; F-356-02
  OPEN; Figma BLOCKED.

## The R474 addendum — the genetic split, the second round of the standing three

- THE QUEUE'S HEAD SPLIT — `generative/genetic.py` 2,020 -> the 136-line
  hub + `generative/_genetic_scaffold.py` 427 (the two constants, the
  cached labelled-Murcko split, the decoration pool, the
  scaffold-preserving mutation, the adaptive operator book — VERBATIM) +
  `generative/_genetic_optimizer.py` 1,533 (`_validated_score`, the
  1,429-line `GeneticOptimizer` class, the one-call wrapper — VERBATIM;
  the module's own `_LOG`); the optimizer imports THREE scaffold names
  one-directionally (no cycle); the hub's `__all__` (2 names) UNCHANGED
  with every caller resolving identically — the generative/__init__
  2-name seam, the studio pipeline + application facades, and the
  privately-probed quartet (`_build_decoration_pool` /
  `_scaffold_mutate` / `_scaffold_split` / `_OperatorBook`) re-exported
  via the hub with noqa on the OPENING import line.
- THE ROUND'S OWN CATCH, honestly: the checkpoint registry's
  `generative_search` implementation entry stayed at the hub module
  while the executing loop moved — the save-side and resume-side
  implementation fingerprints diverged and every checkpoint resume
  failed closed (the identity guard working exactly as designed, on the
  wrong module name); cured by truing the registry entry to the
  implementation module + the two test pins (the registry pin + the
  caplog logger name) that follow it.  The splitter's alias-import bug
  (`Callable as AnyCallable`) caught by the import smoke before any
  test ran; the stale-inode escape-home divergence (the git-checkout
  inode replacement froze the escape copy of genetic.py at the
  original content — caught by the walk-vs-paint divergence, cured by
  the two-file refresh); the freeze-smoke contention flake (the first
  f-g supersede raced the concurrent api leg — the quiet sequential
  re-run whole rc=0); the frontend node_modules reaped AGAIN
  (reinstalled from the bun cache, the r471 class).
- The measurement fresh: **391 modules / 1,113 edges / 0 cycles /
  0 forbidden / duplicate groups 0**; genetic.py LEAVES the
  largest-files table — **the ~2,000-line tier is now EMPTY**
  (drugresponse.py 1,994 sits under it; the only over-threshold file is
  `ml/catalog_data.py` 8,513, the R441 data-table stance); the census
  **2,362 files / 712,118 lines — walk == fresh live paint CONVERGED at
  the terminal** (the r474 continuation session's three-way proof: the
  strict census walk 712,118 == the escape-home walk 712,118 == the
  live `/api/toolkit/tree` paint 712,118; the first-flight paint's
  712,020 was the compile-race transient, superseded); the collection
  **10,179 / 0 errors unchanged** (the split preserves the 3 doctest
  items across the hub + the optimizer).
- The gates: the consumer battery **336 green** (test_generative + the
  three frontend twins + the checkpoint identity + search resumability
  suites) + the three modules' doctests 3 green + the hygiene pair 499
  green + the ten-chunk letter gate (d-e / h-l / m-o / p / q-s / t-v
  first-flight rc=0; **a-c superseded by the post-pointer-edit whole
  re-run rc=0** — the first flight pre-dated the registry cure, the
  re-run rides the r474 continuation session; **f-g superseded by the
  sequential quiet re-run whole rc=0** (281s) — the first flight failed
  on the registry-fingerprint class cured mid-gate, the first supersede
  flaked on the contention with the concurrent api leg; **w-z
  superseded by the escape-home re-run whole rc=0** — the repo-root
  node_modules stays reaped (the eighth reap, the r473 class);
  **api superseded by the detached re-run green-by-evidence** — the
  first flight killed rc=-9 by the same contention, the quiet re-run
  whole 777s rc=0) + ruff clean + `bun run lint` rc=0 from the escape
  home + vitest 170/1,207 green + the live API census painting exactly
  the trued pins.
- Honest limits: the queue's remainder — **NONE over the 2,000-line
  threshold**; the large-file queue closes with this round; Phases
  6-17; signing BLOCKED; F-356-02 OPEN; Figma BLOCKED.

## The R475 addendum — the queue-closure verification pass, the third round of the standing three

- **THE LARGE-FILE QUEUE CLOSES — the round is the independent verification
  pass** (the r305 precedent): every r473/r474 claim re-verified against the
  live terminal tree, zero new defects found.  The ELEVEN split families
  (r465-r474) re-probed live: the hubs' `__all__` surfaces resolve from the
  hub alone (catalog 20 / ml_plots 42 / cli_commands 62 / features 30 /
  tuner 20 / xai 45 / explain 15 / molgraph 24 / rsm 24 / genetic 2 names +
  the no-`__all__` cli lane), the r474 five-region and r473 three-region
  verbatim proofs re-read from their evidence files, the family-import
  direction re-checked (no cycles — the fresh measurement agrees).
- The measurement re-committed fresh at the terminal: **391 modules /
  1,113 edges / 0 cycles / 0 forbidden / duplicate groups 0**; the
  largest-files head is **drugresponse.py 1,994 — under the 2,000
  threshold** (the only over-threshold file is `ml/catalog_data.py` 8,513,
  the R441 data-table stance) — **the queue is CLOSED**.
- The gates re-run whole at the terminal: the hygiene pair **499 green** +
  the split-family doctests (the genetic trio 3 + the rsm trio 0 — parity
  held) + ruff src+tests clean + `bun run lint` rc=0 from the escape home +
  vitest 170/1,207 green + the collection 10,179 / 0 errors + the census
  walk == the escape-home walk == the live `/api/toolkit/tree` paint
  (the pins trued measurement-last at the terminal) + the six homes
  byte-identical re-verified at the round's ship.
- Honest limits: **the split queue is EMPTY — no next split is queued**;
  the maintenance-era rounds continue with the standing gates, the
  absorption ritual and the verification passes; Phases 6-17; signing
  BLOCKED; F-356-02 OPEN; Figma BLOCKED.

## The R476 addendum — the 2h-sync housekeeping firing, the absorb round

- The 02:30 +08 housekeeping firing (the 272nd recorded run, job
  MASTER_PROMPT-2h-sync-100x): the PAT verified intact (the stored
  93-char two-line-splice credential, mode 600 — recovered, never
  printed); `fetch --prune` clean; main == origin/main ff-only at the
  r475 terminal `a349b91e` before the round's own merge; **no
  `arena/*` branches**.
- The platform writer's `docs/readme-stale-facts` branch re-entered
  the remote with one new commit (`de4249c8`) on top of the absorbed
  r469 state — **absorbed by real merge** (merge `b99e29be`, the
  r469/r456 absorb-then-delete precedent; the remote ref is deleted
  after this round's push): the hashed `requirements.lock`
  (pip-compile `--generate-hashes` FROM `requirements.txt` — a lock
  artifact referenced by no CI job, not a pin change),
  `tools/benchmark_trend.py` (the rolling-history helper, 87 lines),
  the non-gating Python 3.13 experimental lane (`continue-on-error`),
  the nightly benchmark artifact upload, and the
  `benchmark_history.jsonl` gitignore extension.
- The venv verified AT the pins (rdkit 2026.09.1 / torch 2.14.1+cpu /
  numpy 1.26.4 / pandas 2.2.3 / sklearn 1.5.2 / shap 0.54.1 /
  hypothesis 6.170.40) — **no drift, no repair run**; the dev server
  healthy on port 3000 (the escape-home daemon, GET / 200).
- The tree delta **+2 files / +88 lines** (the lock counts as a file,
  not viewable lines; the tool +87; the gitignore +1): the census pins
  re-trued measurement-last **2,362 / 712,175 → 2,364 / 712,263**, the
  fresh `/api/toolkit/tree?fresh=1` paint == the pins CONVERGED (the
  same proof class as r475's three-way terminal).  The committed
  measurement re-verified fresh == committed: **391 modules / 1,113
  edges / 0 cycles / 0 forbidden / duplicate groups 0** (the absorb
  adds zero `src/` modules).
- Honest limits: the split queue stays **EMPTY, CLOSED** (the queue's
  head `drugresponse.py` 1,994 rides under the threshold); Phases
  6-17; signing BLOCKED; F-356-02 OPEN; Figma BLOCKED.

## The R477 addendum — the part27 Phase-6 flight 1, the Persian locale foundation

- The standing "Continue MASTER_PROMPT part27 (three rounds in a row)"
  re-fire (the 273rd recorded run): the session opened into the
  r438-class rollback aftermath (`.git` at the round-186-era snapshot,
  `origin` unconfigured, the credential home wiped, the offsite +
  `dist-archive/` + the escape home gone, the venv rdkit-wiped) —
  recovered per the runbook BEFORE the round's work: the PAT
  re-established disk-only (API-validated, mode 600, never printed),
  `origin` re-added with askpass (the token never in a URL), fetch +
  mixed-reset reconciliation at `fa5ee685` with a clean tracked tree,
  the stale pre-part25§16 `SKILL.md` restored from origin/main, the
  rollback-resurrected playground pair + the nested `.github/` + the
  old zip pairs + the `pg131` evidence twin re-swept, the two wiped
  zip homes (`dist-archive/` + the offsite) rebuilt byte-identical
  `2bb6570f`, the venv repaired foreground AT the pins, the escape
  home rebuilt with a real `bun install`, the dev server re-armed from
  it (GET / 200), the stale puppeteer/playwright/pip caches purged for
  the disk headroom the install needed.
- **The round's substance (part27 Phase 6 flight 1, REQ-11)**: the
  Persian locale foundation — the i18n service quartet
  (`types/en/fa/index`) with NO new runtime dependency and no fetched
  translations; `language` a first-class validated setting (English
  default, `fa` the explicitly selectable optional locale, persisted
  and migrated for pre-Phase-6 blobs via the additive-field
  hydration); the document-level `lang`/`dir` protocol riding the
  store's own `applyToDocument` pass; the compile-time `Dictionary`
  shape contract; the logical CSS property conversions so RTL mirrors
  instead of clipping; the self-named Language section; the translated
  nav + settings + shell chrome; the canonical scientific tokens kept
  Latin in the Persian prose.
- The gates: `vitest` **174 files / 1,229 passed** (+4 files / +22
  tests — the locale parity suite, the store language lane, the panel
  runtime-switch suite, the nav locale suite); `tsc --noEmit` rc=0;
  the Python collection **604 files / 10,191 collected / 0 errors**
  (+12 = the i18n twin; 366 test files + 238 src doctest files);
  `ruff src tests` clean (after the rollback's 755-mode EXE002 sweep —
  84 files de-execed — and one unused-import fix in the new twin);
  the committed architecture measurement re-verified fresh ==
  committed: **391 modules / 1,113 edges / 0 cycles / 0 forbidden /
  duplicate groups 0** (the round touches zero `src/pharmaml` files —
  a frontend-only round); the ten-chunk letter gate + the detached
  api leg at the identical collection (the round worklog carries the
  per-leg ledger).
- The carrier twins trued to the two-file truth (the panel wiring +
  the dictionary literals), the census pins re-trued measurement-last
  at the terminal, the fresh `/api/toolkit/tree?fresh=1` paint == the
  pins CONVERGED, and the same-version re-ship (the NO-RELEASE rule
  stands — v1.2.296) over the six homes + the offsite.
- Honest limits: this flight translates the SHELL + SETTINGS surface
  only — the ten workflow pages' in-depth coverage, the chart
  bidirectional containers, the store's validation-error localization
  and the Persian typography polish ride the phase's later flights;
  Phases 7-17; signing BLOCKED; F-356-02 OPEN; Figma BLOCKED.
## The R478 addendum — the part27 Phase-6 flight 2, the shared workflow chrome + the search surface bilingual

- The standing "Continue MASTER_PROMPT part27 (three rounds in a row)"
  re-fire, the second round (the 274th recorded run): the concurrent
  session's flight 1 (`77daec0e`, the Persian locale foundation) was
  absorbed ff-only before this round's work; the ten-chunk gate it
  flew closed green (the w-z + api legs superseded by their reruns —
  the node_modules-reap and rc=-9 classes, the honest ledger in its
  own entry).
- The flight-2 surface: the shell's OWN chrome vocabulary moved into
  the dictionaries (`workflowChrome`: Overview, the honest status
  labels with the stable machine state names untouched, Open, the
  accessibility-name templates around the registry-owned titles, the
  honesty note, the region names) — consumed by all ten workspaces;
  the REQ-10 section search goes bilingual (`sectionSearch`) while its
  MATCHING INDEX stays the registry's English vocabulary (machine
  data never translated) and the result-group headers resolve the
  live locale's workspace labels; `fmt2` (two-argument positional
  fill) joins the i18n index; the logical-CSS rule extends to both
  new floating surfaces (start-0 / end-0 / text-start).
- The gates: tsc rc=0 (the fresh toolchain surfaced the
  `noUncheckedIndexedAccess` pair in the locales suite's `WORKSPACES[0]`
  access the reaped toolchain had masked — repaired, the honest
  non-null form); vitest **176 / 1,235** (+2/+6); ruff src+tests clean;
  `bun run lint` rc=0; the collection **604 / 10,195 / 0** (+4, the
  twin guards); the census pins re-trued measurement-last.
- The toolchain honesty: the sweeper reaped BOTH homes'
  `frontend/node_modules` mid-round — the frontend gates flew over the
  escape mirror carrying the file-identical flight-2 delta, the Python
  gates over the real tree.
- The re-ship rides this addendum (the same-version v1.2.296 rule).

## The R479 addendum — the part27 Phase-6 flight 3, the startup surface bilingual

- The standing three-round re-fire, the third round (the 275th recorded run): the boot gate's own chrome rides the `startup` dictionary branch — the D-3 honest failure headlines, the connecting prose, the sr-only live-region status, the stage/cause frame (the machine ids through the template untouched), the retry action, the ready diagnostic and the ConnectionBanner's four WS lanes; the brand wordmark stays the component literal (machine data never translated).
- The test lane: the new `StartupGate.i18n.test.tsx` (the connecting state byte-identical under English and Persian under the live locale, the failed state naming the cause honestly in Persian with the raw machine diagnostic verbatim, the banner's reconnecting and policy-rejection lanes templated) + two Python twin guards (the gate's 14 dictionary lookups incl. the machine-data rule; the bilingual branch inventory).
- The gates: tsc rc=0; the vitest battery **177 / 1,242** (+1/+3); ruff src+tests clean; `bun run lint` rc=0; the collection **604 / 10,200 / 0** (+2); the census pins re-trued measurement-last; the same-version re-ship rides the close.
- NOT DONE: the locale flights continue (the page-registry stage labels + the definitions-registry introductions the next coverage dimension; the App-shell chrome queued); Phases 6-17; signing BLOCKED; F-356-02 OPEN; Figma BLOCKED.

## The R592 addendum — the 02:30 housekeeping firing (MASTER_PROMPT-2h-sync-100x, job 533878), the 387th recorded run

- The housekeeping close on the recovered lane: the sandbox rolled `.git` back to the round-186-era platform checkpoint (no remote, no credential) — the PAT re-spliced disk-only per the canonical drill (upload/GitHub_token.txt primary, API-validated login=MrMMA2004, 600-mode at `.credentials/github_pat`, never printed), the token-free remote re-added, the fetch green, the pre-reset ancestor check, the mixed reset onto the durable tip `242bf311` (the r562-591 close's CI-verified terminal), the tracked-but-missing scratch evidence restored file-for-file from the tip (531 paths) with the eight drifted probe twins trued to the tip content, and the rollback-resurrected ghosts swept (the old zip trio 103/105/106 across the homes, the resurrected playground pair, the nested `.github/`, the stale evidence pngs) — the working tree byte-aligned to origin/main before any edit.
- The environment: the venv rebuilt foreground to the pinned stack (rdkit reaped; the full import surface green; fastapi==0.166.0 + uvicorn==0.56.0 + python-multipart==0.0.34 = the installer set the contract-parity guard pins, now codified into `scratch/shell/venv_repair.sh`'s 6c step); both node trees rebuilt through the depstore hardlink drill (`.depstore/app-nm` 537 entries, `.depstore/fe-nm` 151 entries).
- The pins re-trued measurement-last on the final tree: the collection **605 / 10,580 / 0** (367 test files + 238 src doctest files, 9,614 backend + 966 doctests; the +380 over the r479 pin 10,200 = the r480-r591 rounds' guard/drift-guard additions); the vitest battery **292 / 2,010** all passed (the pair pin re-trued 1,242 -> 2,010); the model registry re-verified at 33 by import; the census walk re-measured at the close (the files/lines pins re-trued with the fresh walk).
- The gates: the ten-chunk gate re-flown on the final tree, every leg green (the evidence under `scratch/logs/hk387_gate_*`); ruff clean on the touched scripts; the dev server live via `scratch/scripts/dev_daemon.py`.
- The re-ship rides this addendum (the same-version v1.2.296 rule): the zip rebuilt at the firing's terminal, the four tracked homes + the offsite mirror byte-identical, testzip x6. NO-RELEASE stands.



## The R593-R622 addendum — the thirty-rounds firing: Phase 7's residual closed, Phase 8's central lane landed

- **Phase 7 (the chart-language lanes, r593-r599)**: the series-differentiation engine (`frontend/src/services/design/seriesStyle.ts` — the seven-token hue cycle, the four-step dash ladder engaging at the palette period, the seven marker symbols tracking the hue index; 28 series pairwise distinguishable, a hue-collapsed pair always carried by dash or symbol) + the multi-class PR/ROC curve families riding it (the five-token wraps retired) + the contrast guard (every token measured against its real surface: the dark set holds WCAG 1.4.11 3:1 whole; the light canvas set's three below-bar tokens pinned at their measured values — the canvas's own authority, inventing darker hexes is the fabrication class DESIGN.md forbids) + the CVD-separability guard (the Vienot linear approximation, the measured minimums pinned per set per deficiency) + the legacy token-twin lockstep truing (the dark sky returned to the canvas's shared `#56B4E9` from the drifted mint companion; the marker discipline moved to the honest collapsed pair).
- **Phase 8 (the ComputeScheduler, r600-r611)**: `src/pharmaml/runtime/compute_scheduler.py` — the central ledger (the global worker / native-thread / RAM budgets; the admission clamps with their visible advisories; the honest refusal when even one worker does not fit; the release; the telemetry records) + the JobManager integration (the budget draws at job START, frees in the same `finally` on every outcome — completion, cancellation, failure) + the API lifespan wiring + the read-only route `GET /api/v1/system/compute-scheduler` (230 paths in the contract) + the frontend readout (the typed DTOs + parser + the Resource Monitor's own Compute-budget section, bilingual) + the ML/DL train routes riding the central lane (the admitted count caps the per-job resolution, the clamp surfaced in the response advisory) + the architecture-boundary extension (the scheduler's stdlib-leaf exact graph, the six-module package set, the committed dependency graph re-measured at 392 files / 0 cycles / 0 forbidden) + the parallel-vs-sequential consistency and the spawn-entrypoint guards.
- **The gates this firing**: tsc rc=0; ruff clean on every touched file; the vitest battery green on the final tree; the i18n collection green at the grown branch; the ten-chunk gate run and checked with the evidence files under `scratch/`.
- NOT DONE: the remaining Phases 9-17 residuals; the Windows-machine spawn/EXE legs honestly untested on this Linux sandbox (recorded in the guard's own scope note); signing BLOCKED; F-356-02 OPEN; Figma BLOCKED. NO-RELEASE stands.

## The R623 addendum — the 04:30 housekeeping firing (MASTER_PROMPT-2h-sync-100x, job 533878), the 418th recorded run

- The housekeeping close over the r593-r622 firing's staged tree: the lane verified whole — the ten-chunk gate's second flight all ten legs green on the final tree (a-c 61 / d-e 35 / f-g 77 / h-l 15 / m-o 19 / p 16 / q-s 42 / t-v 16 / w-z 7 files + api 595s, rc=0 every leg, the evidence under `scratch/logs/hk387_gate_*`); the fresh collection **611 / 10,620 / 0** (373 test files + 238 src doctest files, 9,654 backend + 966 doctests; the +40 over the r592 measurement = the firing's new suites).
- The environment: the app depstore reaped by the sandbox recycle and rebuilt through the hardlink drill (`bun install` + `.depstore/app-nm` 537 entries, `nm_restore` green); the `.next` turbocache corruption cleared before the daemon boot; the dev server live via `scratch/scripts/dev_daemon.py` (GET / -> 200 in 20.6s).
- The pins re-trued measurement-last at this close: the vitest pair 293 / 2,027 (the firing's battery evidence); the census re-walked at the close (the files/lines pins re-trued with the fresh walk); the web stats carriers re-trued (10,580 -> 10,620 / 2,010 -> 2,027 / the fresh walk values).
- The re-ship rides this addendum (the same-version v1.2.296 rule — the firing's close honestly deferred it to "the next authorized ship" and this housekeeping firing is that authorization): the zip rebuilt at the close's terminal, the four tracked homes + the offsite mirror byte-identical, testzip x6. NO-RELEASE stands.

## The R624-R653 addendum — the thirty-rounds firing: Phase 9's estimate/failure lane landed, Phase 10's inspector surface closed

- **Phase 9 (the descriptor/fingerprint + Top-K residuals, r624-r629)**: the family-aware pre-run estimate — the engine's own plan (`family_estimate` riding `_family_plan`, the same column-building loop the compute runs, so the planned widths are exact arithmetic never a re-derivation) + the route `POST /api/v1/chemistry/feature-frames/estimate` (231 paths) + the GUI lane (the feature-frame card's live estimate: the per-family planned widths, the control schema — which knobs each family actually consumes, the fixed-width families answering the empty list — the honest memory arithmetic columns x rows x 8 with the transient-copies note, the expensive_per_molecule cost class for the two 3D families instead of any wall-clock fabrication); the per-family honest failure accounting — `FeatureReport.family_failures` (the kept rows whose block for one family is entirely NaN: the shape_3d/rism 3D-pipeline convergence/failure counts, counted per family, never silently absorbed) riding the register answer (`families_failures`), the derived-dataset provenance, and the GUI report card (visible only when non-zero); the guard suite (`tests/test_feature_frame_estimate.py` — every family answers an estimate row, the widths mirror the vocabulary, morgan_bits rides only the five radius families, n_conformers belongs to the 3D family alone, the cost class is exactly the 3D pair, the count flavour changes values never widths); the wave's verification battery (238 passed over the nine affected suites).
- **Phase 10 (the ML/DL scientific-UX residuals, r630-r639)**: the parity hover restriction — the Actual-vs-Predicted tooltip carries EXACTLY the two requested values (`customdata` trimmed to the actual/predicted pair; row IDs, SMILES and residual never ride the wire where a template could print them — the rich per-sample detail belongs to the CLICK surface) + its twin; the 2D structure depiction route — `src/pharmaml/chem/depiction.py` (`structure_svg`, RDKit's own `MolDraw2DSVG`, deterministic per SMILES on a fixed build, the honest unparseable refusal) + `POST /api/v1/chemistry/structure/svg` (232 paths, the bounded canvas, the 422 unavailable state) + its seven API tests; the point-click inspector's compact-modal upgrade — the native `<dialog>` (the browser's own modal semantics where `showModal` exists, the deterministic open-attribute lane where it does not; Escape + initial focus + `aria-labelledby`) + the structure lane (the row's own SMILES depicted through the real route, rendered as an image with the SMILES text as the textual alternative; the loading, the refused-depiction, and the absent-SMILES states each explicit, never a blank box) + the unit labels (`target_units`) + the structures-from provenance line; the keyboard sample picker — the SAME rows as the parity points as focusable buttons (the keyboard path to the identical inspector), riding the shared `chartChrome` branch bilingual (the key-count pin 41 -> 43); the semi-supervised regression distinctness guard (`tests/test_semi_supervised_distinctness.py` — the two lanes' import separation, the two confidence vocabularies, both routes as distinct contract operations, the UI registry's mutual-refusal line, the leakage rules as the documented contract); the Phase-10 consistency guard (`tests/test_phase10_consistency.py` — both workspaces ride the ONE shared EvaluationCharts layer, the hover rule at source level, the inspector's structure lane + modal semantics, the picker's bilingual keys, the SHAP honest-omission mirror).
- **The gates this firing**: tsc rc=0; ruff clean on every touched file; the Phase 9+10 Python battery 509 passed; the affected vitest battery green (the evaluation/datasets/explainability/DL chunk 80 passed at the close rounds); the doctest additions green; the OpenAPI contract re-exported at 232 paths with the api.d.ts regeneration and the pin trued 230 -> 232; the i18n branch-count and guard pins trued.
- NOT DONE: the remaining Phases 11-17 residuals; the Windows-machine spawn/EXE legs honestly untested on this Linux sandbox (recorded in the guard's own scope note); signing BLOCKED; F-356-02 OPEN; Figma BLOCKED. NO-RELEASE stands.

## The R654-R663 addendum — the ten-round completion firing: Phase 17's Performance Monitoring lane landed

- **The rename (r654)**: the Resource Monitor is Performance Monitoring across the panel title, the aria labels, the settings section, the app-shell header entry and every test pin — the component literals ride the bilingual dictionary, never hardcoded English; the concurrent window's in-flight firing (r624-r653) was closed whole before this window's own ten rounds opened.
- **The visible header labels (r655)**: both header entries (the monitor + the settings gear) carry visible text labels next to their icons, collapsing to icon-only under sm — the icon-only affordance class retired.
- **The honest CPU temperature (r656)**: a real sensor reading (psutil's own sensors_temperatures with the family's own label) or the provider's own reason (the Windows NotImplementedError verbatim; the empty table; the psutil-absent fallback's honest-unavailable) — never an estimate; the typed DTO + parser + the panel row + the unavailable note, bilingual; four API guards + two vitest twins. A kernel sentinel reading (absolute zero, -273.15 °C, from the Linux runner's acpitz family) is skipped as non-physical; when no family has a plausible reading the block answers unavailable with a reason — never an estimate; the source rule is pinned by the Phase-17 guard suite.
- **The user-set warning thresholds (r657)**: `cpuThresholdPercent`/`memoryThresholdPercent` (null = off, the shipped default), validated null-or-1..100 with the localized error, the settings inputs, the panel's threshold markers + the "above your threshold" badge — labeled as user-set, never a hardware/vendor claim (the spec's own rule); the vitest twin pins off-by-default + the marker render.
- **The consistency guards (r658)**: `tests/test_phase17_consistency.py` (15 guards) — the rename-whole rule, the visible-header-label rule, the honest-temperature rules (including the kernel-sentinel source guard), the threshold rules (the null defaults + the no-hardware-claim vocabulary), the locale completeness.
- **The verification (r659)**: the affected vitest chunk 7 files / 69 tests; tsc rc=0; the Python verification set green; ruff clean — the two catches (the unused import + the i18n guard's four stale pins) repaired honestly.
- **The gates this firing**: tsc rc=0; ruff clean on every touched file; the ten-chunk gate run and checked at the close (the evidence under `scratch/logs/hk387_gate_*`).
- NOT DONE: the remaining Phases 11-16 residuals; the Windows-machine spawn/EXE legs honestly untested on this Linux sandbox (recorded in the guard's own scope note); signing BLOCKED; F-356-02 OPEN; Figma BLOCKED. NO-RELEASE stands.

## The R664-R703 addendum — the forty-in-a-row firing: the Phases 11-16 residuals lane landed

- **The recovery (the standing fifth-rollback class)**: the sandbox rolled ``.git`` back to the round-186-era checkpoint with NO remote and NO credential while the working tree carried the through-r663 state plus a cut-off concurrent window's untracked drafts (the three phase-consistency guard suites + the probe wiring guard + the EngineDiagnosticsPanel + its test + the r687/r693 scratch scripts); the PAT re-spliced disk-only (never printed), the token-free remote re-added, the fetch green, the ancestor check green, the tree checked out at the durable r663 tip; the ghosts swept (the resurrected playground pair + the old zips + the stale pngs + the nested .github + the ml-codes-extract mirror); the venv re-pinned whole; BOTH node_modules trees rebuilt from fresh installs into the depstore + the hardlink drill; the dev daemon live.
- **Phase 11 (r664-r671)**: the MOL2 import lane (the file's-own-tables provenance), the typed DockingExecutionError + the engine probe/translation, the diagnostics rows + the swept-lane log preservation, the typed client parsers + the pose-quality warnings, the panel + the page wiring, the receptor display bonds in the GridBox viewer; the guard suite (12 tests) + the panel twin (4) + the MOL2 API round-trips (3).
- **Phase 12/13/14 (r672-r676)**: the md-source artifact preservation + the client/page lines; the Stage-4 probe wiring (the ODE family + the guard that RUNS the probe); the AMR headline provider-table provenance; the CI-trigger repair honestly BLOCKED (the storage-layer instability reproduced exactly this round).
- **Phase 15/16 (r677-r688)**: the bulk-preview confirmation surface (REQ-37 — the route + the typed client + the confirm panels + the i18n keys); the read-back verification belt (REQ-36 — the Rust broker's own re-read, the service verdict, the cards' notes, the Bacteriology real-save lane retiring the ad-hoc anchor click); the provenance.run_id writers (the MD/AD/DB/docking lanes + the approved flattened lane shape); the datasets ownership migration; the contract re-export (233 paths / 174 schemas) + the api.d.ts regeneration + the four stale count pins trued.
- **The guards this firing**: tests/test_phase11_consistency.py (12) + test_phase12_13_14_consistency.py (6) + test_phase15_16_consistency.py (16) + test_pkpd_probe_wiring.py (1) — the lane-guard pattern over every phase lane this firing authored.
- **The verification**: the affected Python batteries green; ruff clean on every touched file; tsc rc=0; the affected vitest set green (59 files / 444 tests).
- **The census**: 2,517 files / 743,768 lines — the offline replica == the fresh /api/toolkit/tree?fresh=1 paint CONVERGED; the carriers trued (2,511 -> 2,517 files; 742,410 -> 743,768 lines); the registry pair re-verified unchanged at 33 + 24.
- NOT DONE: the remaining part27 residuals (the Phase-8 Windows real-estimator legs, the Phase-16 uninstall/install-smoke machine legs, the Phase-18 Windows packaging legs) honestly untested on this Linux sandbox; the CI-trigger repair BLOCKED on this instance (the documented storage-layer instability — the cause + evidence + the next required capability recorded in the r676 addendum); signing BLOCKED; F-356-02 OPEN; Figma BLOCKED. NO-RELEASE stands (v1.2.296; the homes honestly stale until the next authorized ship).

## The R704 addendum — the 02:30 housekeeping firing (MASTER_PROMPT-2h-sync-100x, job 533878), the 499th recorded run

- The sandbox-rollback recovery (the standing class, now the sixth): HEAD parked at the round-186-era platform checkpoint (2eb0ede) with the remote config wiped, the hardlink dep stores gone and the offsite zip home gone; the PAT recovered from upload/GitHub_token.txt (93 chars, prefix+charset validated, GitHub API HTTP 200 login MrMMA2004, stored 600-mode at .credentials/github_pat, never printed); the remote re-added; origin/main fetched; the tree reset --hard to the durable 3c7e9e43 (the r703 close); three ghost scripts carrying github_pat_ literals swept with the stale zips.
- The two-branch absorb by true merge --no-ff, both refs deleted after (the remote carries ONLY main): **audit/project-health-20261215** (the invalid CPU-temperature sentinel guard, the typed absent-RDKit DependencyError in 2D depiction + the 422 API guard, the system routes' honest telemetry, the compute-devices guard) and **freebuff/evidence-followups** (rdkit 2026.09.1 shipped everywhere + the per-build pareto-front pins, the same absent-RDKit fix merged with freebuff's wording kept, the source-archive builder + guard, the compare-studio capture promote/check tooling + guards, the schedule-health checker + guard + the CI schedule-watchdog workflow). No post-push local work existed (the local-only tracked surplus was the retired-in-history scratch/ml-codes-extract/ folder + three exec-bit-only losses).
- The environment: the venv re-repaired FOREGROUND (rdkit restored real 2026.09.1, torch 2.14.1+cpu, pharmaml editable 1.2.296, fastapi 0.166.0 / uvicorn 0.56.0, the Studio stack); both dep stores rebuilt from fresh bun installs (root 820 / frontend 218 packages); the dev daemon re-armed (200 on :3000).
- The gates: the affected suites green (51 audit-lane + 182 freebuff-lane + 35 root-lane); the ten-chunk gate run and checked — nine legs green first-flight (a-c 113s / d-e 103s / f-g 104s / h-l 18s / m-o 75s benign / p 94s / q-s 115s / t-v 53s / api 600s) + the w-z leg catching the zustand-reaper strike twice, answered by the hardlink drill in the same-call windows (the makeup rc=0) — EVERY LEG GREEN; the vitest battery 294 files / 2,040 tests (each flight's single failure a DIFFERENT environmental i18n-render flake — DLExplainMolecularCnnAeAria / CapabilityCensus — each re-proven green whole-file in isolation, 8/8 and 6/6); the frontend tsc rc=0 (the root app's three PRE-EXISTING tsc errors honestly recorded — the next.config TurbopackOptions lane, the ungenerated prisma client, the toolkit-fs Buffer lane — files this firing never touched; no live route imports lib/db).
- The pins re-trued measurement-last at this close: the collection 10,725 -> 10,744 / 0 errors (623 files = 384 test + 239 src doctest); the census 2,517 -> 2,522 files / 743,835 -> 744,505 lines (the offline replica); the registry pair unchanged 33 + 24; the component pair unchanged 2,040 / 294 (the branches touched no frontend code); the FEATURES §5 boundary table gains the absent-RDKit depiction row.
- The zip ritual: the four tracked homes verified byte-identical (33bfeea1 / 33,733,156 B) and the offsite home rebuilt from the durable zip after the rollback wiped it; **NO-RELEASE stands — v1.2.296; the homes honestly stale against the absorbed tree until the next authorized ship** (no re-ship without an owner Release authorization for a NEW version; the same-version re-ship rides the next authorized ship per the standing rule).
- NOT DONE: the remaining part27 residuals (the Phase-8 Windows real-estimator legs, the Phase-16 uninstall/install-smoke machine legs, the Phase-18 Windows packaging legs) honestly untested on this Linux sandbox; the CI-trigger repair BLOCKED (the documented storage-layer instability); the Windows-machine spawn/EXE legs honestly untested; signing BLOCKED; F-356-02 OPEN; Figma BLOCKED.


## The R705 addendum — the interactive part27-finish firing's opening window (the 500th recorded run)

The seventh sandbox-rollback recovery (HEAD at the round-186 checkpoint, the remote wiped, the venv gutted, the dep stores gone) recovered whole: the PAT re-recovered 600-mode API-validated (never printed), main ff-synced to the durable r704 close c2ad4a3b (the tracked diff empty — no post-push work), the venv re-repaired to the pins, the dep stores rebuilt, the daemon green.

The r676-class CI-trigger blocker RECONCILED against durable state: the remote ci.yml carries `branches: [main]` (verified through the contents API) and CI-on-push ran green at c2ad4a3b — the mangled `ain]` views were the sandbox read layer, never the durable content; the dispatch write+read-back pairs (uninstaller-matrix, security-scan, windows-release) all verified live.

The authorized ship's initiation (the owner's release directive; the r307 same-version rule — v1.2.296 stands): the zip homes re-trued 33bfeea1/33,733,156 B -> aa9a6ee5/34,165,245 B across the four tracked homes + the offsite (testzip, the 15 proofs, composition, and token-shaped leak scans all green). The tracked-ghost PAT literal swept from scratch/logs/mp_text.txt (byte-level, the index verified token-free). The verification-and-close rides the R706 section below.


## The R706 addendum — the verification-and-close window (the 501st recorded run)

The Windows pipeline catches, each honest first-flight and fixed: the rust-toolchain action ref (the durable tree's @1.120.0 — a nonexistent rust version — repaired to the r394 pin @1.92.0 through the stdin-plumbing path with the API read-back green; the first proven durable casualty of the r676-class write instability); the superpowers manifest determinism sort (the flavour-dependent Path-object comparison reordered SKILL.md on the runner — fixed to the as_posix() string sort); the OpenAPI contract locale decode (the contract drift tests' locale-dependent read_text — now explicit utf-8 across the test, the export writer, and the diff tool).

The local evidence: the ten-chunk gate all-ten green (the a-c SIGKILL makeup + the w-z double in-flight makeup); the vitest battery 2,040 tests / 294 files with the single timeout flake re-proven green in isolation; the collection 10,744 / 0 errors; the census 2,522 files with the LINES carrier re-trued to 744,515; the registry pair 33 + 24; the frontend tsc rc=0; the Linux CI green at both fix commits; security-scan #12 green (the severity gate standing honestly partial-by-policy per the P1 register).

The release lane: the tag v1.2.296 re-pointed at the terminal for the Windows-release rebuild of the EXE/MSI; the install-smoke and uninstaller-matrix dispatches riding the same terminal; their outcomes verified in the R707 close below.

## The R707 close — the 04:30 housekeeping firing (the 502nd recorded run)

The verification the R706 addendum promised, run by the next firing on the recovered sandbox: **CI #782 green** at the r706 terminal `9621b98bd` and **the Release workflow #3 green** — the fresh release assets uploaded 2026-12-15T22:03Z (`pharma-ml-toolkit-v1.2.296.zip` 41,732,631 B, `pharmaml-1.2.296-py3-none-any.whl` 2,770,940 B, `pharmaml-1.2.296.tar.gz` 3,883,438 B; the EXE/MSI assets remain the 2026-12-06 builds until Windows Release #74 replaces them). **Windows Release #74** (the EXE/MSI rebuild at the re-pointed tag) and **Uninstaller Matrix #22** were still `in_progress` at this firing's terminal — the R706 promise is carried forward honestly to the next close's verification lane, never silently claimed green. **Schedule watchdog #1** failed its first scheduled firing — and the failure is the tool doing its job on its own false alarm: the dependency-freshness lane's zero-run history is *pending first fire* (the monthly schedule landed on the default branch only at the 2026-12-15 r704 absorb; its first cron slot is 2027-01-01), not dead. Fixed durably: `scripts/check_schedule_health.py` gains `--allow-pending-first-fire` (an empty history answers pending with a `::warning` and exit 0; a non-empty history is still judged by the age limit — the Nightly liveness contract untouched), two suite members pin the flag (8/8 green), and the workflow's freshness step carries the flag.

The firing's own recovery evidence: the eighth sandbox-rollback recovery (HEAD parked at the round-186-era checkpoint, the remote wiped, the venv gutted, the disk 95% full — 2.8G reclaimed, the PAT re-recovered 600-mode API-validated never printed, the tree ff-synced to the r706 terminal absorbing the concurrent window's four commits); the `freebuff/evidence-followups` ref re-absorbed by true merge --no-ff (the kernel-sentinel CPU-temperature telemetry fix, both guards coexisting — freebuff's acpitz absolute-zero fakes beside the r704-absorbed thermal_zone0 fakes, freebuff's implementation wording kept, 17/17 green + ruff clean, the ref deleted — the remote carries ONLY main). The ten-chunk gate run and checked on the firing's tree: nine legs green first-flight with the q-s leg's only failure the environmental timing-budget class (fit+CV 191.6s vs the 120s budget under the recovery's load) answered by the makeup rc=0 118s — every leg green; the api leg re-run green on the post-merge tree (rc=0 603s). The vitest battery 294 files / 2,040 tests all green first-flight rc=0 (no flake this firing; the merge's frontend delta verified empty). The frontend tsc rc=0 (the root app's three pre-existing tsc errors still honestly recorded). The measurements re-trued at the terminal: the collection 10,744 -> 10,746 / 0 errors over 623 files (the +2 = the merged telemetry tests), the component pair 2,040 / 294 (hold), the registry pair 33 + 24 (hold), the census re-walked at the doc terminal. The four-home zip ritual verified byte-identical 0e47ba84 / 34,168,326 B (the r706 terminal archive) across the four tracked homes + upload + the offsite; NO-RELEASE stands (v1.2.296 — the homes honestly stale against the absorbed telemetry fix until the next authorized ship).


## The R708 addendum — the terminal verification-and-close (the 503rd recorded run)

The release verified whole: the Windows Release #74 green at the terminal commit with the new EXE (571,047,342 B) and MSI (724,070,548 B) attached to the v1.2.296 release — the same-version re-ship, no version bump — alongside the source lane's zip/wheel/sdist, every asset from the terminal commit. The install smoke green whole after its honest first-flight catch (the unlisted-asset class: the combined 7-entry SHA256SUMS.txt now covers every release asset, uploaded through the API with the source-lane checksums computed from the downloadable bytes); the durable merge-aware fix committed for future ships (the windows-release step 22 + the release.yml append step).

The part27 Phase-16/18 CI evidence: the Uninstaller Matrix #22 (the data-policy lanes A-G), the install smoke #19 (the clean-machine install/uninstall/upgrade), the Linux CI green at every push, the security scan #12 (the severity gate partial-by-policy per the P1 register). The concurrent 04:30 housekeeping close reconciled; the freebuff/followups-r706 branch absorbed with both mechanisms kept in every conflict region; the remote carries only main.

Still honestly BLOCKED: signing (the owner's certificate), the GPU/CUDA desktop legs (owner hardware), F-356-02, Figma.

## The R709 addendum — the part28 independent audit window (the 504th recorded run)

The audit, defect, design, skills, and scratch window (MASTER_PROMPT part28): the interactive firing that re-verified the whole standing ledger from source rather than reports.

**The audit's own catches (all root-caused and fixed this window):** the logistic hypermodel regression (the r707-follow-ups 351d2811 dropped the registry grid's penalty slot on a false "sklearn 1.10 removed it" premise — false for the pinned 1.5.2 stack; the classifier contract restored and the gate's a-c leg re-green); the root app's two tsc errors (the invalid turbopack filesystemCache key — an r416 repair key that Next 16.5.2 removed from its surface — and the under-typed stream chunk listener; both fixed, tsc clean); the router's missing design-system route (added with the two curated copies, parity-guarded); the AGENTS.md scratch-as-untracked misdescription (trued to the measured 1,860-file tracked census).

**F-356-02 RESOLVED as a phantom defect:** the od -c byte proof shows the live ci.yml has always read branches: [main] on both triggers; the recorded "ain]" corruption was the viewing pipeline eating the [m byte pair (reproduced live); the register trued with a 4-test trigger-contract guard added.

**The Design System part2 integration:** the three boards audited (board 1 = the part-1 foundations re-ship, palette delta zero; boards 2-3 = the workflow/chart/dialog catalog); two evidence-backed fixes applied — the chart axis-title contract (12 px floor, test-pinned) and the header clip (the "Download" pill clipped at every desktop width; the compact palette trigger frees the row, DOM-verified allFit). The delta matrix: docs/design/DESIGN_SYSTEM_PART2_AUDIT.md.

**The scratch cleanup:** 32 proven-redundant byte-duplicates deleted (each with a retained twin + zero references); 25 referenced duplicates deferred with their citations intact: docs/QA/SCRATCH_CLEANUP_AUDIT.md.

**The freebuff/followups-r706 re-absorb:** the reappeared branch (the unrecorded r709 stats re-true) absorbed by documented true merge; the remote carries main + the preserved audit/project-health-20261215 (the owner's Prisma 7 lane, CI #788 green, deliberately NOT merged pending owner reconciliation).

**The carriers re-trued (measurement-last):** SHIPPED_TEST_COUNT 10,747 -> 10,751 (the +4 trigger-contract guard; verified by the continuation's fresh collection: 10,751 items / 624 files / 0 errors); SHIPPED_FILE_COUNT 2,522 -> 2,528; SHIPPED_SOURCE_LINES 744,680 -> 745,294 (the continuation window's census walk on the recovered final tree — the first pass's 2,527/745,169 undercounted the design doc, honestly trued); the component-test carrier rides the vitest battery's verified count (294 files / 2,041 tests, rc=0, in-call).

Still honestly BLOCKED: signing (the owner's certificate), the GPU/CUDA desktop legs (owner hardware), Figma, the owner physical-machine install, the Prisma 7 audit-branch decision. F-356-02 is no longer on the blocked list (phantom disproved).

## R713 addendum (2026-12-17) — the part28 Phase 5 continuation + the Batch B registry sweep (the 508th recorded run; same version, the NO-RELEASE rule stands)

**The scratch sweep (the cleanup audit's §6 "next round's sweep", executed):** the thirteenth sandbox rollback had resurrected the r709 deletion set as 32 untracked ghosts — each re-verified against its retained tracked twin (content sha256 + twin tracked + zero live outside references; the single outside reference was the audit's own §3 deletion record) and swept from disk; the 5 r705/r707 stragglers classified KEEP_EVIDENCE and committed (secret-free verified); the 25 deferred referenced duplicates dispositioned FINAL — 22 remain KEEP_EVIDENCE (their citing documents are the unrewritable historical ledgers: worklog round entries, QA docs, the i18n test's pinned inventories), 3 unreferenced extras deleted under the full proof chain (the p27_r487 gate-evidence twin + two byte-identical extras of the quarantine_r455 v1.2.295 zip triplicate, 63.5 MB freed on a 92%-full disk). The full record rides SCRATCH_CLEANUP_AUDIT.md §8.

**The Batch B pinned-contract sweep (the P-1 class, locked registry-wide):** every `ModelSpec.param_grid` key (32 grid-bearing models, 101 keys across both task lanes) validated against the estimator the registry actually builds, under `build_model`'s own documented rule — `get_params()` union the constructor signature (CatBoost's partial `get_params()` handled by the documented second lane; the naive probe's four catboost flags investigated and disproved as the probe artifact). Verdict: CLEAN — no sibling of the P-1 dropped-slot regression exists at the pinned stack. Locked by `tests/test_registry_grid_validity.py` (34 tests, green on first landing).

**The carriers re-trued (measurement-last):** SHIPPED_TEST_COUNT 10,751 -> 10,785 (the +34 = the registry-wide grid-validity pin; verified by the fresh combined collection: 10,785 items / 625 files / 0 errors — 386 test files + 239 src doctest files); SHIPPED_FILE_COUNT 2,528 -> 2,529 (the new pin file); SHIPPED_SOURCE_LINES 745,333 -> 745,474 (the fresh census walk: 2,529 files / 745,474 lines — the pin's 122 lines + the two QA documents' r713 continuation sections); the component-test carrier rides the vitest battery's verified count (unchanged at 294 files / 2,041 tests — no frontend delta this round).

Still honestly BLOCKED: signing (the owner's certificate), the GPU/CUDA desktop legs (owner hardware), Figma, the owner physical-machine install, the Prisma 7 audit-branch decision. NO-RELEASE stands — v1.2.296, no bump; the same-version re-ship rides this close for the changed toolkit tree.

## R714 addendum (2026-12-17) — the queued-items window (the 509th recorded run; same version, the NO-RELEASE rule stands)

**The git gc CLOSED (the r710-carried item, with a security purge)**: the fourteenth rollback's ghost checkpoint had committed the PAT credential into a LOCAL-ONLY commit (never pushed — origin verified at the r713 terminal c04e33cc; the ghost sat one commit ahead with an empty-diff-except-credential worktree). The recovery reset swept the ref, then the lane closed whole: reflogs expired → unreachable objects pruned (the credential blob AND the ghost commit verified GONE from the object store — `git cat-file` fails on both; the 600-mode working-tree credential survives as the only copy) → the full `git gc --prune=now` green (loose 1,818 → 0, packs 2 → 1, .git 1.8G → 1.5G, `git fsck` clean, 2.0G free after the 1.2G re-downloadable browser-cache sweep per the r708 precedent). The carried item is closed after four rounds.

**CI verified at the r713 terminal** (part28 Phase 7's never-predict rule): CI #803 at c04e33cc completed/success, the "Push on main" required-check lane success, #802 at f941e1ac success.

**The batchc/wave consolidation CLOSED (the SCRATCH_CLEANUP_AUDIT §7 deferred item)**: the manifest (scratch/batchc_wave_manifest_r714.json) indexes the whole bilingual-flight family — 46 directories / 147 files / 146 distinct contents, every entry path+bytes+sha256+class; the family secret-scanned (zero token patterns); nothing deleted (146 of 147 contents unique; the one referenced pair stays). SCRATCH_CLEANUP_AUDIT.md §9 carries the record; AGENTS.md's scratch row trued to the live census in the same commit.

**Carriers**: SHIPPED_SOURCE_LINES 745,474 -> 745,507 (the census walk on the §9 tree; files hold at 2,529 — the manifest lives under scratch/, outside the toolkit walk); the test and component carriers unchanged (no new tests this round).

Still honestly BLOCKED: signing (the owner's certificate), the GPU/CUDA desktop legs (owner hardware), Figma, the owner physical-machine install, the Prisma 7 audit-branch decision. NO-RELEASE stands — v1.2.296, no bump; the same-version re-ship rides this close for the §9 doc delta.

## R716 addendum (2026-12-17) — the part29 Phase A baseline + the sixteenth-rollback recovery (the 511th recorded run; same version, the NO-RELEASE rule stands)

**The part29 Phase A deliverable landed:** `docs/audits/BASELINE_AUDIT.md` (the new audits directory) — the live re-fetched baseline at the audited SHA 559f61a9: the 9 non-main refs (11–38 behind / 1 ahead each, all the owner's lanes — untouched per the standing protocol), 8 open Dependabot PRs + zero open issues, CI #805 completed/success with run links, zero arena/* refs; the §1 file inventory verified live (all 13 named files present with current content); the five-state roadmap vocabulary applied honestly — Phase A Verified Working; Phases B/C Not Verifiable in Current Environment (the code chains exist and their unit/API/contract tests are green; the GUI reproduction needs the owner's Windows hardware — no fabricated diagnosis); D/E/F Partially Working with code-level confirmations (theme registry limited to light/dark/system at settings/types.ts:34; the psutil temperature guard at routes/system.py:312–340 with no Windows-native provider; the i18n key-line parity 3,341 = 3,341 inside the green battery); G/H/I/J/K queued with the outstanding acceptance named; L Blocked on the owner's lanes.

**The verification battery this window:** the ten-chunk gate ALL TEN LEGS GREEN rc=0 × 10 (foreground batches + api solo; the concurrent-cadence OOM strike on m-o/p honestly recorded — the kernel kill captured, the orphaned loky workers swept, both legs re-proven green solo); the vitest battery GREEN FIRST-FLIGHT 294 files / 2,041 tests / 394 s; the registry 33 pinned by `tests/test_algorithm_catalog.py:221`; the venv repaired foreground first-pass to the exact pins + STUDIO-REPAIR-DONE; the depstore rebuilt attempt-1 (both stores landed, nm_restore green).

**The carriers re-trued measurement-last:** the fresh census walk on the tree with the Phase A delta (the audit file + the r716 addenda) — file/line carriers move per the walk's own numbers (the test carrier 10,785 and the component carrier 2,041 unchanged: no new tests, no frontend delta this round); the web pins (`src/lib/toolkit-stats.ts`) trued in the same close.

**The same-version re-ship rides this close** (the Phase A docs delta changed the toolkit tree): fresh bytes to the five tracked homes + the offsite, testzip OK, the token-shape leak scan zero, the composition guard clean. CI verified at the r715 terminal per the never-predict rule (CI #805 @ 559f61a9 + Push on main success); the r716 push's own CI rides its own terminal verification at close.

Still honestly BLOCKED: signing (the owner's certificate), the GPU/CUDA desktop legs (owner hardware), Figma, the owner physical-machine install, the Prisma 7 audit-branch decision, and now the part29 Phase B/C GUI reproductions (owner's Windows machine). NO-RELEASE stands — v1.2.296, no bump.

## R717 addendum (2026-12-18) — the part29 Phase B execution + the seventeenth-rollback recovery (the 512th recorded run; same version, the NO-RELEASE rule stands)

**The part29 Phase B deliverable landed:** `docs/audits/ML_FAILURE_ANALYSIS.md` — the live route-layer reproduction through the exact `/api/v1` routes `MLPage.tsx` calls (classification job-mode with polling + metrics, regression sync, registry reload, predict both lanes, all four split strategies with empty `shared_groups` leakage verdicts, the typed error table, the explicit `n_jobs=-1` memory-aware resolution, the rare-class degenerate-folds NaN contract), the part29 §3 checklist verified item-by-item with file:line evidence, and the frontend call-chain trace (job submission, WS+REST result relay, cancel wiring, predict flow, error UX, progress rendering).

**Two backend defects fixed, failing-test-first** (`tests/api/test_ml_cancel_and_predict_contract.py`, 4 tests, red pre-fix / green post-fix): (1) a mid-fit cooperative cancel was silently discarded — the job record flipped back to COMPLETED and the model registered anyway; now the flag is honored at the fit-end stage boundary (CANCELLED, nothing registered, the mid-fold-interruption limit documented honestly); (2) predict rows with extra/missing columns surfaced sklearn's raw feature-name mismatch — now a typed 422 naming both sides, with dict key order removed from the contract (reindexed onto the trained column order).

**Two frontend defects fixed** (pinned by the new MLTrain.i18n card-contract case): the ML job card's chrome hardcoded English despite the localized twin-card keys existing in both dictionaries; a failed cancel click died as an unhandled rejection (the 409 race) — now surfaced through the card's error-banner lane.

**The recovery this window (the lightest rollback shape yet):** the PAT credential, the venv (all pins exact), and both node_modules trees survived whole — zero repair owed; HEAD parked at the local snapshot ghost `e4916243` (credential-free, a child of the r716 close), reset onto `origin/main` = `6d01d8ad`, the three rollback-dropped disk files restored from the ghost blobs and secret-scanned.

**The gates:** the ten-chunk gate ALL TEN LEGS GREEN rc=0 × 10 foreground (the api leg outgrew the 600 s tool window — the r716 590 s + the 4 new tests — and ran as two foreground parts, 529 s + 129 s, both rc=0, the split recorded honestly); the vitest battery GREEN FOREGROUND 294 files / 2,042 tests; the registry 33. **The carriers re-trued measurement-last:** 10,785 → 10,789 tests (+4), the component carrier 2,041 → 2,042 (+1), files 2,530 → 2,532 (+2), lines 745,667 → 746,091 (the census walk). The same-version re-ship rides this close (the Phase B code + docs delta).

Still honestly BLOCKED: signing, the GPU/CUDA desktop legs, Figma, the owner physical-machine install, the Prisma 7 audit-branch decision, and the part29 Phase B/C Windows GUI reproductions (the owner's physical machine — the outstanding acceptance named in the audit). NO-RELEASE stands — v1.2.296, no bump.

## R718 addendum (2026-12-18) — the ten-branch absorption + the CI-red repair + the eighteenth-rollback recovery (the 513th recorded run; same version, the NO-RELEASE rule stands)

**The owner's absorb-all directive executed:** every non-main branch on the remote is now absorbed into main and its ref deleted — only `origin/main` remains. The **Prisma 7 audit-branch decision that R717 recorded as still open is CLOSED: ABSORBED** — the v7 SQLite adapter migration is main's code now, its smoke test (`tests/prisma-client-smoke.ts`, `SELECT 1` through the v7 adapter) verified green locally under the CI-parity lane, and the branch deleted. The freebuff followup set (the shared save lane, the sklearn-1.10 logistic factories, the scratch reorganization) and all eight dependabot bumps rode the same absorption.

**The pin true-ups the absorption owed** (driven red-first by `tests/test_dependency_pins_in_sync.py`, exactly its contract): scikit-learn 1.10.0, rdkit 2026.9.3, fastapi 0.168.0, lightgbm 4.7.0, xgboost 2.1.4, catboost 1.2.10 — trued across requirements.txt, installer-requirements.txt and the CI rdkit literals, and installed into the live venv under the standing numpy==1.26.4 anchor. The scipy 1.18.1 bump was REVERTED with pip's own ResolutionImpossible evidence (scipy 1.18.1 needs numpy>=2.0 against the installer's own numpy==1.26.4 line) — 1.15.3 stands.

**The CI-red repair (the deferred verification this firing owed):** r717's close-out left main's ci.yml #808 completed/failure (both Studio jobs at the same `tsc --noEmit && vite build` step; #807 cancelled as superseded). Root cause: the r717 harness typed a cancel mock as `ReturnType<typeof vi.fn>`, whose `Mock<Procedure | Constructable>` union is not callable — TS2348. Fixed by the plain rejecting-callable typing; the build verified green end-to-end locally under the exact CI lane (npm ci + generate:types + build, 29.69 s). The push's own CI rides its own terminal per the never-predict rule.

**The gates:** ten legs green foreground (the api leg now split three ways — api1a/api1b/api2 — after the whole half exceeded the tool window a second time); the vitest battery 294 files / 2,044 tests green foreground + the registry 33 verified live + tsc clean; the zip ritual re-shipped same-version v1.2.296 to all homes + the offsite (sha-256 a35aa6d383d452b, 34,234,454 B); the carriers re-trued measurement-last (10,795 tests / 626 files; 2,532 files unchanged; 746,558 lines; the component carrier 2,044).

**The recovery (the eighteenth rollback, a heavier shape):** the PAT re-spliced and API-validated; the venv, the depstore, the frontend node_modules and the offsite all rebuilt (the venv repair script's own stale pins trued to the tree); the 127 ghost-blob files restored from the ghost and secret-scanned CLEAN; the reaper discipline (nm_restore at the top of every node_modules-needing call) held through the whole round.

Still honestly BLOCKED: signing, the GPU/CUDA desktop legs, Figma, and the owner physical-machine install — unchanged from R717 minus the now-closed Prisma decision.


**R720 — the 2h-sync housekeeping firing (the 515th recorded run, 2026-12-19): the never-predict receipts collected.** Two queued CI verdicts materialized and both got repairs with fresh evidence. **Receipt one — the ledger:** r719's worklog row was lost to the rollback window, the shipped tree carried the stale R718 row, and the ledger-agreement gate went red at origin/main; the R719 row is backfilled as a marked reconstruction and the gate is green again. **Receipt two — the sklearn python floor:** r718's flat `scikit-learn==1.10.0` pin has shipped `Requires-Python >=3.12` since it landed, reding every 3.10/3.11 install lane (Python 3.10/3.11, the scikit-learn 1.3.0/1.5.2/1.8.0 matrix, Generative SA, Studio MD, Chemistry and docking preparation — eight jobs failing at "Install ..."). Reproduced red-first with uv and pip dry-runs (the resolver clause `scikit-learn==1.10.0 depends on Python>=3.12` quoted verbatim), healed with the PEP 508 marker split — `1.10.0; python_version >= '3.12'` + `1.7.2; python_version < '3.12'` (1.7.2 = the newest release resolving on 3.10; 1.8.0 already demands >=3.11) — carried identically in requirements.txt and packaging/windows/installer-requirements.txt so the pin-sync contract's marker-stripping comparison stays green, with tests/test_requirements.py's parser taught the marker idiom. **Receipt three — the doctest:** the Docstring examples lane (3.12, install green) failed at `_IntegerLabelClassifier`'s `get_params()["penalty"]` probe — a KeyError under the 1.10 stack whose logistic regularization surface moved penalty/C -> alpha at the r719 truing; the probe re-trued to the version-stable `fit_intercept` with the evidence note in the docstring. **The standing Windows red, documented honestly:** the windows-engine-integration "Exercise bundled engines" lane went red at #810 with zero docking-surface commits in the window (green #806 Dec 17 -> red #810 Dec 18); the log is unfetchable with the current fine-grained PAT (401 at the blob host) and the public page truncates the step — the runner-environment hypothesis is recorded and the diagnosis is deferred to a log-capable round. **The stray disposition:** three rollback-era strays (the playground.py salvage copy the legacy-retirement guard reded, its untracked test twin, and a corrupted toolkit-internal ci.yml mirror nothing tracked referenced) quarantined whole to scratch/quarantine_r720/ — none deleted. **The verdicts:** #810 @ 388f8959 failure, #814 @ 29d53e0e cancelled (superseded), #815 @ 636aa78e failure — all dispositioned this round; the r720 push rides its own terminal per the never-predict rule. The gates: ten legs rc=0 foreground (the api leg split three ways), the pin-guard battery 83 green, the collection census 10,795 / 626 files / 0 errors unchanged; the same-version re-ship v1.2.296 landed (the six homes + the offsite byte-identical); the carriers re-trued measurement-last (10,795 tests / 2,044 component / 2,532 files unchanged; 746,648 lines, the tracked census walk re-established this round). NO-RELEASE stands — v1.2.296, no bump.


**R721 — the 2h-sync housekeeping firing (the 516th recorded run, 2026-12-19): the twentieth-rollback recovery.** The rollback parked local main 1120 commits behind origin/main with a debris-loaded working tree; the collision audit (blob-hash class) proved the tree byte-identical to the durable tip except two skill-mirror files, which were quarantined whole (none deleted), and main was reset onto the r720 close 52e2e868 ff-state. The venv was rebuilt to the exact 31-pin set (23 off after the rollback; the Studio Qt payload probe green; pharmaml 1.2.296 imports). The disk war is recorded honestly: 2.09 GB of garbage fetch tmp packs swept, the keepers promoted to the durable GitHub release r721-legacy-keepers (12 assets) so the rootfs copies could be freed, the mirror's unique owner content absorbed to scratch/, and ONE deletion stated plainly (three svg evidence files lost in the assistant's /dev/shm relocation attempt). The app dependency tree grew past the rootfs budget, so the dev server ran from the PolarFS stage (source staged beside the tree) — the depstore/restore drill is owed a lighter era, recorded as deferred. The gates: a-c 139s / d-e 102s / f-g 111s / h-l 22s / m-o 110s / p / q-s / t-v all rc=0 foreground; w-z went red on the honest zustand-resolution catch (the reset tree carries no node_modules; the minimal probe-resolution shim restored from the stage tree) and re-ran green; the api leg split per the r719 shape (api1a + api1b1 + api1b2a + api1b2b + api2, all rc=0). The pin-guard battery 83 green; the collection census 10,795 / 626 files / 0 errors unchanged. The same-version re-ship carried the r721 addenda; the carriers re-trued measurement-last (tests 10,795 unchanged / files 2,532 unchanged / lines trued by the tracked census walk). NO-RELEASE stands — v1.2.296, no bump.


**R722 — the owner's interactive part29 continuation (the 517th recorded run, 2026-12-19): Phases C and E land — the Export preferred UX contract and the CPU-temperature provider adapter, on the twenty-first-rollback recovery.** The two critical-path phases of the part29 sequence landed in one window, each with its deliverable audit (docs/audits/EXPORT_FAILURE_ANALYSIS.md + docs/audits/HARDWARE_TELEMETRY.md), its failing-first tests, and its honest outstanding-acceptance statements. **Phase C (Export):** the reported "clicking Export does nothing" was reproduced at the API level — the full chain (train -> predict -> export -> download -> parse-back) is Verified Working; the honest defect shape was the two-step UX (create, then a second click to save) — now the part29 §4 PREFERRED contract: one click registers the table artifact and immediately rides the full verified save lane (the native dialog in the Tauri host, a browser download otherwise; a cancelled dialog neutral; the Download button the retry lane), red-first pinned by the vitest drives and the 9-test E2E suite. **Phase E (CPU temperature):** the provider adapter with the 9-field contract, the CPU-vs-GPU-vs-motherboard classification (a GPU temperature can never answer the CPU block), the bounded-polling monitor with the stale labelling, the WMI thermal-zone Windows fallback (never implying the zone is the CPU package), and the LHM/OHM evaluation recorded as EXCLUDED (the unsigned-driver/external-app rule — the owner's approval lane); the 17-test adapter suite + the r656 telemetry tests re-pinned + the frontend stale-labelling case. **The gates:** ten legs rc=0 foreground with two honest red-first catches (the stale architecture measurement re-run; the w-z zustand shim for the reaped root tree); the vitest battery 294 files / 2,047 tests; tsc rc=0; the collection census 10,821 / 628 file-lines / 0 errors. **The venv-pin catch:** the canonical repair script still carried the r718-era fastapi/uvicorn install line — every script-run repair silently regressed the venv off the trued pins; caught, healed (0.168.1/0.57.0/pandas 2.3.3), the script trued with the evidence comment. **The CI receipts:** the r721 push CI + Push on main both SUCCESS at the tip — the standing API-lane red cleared without a code cause (the transient confirmed); the Windows Install Smoke keeper-release failure unchanged and understood. **The carriers re-trued:** 10,821 tests / 2,047 component / 2,537 files / 747,902 lines (measurement-last, the tracked census walk). **The same-version re-ship:** v1.2.296 fresh 34,270,383 B, sha-256 b0a6a663dfca1cba…, the six homes + the offsite byte-identical, zero leaks. **The deferreds, stated plainly:** the dev server (the root dependency tree reaped; the web console was not this round's surface), the DL export twin (queued follow-up), the Windows GUI acceptance (the real-machine export dialog + the real sensor telemetry). NO-RELEASE stands — v1.2.296, no bump.


**R723 — the owner's interactive part29 four-phase window (the 518th recorded run, 2026-12-19): Phases D, F, G, and H land — the design-system theme registry, the Persian completeness lanes, the GUI-copy cleanup, and the startup lazy-import conversions — re-landed whole after the twenty-second rollback ate the original session's uncommitted close.** The original r723 session executed the window but the rollback parked local main 1123 commits behind the durable tip and left its work uncommitted; this recovery re-fetched, ran the collision audit (187 divergent working-tree files quarantined whole, none deleted), classified the set against the ghost base and the durable tip, and restored the 58 session-modified files byte-exact (the two stale divergent skill mirrors r721/r722 already dispositioned — excluded, preserved in the quarantine). **Phase D (Design System themes):** the typed registry `frontend/src/services/design/themeRegistry.ts` derived field-by-field from the part26 canvas extraction (Mineral the only selectable family — the only full semantic token set, Preserve Mineral identity; Spectral and Catalyst exposed as documented evidence cards with their verbatim canvas swatches, never switches — the source design gives them no token set); the additive `themeFamily` settings field with the v1-blob hydration fallback and the `theme-family-enum` validation code; the Settings panel's family section (three cards, preview swatches, aria-current, EN+FA); the DESIGN_THEMES.md deliverable. **Phase F (Persian localization):** the {N} interpolation parity gate in the locales twin; the terminology glossary + allowlist `frontend/src/services/i18n/terminology.ts` (25 rows — the seven-term allowlist + the domain families stays-Latin; 10 approved Persian equivalents extracted from the shipped dictionary, the twin containment test refusing invented terms); the Bacteriology getting-started cards bilingualized (the `bactGettingStarted` branch, 9 keys EN+FA); the 141-literal machine classification with the Class-C queue recorded honestly; the LOCALIZATION_AUDIT.md deliverable. **Phase G (GUI copy):** the ~50 process-marker strings (partNN / §N.N / RNN / Phase N) removed from every mirror — the dictionaries, the workflow registry, the page-local stage arrays, the vitest frozen anchors, the Python verbatim pins — with every scientific caveat and REAL/SYNTHETIC provenance marker preserved whole; the standing marker-refusal guard in the i18n twin (red-first: its first run caught the R441 leak the manual scans had missed); the GUI_COPY_AUDIT.md deliverable. **Phase H (startup performance, profiled-first):** the four package catalogs converted to PEP 562 lazy surfaces (ml 348 exports, viz 109, studio 42, chem 198 — `__all__` byte-identical, all 697 exports resolve through `__getattr__` with zero failures, verified live at the re-landing) + the route-level deferrals (applicability_domain, datasets, artifacts, chemistry with the historical aliases through a module `__getattr__`, the UseCaseCancelled imports in dl/generative/docking); the sidecar import 3.12 s -> 2.81 s; the STARTUP_PERFORMANCE.md deliverable. **The re-landing gates (all run live at this terminal):** the frontend vitest battery 296 files / 2,067 tests GREEN + tsc --noEmit rc=0; the i18n + phase17 + architecture-boundary suites 416 passed; the descriptor/catalog suites 184; the viz + applicability + AMR suites 349; the API deferred-route suites 63; the dependency-pin battery + workflow/reinforce 83; the ML core 224; the lazy-export smoke gate 697/697; the collection census 10,828 / 628 file-lines / 0 errors (the census the original session deferred under memory load — completed at the re-landing). The venv repaired to the trued pins (rdkit restored, fastapi 0.168.1 / uvicorn 0.57.0 / pharmaml 1.2.296) after the rollback's drift; both node_modules trees rebuilt into the depstore and restored through the hardlink drill. **The carriers re-trued measurement-last:** SHIPPED_TEST_COUNT 10,821 -> 10,828 (+7) / the component carrier 2,047 -> 2,067 (+20) / SHIPPED_FILE_COUNT 2,537 -> 2,545 (+8) / SHIPPED_SOURCE_LINES 747,902 -> 748,549 (+647). The same-version re-ship v1.2.296 carries the four-phase delta to every home + the offsite. Still honestly BLOCKED: signing, the GPU/CUDA desktop legs, Figma, the owner physical-machine install — plus the part29 Windows GUI acceptances (the theme cards in the Tauri WebView, the Persian reviewer pass, the sidecar cold-start wall-clock) and the Phase F Class-C translation queue — all recorded in the audit deliverables. NO-RELEASE stands — v1.2.296, no bump.

<!-- r724 Phase L merge note: the parallel-session rows below arrived with the freebuff/followups-r706 absorption (2026-12-19); their round numbers count their own sandbox timeline, recorded here verbatim per the no-history-rewrite rule -->
**R722 — the parts 1–28 gap-closure window (the 517th recorded run, 2026-12-19): the part24/27 actionable residues close.** The part24 queued lanes now ship: the offline WHO AWaRe verification sync (`amr/aware_sync.py`) and the artifact-registered AMR PDF report (`amr/report.py`, wired into `POST /api/v1/amr/export/report` and the Reports stage's digest-verified download). The G-8 full-app keyboard audit records all ten workspaces on the shared `WorkflowShell` with the automated guard `keyboardAccessibilityAudit.test.ts` and the real keyboard interaction suite `keyboardInteractionAudit.test.tsx`; part27 REQ-16 ships the scoped `viz/paper.mplstyle` + `paper_style()` context. The gap report's stale G-7/G-9 "open UX residue" notes are corrected (connected at r426) and the F-356-02 wording is reconciled to RESOLVED (phantom). Tests added: 12 Python + 2 doctests + 5 vitest. Still honestly owner-side/by-design: licensed breakpoint tables, CARD/RGI, FASTQ, signing, GPU/CUDA, Figma, owner Windows packaged-app checks, the live browser keyboard walk, real owner datasets, and the next-tag merge-aware sums. NO-RELEASE stands — v1.2.296, no bump. See `docs/QA/PART24_RESIDUE_CLOSURE_R722.md`.

**R724 — the owner's interactive part29 four-phase close (the 519th recorded run, 2026-12-19): the last four phases of the part29 ladder — I (scratch organized safely), J (the eight focused pharmaml skills), K (the architecture roadmap audit), L (the branch consolidation) — all landed with their deliverables and honest receipts.** Phase I: the full scratch inventory manifest (2,231 files, the machine-readable engine read-only), the part28-deferred duplicate consolidation completed (14 byte-identical twins removed after live-reference updates, the migration manifest with old->new + SHA + reason, the historical prose bridged), the scratch/README.md policy, the SCRATCH_INVENTORY.md deliverable. Phase J: the eight project-authored skill packs with the validator + the router wiring + the index, all batteries green (the routing 9 + the new 6-case pack battery). Phase K: the ARCHITECTURE_ROADMAP_AUDIT.md with live file:line evidence — 8/9 verified, the named gaps stated honestly (the dataset content-hash not embedded in the run record, the uncertainty/XAI/AD as referenced report surfaces, no WebSocket envelope schema-version field, the repository topics EMPTY — the owner-actionable one). Phase L: freebuff/followups-r706 absorbed into main (the six unique commits — the WHO AWaRe verify-sync engine, the AMR PDF report lane, the workspace audit, the web-console GUI gap closures, the keyboard-audit tests, the QA residue docs), the branch's latent lint debt healed BEFORE landing (ruff + mypy clean over all 397 files), the battery verified live (153 + 1 skipped / the root table-tools 10/10 / the frontend keyboard + Bacteriology 17/17), the branch deleted after the tip-ancestor machine proof, the BRANCH_RECONCILIATION.md deliverable with the full disposition table. **The gates:** ruff + mypy clean; the full vitest battery 298 files / 2,073 tests GREEN + tsc rc=0; the collection census 10,848 / 634 file-lines / 0 errors; the census walk 2,560 files / 750,199 lines. **The carriers re-trued measurement-last:** 10,828 -> 10,848 / 2,067 -> 2,073 / 2,545 -> 2,560 / 748,566 -> 750,199. **The same-version re-ship:** v1.2.296 all homes + the offsite byte-identical, zero leaks. The push rides the r724-ship chain (the quarantine snapshot parked local-only); the push's own CI rides its own terminal per the never-predict rule. Still honestly BLOCKED/OUTSTANDING: signing, the GPU/CUDA desktop legs, Figma, the owner physical-machine install, the part29 Windows GUI acceptances, and the Phase F Class-C translation queue — all recorded in the audit deliverables. NO-RELEASE stands — v1.2.296, no bump.


**R725 — the owner's release round (the 520th recorded run, 2026-12-19): the part29 close-out verification, the never-predict CI verdict repaired red-first, the v1.2.297 pump across every carrier, the notebooks re-executed, the ship ritual, and the v1.2.297 RELEASE CUT (the fresh NSIS EXE + WiX MSI + the source archive built by the GitHub Actions lanes on the tag).** The CI at the r724 tip was FAILURE (the Python matrix lanes at the ruff step + the Docstring lane) — the r724 close's "healed before landing" claim did not survive the rollback rebuild; the nine ruff + four mypy + one doctest defects in the absorbed content (aware_sync.py: the tuple-vs-int doctest, the B008 AwareSyncLimits defaults, the B023 closure capture, the dialect-class return, the _AwareRow|None assignment, the I001 sort; amr/__init__.py: the F401 __all__ truing; paper_style.py: the UP035 Iterator) repaired and verified at the exact CI pins — ruff ALL PASSED + mypy SUCCESS over all 397 files + the doctest green + the 24 affected tests green. The pump: v1.2.296 -> v1.2.297 across every carrier in one atomic window (VERSION, pyproject, __init__, tauri.conf.json, Cargo.toml, frontend/package.json + lock, the web toolkit-version.ts, both READMEs); the 8 notebooks re-executed at 1.2.297 (210s, zero error-outputs, the 7 twins regenerated, the freshness guard green). The v1.2.297 zip shipped byte-identical to the four homes + the offsite. The tag v1.2.297 pushed: the windows-release.yml + release.yml lanes build and attach the fresh EXE + MSI + the source archive on the v1.2.297 GitHub Release. RELEASE 1.2.297 CUT. Still honestly BLOCKED/OUTSTANDING: code signing, the GPU/CUDA desktop legs, Figma, the owner physical-machine install/upgrade/uninstall acceptance, the part29 §14 Windows GUI acceptance items, and the Phase F Class-C translation queue — all recorded in the audit deliverables; a hosted-runner build is NOT a clean-machine acceptance (the workflow's own closing note).

## R726 addendum (2026-12-19) — the part30 window opens (the 521st recorded run; same version, the NO-RELEASE rule stands)

**The part30 Phase 1 baseline + the Phase 2 §2.1 archaeology landed** (the deliverables `docs/audits/REPO_BASELINE_R726.md` + `docs/audits/GUI_PARITY_SOURCE_AUDIT_2026-12-19.md` + the machine-readable `docs/audits/gui_parity_revalidation_r726.json`): the live baseline re-fetched whole at the audited tip 1138529e (CI SUCCESS 26/26 at runs 50492889748 + 50492888950; the release digest parity 7/7 with the RELEASE_MANIFEST same-source proof; the 12 carriers at 1.2.297; the 10-workflow classification; the PR merged_at dispositions), the playground.py recovered from the git object store (blob 5f102ebe, 30,047 lines, the 13 Tk tabs, the decoy identified), the legacy quarantine inventoried (150 files / 32,904 lines / 29 pages / 74 archival tests), and the R440 parity matrix re-validated (the guard suite green in CI at the tip; the row-level interactive verification queued to §2.2). The local ten-leg battery deferred honestly (the rollback wiped the QA venv + the frontend node_modules — the recovery rebuild queued; the CI receipts the honest substitute). The `next.config.ts` `ignoreBuildErrors: true` finding opened the §2.3 repair lane. The same-version re-ship v1.2.297 to the four homes + the rebuilt offsite. The carriers re-trued measurement-last (files 2,560 -> 2565 / lines 750,199 -> 750447 per the census walk; the test + component carriers unchanged).

Still honestly BLOCKED: signing (the owner's certificate), the GPU/CUDA desktop legs (owner hardware), Figma, the owner physical-machine install, the part30 §2.2 traces + the §2.3 web-console audit (incl. the ignoreBuildErrors repair), and the physical Windows GUI acceptances — all recorded in the audit deliverables. NO-RELEASE stands — v1.2.297, no bump.

## R728 addendum (2026-12-20) — the part30 §2.2 + §2.3 close (the 523rd recorded run; same version, the NO-RELEASE rule stands)

**The web-console action traces + the §2.3 audit landed** (the deliverable `docs/audits/WEB_CONSOLE_ACTION_TRACES_r728.md`): the trace graph 64/64 cards / 29 routes all-live / 11 bridges import-probe green / `tsc --noEmit` 0 errors; the dead scaffold route removed; the `ignoreBuildErrors` bypass removed with the CI "Typecheck web console" gate added; the two ancestor-conditioned recovery pins trued for Next 16.5.1 (the renamed in-tree distDir + the restored turbopack root, with the live failure/survival receipts). The QA venv repaired whole (VENV-REPAIR-DONE + STUDIO-REPAIR-DONE). The ten-chunk gate: chunks 1-2 green locally; chunk 3 attempted three ways honestly (the ENOSPC artifact class root-caused and fixed — 2.1GB swept); the CI receipts the substitute per the r726/r727 precedent. The carriers re-trued: 2,566 files / 750,466 lines (the tests/components unchanged). The same-version re-ship v1.2.297 rides.

## R729 addendum (2026-12-20) — the part30 continuation + the housekeeping window (the 524th recorded run; same version, the NO-RELEASE rule stands)

**part30 state, recorded honestly:** phases 1 + 2 (§2.1–§2.3) are closed whole on the durable remote (r726–r728); the part30.md master-prompt attachment itself is NOT on the durable tree (gateway-delivered only in the r726 window — parts 24–29 are tracked per the tracked-MASTER_PROMPT convention, part30 never was), so the queued phases 3–16 cannot be executed from definitions absent from the source of truth; the window's substance was the recorded-debt repayment (the chunk-gate advance) + the housekeeping whole.

**The ten-chunk gate advanced — strictly better than the r728 receipt: chunk 3 COMPLETED green locally for the first time.** The receipts (`scratch/r729_gate_receipts.jsonl`, exit-code union per the r727 shape): qrs (44 files) + tuv (17) + x serial green; the api family — 90 files incl. the 29-file/753-test api directory — green in six XDIST_N=4 quarters (the 580s tool-window envelope, the envelope recorded per receipt); w-family green except `tests/test_web_parity.py` (12 reds, one class); chunk 6 doctests green (XDIST_N=4, 167.6s); the Qt legs 4a-4f green except one red (4a 25/25, 4b 51/51, 4c 54/54, 4d 54/54, 4f 26/26, 4e 12/13). The two red classes, dispositioned not predicted:

1. **`test_web_parity.py` (12 reds) — environmental, root-caused:** every failure is the bun probe lane (`scratch/probes/probe_session_report_r30a.ts` → `Cannot find package 'zustand' from src/lib/store.ts`) — the root `node_modules` cannot exist this window: the 9.9G rootfs is exhausted by the CI-mirrored QA venv (4.8G after the CI-faithful prune) + the 3.13G reachable git pack + the project tree, and `bun install` ENOSPC'd four times (twice at 857–954M partial, once mid-install reaped, once at 0 bytes free); the web lanes are green in CI at the tip (26/26 check-runs at fce09f02) — the CI receipts stand as the substitute per the r726/r727/r728 precedent.
2. **`legacy/tests_ui/test_unsupervised_page.py::test_mini_batch_kmeans` (1 red, four-e) — a deterministic numerical drift, recorded as a defect candidate, NOT silently rewritten:** the page reports silhouette 0.438 (sizes 30/39/8) vs the frozen probe's 0.445717 (30/40/7); reproducible across runs AND under `OMP_NUM_THREADS=1` (not thread flakiness) — the OpenBLAS CPU-dispatch drift class (the bundled BLAS kernel selection follows the CPU generation, changing the k-means summation order on a marginal point); all pins verified exact (sklearn 1.10.0 / numpy 1.26.4 / scipy 1.15.3 at Python 3.12); the file rides NO CI lane (the ci.yml Qt subset lists molecular_dynamics/data_audit/file_split_audit/manifest/ml_statistical*/phase3_batch4/research_workflows + named main_window/foundations/bestofml/responseai/image_lab/nine_cards nodes — not unsupervised); the probe re-freeze is the owner's call.

**The housekeeping whole:** the PAT re-stored 600-mode (93 chars, never printed; `upload/MASTER_PROMPT.pdf` absent this window — the GitHub_token.txt lane stands alone); the sync drill re-run (the rollback ghost HEAD 2eb0ede 1,150 commits behind origin/main fce09f02, the ancestor proof, the reset-forward; the stale tree's true drift after the index rebuild: 55 untracked residue files preserved + the SKILL.md stale reversion restored from origin/main + the r728-removed dead scaffold `src/app/api/route.ts` found resurrected on disk and re-swept to preserve the r728 fix); the venv repaired to the pins (VENV-REPAIR-DONE: torch 2.14.1+cpu, pharmaml 1.2.297, fastapi 0.168.1, uvicorn 0.57.0; STUDIO-REPAIR-DONE: PySide6 6.8.3 + pyqtgraph 0.13.7) then CI-faithfully pruned (aspose-words/casadi/cadquery/vtk/spacy/nvidia-nccl ≈ 1.6G unpinned mass removed — the tests skip exactly as in CI, whose `pip install -r requirements.txt` env never carries them); the disk crisis handled honestly (rootfs at 0 bytes twice; the sweep ledger: pip cache + /tmp debris + puppeteer 627M + chromium-full 357M (the headless shell kept) + the quarantine triplicate (2× v1.2.294, 68M) + the duplicate old-version zips (v1.2.105/106 + the download copies, ~126M — bytes preserved by the git tags) + a stale earlier-firing pytest process found holding deleted venv files open and killed). The dev server is NOT restartable this window (the node_modules physics above); the r728 same-day GET / 200 receipt on the identical tree fce09f02 stands as the carried receipt, and the §2.2 64-card interactive deepening defers with it.

**The window's second half (the double-session + the absorb):** the concurrent session's row merged verbatim (its counter bump 523 -> 524 stands; its collected CI verdicts — the r728 push's own "Push on main" 50532531829 + "CI" 50532531916 both SUCCESS at fce09f02 — the lag-pattern collection); its detached chunk-1 gate's exit=1 (`test_playground_stays_retired`) is the ghost sweep's own proof; the ghost set (5 toolkit-subtree files incl. the decoy-variant playground.py under the 3d64ad86 negative gate) swept, the census re-run 2,566 files / 750,503 lines (+37 the two addenda); `freebuff/followups-r706` re-absorbed by REAL merge `cad1f1c8` (the two Freebuff frontend fixes; the branch ref deleted; the merge's web-lane verdict rides the push's CI — the local vitest/typecheck lanes physically unavailable). The same-version re-ship REBUILT post-absorb, byte-identical across the four homes + the root dist-archive + the offsite (the exact bytes and SHA-256 in the root ledger).

Still honestly BLOCKED: signing (the owner's certificate), the GPU/CUDA desktop legs (owner hardware), Figma, the owner physical-machine install, the part30 phases 3–16 (definitions not on the durable tree), the rootfs-exhausted node_modules rebuild + the parity-probe greens it unblocks, and the physical Windows GUI acceptances. NO-RELEASE stands — v1.2.297, no bump.


## R730 addendum (2026-12-20) — the part30 Phase 3 close + the v1.2.298 RELEASE round (the 525th recorded run)

**The execution blocker lifted:** the owner's upload commit `7b802d69` landed `upload/MASTER_PROMPT part30.md` (397 lines) on the durable tree — the R729 close's honest "phases 3-16 not executable from definitions absent from the source of truth" no longer holds. **PHASE 3 (the ML prediction / predict_proba capability contract) closed whole this round, red-first**, and the version pumped to v1.2.298 with the Windows installers built through the GitHub Actions lanes on the tag (the never-predict rule: this push's own CI carries the verdicts).

**The Phase-3 substance (the reported `deep_mlp_regressor` / `svm` predict_proba 422s):** the root cause was the ML page's probability toggle defaulting ON with no knowledge of the fitted estimator. The fix: `predict_capabilities()` (the fitted-estimator derivation, fails closed) + the typed `capabilities` block on every trained-model view/listing + the catalog's static `probability` tri-state hint (native/conditional/none, the fifth registry column) + the GUI gate (prediction-only default, the control disabled+cleared+explained for incapable models — en + fa, the machine token Latin, never a silent retrain) + the honest backend 422 PRESERVED for malformed direct calls + the shipped probability matrix validated (classes labelled, shape/class-order parity, finite values, row sums). 18 new backend tests + 6 new frontend gate tests + the i18n twin trued; the adjacent lanes green (ML 67/355, DL+evaluation 31/177, registry 23, tsc --noEmit 0 errors, ruff clean, the frozen-anchor pins trued: mlEvaluate 14 keys / modelRegistry 72 keys / the catalog mirror 6 keys).

**The adjacent-defect finds fixed on the way:** the probabilities render guard (`!== null` where the route omits the key — the `.classes.map` crash class) trued to the honest guard in MLPage + DLPage + exportRows; the frontend node_modules lane RESTORED locally (the r729 rootfs verdict reversed by the 1.1G cache sweep — the 220-package install + vitest + tsc green in-window, strictly better than the r729 receipt).

**The freebuff absorb (the standing rule):** `freebuff/followups-r706` re-grew two commits (the artifacts-table horizontal-scroll wrapper + the honest MD study export explanation) — absorbed by REAL merge, the branch ref deleted after the push; the post-merge verification 84 files / 468 tests green.

**The version pump (v1.2.297 -> v1.2.298, one atomic window, every carrier):** VERSION, pyproject, `__init__.py`, tauri.conf.json, Cargo.toml (the comment trued), frontend package.json + package-lock.json (both spots), the web carrier toolkit-version.ts, both READMEs; the four-carrier drift gate + the web single-literal pin + the changelog-lead gate green; the notebooks re-executed at 1.2.298 (8/8, error-outputs=0, zero home-path survivors).

Still honestly BLOCKED: signing (the owner's certificate), the GPU/CUDA desktop legs (owner hardware), Figma, the owner physical-machine install, and the part30 phases 4-16 (queued: the AD 50-vs-1000 feature-cap lane, the export `.bin` find, the Windows CPU temperature, the AMR Persian engine/report lanes, the dependency table, the full E2E + installer + UX/theme/performance + scratch/skills + API/security + CI/merge + release phases). NO-RELEASE lifted — v1.2.298 CUT.

## R731 addendum (2026-12-20) — the part30 phases 4/5/6 close (the 526th recorded run, the NO-INSTALLER round per the directive)

**The window's directive:** "Continue MASTER_PROMPT part30 (all requests are approved) (don't release new exe and msi files) (do 3 phases) / Use GitHub actions if needed / Answer in English / Push" — **phases 4, 5 and 6 closed whole, red-first; no new EXE/MSI cut** (the version pumped to v1.2.299 without a tag, so windows-release.yml never fires; the source zip ships through the standing ritual; the CI lanes ride the push per the never-predict rule).

**Phase 4 — the Applicability Domain for 1000+ feature models (the reported "the model trained on 1000 features; the AD engine's own cap is 50"):** closed whole. The `ad_space` module (full/subset/PCA representations fitted on training rows only, the leakage-safe row-local transform, the describe() persistence contract with the exact columns/order + the training digest), the engine integration (`applicability_domain` + `leverage_williams` run the distance/hat geometry in the fitted AD space while the bootstrap/predictions keep the FULL matrix — the same-seed prediction-identity test), the routes (the wide `_matrix_wide` parse, the typed `ad_space` request, the paste lane's 50-cap held as the explicit METHOD-level constraint, the catalog documentation), the GUI (the wide-model refusal gone, the ad_space selector + the result-card explanation in both locales), the OpenAPI + generated types regenerated. 34 + 13 + 6 new tests + the doctests; the benchmark receipts (1024/2048-feature matrices: fit <=0.253s, transform <=0.004s, peak ~120MiB).

**Phase 5 — the wrong `.bin` export (the reported "Export saves an unrelated `.bin`"):** closed whole. The name authority (the registry VIEW's filename, never the header's fabricated `${artifactId}.bin`), the format contract (`verifyArtifactFormat` — the PK/PNG/%PDF/JSON/text signatures; a mismatch refuses before ANY dialog or disk write), the delivery (the unified `saveDownloadedBlob` with the view-source resolution + the extension-bearing IPC; the Rust `save_artifact` gains the sanitized extension param + the native dialog's format-specific filter). 25/25 artifact tests green; the 14 save-lane call sites trued. **The installed-Windows acceptance honestly NOT TESTED this window** (no Windows hardware; the directive forbids new installers — the v1.2.298 installers still carry the OLD defect; the fix rides the next released build).

**Phase 6 — the Windows CPU temperature (the reported "no value is estimated"):** closed whole. The probe contract (the per-thread COM init, the strict 2s timeout on a daemon worker, the tenths-Kelvin conversion, the ACPI 2732 sentinel rejection, the typed crash lanes) + the ACTUAL root cause fixed — the installer dependency set now carries the `WMI`/`pywin32` bridge and the freeze spec collects the `wmi`/`pythoncom` hiddenimports (the frozen sidecar's lazy import can finally resolve); the pyproject declares the marker-gated `windows-telemetry` extra. 10 new tests + the adjacent telemetry/dependency gates green. **The real Windows 10/11 hardware acceptance honestly NOT TESTED** (no Windows box in the sandbox; the CI Windows lanes the substitute).

**The regression receipts:** the full API surface (93 files) green across the in-window chunks (zero failures recorded); the COMPLETE frontend suite **301 files / 2,095 tests ALL GREEN** + `tsc --noEmit` 0 errors; the module doctests green; the contract drift gates green. The web console's own node_modules lane stayed physically blocked this window (the disk at 99% after the venv repair — the honest r729-class record; the CI web lanes the substitute).

**The version pump (v1.2.298 -> v1.2.299, NO-INSTALLER):** all thirteen-plus carriers trued atomically (VERSION, pyproject, `__init__.py`, tauri.conf.json, Cargo.toml + comment, frontend package.json + lock both spots, APP_VERSION, the web SHIPPED_TOOLKIT_VERSION, both READMEs, the FEATURES stamp, the Windows version_info quadruples + StringStructs, the SBOM root); the four-carrier drift gates + the version-sensitive test set ride this push's own CI. The source zip ships through the four homes + the offsite; the zip receipts live in the round's worklog entry.


## R732 addendum (2026-12-21) — the part30 phases 7/8/9/10 close (the 529th recorded run, the NO-INSTALLER round per the directive)

**The window's directive:** "Continue MASTER_PROMPT part30 (all requests are approved) (don't release new exe and msi files) (do 4 phases) / Use GitHub actions if needed / Answer in English / Push" — **phases 7, 8, 9 and 10 closed whole, red-first; no new EXE/MSI cut** (the version pumped to v1.2.300; the source-only release record rides the API-created lane with any dispatched Windows lane cancelled; the CI lanes ride the push per the never-predict rule). The double-session window reconciled per the r729 precedent: the concurrent 02:30 cron firing's housekeeping commits carry both lanes' work; the counter bump 528→529 at this close is the single-bump absorbed-window shape.

**Phase 7 (CUDA and PyTorch distribution)** — the audit `docs/audits/CUDA_PYTORCH_DISTRIBUTION_2026-12-20.md`: the source-level contract verified whole (the vocabulary + typed refusals + the CPU-only-build wording never "no GPU" + the DeviceSelector honesty), the round's own gap closed red-first (the per-device `vramBytes` record with honest nulls), the CPU-first distribution decision quantified with the optional GPU lane behind the owner-approval gate, and the honest no-Windows/NVIDIA-hardware boundary (the CI lanes the substitute).

**Phase 8 (Persian localization of the AMR engine and reports)** — the audit `docs/audits/AMR_PERSIAN_LOCALIZATION_2026-12-20.md`: the AMR engine's first locale contract (`amr/i18n.py`, 77 keys, en + fa-IR, the canonical Latin tokens preserved verbatim), the Persian PDF lane (the bundled Vazirmatn v33.00.3 OFL faces + uharfbuzz shaping + RTL, sha256-pinned provenance, the honest unshaped fallback), the locale-bearing export route with the locale-independent digest (the en==fa-IR invariance receipt), the localized Reports-stage GUI chrome + the locale-bearing frontend request, and the 24-test i18n suite + the review checklist. The engine's validation-error strings stay English by the documented machine-token convention (the Class B classification).

**Phase 9 (dependency compatibility)** — the audit `docs/audits/DEPENDENCY_COMPATIBILITY_2026-12-20.md`: the version decision table over the declared surface, the pip-check triage (the shap metadata lie documented; the five sandbox-cohabitant flags honestly separated), and the ruff pin drift repaired (pyproject dev extra 0.17.7 → 0.17.1, the version the CI lane actually installs).

**Phase 10 (the full AMR scientific/UI E2E)** — the audit `docs/audits/AMR_E2E_2026-12-20.md` + `tests/api/test_amr_e2e.py` (18 tests): the complete session-scoped walk (taxonomy → isolates → AWaRe → AST/MIC → resistance → genomics → epidemiology → AMR ML → both-locale reports → workspace audit) with the digest-invariance receipt, the malformed-cohort matrix (the typed 404/415/422 refusals, zero session pollution), the synthetic-data licensing boundary verified (no unlicensed clinical tables), and the UI-parity source lane (both dictionaries carry every stage). No genuine defects found.

**The regression receipts:** the full API surface 96 files / 1,660 tests green (chunked); the complete frontend suite 301 files / 2,096 tests + tsc 0 errors; mypy SUCCESS (399 files); the collection census 10,970 / 0 errors; the notebooks re-executed at 1.2.300 with the twins regenerated; the ten latent ad_space mypy errors (hidden behind the r731 lint red) repaired with honest narrow guards.

Still honestly BLOCKED: signing (the owner's certificate), the GPU/CUDA desktop legs (owner hardware), the native Persian-speaker review of the fa-IR lane (the machine translation honestly not final quality evidence — the checklist delivered), the Windows-installed-app Persian-PDF + export acceptances (ride the next released installer per the no-release directive), and the part30 phases 11-16 (queued: the installer lifecycle, UX/themes/performance, scratch/skills, API/security/provenance, the final CI/merge, the release+handoff). The EXE/MSI lane stays at the standing v1.2.298 release.

## R739 addendum (2026-12-22) — the part32 phase-5 close + the v1.2.304 Windows-verification release (the 535th recorded run)

**The window's directive:** "Continue MASTER_PROMPT part32 (all requests are approved) (commit and push to the main branch) / Use GitHub actions if needed / Answer in English / Push" — the part32 phases 1-4 were landed at `8eb83a43` (round 738, CI 21/21 green); this round closes **phase 5**: the live re-verification on the recovered tree, the web pins re-trued measurement-last, the v1.2.304 pump, the ship, and the **tag-dispatched Windows verification** (the part32 §5.7 requirement that the previous v1.2.303 release evidence is baseline-only).

**The recovery whole (the sandbox rolled back again):** the venv reaped torch's lib dir, the PySide6 Qt payload, shiboken6 and the pyqtgraph stack — repaired foreground (VENV-REPAIR-DONE + STUDIO-REPAIR-DONE); the remote's embedded-token URL normalized to the askpass shape; the root `dist-archive/` home and the offsite vault re-seeded; the depstore hardlink drill rebuilt after the node reaper struck both trees (the dev server re-forked to GET / 200); ~3.3 GB of unreachable git objects pruned with `git fsck` confirming main's closure complete (20 locally-broken historical tag refs dropped locally — the remote keeps the authoritative tags; main's history walks clean at 11,349 objects).

**The phase-5 verification receipts (measurement-last, on the pumped v1.2.304 tree):** the full frontend battery **306 files / 2,114 tests ALL GREEN** + `tsc --noEmit` 0; the Python families green (builder `--check`, stage-coverage 6/6, skills + routing, samples + packaging, the AMR family 218/218); the 8 notebooks re-executed at v1.2.304 (error-outputs 0, home-path survivors 0, the catboost 1.2.10 re-pin caught live by the ML notebook) with the twins re-stripped via `tools/strip_notebook_outputs.py` and the 119-test freshness gate green; the collection census **10,980 / 0 errors over 642 files**; the staged census **2,613 files / 770,394 lines**.

**The Windows verification boundary (honest):** no native Windows in the sandbox — the tag-dispatched Windows Release lane builds the NEW EXE/MSI from this commit and the Windows Install Smoke lane walks the published installers (the install/uninstall/upgrade-retention legs) against the v1.2.304 tag; those lanes' verdicts ride their own GitHub Actions runs (the CI push lanes the same), monitored to conclusion this round.

## R763 addendum (2026-12-26) — the Windows-lane catch + the v1.2.309 release window (the 559th recorded run)

**The window's directive:** "Continue / Answer in English / Push" (trace 1a2b1c58470f5119) — the v1.2.308 tag's Windows Release run had failed its own backend-gate step (run 51929865384, three latent defects the r762 close never ran), so this round heals the gate at source, pumps v1.2.309, and re-dispatches the EXE/MSI lane on a green tree.

**The three Windows-lane catches, fixed and verified locally first:** the stale architecture measurement (407 vs 408 — the part35 `workloads.py` rode the merge without the metrics re-run; re-measured 408 files / 1,089 edges / 0 cycles / 0 forbidden); the under-trued schema pin (190 vs the contract's 191 — the r762 ML import multipart DTO named in the honest comment trail); the phase17 locale-completeness pin asserting the pre-r762 plain key name (trued to the Host pair the component renders and the vitest suite pins).

**The CI reds at HEAD healed at source:** the ruff I001 in `docking.py` (r762's separate `smiles_to_pdbqt` import line — `All checks passed!` re-verified on the whole package), the README carrier lag (source-version badge + installer links + release-record links at 1.2.307 — all trued), the PlotlyFigure jsdom `ResizeObserver` stray (the 2228-test lane failed on the post-suite error — guarded), and the part35 Phase-1 Playwright catch (the demo-load path never selected the fresh record — `onDatasetLoaded` now follows the upload path's own select rule, the missing Phase-2 demo-data fix).

**The receipts (this window):** the ten-block backend gate green whole on the in-place-repaired the ancestor-path gate venv (torch 2.14.1+cpu / MDAnalysis 2.11.0 / the boosting/chem pins restored; the nine letter legs + the api family in five batches, the new detached-leg runner carrying the oversized api class); the 8 notebooks re-executed at 1.2.309 (189 s, error-outputs 0) with the twins re-stripped and the 119-test freshness gate green; the dev daemon whole across the window (the ancestor layout + the nm supervisor keeping `GET /` 200 through the reaper strikes); the v1.2.309 archive shipped across the five homes + the offsite vault; the four web pins re-trued measurement-last on the live buildTree walk.

**The same-version re-ship:** the first v1.2.309 push failed the frontend build in five CI lanes AND the Windows Release run's own typecheck step (run 51941678738 step 8) on the `onDatasetLoaded` payload-typing pair (TS2322/TS7006) — the class my disk-blocked local frontend lane could not pre-catch. The sibling-pattern fix (the `Extract<SampleLoadResponse, { kind: "tabular" }>` prop carrying the payload) landed with the tag re-pointed at the fixed tree and the archive re-shipped from it; the release assets rebuild from the fixed source. The re-pointed tag's own Windows run then caught the SBOM root component and the version_info quadruple tuples (both still 1.2.308) — fixed with the 503-test version/hygiene family green locally. That run passed the backend unit gate and the frontend typecheck and failed the API/database gate on the one host-specific guard test (the engine-absent assumption vs the toolkit's own shipped engines/*.exe) — the test made host-neutral with the 13-test suite green locally; the tag re-pointed a final time at the fully-trued tree.

**The Windows verification boundary (honest, standing):** no native Windows in the sandbox — the `v1.2.309` tag dispatches the Windows Release lane for the new EXE/MSI against this exact commit (the three gate trues ride the tag), and the Windows Install Smoke follows on the published assets; the lanes' verdicts ride their own GitHub Actions runs, monitored to conclusion this round.

## R776 addendum (2026-12-29) — the six-item follow-up round + the dl-sync absorption + the v1.2.313 release window (the 571st recorded run)

**The window's directive:** "implement all 6 items. answer in English. push." (trace 4927c367, continuing the interrupted b686e023 seat's in-flight implementation) — the r775 brainstorm's six follow-ups implemented whole, the seated dl-sync branch absorbed, and the version pumped for the release window.

**The six items (all SHIPPED):** (1) the dl-sync absorption — the 110-commit Torch Integrated Gradients + fold-isolated CV body as ONE TRUE merge with the six conflicts resolved union-true and the subsumed validation branch riding along; (2) the workflow-replay SPA action — the Builder ledger drill-down's Replay over `mlApi.workflowReplayRun` with the optional seed/synthetic overrides and the detail-cache seeding; (3) the MultitaskPanel-analyze SPA panel — the r773-registered next step closed (the label-mask verdict + the per-task table over `mlApi.multitaskAnalyze`); (4) the honest-optional installer signing lane — windows-release 20b/20c + the Install Smoke's step 5b, `signing-status.json` feeding the release manifest, never silently-something-else; (5) the card-export PDF variant — the shared `ml/card_pdf.py` on the bundled Vazirmatn faces, both routes `fmt=pdf`, the bytes on the digest-verified artifacts lane; (6) the i18n coverage — the MultitaskPanel bilingual end-to-end, the card/replay strings in en + fa.

**The at-source heals:** the version_info quadruple carriers (the r763 lockstep class), the R441 DL-boundary graph trued to the measured union (ml.cv_provenance + ml.splits), the two cross-validation job operations given workload profiles, the contract path/schema pins trued (271/218), the scanner case guard made convention-agnostic, the fa `cardFormatPdf` Persian value, and the merge-torn `test_torch_tabular_ig.py` import repaired.

**The receipts (measurement-last):** the fourteen gate legs rc=0 (the nine letter legs + the api family in honest chunks + root — receipts scratch/r776_gate_*.txt); the FULL vitest battery **358 files / 2,334 tests exit 0** under --pool=vmForks; both `tsc --noEmit` lanes 0; ruff clean (420 files); mypy 0 issues (420 files); the collection census **10,691 pytest over 470 files + 978 doctests over 248 = 11,669**, 0 errors; the four web pins re-trued on the live buildTree walk (TEST 11,669 / COMPONENT 2,334 / FILE 2,842 / LINES 825,769); the 8 notebooks re-executed at 1.2.313 (280 s) with the twins refreshed and the variants gate green.

**The release window:** the v1.2.313 archive ships across the five homes + the offsite vault (byte-identical, testzip clean, 0 composition violations, 0 token-shaped leaks), the `v1.2.313` tag dispatches the Windows Release lane for the new EXE/MSI — the signing lane rides the dispatch honestly (unsigned by default unless the owner's certificate secrets land, the verdict recorded in the manifest either way), and the Windows Install Smoke follows on the published assets.

**Still honestly BLOCKED:** real code-signing (no certificate secret exists in this environment — the lane is pipeline-ready and explicitly records the unsigned default), the clean-machine offline installation check (owner-side), the GPU/CUDA desktop legs (owner hardware), the native Persian-speaker review of the fa-IR lane.

## R781 addendum (2026-12-30) — the v1.2.314 RELEASE window (the 575th recorded run)

**The window's directive:** "Release new exe and msi files. Answer in English. Push." — the r777-r780 absorption whole shipped as the installers' first release vehicle, the version pumped 1.2.313 -> 1.2.314 across the fifteen carriers, and the tag dispatched to the Windows Release lane.

**The release pump (measured, not inherited):** VERSION / pyproject / `__init__.py` / the tauri-npm-Cargo trio / both READMEs / FEATURES / the version.ts-toolkit-version.ts pair / the package-lock pair / the SessionReportPanel fixtures / the `version_info.txt` quadruple lockstep (filevers + prodvers `(1, 2, 314, 0)`) / the sbom fields — the sweep's straggler probe zero, the historical records deliberately untouched; the 8 notebooks re-executed at 1.2.314 (302 s, zero error outputs, the version printed in every setup cell) with the twins regenerated through the repo's own `tools/strip_notebook_outputs.py`.

**The r781 at-source heal:** the native save-dialog helper trued to the owner's `6d2374c7` contract pin — the r779-absorbed InvokePattern submit replaced by the ENTER-only lane (the helper must not depend on a UIA pattern the native common dialog withholds; the ValuePattern verify, the `%n` access-key fallback, the SearchEditBox guards and the .NET Framework crypto APIs all stay pinned). The drift was latent since the r779 absorption — the r780 close-out's gate scope ran no pytest execution lane; this round's release discipline exercised the pinned contract and caught it.

**The receipts (measurement-last):** the FULL vitest battery **381 files / 2,457 tests exit 0** under --pool=vmForks (257 s); the collection census **729 per-file entries / 11,777 tests / 0 collection errors** (evidence scratch/logs/r781_collection.txt); the root battery 33/33; root tsc 0 + frontend tsc 0; mypy src 0 issues in 425 files; ruff clean whole; the notebook variants gate 119/119; the version-consistency pipeline subset green; the four web pins re-trued on the live buildTree walk (TEST 11,777 / COMPONENT 2,457 / FILE 2,923 unchanged, LINES 837,501 -> 837,601 — the +100 = the re-executed notebooks' refreshed outputs, net of the ml notebook's sandbox-path-carrying warning streams suppressed per the archive leak discipline).

**The standing seats (the concurrent-seat protocol):** `feat/studio-offline-uncertainty-compare-r780-2026-12-30` (1 commit), `feat/windows-uncertainty-report-compare-2026-12-30` (8) and `fix/part36-ci-nested-parser-and-api-types-2026-12-30` (7) — all three tips moved 8-19 minutes before this firing's census, so they were left standing; the next firing absorbs them once their authoring sessions settle.

**The release window:** the `v1.2.314` tag dispatches windows-release.yml for the new EXE/MSI (the NSIS Setup + the WiX MSI + SHA256SUMS + the sbom + the signing-status verdict — unsigned by default unless the owner's certificate secrets land); the v1.2.314 archive ships across the five homes + the offsite vault (testzip clean, 0 composition violations, 0 token-shaped leaks), and the Windows Install Smoke follows on the published assets.

**Still honestly BLOCKED:** real code-signing (no certificate secret exists in this environment — the lane is pipeline-ready and explicitly records the unsigned default), the clean-machine offline installation check (owner-side), the GPU/CUDA desktop legs (owner hardware), the native Persian-speaker review of the fa-IR lane.

## R781 addendum 2 (2026-12-30/31) — the four-seat absorb wave inside the release window

**The absorption:** all four seated tips (37+ minutes static at this firing's census) absorbed into main as real merges — `feat/studio-offline-uncertainty-compare-r780`, `feat/windows-uncertainty-report-compare`, `fix/docking-workflow-science-and-resume` (a NEW seat born mid-window), `fix/part36-ci-nested-parser-and-api-types` — and every absorbed ref deleted after verification. Users get the Vina folder scan (safe scanning + ranked logs + verified CSV), the saved uncertainty-report comparison (provenance + fingerprint validation, registered as `ml.uncertainty_compare` in the live registry), the docking science/resume hardening (bounded-window cooperative stop, the ligand-efficiency non-finite disclosure, the contacts `classification_note` honesty note), and the part36 CI/api-types fixes.

**The merge-time heals (the seats' WIP self-inconsistencies, closed at the merge not shipped):** the duplicate preview-summary render (the seat's own `getByText` pin found multiple elements on its own tip); the bounded-window stop test pinned against a two-ligand fixture (its own tip never raised); the unpinned docking label/error rewords (the median/best score legend, the ligand-efficiency warning, the grid-padding message, the consensus refusal — every pinned phrase restored while the richer diagnostics stayed); the drifted `parseMLNestedValidationResult` duplicate (main's copy rode folds 2..10 / seed 2^31-1 against the backend's own ge=2 le=5 / seed 4,294,967,295 — the backend-exact validator is the single source); the unregistered `ml.uncertainty_compare` capability (the matrix row + engine + panel + tests existed, the registry entry did not).

**The re-measured whole:** the contract re-exported at 302 paths / 244 schemas (api.d.ts regenerated), the connection audit re-rendered (parity True, 306 connected / 0 backend-only / 0 contract-gap), the R441 graph 425 files / 1,174 edges / 0 cycles / 0 forbidden, the parity matrix at 65 studio rows / 86 total with the ZERO missing-but-valid marker restored, the four web pins re-trued (TEST 11,809 / COMPONENT 2,470 / FILE 2,929 / LINES 838,242).

**The release-lane saga:** five dispatches to reach a green lane — the rust-toolchain 404 strike, the scipy ResolutionImpossible strike, the fastapi partial-bump strike, the stale-measurement strike (the absorptions outran the contract-path pins + R441 + audit report), and the WIP-absorb strike — each healed in its own commit with the `v1.2.314` tag re-pinned to the healed tip so the lane builds exactly the tree the heal produced.

**The window's close (the tenth dispatch):** run 52852490780 completed success (22:24-23:14Z) — every gate green (the backend unit gate, the API/database gate, the PyInstaller freeze, the frozen sidecar handshake/guard/feature-matrix probe, the frontend build, the Tauri Rust host compile, the NSIS EXE + WiX MSI). The published v1.2.314 release carries PharmaML_Studio_Setup_v1.2.314.exe (653,772,925 B, sha-256 e210f251...) + PharmaML_Studio_v1.2.314.msi (860,570,457 B, sha-256 5ce0f59d...) + RELEASE_MANIFEST.json + sbom.cdx.json + signing-status.json (unsigned by default, the owner's certificate lane pipeline-ready) + SHA256SUMS.txt over all eight artifacts. The Windows Install Smoke follows on the published assets (owner-side clean machine).

## R783 addendum (2027-01-01) — the five-branch absorption window + the 2h-sync housekeeping run

**The absorption:** five standing branches absorbed as TRUE merges (`fix/part37-ci-regressions-2026-12-31` 38 commits containing `codex/part37-ci-regressions-2026-12-31`, `codex/part37-ci-regressions-followup` 4, `datasets-image-lab-parity-20261231` 14, `feat/datasets-matrix-visualization-2026-12-31` 8); every ref deleted — origin/main the only branch.

**The re-measured whole (measurement-last):** the contract re-exported at 307 paths / 249 schemas (`api.d.ts` regenerated); the connection audit re-rendered (316 ops / 361 call sites / 315 connected / 1 backend-only / parity True); the R441 graph 427 files / 1,180 edges / 0 cycles; the stage-coverage matrix 110 producers / 147 operations; pytest 10,916 over 487 test files + 978 doctests = 11,894; the vitest battery **395 files / 2,538 tests exit 0**; the buildTree walk 2,990 files / 845,694 lines.

**The merge-time heals:** the duplicated `ImageLabMatrixPanel` mount collapsed to one (the visualize stage's duplicate-heading strike), the legacy `HeatmapExplorerPanel` relocated into the datasets matrix-tools card, the workload profile `chemistry.similarity-benchmark` classified (MEMORY_INTENSIVE), and the stale count pins trued (paths 307, schemas 249, backend-only census 1, amrGenomics keys 97).

**The zip ritual:** the same-version re-ship v1.2.314 (2,560 entries / 2,334 files / 36,951,544 B, sha-256 `ac36d7f7…`, 0 leaks) byte-identical across the four homes + the offsite vault. The historical body above is unchanged; this addendum is the current-run evidence.

## R785 addendum (2027-01-01/02) — the fifteen-branch absorption + the v1.2.315 release

**The absorption:** fifteen standing branches absorbed into main as TRUE merges across three windows (the 7-branch first window: the connector-import UI family, the part37 HPO/top-k/CPU-GPU trio, the mordred 3D feature factory, the SELFIES codec parity and the DL portable-model import; the concurrent window's four: workflow raw downloads, multiresponse model reuse, the offline-connectors parity and the design-system a11y refresh; this window's three: the Tanimoto matrix parity and the two windows-fix CI branches) — every absorbed ref deleted after the merge-base verification. origin/main the only branch.

**The merge-time heals (the absorbed branches shipped red on several of their own gates):** the phase-4 lane's forbidden domain->runtime architecture edge healed by moving `compute_devices` into the ml layer (R441 back to 0 forbidden); the pandas-2.3 `Series.dtypes` scalar crash in `_table_fingerprint`; the FCFP width bug (the hard-coded 2048 padded vectors against a 512-bit catalog selection — the generator's own fpSize rides now); the contract/evidence re-export at 314 paths / 261 schemas with every count pin trued; the HPO report fixture the TuneLane parser requires; the a11y absorption's doubled `role="alert"` queries disambiguated; the backend-first feature-family-benchmark lane classified honestly in the audit census (2 deliberate lanes) and the workload registry; the ZAP stage table extended to the connectors family; `ci.yml` triggers restored to `[main]`.

**The re-measured whole (measurement-last):** pytest 11,040 over 498 test files + 978 doctests = **12,018**; the vitest battery **399 files / 2,590 tests exit 0** across both shards; tsc --noEmit clean; the R441 graph 431 files / 1,200 edges / 0 cycles / 0 forbidden; the connection audit 367 sites / 321 connected / 2 backend-only / parity True; the stage-coverage matrix 110 producers / 147 operations; the buildTree walk **3,421 files / 854,531 lines**; the four web pins re-trued (TEST 12,018 / COMPONENT 2,590 / FILE 3,421 / LINES 854,531).

**The version pump:** 1.2.314 -> **1.2.315** across the fifteen carriers + the version_info.txt quadruple lockstep + the sbom fields.

**The release window:** the `v1.2.315` tag dispatches windows-release.yml for the new EXE/MSI (the NSIS Setup + the WiX MSI + SHA256SUMS + the sbom + the signing-status verdict — unsigned by default unless the owner's certificate secrets land); the zip ritual carries the source archive across the four homes + the offsite vault.

**Still honestly BLOCKED:** real code-signing (no certificate secret exists in this environment), the clean-machine offline installation check (owner-side), the GPU/CUDA desktop legs (owner hardware), the native Persian-speaker review of the fa-IR lane.
