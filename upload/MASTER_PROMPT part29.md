# PharmaML Studio --- Master Audit, Repair, UX, Performance, Skills and Branch-Consolidation Prompt

Repository: https://github.com/MrMMA2004/pharma-ml-toolkit\
Default branch: `main`\
Execution mode: source-code-first brownfield engineering; no speculative
rewrites.

## 0. Non-negotiable rules

1.  Re-fetch the live repository state before work. Source code, current
    commits, CI logs, PR diffs, and actual runtime behavior are
    authoritative. Worklogs, round reports, comments, and prior
    summaries are discovery aids only---not proof.
2.  Inspect before editing. Reproduce each defect, capture exact steps,
    logs, network/API responses, environment, and failure. Add a failing
    regression test before changing code.
3.  Preserve working functionality, user data, scientific correctness,
    local-first/offline behavior, authentication, origin checks, Tauri
    capabilities, and backward compatibility.
4.  Use small reviewable commits and separate workstreams. Never rewrite
    Git history, force-push, bypass branch protection, disable security
    checks, or publish a release without explicit authorization.
5.  Keep the Web Console, Desktop Studio, and Python Toolkit as distinct
    product surfaces. Preserve the existing modular-monolith +
    local-first architecture.
6.  Never fabricate successful tests, screenshots, telemetry, metrics,
    or support claims. If Windows hardware or GUI validation is
    unavailable, state the exact outstanding acceptance test.
7.  User-facing GUI supports English and Persian. Source code,
    identifiers, developer documentation, and new skills remain English.
8.  Do not remove scientific caveats, data provenance, safety warnings,
    or meaningful limitations when simplifying GUI copy.

## 1. Live repository facts to verify again

A live GitHub inspection on 2026-12-17 observed: - `main` SHA:
`4e72cced9f0c0c98a1813f0cf9f9e05d0578b438`. - Desktop UI:
`pharma-ml-toolkit/frontend/` (React/TypeScript), Tauri 2/Rust under
`pharma-ml-toolkit/src-tauri/`, Python package under
`pharma-ml-toolkit/src/pharmaml/`, FastAPI routes under
`pharma-ml-toolkit/src/pharmaml/api/routes/`. - Important files: -
`frontend/src/features/ml/MLPage.tsx` -
`frontend/src/services/artifacts/download.ts` -
`frontend/src/services/artifacts/client.ts` -
`frontend/src/services/settings/types.ts` -
`frontend/src/services/settings/store.ts` -
`frontend/src/styles/globals.css` - `frontend/src/services/i18n/en.ts`
and `fa.ts` - `frontend/src/components/system/ResourceMonitor.tsx` -
`src/pharmaml/ml/training.py` - `src/pharmaml/api/routes/ml.py` -
`src/pharmaml/api/routes/artifacts.py` -
`src/pharmaml/api/routes/system.py` - Current theme settings observed:
`light | dark | system`; density `comfortable | compact`. CSS includes
Mineral light/dark tokens and chart palettes, but the complete set of
Design System alternative themes is not yet exposed as selectable
application themes. - `MLPage.tsx` export currently appears to register
an artifact through `/api/v1/visualization/table`, then expose a
separate Download button. Export is disabled when there is no prediction
result or while busy. The user reports that clicking Export does
nothing. Reproduce and trace; do not assume this code path works. -
Artifact download already includes digest verification and Tauri
save-dialog/browser-anchor paths. Audit end-to-end before replacing
it. - CPU temperature currently calls `psutil.sensors_temperatures()`.
The backend code documents that psutil may raise `NotImplementedError`
on Windows. Do not label GPU temperature as CPU temperature or invent an
estimate. - Existing skill locations: `.agents/skills/` and a very large
`skills/` tree, including `skills/ecc/`. Inventory before adding more. -
`scratch/` is cluttered: earlier tree inventory found roughly 1,752
files directly under its root plus many nested round/batch/wave folders.
It contains scripts, logs, branch snapshots, PDFs, PNG/SVG assets, JSON
evidence, archives, notebooks, and generated outputs. Preserve unknown
evidence. - Earlier branch inventory showed `main`, an audit branch, and
several Dependabot branches. Many were stale/diverged; one open PR was
#76 (Polars range). Re-fetch all branch/PR states before action.

Deliverable: `docs/audits/BASELINE_AUDIT.md` with timestamp, exact
commit SHA, branches/PRs, CI status and links, test commands, confirmed
issues, suspected causes, and environment limitations.

## 2. Phase A --- Full source and runtime audit

Inspect the complete call chain for each reported issue: UI
state/component → frontend service → OpenAPI schema → FastAPI route →
domain/service function → JobManager → persistence/artifact/filesystem →
user-visible outcome.

Inspect the repository tree, manifests/lockfiles, workflows, tests,
release packaging, Tauri capabilities, sidecar lifecycle, settings
migrations, localization dictionaries, and skill discovery/router.
Search for duplicated logic, stale references, unsafe filesystem
operations, missing tests, and architectural drift.

For every roadmap item, assign exactly one status: `Verified Working`,
`Partially Working`, `Broken`, `Not Implemented`, or
`Not Verifiable in Current Environment`. Attach evidence:
file/function/test names, commit SHA, CI run URL, and reproduction
steps. A named class or passing unit test is not proof of end-to-end
behavior.

Measure a baseline before optimizing: cold/warm startup, sidecar
startup, health/session handshake, first render, dataset import,
descriptor generation, ML training, chart rendering, export
creation/download, memory, CPU, idle polling, and package size. Use
repeatable representative data and report median/p95 where meaningful.

**Skills to load:** `.agents/skills/repo-scan/SKILL.md`,
`codebase-onboarding/SKILL.md`, `verification-loop/SKILL.md`,
`architecture-decision-records/SKILL.md`,
`benchmark-methodology/SKILL.md`,
`skills/ecc/agent-architecture-audit/SKILL.md`,
`skills/ecc/change-impact/SKILL.md`.

## 3. Phase B --- Fix ML execution (critical)

Reproduce from the actual GUI and test classification and regression,
small/medium/large datasets, numeric and categorical features,
missing/non-finite values, rare classes, imbalanced labels, supported
split strategies, tuning on/off, CV, held-out test, model
persistence/reload, prediction, cancellation, restart recovery, and
`n_jobs=1`, small positive values, and explicit `-1`.

Trace `MLPage.tsx`, frontend ML clients, generated OpenAPI types,
`routes/ml.py`, `ml/training.py`, model factories/registry,
preprocessing, split logic, JobManager, worker process lifecycle,
persistence, and job-result relay.

Verify: - selected dataset/target/features are current and valid; -
target is never included in X; - X/y rows remain aligned after cleaning,
splitting, and filtering; - IDs, SMILES, strings, duplicate columns,
categorical values, NaN and ±inf are handled intentionally; -
imputation/encoding/scaling are fitted inside each CV fold; - split
happens before fit and prevents leakage; - classification folds handle
rare classes correctly; - metrics match task type and class structure; -
all-NaN CV scores/fold failures are explicit and actionable; - model
parameters are checked against the real estimator; - estimator-level
`n_jobs`, CV workers, BLAS/OpenMP, and PyTorch do not oversubscribe; -
Windows multiprocessing `spawn` behavior is import-safe; - temporary
matrices and joblib serialization do not multiply memory unexpectedly; -
worker death/OOM/native crashes/missing
dependencies/timeouts/cancellation become typed, localized errors; -
progress is real; job state is persisted; cancellation is real or
honestly described; - completed results reliably reach the frontend.

The current training module documents `n_jobs=1` as the safe default and
a memory-aware resolver. Verify it is used on every route/CLI path. Keep
explicit `-1` support, but cap concurrency based on available RAM and
report effective workers and why they were reduced. Do not silently
reduce dataset size or change the scientific algorithm.

Improve error UX: concise, actionable, localized messages for invalid
data, insufficient samples/classes, split configuration, unsupported
model/task, missing dependency, memory/worker termination,
timeout/cancel, persistence failure, expired session/backend
unavailable, and unexpected errors. Raw tracebacks belong in a developer
diagnostic report with correlation ID; redact tokens and private paths.

Acceptance: 1. GUI classification training succeeds and returns valid
metrics. 2. GUI regression training succeeds and returns valid metrics.
3. Model appears in registry and reloads. 4. Prediction works with
reloaded model. 5. Progress/failure/cancel/recovery states are correct.
6. No leakage or row misalignment. 7. Windows resource usage is within
measured safe limits. 8. Regression tests cover Python, API, JobManager,
React, and desktop E2E.

**Skills:** `.agents/skills/mle-workflow/SKILL.md`,
`python-testing/SKILL.md`, `fastapi-patterns/SKILL.md`,
`react-testing/SKILL.md`, `e2e-testing/SKILL.md`,
`windows-desktop-e2e/SKILL.md`, `verification-loop/SKILL.md`.

## 4. Phase C --- Fix Export (critical)

Reproduce export after a successful prediction for CSV, TSV, XLSX. Also
test no prediction, zero rows, row cap and cap+1, Unicode, large output,
disk full, permission denied, canceled native dialog, expired session,
digest mismatch, Tauri desktop, and supported browser mode.

Trace: - Export button disabled/loading logic; - `handleExport`,
`handleDownload`, `buildPredictionExportRows`; -
`VisualizationTableRequest` and generated contract; -
`/api/v1/visualization/table` route and artifact registry; - artifact
store/persistence; - `artifactsApi.view/download`; - raw API client
session/token headers; - digest calculation/response headers; -
`saveArtifact()` in `services/artifacts/download.ts`; - Tauri
`save_artifact` command, save dialog, capability/path validation,
write/flush/read-back; - browser Blob URL and anchor fallback.

Check route/response mismatches, missing auth headers, CORS/origin
restrictions, JSON-vs-binary parsing, stale state, swallowed errors,
discarded promises, disabled button, click interception, IPC
command/argument mismatch, unwritable paths, digest/content-length
errors, and premature Blob URL revocation.

Choose a clear UX contract: - Preferred: Export creates artifact and
immediately opens native Save dialog (Tauri) or initiates browser
download. - If creation and download remain separate, label them as
separate actions and visibly show "Export ready" plus an obvious
Download action. - Show progress; show filename/format/size on success;
cancellation is neutral, not an error; failures are actionable and
retryable. - Never say saved until host confirms write. - Preserve
SHA-256 integrity checks; never weaken verification to hide a failure.

Parse each resulting file independently and verify non-empty bytes,
columns, row count, values, Unicode, precision, and SHA-256 parity. Test
repeated exports and filename collisions. Acceptance requires a real
readable file in the user-selected destination.

**Skills:** `.agents/skills/e2e-testing/SKILL.md`,
`windows-desktop-e2e/SKILL.md`, `react-testing/SKILL.md`,
`fastapi-patterns/SKILL.md`, `security-review/SKILL.md`,
`verification-loop/SKILL.md`, `skills/ecc/browser-qa/SKILL.md`.

## 5. Phase D --- Expose Design System alternative themes

Inspect the actual Design System source assets/docs, not just
screenshots. Extract approved theme names, purpose, light/dark variants,
semantic tokens, surfaces, text, actions, borders, focus, status colors,
chart palettes, typography, component states, and contrast constraints.
Distinguish full application themes from chart-only palettes and density
options. Preserve Mineral identity; do not invent theme names.

Implement a typed theme registry and versioned settings model. Migrate
existing `light | dark | system` settings safely. Support approved theme
family + appearance (`light/dark/system`) + optional chart palette +
density, only if supported by source design. Provide safe fallback for
unknown/removed theme values.

Add Settings UI with preview swatches/cards, name, purpose, selected
state, live preview, apply/reset, keyboard accessibility, and
English/Persian strings. Use semantic CSS variables; no hardcoded
component colors. Ensure charts, Plotly, dialogs, popovers, tables,
tooltips, badges, and all mounted components update immediately without
reload. Test persistence after restart, contrast, all major screens,
screenshot regression, and OS `system` behavior.

**Skills:** `.agents/skills/design-system/SKILL.md`,
`frontend-design-direction/SKILL.md`, `frontend-a11y/SKILL.md`,
`react-testing/SKILL.md`, `windows-desktop-e2e/SKILL.md`,
`skills/ecc/design-system/SKILL.md`,
`skills/ecc/accessibility/SKILL.md`.

## 6. Phase E --- Correct CPU temperature monitoring

The current `psutil.sensors_temperatures()` path may return
`NotImplementedError` on Windows. This is a provider limitation. Do not
crash Resource Monitor; do not show GPU temperature as CPU; do not
fabricate estimates or treat sentinel `-273.15 °C` as valid.

Evaluate Windows-compatible providers, their license, maintenance,
installation footprint, security and packaging impact. Candidates to
assess (not assume installed): - LibreHardwareMonitor:
https://github.com/LibreHardwareMonitor/LibreHardwareMonitor - Open
Hardware Monitor:
https://github.com/openhardwaremonitor/openhardwaremonitor - supported
Windows-native/WMI sensor interfaces.

Prefer an offline-compatible, maintained, redistributable provider.
Avoid unsigned drivers or requiring another app without explicit product
approval.

Implement a provider adapter with `available`, `celsius`,
`sensor_label`, `provider`, `reason`, `last_updated`, `stale`, and
`error_code`. Probe asynchronously with strict timeout and bounded
polling; cache last valid value briefly and label stale data.
Distinguish CPU package/core from GPU and motherboard sensors. If no CPU
sensor exists, show a calm localized unavailable state; keep all other
telemetry healthy.

Test valid reading, no provider, timeout, permission denied,
malformed/sentinel values, multiple sensors, stale value, GPU-only
sensors, and provider crash. Use mocks plus real Windows hardware
acceptance.

**Skills:** `.agents/skills/python-patterns/SKILL.md`,
`python-testing/SKILL.md`, `fastapi-patterns/SKILL.md`,
`windows-desktop-e2e/SKILL.md`, `security-review/SKILL.md`.

## 7. Phase F --- Complete Persian localization and RTL

Audit every user-visible surface: navigation, page titles, forms,
placeholders, tooltips, help, buttons, validation,
loading/empty/success/error states, tables, charts/hover templates,
exports, modals, popovers, toasts, settings, diagnostics, jobs,
registries, ML/DL, docking, MD, PK/PD, generative, bacteriology/AMR,
visualization, and accessibility labels.

Do not assume `fa.ts` means complete localization. Find raw English
literals and backend messages rendered directly. Compare full nested key
trees of `en.ts` and `fa.ts`; fail CI on missing/extra keys and
interpolation mismatch. No silent blank fallback. Allow deliberate
English scientific abbreviations (SMILES, QSAR, ROC-AUC, SHAP, CPU, GPU,
API) via a terminology glossary and allowlist.

Persian must be technically accurate, consistent, concise, natural, and
appropriate to medicinal chemistry, QSAR, statistics, ML/DL, docking,
PK/PD, MD, microbiology, and AMR. Preserve identifiers, chemical
strings, model names, column names, code, paths, units, and file
extensions. Add a glossary with English term, approved Persian
equivalent, context, and notes.

Verify `lang=fa`, `dir=rtl`, logical CSS properties, bidi isolation for
mixed Persian/Latin, chart/table/form direction, keyboard order,
screen-reader labels, and readability of SMILES/paths/numbers. Do not
mirror plots or molecules in ways that change scientific meaning. Review
every workflow in the actual GUI with a Persian-speaking reviewer.

**Skills:** `.agents/skills/frontend-a11y/SKILL.md`,
`react-testing/SKILL.md`, `browser-qa/SKILL.md`,
`windows-desktop-e2e/SKILL.md`, `living-docs-governance/SKILL.md`.

## 8. Phase G --- Remove non-user-friendly GUI text

Search rendered UI for round/part/phase references, ticket IDs,
worklog/agent notes, raw stack traces, internal route/schema names,
duplicated warnings, verbose implementation prose, and jargon without
context.

Classify each string as essential instruction, concise scientific
explanation, optional advanced help, developer diagnostic, or
obsolete/internal text. Keep essential scientific caveats and
limitations. Move advanced material to expandable Help/Details. Put raw
diagnostics in a copyable developer report. Replace implementation prose
with short, action-oriented explanations. Clearly distinguish measured
data, model predictions, synthetic demo data, and illustrative content.
Do not over-simplify warnings or imply clinical validity.

Add tests for known internal markers and manual copy review of every
workflow in English and Persian.

**Skills:** `.agents/skills/frontend-design-direction/SKILL.md`,
`frontend-a11y/SKILL.md`, `react-testing/SKILL.md`,
`living-docs-governance/SKILL.md`.

## 9. Phase H --- Improve startup/runtime performance

Profile before optimizing. Measure cold/warm start, Tauri/WebView
startup, sidecar launch, Python imports, health/session handshake,
initial render, workflow navigation, dataset import, descriptors, ML/CV,
charts, export, memory growth, idle CPU, and package size. Separate
frontend, backend, scientific compute, IPC, and disk I/O. Report
environment, median and p95.

Backend: investigate eager heavy imports, repeated catalog
initialization, filesystem scans, DB queries/indexes, DataFrame copies,
JSON payloads, blocking event-loop work, polling, thread/process
oversubscription, repeated serialization/hash, unbounded caches. Use
lazy optional imports safely; cache only versioned/immutable results and
invalidate correctly.

Frontend: profile initial bundle, Plotly/Three.js loading, React
re-renders, giant ML page state, repeated derived calculations, chart
recreation, unvirtualized tables, polling/listeners/timers/object URLs.
Use route/feature lazy loading where it measurably helps. Avoid
premature memoization.

Tauri/Windows: profile sidecar readiness, retry/timeout behavior,
WebView2, IPC payloads, disk access, extraction, process
shutdown/orphans, antivirus-sensitive startup. Never weaken auth, origin
checks, scoped filesystem access, or process security for speed.

Set targets after baseline, not by guessing. Publish before/after
evidence and verify no correctness/security regression.

**Skills:** `.agents/skills/react-performance/SKILL.md`,
`benchmark-methodology/SKILL.md`, `python-patterns/SKILL.md`,
`rust-patterns/SKILL.md`, `deployment-patterns/SKILL.md`,
`verification-loop/SKILL.md`,
`skills/ecc/benchmark-optimization-loop/SKILL.md`.

## 10. Phase I --- Organize `scratch/` safely

Inventory every file with relative path, type, bytes, SHA-256, Git blob
SHA, last commit/date, category, references, and duplicate group.
Classify as active script, test fixture/reproducibility evidence, CI
log, generated report/image, obsolete temporary, archive/binary, or
unknown (preserve).

Suggested structure, adapt to evidence:

``` text
scratch/
  README.md
  active/{scripts,investigations}/
  audits/{architecture,security,performance,release}/
  evidence/{ci,test-results,screenshots,api}/
  experiments/{ml,docking,md,visualization}/
  design/{source,rendered}/
  archives/{by-year,by-project}/
  quarantine/pending-review/
```

Do not create a folder for every round. Search all repository
references, workflows, docs, and scripts before moving anything. Start
with dry-run. Move in small batches; update references; run affected
scripts; verify hashes; create old→new mapping manifest with reason and
SHA. Preserve useful design source and audit evidence. Never delete
unknown files or rewrite history. Move binaries to Releases only when
provenance and links are verified. Add retention and CI hygiene
policies. Distinguish current tree size from historical Git object
storage.

**Skills:** `.agents/skills/repo-scan/SKILL.md`,
`security-review/SKILL.md`, `verification-loop/SKILL.md`,
`living-docs-governance/SKILL.md`,
`skills/ecc/content-hash-cache-pattern/SKILL.md`.

## 11. Phase J --- Add focused PharmaML skills

The repository already has a large `skills/` collection and curated
`.agents/skills/`. Inventory first; do not duplicate or copy huge
third-party collections. Read each candidate skill, verify
links/references, triggers, runtime discovery, provenance, and license.
Preserve attribution and license. Add only where no adequate equivalent
exists.

Create focused project-specific skill packs under `skills/`: 1.
`pharmaml-ml-debugging/` 2. `pharmaml-export-pipeline/` 3.
`pharmaml-tauri-windows-debugging/` 4. `pharmaml-hardware-telemetry/` 5.
`pharmaml-i18n-fa-rtl/` 6. `pharmaml-design-themes/` 7.
`pharmaml-performance-profiling/` 8. `pharmaml-scratch-hygiene/`

Each needs `SKILL.md` with YAML frontmatter (`name`, concise
`description`), triggers, non-triggers, source inspection, step-by-step
workflow, safety constraints, tests, deliverables, links, limitations,
and escalation rules. Add references/checklists/scripts only when
useful. Write project-authored content; do not copy copyrighted skill
packs.

Add `skills/PHARMAML_SKILLS_INDEX.md` with category, trigger, and path.
Update the actual skill router/agent instructions so new skills are
discoverable and invoked only when relevant. Do not load all ECC skills
wholesale. Add validators for frontmatter, required sections, local
references, and URL links.

Useful primary references (verify before including): - Tauri 2:
https://v2.tauri.app/ - Tauri capabilities:
https://v2.tauri.app/security/capabilities/ - FastAPI:
https://fastapi.tiangolo.com/ - scikit-learn model selection:
https://scikit-learn.org/stable/model_selection.html - scikit-learn
pitfalls: https://scikit-learn.org/stable/common_pitfalls.html - joblib:
https://joblib.readthedocs.io/ - React performance:
https://react.dev/learn/render-and-commit - React Profiler:
https://react.dev/reference/react/Profiler - Vite:
https://vite.dev/guide/ - psutil: https://psutil.readthedocs.io/ -
LibreHardwareMonitor:
https://github.com/LibreHardwareMonitor/LibreHardwareMonitor - WCAG 2.2:
https://www.w3.org/TR/WCAG22/ - W3C Internationalization:
https://www.w3.org/International/ - GitHub Actions:
https://docs.github.com/actions - Protected branches:
https://docs.github.com/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches -
Pull requests: https://docs.github.com/pull-requests

**Skills:** `.agents/skills/codebase-onboarding/SKILL.md`,
`living-docs-governance/SKILL.md`, `repo-scan/SKILL.md`,
`skills/ecc/agent-architecture-audit/SKILL.md`.

## 12. Phase K --- Verify the entire previous architecture roadmap

Audit every item individually; a file/class name is not proof: - clear
Web Console/Desktop/Toolkit boundaries and dependency graph; - Python
API/CLI, Application, Scientific Domain, Infrastructure layers; -
versioned `ExperimentManifest` with dataset hash, preprocessing,
descriptors, features, split, model, hyperparameters, seeds, CV/test
metrics, uncertainty, explainability, AD, environment, hardware,
artifacts and lineage where relevant; - resource-aware JobManager,
independent ML/docking/MD concurrency, safe `n_jobs=-1`,
checkpoint/resume where supported, cancellation, persistent state and
restart recovery; - SQLite metadata, File Vault, content hashes,
dataset/model versions, transactional import/export, migrations,
backup/restore, safe upgrade/data preservation; - feature-based React
architecture, shared shell, independent scientific workflows,
loading/error/empty/recovery states, accessibility; - OpenAPI source of
truth, generated TypeScript contracts, versioned WebSocket schemas,
contract tests and drift detection; - scientific leakage, scaffold/group
split, metrics, confidence intervals, reproducibility,
serialization/reload, AD and interpretation limitations; - README entry
points for Toolkit/Desktop/Web Console, current real screenshots,
verified feature matrix, install/download/docs, CONTRIBUTING, CODEOWNERS
only if ownership is real, issue/PR templates, roadmap, Discussions,
topics and repository description.

Do not add Redis/Celery/Kafka/Prefect/Kubernetes or microservices
without measured justification. Do not replace stable components
wholesale. Update documentation with every architectural decision and
create ADRs for material changes.

**Skills:** `.agents/skills/architecture-decision-records/SKILL.md`,
`api-design/SKILL.md`, `fastapi-patterns/SKILL.md`,
`mle-workflow/SKILL.md`, `python-patterns/SKILL.md`,
`react-patterns/SKILL.md`, `rust-patterns/SKILL.md`,
`security-review/SKILL.md`, `living-docs-governance/SKILL.md`.

## 13. Phase L --- Consolidate all branches into `main`, then delete safe branches

User explicitly requests branch consolidation and cleanup. Do not
blindly merge stale branches.

For every non-main branch: - inspect tip, commits, merge base,
ahead/behind, full diff, PR association, CI, advisories, conflicts, and
whether unique changes already exist on main; - classify `merge`,
`recreate/cherry-pick`, `already absorbed`, `obsolete`, `unsafe`, or
`needs owner decision`.

Previously observed names (re-fetch first): -
`audit/project-health-20261215` -
`dependabot/github_actions/minor-and-patch-96004df8d7` -
`dependabot/npm_and_yarn/minor-and-patch-3d58db8f2f` -
`dependabot/npm_and_yarn/pharma-ml-toolkit/frontend/minor-and-patch-002933cb0d` -
`dependabot/pip/pharma-ml-toolkit/minor-and-patch-8a678f76b4` -
`dependabot/pip/pharma-ml-toolkit/packaging/windows/minor-and-patch-e85ea42cdf` -
`dependabot/pip/pharma-ml-toolkit/packaging/windows/pyinstaller-hooks-contrib-gte-2026.11` -
`dependabot/pip/pharma-ml-toolkit/polars-gte-1.0-and-lt-3` -
`dependabot/pip/pharma-ml-toolkit/rdkit-gte-2023.9-and-lt-2026.9.4`

Review dependency updates against upstream release notes, supported
Python/Node/Rust, lockfile consistency, licenses, security,
serialization, data schemas, package builds, and full tests.
Specifically validate Polars major-version behavior, RDKit
wheels/Python/platform/scientific regressions, PyInstaller Windows
packaging, GitHub Actions permissions/runtime changes, and Prisma
migrations/backup/restore/production build.

Never merge stale branch wholesale when it is behind/diverged. Prefer PR
to protected `main`; rebase/recreate verified unique patches on a fresh
branch if needed. No force-push, no branch-protection bypass, no
disabling required checks. Merge only when mergeable and required CI
passes. If a change is already present, document proof. Delete a branch
only after its unique work is confirmed in main or obsolescence is
documented and no active PR/release depends on it. Keep `main`. If
permission/protection blocks an action, report the exact blocker; do not
weaken controls.

After reconciliation, fetch branch list again, compare all remaining
branches to main, verify merged PRs/SHAs, delete only safe branches, and
report any retained branch with reason.

**Skills:** `.agents/skills/repo-scan/SKILL.md`,
`security-review/SKILL.md`, `verification-loop/SKILL.md`,
`deployment-patterns/SKILL.md`,
`architecture-decision-records/SKILL.md`,
`skills/ecc/change-impact/SKILL.md`.

## 14. CI, E2E, Windows and security acceptance

Python: unit/integration, typing/lint, numerical/scientific, optional
dependency, multiprocessing/cancel, API, artifact integrity.\
Frontend: typecheck/lint/Vitest, i18n parity, accessibility, theme,
React integration, Playwright E2E.\
Rust/Tauri: fmt, clippy, tests, capability/permission, sidecar
lifecycle, save-dialog IPC.\
Windows: clean install, first launch/health/session, offline launch,
classification/regression, export to chosen path, theme persistence,
Persian RTL, CPU telemetry with/without provider, close/orphan
processes, upgrade, uninstall/data preservation, low disk, permission
denial.\
Security: dependency audit, secret scan, license review, Tauri
capability audit, session/auth/origin tests, path traversal/filename
tests, digest integrity, log redaction.

GitHub Actions can validate supported automated tasks. Hosted CI does
not prove real sensor access, native dialogs, WebView2, or a real
Windows clean install; these need real-machine acceptance.

## 15. Work sequencing

1.  Phase A baseline/source audit.
2.  Phase B ML failure reproduction and fix.
3.  Phase C Export reproduction and fix.
4.  Phase E CPU telemetry fix.
5.  Phase D theme availability.
6.  Phase F Persian localization and RTL.
7.  Phase G GUI copy cleanup.
8.  Phase H performance.
9.  Phase I scratch organization.
10. Phase J skill audit and additions.
11. Phase K roadmap audit.
12. Phase L branch consolidation.
13. Full CI/E2E/security and final audit.

Avoid concurrent edits to the same files or lockfiles. Give parallel
agents explicit file ownership. Every workstream ends with tests and a
short evidence report.

## 16. Required deliverables and definition of done

Create/update: - `docs/audits/BASELINE_AUDIT.md` -
`docs/audits/ML_FAILURE_ANALYSIS.md` -
`docs/audits/EXPORT_FAILURE_ANALYSIS.md` -
`docs/audits/HARDWARE_TELEMETRY.md` - `docs/audits/I18N_FA_QA.md` -
`docs/audits/PERFORMANCE_BASELINE.md` -
`docs/audits/SCRATCH_INVENTORY.md` -
`docs/audits/BRANCH_RECONCILIATION.md` - architecture ADRs where
justified; - `scratch/README.md` and migration manifest; -
`skills/PHARMAML_SKILLS_INDEX.md` and only the necessary new skills; -
updated README/feature matrix only with verified claims.

Done means: - ML classification and regression both run from GUI, model
reload/predict works, and leakage/resource/error tests pass. - Export
creates a real readable file in the selected destination for
CSV/TSV/XLSX with digest verification. - Every approved theme is
selectable, persists, and updates all UI/charts accessibly. - CPU
temperature is a real CPU sensor reading when supported; otherwise a
calm unavailable state; GPU never mislabeled. - Persian key parity,
terminology, RTL, charts, dialogs, and all main workflows pass automated
and human review. - Internal developer prose is removed from normal GUI
while scientific caveats remain. - Performance has measured before/after
evidence without regressions. - scratch files are categorized,
references updated, hashes preserved, and no active evidence/scripts
lost. - new skills are licensed, discoverable, linked, validated, and
non-duplicative. - every branch's unique changes are integrated or
explicitly dispositioned; only safe branches are deleted.

Final report must include exact commit SHAs, changed files, commands,
test counts/results, CI links, PR links, branch outcomes, known
limitations, and outstanding real-Windows acceptance. Separate
`Implemented and tested`, `Implemented but not fully tested`, `Blocked`,
`Deferred`, and `Not implemented`.

## 17. Start instruction

Start with Phase A. Then fix ML and Export first. Do not mark anything
complete from worklogs or green CI alone. Continue through every phase
above. Do not publish a release, force-push, bypass branch protection,
or delete a branch whose changes have not been reconciled.
