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
| 5 — epidemiology + ML | antibiograms (first-isolate policy, Wilson 95% CIs vs an independently computed known answer, small-cell suppression, methodology block), the GLASS/EARS-Net-shaped surveillance CSV adapter preserving aggregation level; the AMR-ML training lane honestly QUEUED (the task declaration `AMRModelRunSpec` fixed) | **PARTIAL** (epidemiology PASS; ML queued) | `src/pharmaml/amr/epidemiology.py` + `tests/test_amr_epi.py`; the ML lane's honest queued state on `/amr/status` and the page (no fabricated results); next: the Batch-5 leakage-controlled training lane |
| 6 — frontend, reports, accessibility | the `BacteriologyPage` ten-stage sequential workflow over the real API; the manifest+sha256 export; accessible tables (caption + scoped headers), keyboard-navigable stepper, sr-only category labels | **PASS** | `frontend/src/features/bacteriology/BacteriologyPage.tsx` + `__tests__` (6 vitest: registry stability, boundary banner, catalog lanes, interpretation rendering, honest INSUFFICIENT_COVERAGE, error surfaces); tsc 0; the full vitest suite 802/802; limitation: the G-8 keyboard-only audit across the NEW workspace's every control is a queued sub-lane (the page is keyboard-navigable by construction; the systematic audit is the part24 follow-up) |
| 7 — GitHub Actions / Windows / GPU / security / low-disk for the AMR surface | not dispatched this round | **NOT TESTED** | the part24 Stage 2 lane: the AMR surface's runner legs (windows-2022 build+smoke with the new module, security scans over the new upload surfaces) ride the next ladder fire — no workflow was dispatched for the AMR code this round, so no PASS is claimed; the standing GPU/owner-desktop/signing/low-disk blockers are unchanged from FINAL_AUDIT_SUMMARY |
| 8 — final docs + release candidate | this report, the ADR, CHANGELOG, the worklog R408 entry, the pins re-true, the v1.2.277 ship | **PASS (ship); the release publish stays owner-gated** | the round's gate output (below); NO GitHub release/tag published for v1.2.277 — part24's no-release-without-explicit-authorization rule (the v1.2.276 release stands) |

## The gate (this round's terminal tree)

- pytest ten-chunk gate: see the worklog R408 entry for the per-leg
  ledger (the runner's state log is `scratch/suite_runner_r408.py` /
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
- AMR-ML training lane, G-7/G-8/G-9, the taxonomy/AWaRe verification
  sync, the AMR PDF report lane: **queued** (the documented
  follow-up batches).
