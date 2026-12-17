# Defect and Gap Register — part28 (2026-12-16)

Companion to `INDEPENDENT_REPOSITORY_AUDIT.md`. Each record: ID, scope,
site, reproduction, expected vs actual, root cause, fix, regression pin,
verification, status. Statuses follow the part28 vocabulary:
`VERIFIED / FIXED_PENDING_RETEST / PARTIALLY_VERIFIED / NOT_VERIFIED /
FAILED / BLOCKED_EXTERNAL / ACCEPTED_RISK / NOT_APPLICABLE`.

---

## P-1 (P1, fixed) — the classifier hypermodel lost its `penalty` slot

- **Scope**: desktop / Python, `pharma-ml-toolkit/src/pharmaml/ml/models.py` (the `logistic_regression` `ModelSpec`).
- **Site**: `param_grid` at the registry entry (~line 393).
- **Reproduction**: `python -m pytest tests/test_cli_features.py::TestMLTuneCommand::test_classification_only_family_uses_classifier_hypermodel -q` at the 7aaf43f7 tree → `FAILED` (`assert "penalty" in out`, trials print `{'C': 0.01}`).
- **Expected**: the random-tuner CLI output for a classification-only family includes every registry grid key, `penalty` among them.
- **Actual**: the grid carried `C` alone; the search space silently shrank.
- **Root cause**: commit `351d2811` (the r707-follow-ups dependency-freshness triage, absorbed into main at the r708 window) dropped the slot on the claim "scikit-learn 1.10 removed LogisticRegression(penalty=)". **The claim is false for the pinned stack** — requirements.txt pins scikit-learn 1.5.2, where `penalty` is a live parameter (verified: `LogisticRegression(penalty="l1", solver="liblinear")` constructs). The "1.10" in question is an unpinned future the workflow was triaging, not the runtime.
- **Why it shipped**: the ten-chunk gate of the r708 window ran before the absorb landed in its tree, and no CI lane covers `tests/test_cli_features.py` (the workflow's pytest lanes cover other files) — the class slipped every remote gate.
- **Fix**: the grid restored to `{"C": [0.01, 0.1, 1.0, 10.0], "penalty": ["l2"]}` (the exact pre-regression form — `l2` is the default-solver-compatible entry; richer penalty values would need a solver change and are deliberately out of scope). The false comment replaced with the true provenance.
- **Regression pin**: the existing `test_classification_only_family_uses_classifier_hypermodel` (pinned this class); verified red-at-7aaf43f7-tree → green-after-fix.
- **Verification**: focused test green after the fix; the full a-c gate leg re-run at close.
- **Status**: FIXED (this window).

## P-2 (P1-class phantom, register trued) — F-356-02 "ci.yml reads branches: ain]"

- **Scope**: shared automation, `.github/workflows/ci.yml` + `docs/QA/SECURITY_REMEDIATION_REGISTER.md`.
- **Prior claim**: the register recorded the live trigger filter as `branches: ain]` (the `[` of `[main]` lost), status **OPEN** for many rounds, "deliberately not applied — pending the owner's preference."
- **Independent verification**: `od -c` on the live file at `7aaf43f7` → the bytes are `b r a n c h e s : [ m a i n ]` on **both** push and pull_request triggers. `git log -S 'branches: ain]'` → zero commits ever contained the corrupted string. Reproduction of the artifact: `printf 'TEST1: [main]\n'` renders as `TEST1: ain]` in the agent tool pipeline — the terminal rendering eats the `[m` byte pair, so every file containing the literal `[main]` *displays* as `ain]`.
- **Root cause**: a viewing-pipeline artifact misdiagnosed as file corruption by an earlier round; the register then carried the corrupted string in both its "observed" and "proposed" fields (both written through the same artifact-eaten view).
- **Fix**: register entry trued to **RESOLVED (invalid — phantom defect)** with the byte-level evidence; guard added (`tests/test_ci_trigger_contract.py`, 4 tests: push scope == `[main]`, PR scope == `[main]`, `workflow_dispatch` present, artifact signature absent from raw bytes). No change to the ci.yml itself (it was never broken; trigger breadth untouched — the billing-adjacent rule respected).
- **Verification**: the 4 guard tests pass; Actions API confirms #785–#787 fired on `push` to `main` and #788 via `workflow_dispatch`.
- **Status**: RESOLVED (the defect never existed in the bytes; the claim is now disproved and pinned).
- **Lesson recorded**: never assert a file's content from a displayed string alone — verify critical literals at the byte level (`od -c` / `base64` / hex) before recording a corruption claim.

## P-3 (P2, fixed) — root tsc: invalid `turbopack.filesystemCache` key

- **Scope**: root web app, `next.config.ts` (line ~46).
- **Reproduction**: `bunx tsc --noEmit` → `TS2353: 'filesystemCache' does not exist in type 'TurbopackOptions'`; the dev server also warns at every boot ("Unrecognized key(s) in object: 'filesystemCache' at 'turbopack'" — visible in `dev.log`).
- **Root cause**: the r416 recovery repair pinned `filesystemCache: false` to stop a Next dev-cache crash loop; that key was **removed from the TurbopackOptions surface by the Next 16.5.2 generation** — leaving a silent no-op that breaks tsc and warns at boot.
- **Fix**: key removed with the full historical rationale preserved in the config comment (the removal changes no runtime behavior — the key was already ignored; it only cleared the boot warning and the tsc gate).
- **Verification**: `bunx tsc --noEmit` → clean after the fix.
- **Status**: FIXED (this window).

## P-4 (P2, fixed) — root tsc: stream `data` listener under-typed

- **Scope**: root web app, `src/lib/toolkit-fs.ts` (`readToolkitFileBounded`, line ~557).
- **Reproduction**: `bunx tsc --noEmit` → `TS2345` (a `(chunk: Buffer) => void` listener where Node's typings declare `string | Buffer`).
- **Root cause**: the listener narrowed the declared chunk union to `Buffer` — true at runtime (no encoding set) but false at the declared-type level.
- **Fix**: the listener now takes the declared union and narrows honestly (`Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)`); the accumulated length/push use the narrowed value. No behavior change.
- **Verification**: `bunx tsc --noEmit` → clean.
- **Status**: FIXED (this window).

## P-5 (P3, fixed) — root lint: verbatim ECC copy trips `no-require-imports`

- **Scope**: shared automation, `.agents/skills/frontend-design-direction/scripts/check-evidence.js` (the new curated copy) + `eslint.config.mjs`.
- **Reproduction**: `bun run lint` → 2 errors (`A require() style import is forbidden`) at the copied file's lines 4–5.
- **Root cause**: the curated copies are **hash-identical verbatim ECC content** (pinned by `test_ecc_manifest.py`) and cannot be edited; the root lint walk covers `.agents/` while `skills/` (the source tree) was already ignored — an inconsistency surfaced by this window's first-ever curated copy carrying a script.
- **Fix**: `.agents` added to the eslint ignores with the rationale (verbatim upstream content is not root-app lint surface; the `skills` precedent). Lint → 0 errors / 1 pre-existing warning (`command-palette.tsx:354`, `window.location.assign` — recorded, not this window's).
- **Status**: FIXED (this window).

## P-6 (P3, environmental, fixed) — metadata-drift guard vs the recovery remote form

- **Scope**: shared automation, git remote config vs `tests/test_checkpoint_tooling.py::TestMetadataDrift::test_pyproject_homepage_is_the_real_remote`.
- **Reproduction**: after the rollback recovery re-added the remote as `https://MrMMA2004@github.com/…` (userinfo embedded for askpass), the drift guard failed (homepage `https://github.com/MrMMA2004/pharma-ml-toolkit` is not a substring of the userinfo form).
- **Root cause**: the recovery's first remote form embedded the username; the repo's own guard requires the plain form.
- **Fix**: `git remote set-url origin https://github.com/MrMMA2004/pharma-ml-toolkit.git` — askpass answers both prompts with the PAT (GitHub accepts the token as username), verified by a live `git ls-remote`; the drift test green.
- **Status**: FIXED (environmental).

## G-1 (gap, fixed) — no design-system skill route

- **Scope**: shared automation, `scripts/skill_router.py` + `.agents/skills/`.
- **Evidence**: routing "design system delta audit and visual token integration" matched `react-frontend` only through the "frontend" keyword and never surfaced design guidance; `--list` shows no lane carrying `design-system` or `frontend-design-direction` — exactly the gap part28 §4.3 predicted.
- **Fix**: both ECC skills added to the react-frontend lane's ECC set with scoped keywords (`design`, `visual`, `palette`, `typograph`); curated real-file copies created (hash-identical, verified); `CURATED` parity list extended 26 → 28; routing test case added; AGENTS.md count trued.
- **Verification**: 18 routing/parity tests green; the router output now lists both skills `[READY]` for a design task.
- **Status**: FIXED (this window).

## G-2 (gap, documented) — AGENTS.md misdescribed tracked `scratch/` as untracked

- **Scope**: shared automation, `AGENTS.md` line 21.
- **Evidence**: `git ls-files scratch/` → **1,860 tracked paths** (408.2 MB) while AGENTS.md said "(untracked)".
- **Fix**: description trued with the measured census + pointer to the scratch cleanup audit.
- **Status**: FIXED (this window).

## E-1 (environmental, documented) — the node_modules reaper degraded the detached vitest run

- **Scope**: verification infrastructure.
- **Evidence**: the detached vitest run (output `scratch/r709_vitest.txt`) degraded mid-run — `Cannot find module 'dequal/lite'` from the hardlinked tree, 194 unhandled errors, worker-fork crashes; 100 of 292 test files collected before the run degraded. The sandbox reaps every `node_modules` inside `~/my-project` at each tool-call boundary; concurrent tool calls during a detached run starve the tree.
- **Disposition**: environmental, not a product defect; the in-call run pattern (restore + run inside a single tool call, the documented `nm_restore.sh` usage) is the durable lane — executed at close (prior-window baseline rc=0 at 408 s).
- **Status**: ACCEPTED_RISK (environmental; mitigation documented).

## E-2 (environmental, documented) — gate leg api SIGKILL under concurrent memory pressure

- **Scope**: verification infrastructure.
- **Evidence**: leg api rc=-9 (SIGKILL) at 519 s while vitest + tsc + lint ran concurrently in the same window (the leg budget is 2700 s — not a timeout kill; the OOM class). Prior-window baseline: rc=0 at 603 s.
- **Disposition**: make-up re-run launched standalone at this window's close.
- **Status**: environmental; retest evidence recorded at close.

## Standing blockers (unchanged from the r708 ledger, re-confirmed as still blocked)

| ID | Item | Status |
|---|---|---|
| S-1 | Authenticode signing (owner certificate) | BLOCKED_EXTERNAL |
| S-2 | GPU/CUDA desktop acceptance (owner hardware) | BLOCKED_EXTERNAL |
| S-3 | Figma design review access | BLOCKED_EXTERNAL |
| S-4 | Owner physical-machine clean install/upgrade | BLOCKED_EXTERNAL (hosted Windows smoke #19 green remains the machine-verified class) |
| S-5 | Prisma 7 audit-branch merge decision | BLOCKED_EXTERNAL (owner authorization; branch preserved, CI #788 green — see INDEPENDENT_REPOSITORY_AUDIT §4) |

## P-7 (P2, fixed — the post-push catch) — the trigger-contract guard imported PyYAML, absent from the nightly core lane

- **Scope**: shared automation, `pharma-ml-toolkit/tests/test_ci_trigger_contract.py` (the part28 window's own F-356-02 guard) vs `.github/workflows/nightly.yml`'s core-shard install set.
- **Site**: the module-level `import yaml` (line 21 of the first version).
- **Reproduction**: the Nightly #21 (the first scheduled run at the r709 terminal `b8a79c69`, 2026-12-16T13:00Z) — all four `Core suite (shard n/4)` jobs + the coverage combine RED at the **Collect the core suite** step, `pytest --collect-only` exit code 2; the step's stdout was redirected to `/tmp/collected.txt` (not visible), but the only yaml-importing test file in the collection scope is this guard, and the core lane's installer set (verified: `installer-requirements.txt` minus the Qt pins) carries no PyYAML.
- **Root cause**: the guard was written against the local full venv (which carries pyyaml 6.0.3) and no CI lane that ran pre-push collects the file — the exact coverage-gap class the register documented for `test_cli_features.py` (only the nightly core shards and the local gate collect it; the local venv masked the missing dep).
- **Fix**: the guard rewritten stdlib-only — a line-scoped reader over the raw workflow bytes (`_on_block_lines`), which is also the byte-level discipline the F-356-02 lesson itself prescribes (assert literals from the raw bytes, never through a re-serialization layer). The four tests keep their exact intents and count; 4/4 green locally; the collection count unchanged.
- **Verification**: `pytest tests/test_ci_trigger_contract.py -q` → 4 passed; `grep import yaml` → zero; the fix-up push's CI recorded at close.
- **Status**: FIXED (the r709 addendum — the post-push catch class, same-window).

## Batch B verification addendum (r713, 2026-12-17) — the registry-wide grid validity sweep

- **Scope**: desktop / Python, `src/pharmaml/ml/models.py` — every `ModelSpec.param_grid` (32 grid-bearing entries of the 33-entry registry, 101 grid keys across both task lanes).
- **Method**: the P-1 regression class generalized — every grid key checked against the estimator the registry actually builds (`build_model(name, task)`) under the toolkit's own documented validation rule: `get_params()` **union** the constructor signature (CatBoost's `get_params()` reports only explicitly-set init params; the constructor-signature lane is the documented second source, per `build_model`'s own docstring). Ad-hoc sweep first (TDD): a naive `get_params()`-only probe flagged catboost's `iterations`/`depth` — investigated and disproved as a probe artifact (the constructor accepts both; `build_model` documents the union rule for exactly this case); the union-rule sweep then ran **CLEAN — zero defects**.
- **Result**: no sibling of the P-1 dropped-slot regression exists anywhere in the registry at the pinned stack (scikit-learn 1.5.2 et al. per `requirements.txt`).
- **Regression lock**: `tests/test_registry_grid_validity.py` (34 tests: the two registry-wide sweeps — key validity + value-list wellformedness, with an anti-vacuity floor of ≥100 key checks — plus one parametrized per-model build-and-validate lane with the optional-backend skip pattern). Green on first landing.
- **Status**: VERIFIED (no defect found; the class is now pinned).
