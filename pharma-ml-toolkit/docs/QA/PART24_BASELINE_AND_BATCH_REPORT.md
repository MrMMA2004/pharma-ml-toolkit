# PART24 BASELINE AND BATCH REPORT — Round 408 (the 201st recorded run)

Created round 408 (MASTER_PROMPT part24 — the Bacteriology & AMR
round). Statuses use the part24 directive's exact vocabulary: PASS /
PARTIAL / FAIL / BLOCKED / NOT TESTED / NOT APPLICABLE. "PASS" means
implemented AND its acceptance tests executed successfully on the
stated environment. The part24 §5 final-report format rides each row:
source, tests, environment, limitations, next action.

## Stage 0 — the read-only baseline (recorded before code changes)

| Fact | Value |
| --- | --- |
| Repository | `MrMMA2004/pharma-ml-toolkit` |
| Baseline HEAD | `4f0b6eac151e78941e355c109865b900b203f51c` (the part24-verified tip; recovered verbatim after the ninth-class sandbox rollback — mixed reset, zero modified tracked files) |
| Baseline version | v1.2.276 (published release; runs `46819855953` + `46825073855` green) |
| Stage A–F ledger | all PASS (FINAL_AUDIT_SUMMARY's part23 table — r402..r407, v1.2.272→v1.2.276) |
| Baseline gates | pytest collection 9,006 / 0 errors; vitest 796/796; tsc 0; mypy 319 files; ruff whole-tree green; contract guards 137/137 |
| Recovery this round | the ninth-class rollback drill: PAT re-spliced never-printed, token-free remote re-added, fetch clean, mixed reset to `4f0b6eac`, 20 ghost entries swept (six retired zips across three homes, the ancient evidence PNGs, the nested `.github/`, the playground pair, the stale scratch extraction), the root `dist-archive/` home restored, the offsite rebuilt from git history (39 zips, the 276 byte-pinned `f8cb6f6c…`), venv + frontend node_modules repaired foreground |
| Cargo.lock correction | the part24 §1.2 instruction honored: NOT re-reported as a gap (the r406 lockfile evidence stands; the lockstep guards are in the tree) |
| Skills used | the router's `bacteriology-amr` lane (14 ECC skills + the new project skill `microbiology-amr`) for the implementation; `testing-qa`/`docs-repository`/`content` lanes for the audit/documentation legs (the round's router invocations recorded in the worklog) |

## The batch ledger (part24 Stage 15)

| Batch | Scope this round | Status | Evidence + environment + next action |
| --- | --- | --- | --- |
| 0 — read-only audit, skill selection, baseline | baseline matrix above; skills routed and read | **PASS** | this report; the router runs; local sandbox (no code changes before the baseline was recorded) |
| 1 — docs reconciliation + P3 triage | RELEASE_BLOCKERS.md superseded-state reconciliation (§1.2's instruction: mark, never re-run the stale blockers); the gap register's G-7/G-8/G-9 remain P3-queued | **PARTIAL** | RELEASE_BLOCKERS.md's new reconciliation section; G-7/G-8/G-9 are untouched code lanes (queued — the honest scope cut this round: the AMR batches took the round's capacity; no claim of execution) |
| 2 — AMR architecture, schemas, catalogs | the `pharmaml.amr` engine package (14 typed domain models, provenance machinery), taxonomy + antibiotic seed catalogs with provenance, isolate registry with duplicate flagging + the synthetic demo cohort, the ADR + source/data inventory | **PASS** | `src/pharmaml/amr/{models,taxonomy,antibiotics,isolates}.py`; `tests/test_amr_domain.py` (catalog integrity, provenance-on-every-row, duplicate flagging, validator totality); ADR at `docs/ARCHITECTURE/AMR_WORKSPACE_ADR.md`; environment: local sandbox venv (numpy 1.26.4/python 3.12) |
| 3 — AST/MIC + versioned breakpoint providers | the provider-plugin engine (EUCAST 16.1 / CLSI M100-Ed36 / FDA STIC structure references), censoring operators, NO_BREAKPOINT/INSUFFICIENT_DATA semantics, version pinning + reproducibility, audit trails, the license-gated `load_table` import lane | **PASS (engine semantics; synthetic demo tables)** | `src/pharmaml/amr/{ast,breakpoints}.py`; `tests/test_amr_breakpoints.py` (known-answer arithmetic, the no-cross-fallback property loop, the PDR-of-breakpoints reproducibility pin, audit completeness); limitation: the tables ship SYNTHETIC DEMO rows — the independently reviewed known-answer suite against the OFFICIAL licensed tables is the acceptance gate before any clinical-validation claim (the standing next action) |
| 4 — resistance rules + coverage | organism-gated MRSA/VRE/ESBL/AmpC/CRE/CRAB/CRPA/FQ rules with separate genotype evidence; MDR/XDR/PDR category-coverage arithmetic (Magiorakos 2012 citation on every call); the PDR-forbidden-on-incomplete-coverage property loop | **PASS (seed ruleset)** | `src/pharmaml/amr/resistance.py`; `tests/test_amr_resistance.py` (organism gating, genotype-separation, the 200-case coverage property loop); limitation: the category lists are the seed subset — verify against the reference on the sync lane |
| 5 — epidemiology + ML | antibiograms (first-isolate policy, Wilson 95% CIs vs an independently computed known answer, small-cell suppression, methodology block), the GLASS/EARS-Net-shaped surveillance CSV adapter preserving aggregation level; **the AMR-ML training lane SHIPPED r409 (Batch 5 closed)**: the leakage-controlled genotype→phenotype trainer over clearly-labelled SYNTHETIC cohorts — organism-gated (mixed cohorts + spec mismatches refused), subject-grouped splits (repeat isolates never span sides, checked not assumed), the external site-B held out of training, the decision threshold calibrated on the training split only, documented fixed hyperparameters (no evaluation-data tuning), per-split accuracy/balanced-accuracy/sens/spec/PPV/NPV/AUROC + the leakage report; the known-answer floor pinned on all six supported tasks | **PASS (epidemiology + the ML lane; synthetic cohorts)** | `src/pharmaml/amr/ml.py` + `tests/test_amr_ml.py` (10: determinism, synthetic labelling, task/size gates, organism gates, leakage property loops, the known-answer floor, the honest vocabulary); the 3 new API lanes (`/ml/tasks`, `/ml/cohort`, `/ml/train`) + 3 API tests; the BacteriologyPage ML stage (the cohort→train flow with the leakage report) + the page test; limitation: the cohorts are SYNTHETIC demo data by design — the licensed-table known-answer suite remains the clinical-validation gate |
| 6 — frontend, reports, accessibility | the `BacteriologyPage` ten-stage sequential workflow over the real API; the manifest+sha256 export; accessible tables (caption + scoped headers), keyboard-navigable stepper, sr-only category labels; **the G-8 keyboard-only audit CLOSED r410** (the part24 follow-up the r408 row queued): the manual browser walk over the live Vite+backend chain — tab sequence (the 10 stage buttons in order, the named status-board region, the stage action buttons), focus visibility (the 2px `--color-ring` #076f73 ring painted at `:focus-visible`), keyboard activation (workspace entry, stage switches, the search submit, the cohort→train flow, the report export — all Enter-driven), the combobox lane (ArrowDown opens, arrows move, Enter selects), tables (sr-only captions with live counts, `scope="col"` headers), `aria-current="step"` on the active stage, sr-only labels surfacing as accessible names, the 42-tab no-trap walk; PLUS the automated guard (4 new vitest: the nav/aria-current pin, the keyboard stage switch, the labelled search + natural tab order + no-positive-tabindex, the caption/scope table invariant) which CAUGHT one real defect — the stage stepper's raw buttons carried no `focus-visible:ring` classes (browser-default outline only, inconsistent with the design system) — fixed at source and live-re-verified | **PASS (with the r410 audit + automated guards)** | manual evidence: `download/r410-a11y-01..06-*.png` (desktop + 390px, ink-verified, zero console/page errors); automated: `frontend/src/features/bacteriology/__tests__/BacteriologyPage.test.tsx` (11 tests incl. the G-8 guard block); the fix: `BacteriologyPage.tsx` stepper classes; environment: local sandbox (the r404 browser chain — handshake backend + Vite dev proxy); the G-8 full-app audit across EVERY workspace remains the standing P3 lane (this row's scope was the part24 mandate's new AMR workspace) |
| 7 — GitHub Actions / Windows / GPU / security / low-disk for the AMR surface | **the AMR runner legs wired + dispatched r409; the live verdicts landed r409/r410**: the CI trigger corruption fixed (`branches: ain]` → `[main]` since the first CI commit — push/PR triggers never fired; the r397 "proof rides the next live CI runs on main" note is finally actionable), the AMR suite added to the CI python job (ubuntu-latest × py 3.10/3.11/3.12), the AMR engine smoke (`tools/amr_engine_smoke.py`) added as a windows-latest step, security-scan + penetration-test dispatched at the r409 tree; **CI run 46923436572 SUCCESS at `1d5d4b8d` (the first fully-green push-triggered CI run in the repo's history — the repaired trigger's first cycle caught the stale root-README source-version stamp, fixed at `1d5d4b8d`) and re-confirmed SUCCESS at the r409 close commit `6ebf4aee` (run 46924385997); security-scan run 46921852652 SUCCESS; the penetration-test run 46921860735 honestly STILL SCANNING at the r410 close (dispatched 2026-12-02T16:02Z at tree `345e82db`; the 360-minute budget per the workflow's r364 note) — its verdict rides the next round**; the release ladder stays owner-gated (part24's no-release rule) | **PARTIAL (ubuntu + windows + security-scan legs GREEN with run IDs; the pen-test verdict pending; the release-ladder Windows build leg stays owner-gated)** | ci.yml 46923436572 + 46924385997 (push, main); security-scan 46921852652; penetration-test 46921860735 (in progress at close); the windows-2022 build+smoke of an INSTALLER rides the next AUTHORIZED ladder fire; the standing GPU/owner-desktop/signing/low-disk blockers are unchanged from FINAL_AUDIT_SUMMARY |
| 8 — final docs + release candidate | this report, the ADR, CHANGELOG, the worklog R408/R409/R410 entries, the pins re-true, the v1.2.277/r409-v1.2.278/r410-v1.2.279 ships; **the r410 close-out: the final round report + the next-round resume map appended below** | **PASS (ships); the release publish stays owner-gated** | the rounds' gate outputs (below); NO GitHub release/tag published for 1.2.277/1.2.278/1.2.279 — part24's no-release-without-explicit-authorization rule (the v1.2.276 release stands) |

## The gate (this round's terminal tree)

- pytest ten-chunk gate: see the worklog R408 entry for the per-leg
  ledger (the runner's state log is `scratch/scripts/suite_runner_r408.py` /
  `/tmp/suite408_state.txt`).
- ruff whole-tree green (after the 746-file mode drill — the rollback
  had reset disk modes; the EXE002 class from r407 recurred and was
  re-swept).
- mypy: 330 source files, 0 errors (up from 319 — the `pharmaml.amr`
  package).
- tsc: 0 errors; vitest: **802/802** (up from 796).
- Contract: `contracts/openapi.json` re-exported (185 paths / 142
  schemas — the AMR routes included); `api.d.ts` regenerated; the
  contract drift guard green.

## The honest residue (unchanged blockers, restated)

- Real NVIDIA GPU lanes: **BLOCKED** (no GPU on hosted runners;
  self-hosted runner required).
- Owner-desktop interactive legs: **NOT TESTED** (the manual checklist
  pass on real Windows).
- Code signing: **BLOCKED** (certificate-gated).
- Low-disk controlled test: **BLOCKED** (disposable runner/VHD
  required).
- Licensed breakpoint tables: **NOT SHIPPED** by design (the synthetic
  demo rows + the owner-managed import lane; the known-answer suite
  against official tables is the clinical-validation gate).
- The AMR-ML lane's cohorts are SYNTHETIC demo data by design (r409
  closed the Batch-5 training-lane debt; no clinical claim rides the
  metrics — the licensed-data gate above stands).
- The AMR runner legs' live evidence: the r409 push fires the repaired
  CI on main (ubuntu × 3 pythons + the windows AMR smoke step); the
  security-scan + penetration-test dispatches run at the r409 tree.
  The release-ladder Windows installer build remains owner-gated.
- G-7 and G-9: **CLOSED r410** (the code lanes shipped this round —
  see the r410 addendum below).  The taxonomy/AWaRe verification sync
  and the AMR PDF report lane: **queued** (the documented follow-up
  lanes), as is G-8's full-app keyboard audit beyond the new
  workspace (closed for the AMR slice r410).

## The r410 final round report (part24 Batch 8 — the close-out)

The part24 arc in three rounds: **r408** (Batches 0–4 + 6 + 8's first
ship: the `pharmaml.amr` engine, the 13-lane API surface, the
ten-stage frontend, the ADR, v1.2.277), **r409** (Batch 5 closed: the
leakage-controlled AMR-ML training lane + its 3 API lanes + the ML
stage flipped live; Batch 7 executed: the CI trigger repaired, the AMR
suite + windows smoke wired into ci.yml, security-scan + pen-test
dispatched; v1.2.278), **r410** (Batch 6's G-8 sub-lane closed: the
keyboard-only audit + the automated guards + the stepper focus-ring
defect fixed; Batch 1's G-7/G-9 code lanes closed: the
compatibility-gated run comparison + the environment card over the
run registry and model artifacts; the Batch-7 live verdicts recorded;
this final report + the resume map; v1.2.279).

The part24 directive's own batch ledger, closed:

- Batches 0/2/3/4/5/6: **PASS** (rows above; the standing limitations
  restated per row — synthetic demo tables, seed ruleset, synthetic
  ML cohorts, all by design with their verification gates named).
- Batch 1: **PASS** (the docs reconciliation executed r408; G-8's
  NEW-workspace slice closed r410 — the keyboard-only audit + the
  automated guards + the stepper focus-ring fix; G-9 closed r410 —
  the typed environment card (`pharmaml-environment-card/1`) rebuilt
  FROM the stored run record, served at
  `GET /runs/{run_id}/environment-card`, riding every model artifact's
  meta, secrets/hostnames excluded by test; G-7 closed r410 — the
  compatibility-gated comparison lane (`POST /runs/compare`,
  `pharmaml-run-comparison/1`) refusing task/metric/dataset/fingerprint
  mismatches by test. The full-app keyboard audit beyond the AMR
  workspace remains the honest queued residue).
- Batch 7: **PARTIAL** (CI 46923436572 + 46924385997 SUCCESS,
  security-scan 46921852652 SUCCESS, the windows AMR smoke rides the
  green CI runs; the pen-test 46921860735 verdict pending at close;
  the release-ladder Windows build owner-gated per the no-release
  rule).
- Batch 8: **PASS** (ships 1.2.277/1.2.278/1.2.279; NO release/tag —
  the v1.2.276 release stands as the published line).

## The next-round resume map (r411+)

1. **The pen-test verdict** — poll run 46921860735 (or its successor
   on the Monday 04:30 UTC slot); on any non-suppressed Critical/High
   finding, the severity gate fails the workflow — triage per
   `docs/QA/PENETRATION_TEST_PLAN.md` §5 before anything else.
2. **The standing honest blockers** (unchanged): real-GPU lanes,
   owner-desktop interactive legs, code signing, the low-disk
   controlled test, the licensed breakpoint tables' known-answer
   suite (the clinical-validation gate).
3. **The gap register's remaining P3 residue**: the full-app
   keyboard audit (G-8 beyond the AMR workspace), the
   taxonomy/AWaRe verification sync, the AMR PDF report lane
   (G-7/G-9 code lanes closed r410 — the gap register's own rows are
   the reconciliation record).

> **r722 closure addendum (2026-12-19):** the three queued follow-up
> lanes named in item 3 are closed — see
> `PART24_RESIDUE_CLOSURE_R722.md` and `KEYBOARD_ACCESSIBILITY_AUDIT.md`.
> The historical rows above stay as the r410 record; the live state is
> the closure document plus `DEFECT_REGISTER.md`'s r722 addendum.
4. **The release ladder** stays owner-gated: the next authorized
   publish fires `windows-release.yml` at the then-current tag
   (v1.2.276 stands published; 1.2.277–1.2.279 shipped as zips only).
5. **The house ritual**: the ten-chunk gate, the six-home zip parity,
   the offsite mirror, the worklog + counter + push ride every round;
   the collection pin and the web pins re-true on every tree change.


## The r410 Batch-1 addendum — the G-7/G-9 code lanes (the shipped evidence)

**G-9 — the environment card.** `pharmaml.ml.provenance` gains
`build_environment_card()` (the live builder: app version, the CI-
injected git revision, Python implementation, OS, CPU, the observed-
only CUDA capability — CPU torch answers `available: false`, never a
fabricated true — the eight pinned package versions, the requirements
lock hash when resolvable, the seed, the canonical-JSON `config_hash`,
the numeric-thread settings, the UTC collection stamp; no hostname,
no user paths, no environment dump — the privacy rule pinned by
test) and `card_from_environment()` (the reproducibility direction:
the card rebuilt FROM the stored run record, never re-sampled — the
blocks the stored snapshot predates stay null and named).
Surfaces: `GET /api/v1/runs/{run_id}/environment-card` (derived from
the record) and every model artifact's `meta.environment_card` (built
at registration with the artifact's own config hashed). Tests:
`tests/api/test_runs.py::TestEnvironmentCard` (3: the derived-not-
re-sampled direction, the config-hash determinism, the 404),
`...::TestEnvironmentCardBuilder` (4: schema/privacy, canonical hash,
observed-only GPU, named nulls), `test_datasets_ml_artifacts.py`
(the artifact card carries the schema, versions, config hash, and
leaks no hostname/token/secret key).

**G-7 — the comparison lane.** `pharmaml.api.runs.compare_run_records`
(the part24 gate: completed `ml.train` runs only; same task type, same
primary-metric definition, same dataset identity AND shape/target
fingerprint — every mismatch raises a typed error naming the
dimension) + `POST /api/v1/runs/compare` (order preserved, 2–8 runs,
404 per unknown id, the typed rejections ride the honest-422
client-error handler). The payload carries the schema tag, the
dataset/task/metric echo, one row per run (model, mode, seed,
cv_mean/std/scores, tuned flag, best_params, preprocessing, created_at)
and the descriptive best-run verdict with the not-proof notice.
Tests: `TestRunComparison` (5: the two-run comparison end to end, the
404, the 422 under/over-bound, the cross-dataset refusal) +
`TestCompareRunRecordsUnit` (8: every gate dimension pinned at unit
level). The contract rides the same re-export: 190 paths / 145
schemas (+2/+1), `api.d.ts` regenerated, the four count pins trued.
