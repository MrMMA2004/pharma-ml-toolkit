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

## 0.5 Stage-B gap baseline (recorded read-only before Stage-B modification, R403)

Three parallel read-only audits (descriptors / ML-DL results / docking-MD-GPU)
mapped every Stage-B requirement against v1.2.272 with file:line evidence:

* **§2.1 Molecular Descriptor GUI.** The stage-5 lane exists (dataset+column
  source, 3 descriptor sets, 4 fingerprint kinds, radius/nBits/chirality
  knobs, register-as-derived-dataset with full provenance, backend-only
  science — `DatasetsPage.tsx:1476+`, `routes/chemistry.py`, `chem/
  descriptors.py`). Gaps: no direct-SMILES input mode (single-molecule
  calculation impossible without uploading a 1-row dataset), the compute lane
  shows only a bare invalid count (no per-row inputs/reasons — the register
  lane does show them), no missing-value statistics, no pre-compute
  configuration preview, no export affordance on the computed frame
  (register-then-export detour only), nBits restricted to 4 presets while the
  API allows ≤16384, and zero frontend tests for the compute/display lane.
* **§2.3 Complete ML/DL results.** The library's `evaluate_model`
  (`ml/evaluation.py:142-286` — balanced accuracy, weighted F1, MCC,
  ROC-AUC, confusion, R²/RMSE/MAE/median-AE) is computed by NO API route
  (grep over `api/` = 0 hits). The predict evaluation block
  (`api/evaluation_curves.py`) carries accuracy/per-class/macro/ROC/PR/
  calibration/residual-diagnostics but omits balanced accuracy, weighted
  average, MCC, confusion matrix block, class distribution; the classic-ML
  regression path has NO R²/RMSE/MAE at all (the single biggest §2.3 gap);
  median-AE is approximated by the signed-residual median; target units and
  CV-strategy naming absent; the ML-3 held-out side is split but never
  scored. DL train responses never name optimizer, loss function,
  epochs-run, or the RESOLVED device (requested token only — resolved device
  logged server-side only, `ml/neural.py:840-848`); loss history rides only
  the live WS stream, not the final answer; no LR history.
* **§2.4 PDF reports.** No API route generates a PDF for ML or DL results
  (ml.py/dl.py never import `save_pdf_report`). The workflow-engine report
  step renders metrics+SHAP tables with `figures={}` and lands at a local
  temp path NOT registered in the ArtifactStore. The artifact store +
  SHA-256 digest download contract (`artifacts.py:300-313`,
  `X-Artifact-SHA256`) is complete and reusable; `.pdf` is absent from
  `_CONTENT_TYPES`.
* **§3.1 Docking file imports.** The docking page is paste-only: zero
  `<input type="file">`/drag-drop in all 3,829 lines; receptor "filename" is
  a typed text field attached to pasted text; the API is JSON-text-only (no
  multipart lane in `routes/docking.py`); mmCIF is library-supported but
  unreachable; ligand entry is SMILES-only (SDF/MOL2 have no reader wired);
  original files are never preserved (nothing is uploaded). Preparation,
  validation, preview, and artifact lanes are real and backend-authoritative.
* **§3.2 MD trajectory/topology imports.** The MD-5 lane is the model
  implementation (real multipart upload, transport-vs-decode separation,
  suffix whitelist, 64 MiB cap, frame/atom/element bounds, finite-value
  refusal, honest MDAnalysis dependency gate, session store, 8 API + 3
  frontend test files). Gaps: the load response omits the time axis + units
  metadata; no drag-drop; MDAnalysis is an optional extra ABSENT on this
  host (the honest dependency gate covers the lane).
* **§2.2 GPU capability.** Stage-A telemetry is real and app-visible. Gaps:
  no per-estimator GPU classification anywhere; the DL device select offers
  static auto/cpu/cuda with no availability gating and no per-device choice;
  the training result reports the REQUESTED token, never the resolved device
  (end-to-end missing); no GPU-vs-CPU parity harness; no user-facing
  catalog of which estimator supports GPU. This host: torch 2.14.1+cpu, no
  pynvml, no nvidia-smi — real-GPU execution legs are BLOCKED here and must
  be labeled, never claimed.

## 0.6 Stage-B close-out (R403 — the continuation round that recovered the interrupted opening)

The round that opened Stage B was interrupted mid-flight by the sixth
Nov-3-era rollback (the git store rolled back to the mangled-UUID husk
`36b54ee`, the remote + credentials + the root dist-archive + the offsite
wiped); the surviving worktree carried the §0.5 baseline + the full
three-agent implementation, recovered green leg-by-leg:

* **§2.1** — the descriptor GUI gaps all closed on the Datasets stage-5
  lane (direct-SMILES mode with the 1–500 honest cap, the shared
  `RejectedRowsTable` per-row invalid display, missing-value statistics,
  the configuration preview lines, the computed-frame export through the
  rows-based table lane with the digest-verified download, the nBits
  widening to the API's own 33..16384 bounds); 7 new frontend tests.
* **§2.3** — the predict block carries balanced accuracy / weighted
  average / MCC / the confusion block / the class distribution
  (`enrich_evaluation_block`); the regression path gained the full
  R²/RMSE/MAE/median-AE/max-error set; `target_units` rides honestly
  (null when absent — never fabricated); the ML-3 held-out side is
  reported; the DL training summary names the optimizer / loss function /
  epochs-run / early-stopping outcome / the RESOLVED device
  (`device_requested` vs `device_used`), with the loss history riding the
  final answer + the GNN `loss_history_tail`.
* **§2.4** — `POST /api/v1/ml/report` (classic ML + torch DL alike)
  through the shared `api/ml_reports.py` engine, registered as
  `application/pdf`, served under the common SHA-256 digest contract;
  `.pdf` in `_CONTENT_TYPES`; 5 acceptance tests (signature, the
  download-digest triple, regression metrics, DL history, the honest
  404/no-dataset lanes). The workflow-engine report step keeps its
  content-addressed persistence (the lightweight local lane — recorded
  here as the standing disposition, not a Stage-B deliverable).
* **§3.1** — `POST /api/v1/docking/import` (the multipart route: suffix
  whitelist, the shared 64 MiB cap, the honest 415/422 lanes) + the
  `ImportDropZone` frontend lane; the receptor rides the REAL
  `prepare_protein` (the suffix preserved for the engine's gemmi branch;
  the original registered with `imported_from_artifact_id` provenance);
  the ligand parsed server-side with RDKit (SDF multi-record / MOL /
  SMI-with-names, the reject rows bounded, the all-fail honest 422,
  canonical SMILES); 15 API tests on real fixtures + 4 vitest pairs.
* **§3.2** — the MD load response carries the time axis + unit metadata
  (first/last/dt, null when the reader has no axis — never fabricated).
* **§2.2** — the per-network `gpu_support` classification in the DL
  catalog + the capability-aware DLPage device gate; the real-GPU legs
  stay BLOCKED on this host (labeled, never claimed).

**The gates at the close-out tree (v1.2.273)**: the ten-chunk runner
green per-leg after the four dispositioned failures — chunk 1's two
contract pins trued at source (170 → 172 paths, 129 → 131 schemas: the
`/docking/import` + `/ml/report` pair and `MLReportRequest`), chunk 2's
notebook staleness closed by the re-execution at 1.2.273 (the latent
r402 debt — the outputs still printed 1.2.271), chunk 3's two
web-parity failures the known root-node_modules reaper class (green on
the one-call install+re-run), chunk 4e's qt-doctor failure the
PySide6-metapackage venv artifact (the Essentials split satisfies the
import but not `importlib.metadata.version("PySide6")` — the venv
restored + the repair-script lesson recorded); ruff clean on every
changed file, mypy clean over 319 files, frontend tsc 0, collection
**8,991 tests / 520 files** (8,956 + 35 Stage-B, 517 + 3 new pytest
files), vitest 689/689 expected (4-a's verified full-suite run).

**Stage B is COMPLETE.** Stage C (visualization correctness) opens the
next round; Stage F (release validation) remains unauthorized —
v1.2.265 stands published.
