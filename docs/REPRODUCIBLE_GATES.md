# Reproducible gate command set (part34 Phase 1.3)

This is the single documented command set for local and CI verification of
PharmaML. Run commands from the repository root unless a section says
`pharma-ml-toolkit/`. Required status checks on `main` are owned by
[`docs/CI_REQUIRED_CHECKS.md`](CI_REQUIRED_CHECKS.md); this file owns the
reproducible command mapping and the reproducibility rules.

The helper scripts referenced here are pinned by
`pharma-ml-toolkit/tests/test_reproducible_gates.py` and
`pharma-ml-toolkit/tests/test_ci_local_mirrors_workflow.py`.

## 1. Toolchain and pin sources

| Item | Pin / source of record |
| --- | --- |
| Python | 3.10, 3.11, 3.12 CI matrix (`ci.yml` `python` job); 3.12 for API/frontend/Windows jobs |
| Node / npm | Node 22 (`actions/setup-node`); Studio lockfile `pharma-ml-toolkit/frontend/package-lock.json`; root web lockfile `package-lock.json`; both installed with `npm ci` |
| Rust | `1.92.0` in `.github/workflows/windows-release.yml` (`RUST_TOOLCHAIN`, tauri 2.13 MSRV); `cargo-platform` pinned to `0.3.3` in the workflow lockfile step |
| Core Python pins | `pharma-ml-toolkit/requirements.txt` (exact pins); `requirements.lock` is the generated hash lock artifact; `packaging/windows/installer-requirements.txt` is the shipped stack |
| CI dev tools | `ruff==0.17.1`, `mypy==2.4.0`, `pytest==9.0.2`, `pytest-cov==7.0.0` (`ci.yml`) |
| API local mirror | `pharma-ml-toolkit/tools/setup_ci_env.sh` — mirrors the `ci.yml` `api` job pins (guard-tested) |
| Failure diagnostics | `pharma-ml-toolkit/tools/ci_diagnostics.py` — sanitized manifest + included logs/JUnit XML |

API-stack pin drift (risk R-09) is closed (part34 close-out, r766): the
`ci.yml` API install steps and `tools/setup_ci_env.sh` now pin
`fastapi==0.168.3`, `uvicorn==0.58.0`, `python-multipart==0.0.37`, the same
builds as `installer-requirements.txt` and the commented block in
`requirements.txt`. `tests/test_dependency_pins_in_sync.py` guards every
literal `fastapi` / `uvicorn` / `python-multipart` pin in `.github/workflows`
and the `rdkit` pin against the installer; `tests/test_reproducible_gates.py`
guards the `setup_ci_env.sh` mirror of the `api` job.

## 2. Command set by lane

All Python commands assume dependencies from the matching profile in
[`pharma-ml-toolkit/docs/TEST_PROFILES.md`](../pharma-ml-toolkit/docs/TEST_PROFILES.md).
`cd pharma-ml-toolkit` before Python toolkit commands.

| Lane | Command | CI job / notes |
| --- | --- | --- |
| Formatting / lint | `cd pharma-ml-toolkit && ruff check src/pharmaml` | `Python 3.*` job step “Lint Python package”; CI pins `ruff==0.17.1` |
| Web lint | `npm run lint` (root; `eslint .`) | `Web console` job |
| Type checks | `cd pharma-ml-toolkit && mypy src/pharmaml`; `npm --prefix frontend run typecheck`; root `npx tsc --noEmit` | `Python 3.*`, `Studio frontend`, `Web console` |
| Focused unit tests (fast) | `cd pharma-ml-toolkit && python tools/ci_local.py lint types focused` | Mirrors the `python` job; `FOCUSED` list is pinned to `ci.yml` by `tests/test_ci_local_mirrors_workflow.py` |
| Full unit tests | `cd pharma-ml-toolkit && python -m pytest tests -o addopts="-q --tb=short -rs"` | Nightly shards / local; see `TEST_PROFILES.md` for optional stacks; excludes legacy Qt by default |
| API tests | `bash tools/setup_ci_env.sh /tmp/pharmaml-ci-env` then `PYTHONPATH=src /tmp/pharmaml-ci-env/bin/python tools/runtime_probe.py --fail-on-5xx`, `PYTHONPATH=src /tmp/pharmaml-ci-env/bin/python -m pytest tests/api/test_export_contract_audit.py tests/api/test_docking_pkpd_md_viz_ad.py -o addopts="-q --tb=short"`, and `PYTHONPATH=src /tmp/pharmaml-ci-env/bin/python -m pytest tests/api -o addopts="-q --tb=short" --cov=pharmaml.api --cov-report=term-missing --cov-fail-under=85` | `API surface (tests/api)` job; run from `pharma-ml-toolkit/` |
| OpenAPI parity | `cd pharma-ml-toolkit && PYTHONPATH=src python tools/export_openapi.py --check`; then `npm --prefix frontend run generate:types` and `git diff --exit-code -- pharma-ml-toolkit/frontend/src/types/api.d.ts` | `test_contracts.py` + `Studio frontend` drift step |
| Frontend Vitest / build | `npm --prefix frontend run build`; `npm --prefix frontend test -- --testTimeout=30000 --hookTimeout=30000` (CI headroom) or `npm --prefix frontend test` (local fast-fail) | `Studio frontend` job |
| Browser E2E | `npm --prefix frontend run e2e` (after `npx playwright install --with-deps chromium`); the live-backend screenshot capture is the `Studio browser smoke` job in `ci.yml`; root web checks: `npm ci`, `npx prisma generate`, `npx tsx tests/prisma-client-smoke.ts`, `npm test`, `npm run build` | `Studio browser smoke`, `Web console` |
| Architecture guards | `cd pharma-ml-toolkit && python tools/architecture_metrics.py --pretty /tmp/arch.json` (compare with committed `docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json`); `PYTHONPATH=src python -m pytest tests/test_architecture_boundaries_r441.py tests/test_architecture_hygiene.py -q`; `PYTHONPATH=src python tools/connection_audit.py --check` | `python`/`api` lanes locally; connection audit needs the API stack or `PYTHONPATH=src` + fastapi. Note: the audit skill's `import_graph.py` reports module-scope `hard` edges/cycles separately from `lazy` and `all_scope` (informational) cycles; the `hard` cycle count matches `architecture_metrics.py`, the ADR cycle authority |
| Skills validation | `python3 scripts/validate-skills.py`; `python3 .agents/skills/pharmaml-skill-router/scripts/validate-routing.py` | `skills-validate.yml` / repository root |
| Demo-data validation | `cd pharma-ml-toolkit && python tools/build_example_data.py --check`; optional notebook/provenance profile: `python -m pytest tests/test_data_provenance.py tests/test_notebook_variants.py tests/test_docs_index.py -o addopts="-q --tb=short"` | Needs the pinned RDKit stack for the full profile |
| Wheel install | `cd pharma-ml-toolkit && python tools/wheel_smoke.py` | `Wheel installs cleanly` job |
| Windows packaging | `cd pharma-ml-toolkit && python packaging/windows/packaging_validation.py --static` (the full check needs the installer stack; `--static` reports missing optional wheels on a core-only env); `python packaging/windows/frozen_feature_probe.py --source` | `Windows Release` (`windows-release.yml`), `Windows Install Smoke` (`windows-install-smoke.yml`), `uninstaller-matrix.yml` |
| Failure diagnostics | `cd pharma-ml-toolkit && python tools/ci_diagnostics.py --out-dir "$RUNNER_TEMP/ci-diagnostics" --include "$RUNNER_TEMP/junit-api.xml"` | Wired `if: failure()` in the `python`, `api`, and `studio-frontend` jobs |

## 3. Fast PR gates vs informational vs scheduled

- **Required on PRs (fast/risk-based):** the list in
  [`docs/CI_REQUIRED_CHECKS.md`](CI_REQUIRED_CHECKS.md) — `Python 3.10/3.11/3.12`,
  `API surface (tests/api)`, `Studio frontend`, `Wheel installs cleanly`,
  `Web console`. The old copy in
  `pharma-ml-toolkit/docs/BRANCH_PROTECTION.md` listed a different set; it now
  points to the root document. Branch-protection settings need an
  authenticated API read (unauthenticated read is `401`), so the owner should
  confirm the GitHub setting matches the root document.
- **PR informational / matrix lanes (not required):** `Studio browser smoke`,
  `Docker image builds and runs`, `Docstring examples`, `Generative SA`,
  `scikit-learn 1.3.0 / 1.5.2 / 1.8.0`, `Chemistry and docking preparation`,
  `Studio MD`, `Windows bundled engine smoke`,
  `Windows docking integration (synthetic)`, `NSIS hook syntax`,
  `GitHub page`, `Python 3.13 (experimental, non-gating)`. They still run on
  PRs for fast feedback; a slow lane here does not block a merge without a
  risk-based decision.
- **Scheduled / expensive:** `.github/workflows/nightly.yml` (`schedule` daily
  at `0 2 * * *` + manual dispatch) holds the 4-shard full suite, heavy
  torch+Qt lanes, coverage/shard timings, upstream RDKit dev, Python
  compatibility, determinism, and the performance benchmark; the benchmark is
  not a PR gate. `windows-install-smoke.yml` and `uninstaller-matrix.yml` run
  on release/tag/manual dispatch. Add a job to the required list only after it
  has been green for a month.

## 4. Failure artifact collection

`tools/ci_diagnostics.py` writes `<out-dir>/manifest.json` with git/run
identity, platform, Python/Node/npm/Rust/Cargo versions, SHA-256 of the
lockfiles (`requirements.txt`, `requirements.lock`,
`installer-requirements.txt`, frontend `package-lock.json`/`bun.lock`, root
`package-lock.json`), installed versions for an explicit package allowlist,
and a record of every included file. Included logs/JUnit XML are copied as
`included-<name>` after scrubbing home/checkout paths and token-shaped
secrets; files over 5 MiB are skipped and recorded. It never dumps the
environment or user datasets.

`ci.yml` wires the collector with `if: failure()` plus
`actions/upload-artifact@v4` for the `python` (`ci-diagnostics-python-<ver>`),
`api` (`ci-diagnostics-api`), and `studio-frontend` (`ci-diagnostics-frontend`)
jobs, retaining the bundle for 14 days. The `python` and `api` jobs write
JUnit XML (`--junitxml=...`) for the collector. The `studio-e2e` job keeps its
existing `studio-captures` / `studio-e2e-failure` artifacts; the Windows
release pipelines keep their evidence-bundle uploads.

## 5. Windows release acceptance gates (source map)

Workflow source inspected this round; no Windows run is possible in this
sandbox. Each gate below names the step in the workflow:

| Gate | Workflow / step |
| --- | --- |
| Version-carrier agreement | `windows-release.yml` step 2 |
| Lint/types/frontend guards | `windows-release.yml` steps 8–9; `ci.yml` matrix |
| Backend unit + API/database gates | `windows-release.yml` steps 10–11 |
| Frozen sidecar handshake/health/token guard/shutdown | `windows-release.yml` steps 12–13 + `packaging/windows/verify_sidecar.py`; install-smoke step 7 |
| Frozen feature-matrix probe | `windows-release.yml` step 13b |
| Tauri host build + NSIS EXE + MSI + offline WebView2 | `windows-release.yml` steps 16–19 |
| Silent MSI/NSIS install, installed-tree verification | `windows-install-smoke.yml` steps 6 and 10 |
| Installed host launch + lifecycle legs | `windows-install-smoke.yml` steps 8 and 11 |
| Uninstall + removal | `windows-install-smoke.yml` steps 9 and 12; `uninstaller-matrix.yml` Legs A–G |
| Upgrade with user-data retention | `windows-install-smoke.yml` step 13; `uninstaller-matrix.yml` Leg E |
| Asset checksums/manifest/Defender | `windows-install-smoke.yml` steps 3–5 |
| Evidence bundle | `windows-install-smoke.yml` step 14; `uninstaller-matrix.yml` step 14 |

Signing remains certificate-gated; the owner-side clean-machine run remains
manual. Latest `89653f89` CI / Windows Release runs were still in progress at
Phase 0 capture — collect their final verdicts separately.

## 6. What was verified in this round

- `tests/test_reproducible_gates.py`, `tests/test_warning_budget.py`, and
  `tests/test_ci_diagnostics.py` (fresh run; see worklog r757).
- `PYTHONPATH=src python tools/connection_audit.py --check` → passed (245
  paths, 252 operations, 0 gaps, 0 orphans, parity true).
- `python tools/architecture_metrics.py` → 401 modules, 1,068 edges, 0
  cycles, 0 forbidden edges (matches committed R441 measurement).
- `python tools/ci_local.py --list`; `python3 scripts/validate-skills.py`
  passed; routing validation passed.
- `PYTHONPATH=src python tools/build_example_data.py --check` → check OK
  (47 files byte-identical, 49 owned, no orphans).
- `python packaging/windows/packaging_validation.py --static` → 30/31 in the
  minimal temp venv; the one FAIL is the pinned optional stack not importable
  there (environment, not packaging drift).

Not run here (no pinned full stack, no `node_modules`/browser, no Windows
host): full unit/API suites, Studio Vitest/build, browser E2E, wheel smoke,
Windows EXE/MSI and frozen-sidecar lanes. Their commands are documented above
for the CI/Windows runners.

— prepared 2026-12-24 on `freebuff/part34-phase0`; API-stack pins aligned
with the installer in the part34 close-out (r766, 2026-12-25).
