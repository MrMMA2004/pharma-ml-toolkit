# PharmaML Studio — Source-First GUI Parity, ML Reliability, Windows Packaging and AMR Localization Master Prompt

**Repository:** https://github.com/MrMMA2004/pharma-ml-toolkit  
**Goal:** deliver a verified Windows desktop installer using Tauri 2 + React/TypeScript + local FastAPI/Python sidecar.  
**UI languages:** English and Persian (`fa-IR`) with correct RTL; preserve canonical scientific identifiers.

## Mandatory rules

1. Re-fetch the live repository state before acting: default branch, SHA, branches, PRs and `merged_at`, tags, releases, assets, CI jobs, and all version carriers. Historical worklogs are discovery aids, never proof.
2. Inspect source and reproduce each defect. Write a failing regression test first, implement the smallest sound fix, then rerun the complete relevant suite.
3. Distinguish source checks, unit tests, API integration, browser/WebView E2E, packaged Windows tests, and physical-hardware acceptance. Never claim one proves another.
4. Never invent scientific outputs, probabilities, temperatures, CUDA availability, or successful file writes. Never silently fall back from an explicit CUDA request to CPU.
5. Preserve scientific validity: feature order, split boundaries, preprocessing, target semantics, probability semantics, units, breakpoint standards and data provenance.
6. Preserve product boundaries: Python toolkit (`pharma-ml-toolkit/src/pharmaml`), desktop Studio (`frontend` + `src-tauri` + FastAPI sidecar), and separate root Next.js Web Console (`src/`, root `package.json`, Prisma). Do not merge these products.
7. Keep the local-first Tauri 2 + React + FastAPI modular-monolith architecture. Avoid premature microservices, Kubernetes, Redis, Kafka or Celery.
8. Do not resurrect retired `playground.py` or PySide6 `studio.py` as production entry points. Recover their historical source from Git history and migrate useful capabilities into the current GUI.
9. Do not delete unknown `scratch/` files or historical evidence. Inventory and hash first.
10. Use small commits on a dedicated branch; protect `main`; never force-push; never equate a closed PR with a merged PR.
11. No blanket lint/type/test suppression. In particular, do not hide TypeScript failures using `ignoreBuildErrors`.
12. Choose compatible, reproducible dependency versions, not automatically the newest versions.

## Skills to load and follow

Read each relevant `SKILL.md` before applying it. Core: `.agents/skills/repo-scan`, `codebase-onboarding`, `verification-loop`, `tdd-workflow`, `architecture-decision-records`, `security-review`, `living-docs-governance`.

Desktop/frontend: `.agents/skills/windows-desktop-e2e`, `browser-qa`, `e2e-testing`, `react-testing`, `react-patterns`, `react-performance`, `frontend-a11y`, `design-system`, `frontend-design-direction`, `rust-patterns`, `rust-testing`.

Scientific/backend/packaging: `.agents/skills/python-patterns`, `python-testing`, `fastapi-patterns`, `pytorch-patterns`, `mle-workflow`, `benchmark-methodology`, `generating-python-installer`.

Existing project skills: `skills/pharmaml-ml-debugging`, `pharmaml-export-pipeline`, `pharmaml-hardware-telemetry`, `pharmaml-i18n-fa-rtl`, `pharmaml-design-themes`, `pharmaml-tauri-windows-debugging`, `pharmaml-performance-profiling`, `pharmaml-scratch-hygiene`, `microbiology-amr`, `agent-browser`, `charts`, `fullstack-dev`.

Do not duplicate existing skills. If a skill is missing, state that and use the closest existing skill.

---

# PHASE 1 — Live repository, branch, CI and release baseline

**Skills:** `repo-scan`, `codebase-onboarding`, `verification-loop`, `living-docs-governance`, `security-review`.

1. Fetch repository metadata, current default branch/SHA, all branches and protection, latest 30–50 commits, open/recently closed PRs, latest 20 Actions runs, jobs for CI/release/Windows smoke, latest stable releases and assets.
2. Check each PR's actual `merged_at`, merge commit and diff against main. A closed PR with `merged_at=null` is not merged.
3. Verify EXE/MSI assets exist, sizes and SHA-256 match manifests, and both installers correspond to the same source/version.
4. Reconcile all version carriers: `VERSION`, pyproject, Python package, frontend package/lock, Tauri config, Cargo, Next.js package, docs and release metadata.
5. Inspect workflow YAML and distinguish source CI, Python matrix, frontend, API, Docker, package build, Windows install/upgrade/uninstall and physical hardware.
6. Produce a baseline evidence table (`PASS/FAIL/PARTIAL/NOT TESTED/BLOCKED`) with exact SHA, URL, test evidence and next action. Do not rely on commit-message claims.

**Acceptance:** a fresh, reproducible baseline; no unverified “complete” claims.

# PHASE 2 — Full GUI archaeology and parity

**Skills:** `codebase-onboarding`, `repo-scan`, `architecture-decision-records`, `design-system`, `frontend-design-direction`, `react-patterns`, `react-testing`, `windows-desktop-e2e`.

## 2.1 Historical sources

1. Recover the final historical `playground.py` from Git history (the prior parity record points to parent `3d64ad86^`; verify it and fetch the actual blob).
2. Inspect the quarantined `legacy/studio.py`, all `legacy/ui/pages`, widgets, dialogs and legacy tests.
3. Inventory every tab, card, action, input/default, validation, sample data, import/export format, plot, table, dialog, help text, keyboard shortcut, theme, persistence feature, background job, cancellation, pause/resume/checkpoint, memory guard and progress state.
4. Do not trust an old parity matrix without verifying each row against current implementation and tests.
5. Record replacements by safer/scientifically superior methods and justify them. Do not reactivate retired GUIs.

## 2.2 Current Tauri GUI

Inspect all `frontend/src/app`, `features`, `components`, `services`, `hooks`, `types`, `src-tauri/src`, Python API routes and domain engines.

Trace every important action end-to-end:

`visible control → React handler/state → typed service → HTTP/WebSocket/IPC → FastAPI route → domain engine → job/artifact store → response → rendered result`.

Find missing or decorative actions, wrong routes, inconsistent DTOs, duplicate business logic, stale OpenAPI types, broken state persistence, poor error/loading/empty states, raw untranslated strings, hidden workflows, keyboard/RTL/accessibility defects, oversized page components and unbounded polling/jobs.

## 2.3 Separate Next.js Web Console

Audit root `package.json`/lockfile, `next.config.ts`, root `src/app`, components, server actions/API routes, Prisma schema/migrations/adapter, auth/session, SQLite lifecycle, standalone build and runtime scripts.

Compare useful capabilities with the desktop GUI but preserve the distinct Web Console role. Determine whether `typescript.ignoreBuildErrors: true` remains in `next.config.ts`; if so, fix underlying errors and replace the bypass with an explicit typecheck CI gate.

## 2.4 Deliverables

Create `docs/audits/GUI_PARITY_SOURCE_AUDIT_<date>.md` and a machine-readable parity matrix with one row per historical feature. Every row must be `PRESENT`, `PARTIAL`, `MISSING`, `REPLACED_WITH_JUSTIFICATION` or `NOT_APPLICABLE`, with source, current route/component, backend engine and test evidence.

**Acceptance:** all historical features are accounted for; no “zero gaps” claim without code and test evidence.

# PHASE 3 — ML prediction and `predict_proba` capability contract

**Skills:** `pharmaml-ml-debugging`, `mle-workflow`, `pytorch-patterns`, `fastapi-patterns`, `python-testing`, `react-testing`, `tdd-workflow`.

Reported errors include:
- `deep_mlp_regressor does not expose predict_proba`
- `svm does not expose predict_proba`
- equivalent 422 responses.

The current ML page must be checked for its `predictProba` default and the actual fitted estimator capability. Do not treat estimator names as sufficient proof.

1. Inspect every model registry entry, fitted estimator and pipeline wrapper. Determine real support for `predict`, `predict_proba`, `decision_function`, regression uncertainty.
2. Add typed capability metadata to catalog/trained-model responses, derived from the fitted estimator where necessary.
3. Default to prediction-only. Enable the probability control only for a fitted model that truly exposes `predict_proba`; clear it when switching to an unsupported model and explain why.
4. Distinguish SVC from SVR and SVC with probability disabled/enabled. A `decision_function` score is not a probability. Never silently retrain a fitted SVC to enable probabilities.
5. Distinguish deep MLP classifier and regressor. Validate class ordering, finite values, shape and row probability sums.
6. Preserve honest typed backend errors for malformed direct API calls, but prevent the GUI from knowingly submitting invalid requests.
7. Update OpenAPI, generated TypeScript, catalog UI, help and both locales.
8. Red-first tests: regression, classifier with/without probabilities, SVC/SVR, deep MLP classifier/regressor, pipelines, model switching, sync/job routes, class order, dimensions, NaN/Inf and normalization.
9. Add a real UI/API integration test.

**Acceptance:** prediction works for all supported models; probability output is shown only when valid and supported; no fabricated probabilities.

# PHASE 4 — Applicability Domain for 1000+ feature models

**Skills:** `pharmaml-ml-debugging`, `mle-workflow`, `benchmark-methodology`, `python-patterns`, `python-testing`, `fastapi-patterns`, `react-testing`.

Reported error: `the model trained on 1000 features; the AD engine's own cap is 50`.

Current source has a frontend guard and backend `_MAX_FEATURES=50`; inspect all AD methods and their assumptions.

1. Determine which AD engines require the 50-feature cap and why. Do not simply remove the cap or truncate model features.
2. Separate **model feature space** from **AD feature space**. The predictive model must continue using its full original ordered feature matrix.
3. Add a reproducible AD representation:
   - user-selected feature subset up to the method cap;
   - optionally PCA/unsupervised projection fitted on training data only;
   - optionally justified training-only feature selection.
4. Persist exact columns/order, transformation, fitted parameters, training dataset identity/hash, and method configuration.
5. Apply the same fitted transformation to training and query rows. Reject missing/reordered/non-finite values. Never fit a transform on held-out/test rows.
6. Explain the original feature count, AD-space dimension and method limitations in UI.
7. Preserve per-method caps as explicit method-level constraints, not a blanket model-level blocker.
8. Test 50, 51, 1000 and 2048 features, order mismatch, constant/duplicate columns, missing values, train/test parity, PCA leakage, metadata persistence and unchanged model predictions.
9. Benchmark memory and latency on realistic Morgan/descriptor matrices.

**Acceptance:** a 1000-feature QSAR model can be evaluated through a transparent, leakage-safe AD space without changing its predictive model.

# PHASE 5 — Wrong `.bin` export

**Skills:** `pharmaml-export-pipeline`, `pharmaml-tauri-windows-debugging`, `fastapi-patterns`, `rust-patterns`, `rust-testing`, `react-testing`, `windows-desktop-e2e`, `tdd-workflow`.

User reports that Export saves an unrelated `.bin`.

The current source has a one-click ML export route through `/api/v1/visualization/table` and `saveArtifact`; prior API tests do not prove the real Windows native dialog works.

1. Reproduce in the installed Windows EXE and MSI.
2. Trace selected format/state → POST body → table route → artifact registry → filename/content type → Content-Disposition/download headers → bytes/MIME → frontend parser/sanitizer → Tauri `save_artifact` IPC → native dialog filters/default name → bytes written/read back.
3. Find the first hop where extension, MIME or bytes become wrong. Do not patch only the final extension.
4. Enforce an artifact contract: ID, safe filename, format, correct extension, MIME, byte length, SHA-256 and provenance.
5. Verify CSV `.csv` / `text/csv`, TSV `.tsv` / `text/tab-separated-values`, XLSX `.xlsx` / official OpenXML MIME.
6. Native dialog must use trusted sanitized filename and format-specific filters; avoid `.bin`, duplicate extensions and silent format coercion.
7. Handle cancel, overwrite, permission denial, disk full and destination selection. Verify digest and read-back where supported.
8. Browser fallback must use correct Blob MIME and filename.
9. Never rename arbitrary bytes to a spreadsheet extension. Refuse mismatched bytes/format.
10. Apply the same review to DL export and all artifact workflows.
11. Tests: format round trips, headers, MIME, digest mismatch, IPC, native Windows dialog, browser download, Unicode/long names, cancel/overwrite/permissions/disk full.
12. Test the final installed EXE/MSI on a clean Windows account.

**Acceptance:** CSV/TSV/XLSX downloads contain the requested format at the user-selected path; no unrelated `.bin` file.

# PHASE 6 — Windows CPU temperature

**Skills:** `pharmaml-hardware-telemetry`, `pharmaml-tauri-windows-debugging`, `python-patterns`, `python-testing`, `fastapi-patterns`, `windows-desktop-e2e`, `security-review`.

Reported error: `CPU temperature not available from this provider — no value is estimated`.

Current adapter uses `psutil` and an optional Windows WMI thermal-zone fallback. Verify why the frozen installer cannot produce a reading.

1. Inspect adapter, system route, frontend parser, Resource Monitor and actual PyInstaller dependency set.
2. Distinguish CPU package/core, motherboard ACPI zone, GPU and NVMe. Never label GPU or motherboard as CPU package.
3. Evaluate offline Windows providers for license, maintenance, footprint, privileges, drivers and security.
4. If WMI is used, verify the `wmi`/`pythoncom` bridge in the frozen sidecar; initialize COM correctly per worker thread; enforce a strict timeout; handle missing classes, firmware variation, permissions and malformed data; convert tenths Kelvin to Celsius; reject sentinel values.
5. Do not silently add LibreHardwareMonitor/OpenHardwareMonitor or a kernel driver. Obtain explicit owner approval before bundling any driver or requiring an external resident process.
6. Localize accurate states: CPU package unavailable; ACPI zone available (name it); provider; last update; stale status; diagnostic reason and next action.
7. Add copyable diagnostics. Test on a real Windows 10/11 machine and packaged installer, not only mocked Linux.

**Acceptance:** real correctly identified sensor value or honest actionable unavailable state; no fabricated values or hanging probes.

# PHASE 7 — CUDA and PyTorch distribution

**Skills:** `pytorch-patterns`, `pharmaml-tauri-windows-debugging`, `generating-python-installer`, `python-testing`, `windows-desktop-e2e`, `security-review`.

Reported diagnostic says PyTorch is `2.14.1+cpu`, so its build contains no CUDA runtime.

The current Windows build script deliberately installs a CPU-only wheel. This is a package decision, not proof the computer lacks an NVIDIA GPU.

Hardware context: NVIDIA Quadro T2000 Max-Q / Max 4 GB class GPU. Verify actual device, driver and compatibility on the target Windows machine.

1. Distinguish physical GPU, driver health, PyTorch wheel type, bundled CUDA runtime, device visibility, operation support and free VRAM.
2. Report “CPU-only PyTorch build; CUDA is not included in this package,” not “no GPU.”
3. Decide CPU-first standard installer plus optional GPU-enabled installer/add-on versus a single bundle. Quantify size and compatibility first.
4. Never install/bundle NVIDIA drivers automatically.
5. Use official PyTorch selector/wheel index. Verify Python ABI, Windows x64, PyTorch release, CUDA runtime and driver compatibility; do not guess CUDA versions.
6. `auto` selects CUDA only when runtime probes pass; explicit `cuda` fails clearly when unavailable; explicit `cuda` never silently falls back to CPU; CPU remains available.
7. UI explains capability and disables impossible choices.
8. Test CPU wheel, CUDA wheel on compatible GPU, no GPU, old driver, CUDA build with no device, low VRAM, explicit `cuda`/`cpu`/`auto`, and packaged EXE/MSI.
9. Support bundle records torch build, `torch.version.cuda`, driver, GPU, VRAM and timestamp.

Official references:
- https://pytorch.org/get-started/locally/
- https://pytorch.org/get-started/previous-versions/
- https://docs.nvidia.com/deploy/cuda-compatibility/

**Acceptance:** CPU-only package is not confused with missing hardware; CUDA is offered only when usable; explicit CUDA requests never become CPU silently.

# PHASE 8 — Persian localization of AMR engine and reports

**Skills:** `pharmaml-i18n-fa-rtl`, `microbiology-amr`, `pharmaml-ml-debugging`, `python-patterns`, `python-testing`, `fastapi-patterns`, `react-testing`, `security-review`.

Reported gap: AMR engine `1.1.0-part25-phase16` lacks complete Persian output.

The current frontend `fa.ts` already has Persian AMR workspace strings. This does not prove that Python engine output, API validation/errors, dynamic reports, PDF/CSV/JSON and diagnostics are bilingual.

1. Inventory all user-visible strings in `src/pharmaml/amr`, `routes/amr.py`, report/export modules, `frontend/src/features/bacteriology`, `services/amr`, `en.ts` and `fa.ts`.
2. Classify UI prose, explanations, validation/errors, report labels, user-provided data, machine tokens and external-source content.
3. Add typed `en`/`fa-IR` locale to report requests and user-facing response templates.
4. Translate module descriptions, taxonomy, isolates, antibiotics/AWaRe, AST/MIC, breakpoint warnings, MDR/XDR/PDR, genomics/discordance, epidemiology, AMR ML, reports, provenance and research-use boundary.
5. Preserve canonical Latin tokens and identifiers: AMR, AST, MIC, MDR/XDR/PDR, AWaRe, EUCAST, CLSI, FDA, NCBI, TaxID, BacDive, AMRFinderPlus, ResFinder, FASTA/FASTQ, GenBank, gene symbols, accessions, route paths, schema keys and versions.
6. Never translate user-entered names or canonical organism/antibiotic/gene identifiers in ways that alter identity.
7. Persian PDF must use verified glyphs, correct shaping/ligatures, RTL and bidirectional ordering. Test mixed Persian/Latin, Greek symbols, subscripts, MIC values and gene names.
8. CSV/JSON schemas remain machine-readable and locale-independent. Localize only human-facing labels/values by explicit contract; preserve canonical raw data and provenance.
9. Test key parity, no empty strings, interpolation parity, token preservation, all AMR routes, all reports, PDF extraction/rendering, RTL screenshots and locale switching.
10. Provide glossary and human review checklist. Machine translation alone is not final quality evidence.

**Acceptance:** complete AMR workflow and generated reports available in English and Persian, with correct RTL and unchanged scientific identifiers.

# PHASE 9 — Dependency compatibility and optimal versions

**Skills:** `repo-scan`, `python-patterns`, `python-testing`, `pytorch-patterns`, `generating-python-installer`, `security-review`, `verification-loop`.

1. Inventory `pyproject.toml`, `requirements.txt`, Windows installer requirements, extras, PyInstaller hooks, frontend/root package manifests and lockfiles, Cargo lock, CI, Docker, SBOM and release manifest.
2. Check Python 3.10/3.11/3.12 markers; treat 3.13 as experimental until proven.
3. Explicitly investigate:
   - NumPy 1.26.4 / pandas 2.3.3;
   - scikit-learn marker split 1.10.0 (Python >=3.12) / 1.7.2 (below 3.12);
   - SciPy 1.15.3;
   - RDKit 2026.9.x and stale comments/ranges;
   - Mordred/NumPy;
   - SHAP metadata/runtime;
   - numba/llvmlite pair;
   - PyTorch CPU/CUDA wheels;
   - FastAPI/Starlette/Pydantic/Uvicorn/websockets/httpx;
   - PyInstaller/hooks;
   - React/Vite/TypeScript/Tauri;
   - Next.js/React/Prisma 7/SQLite adapter.
4. Do not accept “runtime verified” comments without a clean install/import/runtime reproduction.
5. Create reproducible resolutions for toolkit core, chemistry/docking, ML/boosting/explain, DL CPU, optional CUDA, FastAPI sidecar, Windows installer, frontend and Web Console.
6. Avoid `--no-deps` unless narrowly necessary and proven. Add consistency tests for duplicated pins/ranges.
7. Run `pip check`, clean installs, import/API smoke tests, lockfile reproducibility, Rust checks, SBOM/license scans and packaged runtime tests.
8. Choose versions based on compatibility, security support, Windows wheels, Python ABI, performance, binary size, science regressions and maintenance.
9. Produce a version decision table: current/candidate, compatibility evidence, reason, Python/OS support, packaging impact, license and test result.

**Acceptance:** clean Windows 10/11 Python 3.12 x64 build resolves reproducibly and installed features work or clearly report optional dependency absence.

# PHASE 10 — Full AMR scientific/UI E2E

**Skills:** `microbiology-amr`, `pharmaml-i18n-fa-rtl`, `mle-workflow`, `python-testing`, `react-testing`, `fastapi-patterns`, `security-review`.

Verify the entire flow: taxonomy/organisms, isolates, antibiotics/AWaRe, AST/MIC, breakpoints, resistance/MDR-XDR-PDR, genome upload/QC, gene calls/concordance, epidemiology/antibiograms, AMR ML, reports/export.

Check source-data licenses, versions, dates, offline behavior and synthetic-data labeling. Do not ship unlicensed EUCAST/CLSI/FDA breakpoint tables as real clinical data. Test realistic synthetic and malformed cohorts, duplicates, missing AST, censoring, invalid organism IDs/files/genomes, empty reports and large cohorts. Preserve research-only boundary. Verify report consistency with session payload and digest.

**Acceptance:** complete bilingual AMR session, scientifically honest and provenance-backed.

# PHASE 11 — Windows desktop integration and installer

**Skills:** `pharmaml-tauri-windows-debugging`, `windows-desktop-e2e`, `generating-python-installer`, `rust-patterns`, `rust-testing`, `security-review`, `verification-loop`.

1. Audit Tauri capabilities/CSP, origins, sidecar launch, session token, health probe, WebSocket auth/lifecycle, filesystem scopes and shutdown.
2. Test the frozen sidecar, not the developer venv. Include every dependency actually imported by enabled features.
3. Test clean install, first launch, restart, upgrade, repair, uninstall and user-data retention.
4. Verify no external Python/runtime requirement, correct Windows paths, no user-data deletion on upgrade, no orphan processes, no auth/origin/port regression, offline operation and safe logs.
5. Installed-app workflows: CSV/XLSX import, descriptors, ML train/predict/probability, 1000-feature AD, CSV/TSV/XLSX export, DL CPU, optional CUDA, AMR in both locales, telemetry, restart/artifact persistence.
6. Capture screenshots, logs and machine-readable receipts with installer SHA and source SHA.
7. Defender/SmartScreen scan is `INCONCLUSIVE` if the runner cannot perform it; never mark it PASS.

**Acceptance:** actual EXE and MSI pass clean Windows acceptance. Linux CI alone is insufficient.

# PHASE 12 — UX, themes, accessibility, performance and diagnostics

**Skills:** `design-system`, `frontend-design-direction`, `react-performance`, `frontend-a11y`, `pharmaml-design-themes`, `pharmaml-performance-profiling`, `browser-qa`, `agent-browser`.

1. Remove redundant developer-facing copy, raw endpoints, unexplained acronyms, inconsistent labels and ambiguous Export/Save/Download actions from normal flows. Keep detailed diagnostic data behind a “Details / Copy diagnostic report” action.
2. Do not hide meaningful errors; show cause, impact and next action.
3. Verify every approved Design System theme is selectable, previewable, persistent and restored in the actual desktop app. CSS tokens alone do not make a theme usable.
4. Test light/dark/system and other themes across workflows, charts, dialogs, tables and native host.
5. Profile cold start, health handshake, first render, dataset import, descriptors, ML, large tables, charts and shutdown. Record CPU/RAM/VRAM, wall time and peak memory on representative hardware.
6. Optimize only measured bottlenecks: lazy-load heavy pages, virtualize large tables, avoid duplicate polling, cache immutable metadata, debounce expensive search, keep CPU work off UI thread, bound concurrency.
7. Preserve cancellation/progress and avoid orphan jobs or stale busy indicators.
8. Audit keyboard/focus, contrast, screen readers, reduced motion and RTL. Add browser/WebView E2E.

**Acceptance:** measured responsiveness, no tested UI freezes, selectable themes and no scientific regression.

# PHASE 13 — Scratch hygiene, documentation and skills

**Skills:** `pharmaml-scratch-hygiene`, `living-docs-governance`, `repo-scan`, `security-review`, `verification-loop`.

1. Inventory `scratch/` recursively with path, type, size, hash, purpose, source round, references and keep/archive/delete recommendation.
2. Do not delete test evidence, release receipts, source snapshots or user-created material before reference checks.
3. Move durable docs into `docs/`, reproducible scripts into named `tools/` or `scripts/`, historical evidence into dated archives.
4. Delete only confirmed disposable files and record paths/reasons.
5. Audit each existing PharmaML skill against current source. Update stale paths/commands. Add a new skill only for a repeatable uncovered workflow. Do not duplicate `.agents/skills` or ECC skills.
6. Add a skills index with purpose, triggers, inputs, outputs and related tests. Update architecture, feature inventory, API, release readiness, troubleshooting and user docs.

**Acceptance:** no unexplained deletions; reproducible archive; current, discoverable and non-duplicated skills.

# PHASE 14 — API, security, scientific provenance

**Skills:** `api-design`, `fastapi-patterns`, `security-review`, `architecture-decision-records`, `benchmark-methodology`, `python-testing`, `react-testing`, `rust-testing`.

1. Verify OpenAPI and generated frontend contracts.
2. Audit session/auth, CORS/origin, WebSocket authorization, path traversal, upload limits, zip bombs, deserialization, artifact access and local filesystem boundaries.
3. Review pickle/joblib trust boundary; do not load untrusted serialized models silently.
4. Provenance must include dataset identity/hash, selected columns/order, preprocessing, model/version/params, split/seed, package versions, device, timestamp, metrics and artifact digest.
5. Verify prediction/probability/AD reproducibility and no held-out leakage.
6. Test cancellation, worker shutdown, bounded queues, concurrency and memory cleanup.
7. Run security/dependency scans and triage with severity and reproduction evidence.

**Acceptance:** no unresolved critical/high security issue; contracts agree; scientific artifacts have sufficient provenance.

# PHASE 15 — CI, tests and merge discipline

**Skills:** `verification-loop`, `tdd-workflow`, `ai-regression-testing`, `python-testing`, `react-testing`, `rust-testing`, `windows-desktop-e2e`, `living-docs-governance`.

1. Matrix: Python 3.10/3.11/3.12 (3.13 experimental), Windows 10/11, CPU-only and supported CUDA, frontend, API, browser/WebView, Tauri IPC, installer lifecycle, locales, low-memory and high-dimensional datasets.
2. Every defect has a failing regression test before its fix.
3. Test user contracts, not brittle implementation details.
4. Split long CI jobs; use GitHub Actions for locally blocked work.
5. Preserve logs, test reports, screenshots and checksums. Re-run failed jobs after root cause is fixed.
6. Reconcile PRs correctly; only GitHub `merged_at` plus merge SHA proves merge. Keep `main` protected.
7. Run final CI on the exact final main SHA.

**Acceptance:** all required gates pass on final commit with Windows evidence.

# PHASE 16 — Release and handoff

**Skills:** `generating-python-installer`, `windows-desktop-e2e`, `living-docs-governance`, `verification-loop`.

Produce stable EXE/MSI; manifest with source SHA, versions, dependencies, build tools, sizes and SHA-256; SBOM/license report; clean install/upgrade/uninstall receipt; user-facing changelog; troubleshooting for telemetry, CPU-only PyTorch/CUDA, probabilities, high-dimensional AD and exports; final audit with root cause, files, fix, tests, CI links, Windows acceptance, limitations, commit and release links.

Do not mark READY if the installed Windows export, ML prediction or Persian AMR acceptance is untested.

---

## Execution order

1. Phase 1 baseline.
2. Phase 2 GUI archaeology.
3. Phase 3 prediction/probability.
4. Phase 4 AD high-dimensional support.
5. Phase 5 export `.bin`.
6. Phase 6 Windows temperature.
7. Phase 7 PyTorch/CUDA.
8. Phase 8 AMR Persian.
9. Phase 9 dependency compatibility.
10. Phase 10 AMR E2E.
11. Phase 11 Windows installer.
12. Phase 12 UX/themes/performance.
13. Phase 13 scratch/skills.
14. Phase 14 API/security/provenance.
15. Phase 15 final CI/merge.
16. Phase 16 release.

Parallelize only phases that do not edit the same files or invalidate each other's tests. Stabilize dependency pins before the final Windows release.

## Required final report

### A. Executive status
Current main SHA/version, stable release, latest CI, Windows install-smoke, branch count and PR disposition.

### B. GUI parity
Every historical Playground/PySide feature, current Tauri destination, status and evidence; separate Next.js Console findings.

### C. Defect root causes and fixes
At minimum: `predict_proba`, AD 50-vs-1000 features, incorrect `.bin`, Windows CPU temperature, CPU-only PyTorch/CUDA, Persian AMR engine/reports, dependency conflicts, and all newly discovered issues.

### D. Dependency compatibility
Chosen versions, Python/Windows targets, resolution evidence and installer impact.

### E. Tests/evidence
Exact commands, counts, pass/fail, CI URLs, Windows receipts, screenshots and checksums. Label tests not run.

### F. Remaining limitations
Physical Windows/hardware, NVIDIA driver/GPU, licensed data and owner-approval blockers.

### G. Release handoff
Exact commit, PR, tag, EXE/MSI URLs and SHA-256.

## Definition of Done

- Historical Playground.py and retired PySide6 Studio are compared from actual Git source, not only audit documents.
- Next.js Web Console is reviewed without collapsing product boundaries.
- No genuine historical capability is silently lost.
- Regression/SVM/deep-learning prediction works without unsupported probability requests; probabilities are mathematically valid and capability-gated.
- A 1000-feature QSAR model can use a documented leakage-safe AD representation without changing model input.
- Installed Windows export creates the requested CSV/TSV/XLSX at the selected path with correct bytes, extension, MIME and digest; no unrelated `.bin`.
- CPU temperature is a correctly identified real reading or honest localized unavailable state.
- CPU-only PyTorch is not misreported as absent GPU; CUDA strategy is explicit and tested.
- AMR engine, errors and generated reports are bilingual with correct RTL and preserved scientific tokens.
- Python/frontend/Rust/installer dependencies resolve reproducibly.
- Actual EXE/MSI pass install, launch, upgrade, uninstall and critical workflows.
- Final protected `main` CI is green.
- Scratch and skills are organized without losing evidence.
- Final report is based on source, tests and installed-app evidence, not optimistic worklogs.

**Start with Phase 1 and Phase 2. Do not mark the project complete until source audit and real Windows acceptance are performed.**
