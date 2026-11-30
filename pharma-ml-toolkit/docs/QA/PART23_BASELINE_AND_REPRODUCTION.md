# PART23 — Phase 0 Baseline Inventory and Reproduction Plan

**Directive:** "PharmaML Studio — Evidence-Gated Functional Recovery, Scientific
Validation, GPU Enablement, and Systematic UI Engineering" (upload/MASTER_PROMPT
part23.txt, 2,282 lines).
**Round:** R402 (the opening part23 round). **Status discipline:** every
requirement ends PASS / PARTIAL / FAIL / BLOCKED / NOT APPLICABLE — never
"implemented" as an acceptance result.

---

## 0.1 Baseline state (recorded 2026-12-01, read-only audit)

| Fact | Value |
|---|---|
| Repository | `MrMMA2004/pharma-ml-toolkit` (worktree `~/my-project`, toolkit subtree `pharma-ml-toolkit/`) |
| Branch / HEAD | `main` @ `2f008e83` (= the directive's own named baseline; the part23 work rides the dedicated branch `part23/stage-a`, merged back to `main` per the house ff-only/real-merge discipline — main history is never rewritten) |
| Uncommitted changes | 0 (tree byte-clean at the baseline) |
| Source version | `1.2.271` — all four carriers agree (`VERSION`, `pyproject.toml`, `src/pharmaml/__init__.py`, `CHANGELOG.md` lead) |
| Latest published release | `v1.2.265` (tags present through `v1.2.265`; no release after it — `v1.2.271` was deliberately NOT released, part22 Stage F: release requires explicit authorization) |
| Test collection | 8,907 items over 513 files (re-measured R401, matches the pin exactly) |
| Ten-chunk gate | green per-leg at R401 (chunks 1/2/4a–4f/6 exit=0; chunk 3's two web-parity failures were the root-node_modules recycle class, green on re-run) |
| Python / stack | 3.12, numpy 1.26.4, torch 2.14.1+cpu, rdkit 2026.9.1, scikit-learn 1.5.2, xgboost/lightgbm/catboost present, pharmaml 1.2.271 editable |
| CUDA / NVIDIA | NOT AVAILABLE in this environment (`torch.cuda.is_available()` False; no `nvidia-smi`) — every GPU-execution and GPU-telemetry acceptance test is honestly BLOCKED here, never faked |
| Windows host | NOT AVAILABLE in this environment — frozen-sidecar, EXE/MSI, clean-machine, and installer-branding acceptance tests are honestly BLOCKED here (the Windows release workflow exists: `.github/workflows/windows-release.yml`) |
| Architecture (preserved) | Python/FastAPI backend `src/pharmaml/` + React 19/Vite frontend `frontend/` + Tauri 2 host `src-tauri/` + Windows frozen sidecar (NSIS EXE + WiX MSI); the root Next.js app is a separate application |

### The state layers (distinguished per §0.1)

1. **Source checkout** — auditable and fully testable here.
2. **Development Vite frontend** — testable here (vitest suite, 674/674 at r400).
3. **Tauri development application** — NOT runnable here (no Windows); BLOCKED.
4. **Frozen backend sidecar** — buildable only on the Windows runner; BLOCKED here. **This is the layer where every user-reported failure lives.**
5. **Packaged EXE / MSI** — BLOCKED here.
6. **Clean-machine installation** — BLOCKED here.

### Why the existing green gate did not catch the user's failures

`tests/api/test_samples.py` proves the catalog against the SOURCE tree
(`examples/data/` present in the checkout) — it cannot fail on a packaging
omission. `test_frontend_resource_monitor.py` proves the psutil-present path —
psutil ships in the dev venv but NOT in the installer's dependency set. The
artifact digest tests ride the FastAPI TestClient — same-origin by
construction, so the CORS response-header visibility defect is invisible to
them. Each gap is exactly part23's §1 thesis: a green source-mode test is not
evidence about the frozen, cross-origin, installed application.

---

## 0.2 Root causes confirmed by the read-only audit (Stage A scope)

### RC-1 — Demo Dataset entries all unavailable (§1.1) — CONFIRMED

Two independent defects, either of which alone produces the total outage:

* **RC-1a (packaging):** `packaging/windows/pharmaml_backend.spec` `datas =`
  ships ONLY `pharmaml/engines`, `LICENSE`, `VERSION`, and meeko's data —
  `examples/data/` (17 files, 632K) is absent from the frozen bundle, so the
  files simply do not exist on the installed machine.
* **RC-1b (path resolution):** `src/pharmaml/api/routes/samples.py:70` —
  `SAMPLES_DIR = Path(__file__).resolve().parents[4] / "examples" / "data"`.
  `parents[4]` is the toolkit root in a source checkout, but in a PyInstaller
  onedir tree `__file__` lands deep inside `_internal/` and the walk does not
  reach any directory that holds `examples/data`. The route's own runtime guard
  then correctly marks every entry `available: false` (the guard is honest; the
  packaging and the resolver are not).

### RC-2 — ML worker termination / TerminatedWorkerError (§1.2) — CONFIRMED

* `src/pharmaml/ml/models.py` hardcodes `n_jobs=-1` in the
  RandomForest/ExtraTrees/XGBoost/LightGBM factories (7 factory sites) while
  `api/routes/ml.py` defaults `n_jobs=1` (verified: `Field(default=1, ge=-1,
  le=64)`). A sequential outer GridSearchCV does NOT stop each fold's
  estimator from spawning all-core worker pools of its own: folds × cores
  native threads (BLAS/OpenMP) × estimator workers oversubscribe the machine,
  exhaust memory, and the executor kills workers → `TerminatedWorkerError`
  translated by `_translate_worker_death` (the translation exists; the
  *prevention* does not).
* No `threadpoolctl`-style control of native thread pools anywhere in the
  training path (verified by search). No memory-aware worker-count policy.

### RC-3 — Resource Monitor shows only disk (§1.3) — CONFIRMED

* `packaging/windows/installer-requirements.txt` does NOT contain `psutil`
  (verified — the only monitoring library referenced is none). The route
  (`api/routes/system.py`) is deliberately psutil-OPTIONAL with a stdlib
  fallback whose honest subset is `cpu_count` + **disk only** (`memory: null`,
  `cpu_percent: null`), and `_process_block()` answers `None` for RSS/threads.
  In the installed app psutil is not importable → the fallback answers → the
  UI shows disk-only. The dev environment never sees this because the dev venv
  has psutil 7.2.2.
* GPU telemetry: the route explicitly declares the no-pynvml stance ("no
  pynvml dependency enters the tree") — there is no GPU lane at all, optional
  or otherwise.

### RC-4 — Digest mismatch on file/image downloads (§1.4 / §10.2) — CONFIRMED

* `api/__init__.py`'s `CORSMiddleware` sets `allow_origin_regex`
  (tauri.localhost + loopback), `allow_methods`, `allow_headers`,
  `max_age` — but **no `expose_headers`**. The artifact download route
  (`routes/artifacts.py::_download_headers`) returns the digest contract via
  `ETag`, `X-Artifact-SHA256`, `X-Artifact-Kind`. In the real deployment the
  Tauri WebView origin (`https://tauri.localhost`) fetches the loopback
  backend cross-origin; without `Access-Control-Expose-Headers` the browser
  hides all three digest headers from the frontend, so
  `frontend/src/services/artifacts/client.ts` reads a missing server digest
  and the verification contract collapses (the mismatch report the user sees;
  mislabeled, since the bytes are intact — the header visibility is what
  broke). The TestClient-based tests are same-origin and structurally cannot
  catch this.

---

## 0.3 Reproduction plan (every §0.2 reported failure)

| # | Reported failure | Reproduction procedure (this environment) | Expected | Actual (baseline) | Root cause | Regression test id |
|---|---|---|---|---|---|---|
| 1 | Demo Datasets unavailable | Source-mode catalog GET (passes here) + the frozen-lane simulation: resolve `SAMPLES_DIR` under a mocked `sys._MEIPASS` onedir layout + assert the spec `datas` includes every catalog file | every entry `available: true` in BOTH lanes | source lane green; frozen lane: dir unresolved + files unpackaged (RC-1a/b) | RC-1 | `tests/api/test_samples_packaging.py` (new) + spec datas guard |
| 2 | TerminatedWorkerError | Real-estimator nested-parallelism probe: fit RF/ET/XGB/LGBM inside a multi-fold GridSearchCV at request `n_jobs=1`; count live worker threads/processes vs. requested; low-mem guard test | ≤ requested workers, no termination | factories spawn all-core pools regardless (RC-2) | RC-2 | `tests/api/test_ml_parallelism_safety.py` (new) |
| 3 | Resource Monitor disk-only | `system` snapshot with psutil import-blocked (the installed-app condition) vs present; assert the psutil-absent lane reports what the UI can show | CPU/RAM/swap/process columns populated from the packaged dependency set | fallback = disk-only (RC-3) | RC-3 | `tests/api/test_system_telemetry.py` (new) + installer-requirements guard |
| 4 | Digest mismatch on downloads | Cross-origin GET on `/{artifact_id}/download` with `Origin: https://tauri.localhost` — assert the response carries `Access-Control-Expose-Headers` covering the digest contract; frontend client verification path test | digest headers readable cross-origin, local recompute equals server digest | headers hidden by CORS (RC-4) | RC-4 | `tests/api/test_artifact_cors_exposure.py` (new) |
| 5 | Theme/logo mismatch | BLOCKED here for the *installed* app; the SVG source (`upload/Design System.svg`, 19.9 MB) is present and becomes the authoritative identity source in Stage D | — | — | to diagnose in Stage D | Stage D plan |
| 6 | Descriptor UI inaccessible | Read the chemistry routes + DatasetsPage surface; the API lane exists (part22 era); audit the GUI reachability | a dedicated Molecular Descriptors surface | to audit in Stage B | to confirm | Stage B plan |
| 7 | Workflow plots in wrong workspace | Chart-by-chart ownership audit (the §5.1 matrix) | per-workflow plots in their own workspace | to audit in Stage C | to confirm | Stage C matrix |
| 8 | Numbers instead of charts | Same audit + real render probes | real traces | to audit in Stage C | to confirm | Stage C matrix |
| 9 | Docking/MD file import missing | Read the DockingPage/MD surfaces for real file-input controls | real file selection + drag-drop | to audit in Stage B | to confirm | Stage B plan |
| 10 | Blank Grid Box 3D viewer | GridBoxViewer audit + WebGL render scenarios | box visible with no receptor/ligand | to audit in Stage C | to confirm | Stage C scenarios |
| 11 | Excess horizontal whitespace | Viewport sweep 1024/1280/1440/1920/768/390 | width used | to audit in Stage D | to confirm | Stage D sweep |
| 12 | Missing hover/click inspection | Chart interaction contract audit | hover + click record detail | to audit in Stage C | to confirm | Stage C matrix |
| 13 | Grid Box spacing input missing | Manual Grid Box form audit | spacing control present | to audit in Stage C | to confirm | Stage C plan |
| 14 | Incomplete ML/DL results + PDF | Results-bundle surface audit | complete bundles + PDF artifact | to audit in Stage B | to confirm | Stage B plan |
| 15 | Installer branding | EXE/MSI inspection — BLOCKED (no Windows); the SVG identity work + `.ico` regeneration is Stage D; binary inspection rides the Windows runner | — | — | to diagnose in Stage D | Stage D/F plan |

Fail-first discipline: every new regression test above is written to fail
against the baseline before its fix lands (demonstrated per test where
practical: RC-1 frozen-lane probe, RC-2 worker-count probe, RC-3 psutil-absent
probe, and RC-4 cross-origin probe all fail red at the baseline in this
round's evidence).

---

## 0.4 Stage plan and this round's scope

* **Stage A (this round, branch `part23/stage-a`):** RC-1 through RC-4 — the
  four P0 fixes with regression tests, fail-first evidence, and the
  Linux-runnable acceptance legs. Windows-only and GPU-only legs are marked
  BLOCKED with the exact evidence needed to close them (the Windows release
  workflow's logs + a real Windows machine).
* **Stage B (next rounds):** descriptor GUI, full ML/DL result bundles, PDF
  reports, GPU capability classification + device reporting, docking/MD file
  imports.
* **Stage C:** workflow plot ownership matrix, real-trace chart verification,
  hover/click inspection, Grid Box 3D + spacing.
* **Stage D:** SVG-driven identity (upload/Design System.svg is the
  authoritative source), responsive whitespace, editable suggested inputs,
  scientific explanations, installer branding (binary verification BLOCKED
  without Windows).
* **Stage E:** ECC skills import (`github.com/affaan-m/ECC` → `skills/ecc/`
  with manifest + upstream SHA), AGENTS.md + skill routing, repository
  organization, documentation reconciliation.
* **Stage F:** release validation — **NOT AUTHORIZED** in this round; a
  release fires only on explicit authorization per part22/part23 discipline.

**Environment honesty:** this is a Linux sandbox. Everything assertable here
runs for real (real estimators, real workers, real files, real cross-origin
semantics via the CORS middleware contract). What cannot run here is labeled
BLOCKED, never silently claimed.
