# Task 2-a — part26 lane R16 (Capability-aware CPU/GPU selector)

Task ID: 2-a. Register row R16 verbatim: "CPU/GPU choice — Capability-aware selector
for DL, GPU-enabled boosting and supported docking engines; no fake GPU selector."
Prior-lane records for context: `2-b-full-stack-developer.md` (R15, the SHAP/result-card
lane whose MLPage/DLPage renders must not be touched).

## Summary
Closed part26 R16 end to end. One honest evidence lane, `GET /api/v1/system/compute-devices`,
measures at runtime what THIS host can actually run, per engine family (camelCase keys):
DL (torch: import + a tiny CPU tensor op + `cuda.is_available()` + device count/names),
boosting (xgboost build_info + a bounded one-tree `device='cuda'` fit with the silent
CPU-fallback warning captured; lightgbm one-tree `device_type='gpu'` fit classified by
its own error vocabulary; catboost's own `get_gpu_device_count()`), docking (the repo's
integrated set vina/autogrid4/autodock4 — all CPU, AutoDock-GPU NOT integrated, each
row carrying the same locate/launch measurement the engine catalog runs). The DL page's
device control renders from that measured report via a reusable `DeviceSelector`; the ML
(boosting) and Docking forms render a read-only "Compute:" note from the same report —
never a disabled fake GPU selector. The UI can never offer a GPU option the host does
not support: on this CPU-only sandbox the DL selector offers exactly auto+cpu (no cuda
row at all), and the boosting/docking notes state the measured CPU-only truth.

Note on hand-off state: the working tree already contained an unrecorded partial R16
implementation (backend route + DeviceSelector + compute service + their tests, wired
into the three pages). This run verified it, fixed two real defects in it (see
"Defects fixed"), added the missing DL-wiring test, ran the full verification matrix
below, and wrote this record.

## Files (repo at /home/z/my-project/pharma-ml-toolkit, mirrored byte-identical into /home/z/fe-r432)
Created:
- frontend/src/components/inputs/DeviceSelector.tsx — the reusable capability-aware
  selector (house pattern per SuggestedValueInput): renders the measured option list
  verbatim, rejects unavailable options on change, surfaces a stale/unoffered current
  value as an alert (never a silent swap), carries the report's own note + a pending
  note.
- frontend/src/components/inputs/__tests__/DeviceSelector.test.tsx — 8 tests.
- frontend/src/services/system/compute.ts — the wire DTOs + strict parse
  (ApiSchemaError on malformed payloads) + the honest builders: dlDeviceOptions
  (cuda row ONLY when measured, labelled "cuda — <device name>"; auto labelled
  "auto (CPU — no CUDA device visible)" on a CUDA-less host), unmeasuredDlDeviceOptions
  (auto+cpu only — cuda never offered unverified), boostingComputeNote,
  dockingComputeNote.
- frontend/src/services/system/__tests__/compute.test.ts — 11 tests.
- frontend/src/features/dl/__tests__/DeviceSelectorLane.test.tsx — 4 tests (the DL
  wiring, over the real page mount; services mocked at the network boundary only:
  CPU-only host → no cuda row + measured note + picked token rides
  hyperparams.device; CUDA host → "cuda — NVIDIA GeForce RTX 4090" offered and
  propagates; failed fetch → honest note, auto+cpu only, request still carries auto;
  pending → "measuring…" note, unmeasured fallback, measured list replaces it).
- tests/api/test_system_compute_devices.py — 23 pytest tests (TestClient; no mocks on
  the honest surfaces — this sandbox's CPU-only branch is the REAL one; the fabricated
  CUDA branch pins the route composition only, with the once-per-process cache busted).

Modified:
- src/pharmaml/api/routes/system.py — the R16 section after the §15.5 diagnostics
  block: `_dl_device_block`, `_xgboost_gpu_block`, `_lightgbm_gpu_block`/
  `_lightgbm_gpu_status`, `_catboost_gpu_block`, `_boosting_device_block`,
  `_docking_device_block`, `_COMPUTE_SCOPE`, the once-per-process
  `_compute_report_cache` + `GET /system/compute-devices` route; the §15 resources
  scope's not_implemented row now points here for GPU classification (telemetry and
  compute capability stay distinct statements).
- contracts/openapi.json — the new route's contract entry (generated shape).
- frontend/src/services/system/client.ts — systemApi.computeDevices() + the compute
  type re-exports (the rest of the module untouched).
- frontend/src/features/dl/DLPage.tsx — additive only: computeReport/computeError
  state + one-shot fetch, deviceOptions/deviceNote memos, and the stage-6 "Configure
  Training" card's plain device input replaced by the DeviceSelector (the picked token
  rides hyperparams.device verbatim). The R15 ResultExplainabilityLane render is
  untouched.
- frontend/src/features/ml/MLPage.tsx — additive only: one-shot computeDevices fetch +
  the read-only boosting Compute note under the algorithm catalog (R15 renders intact).
- frontend/src/features/docking/DockingPage.tsx — additive only: the same one-shot
  fetch + the read-only docking Compute note under the engines card.

## API route + response shape
`GET /api/v1/system/compute-devices` (session token; measured once per process,
`measuredAt` states the moment; a restart re-measures):
```
{ backend: {name, version}, measuredAt: ISO-8601,
  computeDevices: {
    dl: { family, engine: "torch", importable, version, cpuAvailable,
          cudaAvailable, cudaBuildVersion, deviceCount,
          devices: [{index, name|null}], deviceTokens: ["auto","cpu"(,"cuda")],
          autoResolvesTo, reason, probe },
    boosting: { family, gpuEnabled, note,
          engines: [{name, importable, version, gpuSupport, reason, probe}] },
          // gpuSupport vocabulary: available | build-only | unavailable |
          // probe-failed | absent  (exactly xgboost, lightgbm, catboost)
    docking: { family, gpuEnabled: false, gpuCapableEngines: [],
          engines: [{name, gpuCapable: false, availableOnHost, note}] } },
          // exactly vina, autogrid4, autodock4
  scope: {implemented, notImplemented, note} }
```
All keys camelCase (pinned by a walk-the-tree test); every claim measured, never
assumed — the CUDA-less DL reason states the cuda token is NOT offered and an explicit
cuda request would fail honestly.

## Defects fixed in the inherited partial implementation (this run)
1. DeviceSelector never surfaced the promised alert when the current value was absent
   from the option list entirely (only when present-but-unavailable) — the "never
   silently swapped" contract now holds for both cases (alert carries the option's own
   reason, or the honest fallback line).
2. Two "no cuda option" assertions matched the auto row's honest "no CUDA device
   visible" disclosure (substring /cuda/i) — anchored to /^cuda\b/i so the claim is
   exactly "no option whose own label is the cuda token".

## Verification (all commands run this session)
- Backend: `cd /home/z/my-project/pharma-ml-toolkit && /home/z/.venv/bin/python -m
  pytest tests/api/test_system_compute_devices.py -q` → 23 passed (rc=0; CPU-only host,
  torch 2.14.1+cpu — the honest branch, no skips).
- Backend regression: `pytest tests/api/test_system.py tests/api/test_system_telemetry.py
  -q` → 19 passed (the §15 resources/telemetry contracts the new scope row touches).
- Ruff: `/home/z/.venv/bin/ruff check src/pharmaml/api/routes/system.py
  tests/api/test_system_compute_devices.py` → All checks passed!
- Frontend (escape copy /home/z/fe-r432, files copied first):
  `npx vitest run src/components/inputs/__tests__/DeviceSelector.test.tsx
  src/services/system/__tests__/compute.test.ts
  src/features/dl/__tests__/DeviceSelectorLane.test.tsx` → 3 files / 23 tests passed.
- Frontend regression: `npx vitest run src/features/dl/__tests__/
  src/features/ml/__tests__/ src/features/docking/__tests__/
  src/components/inputs/__tests__/ src/services/system/__tests__/` → 52 files /
  292 tests passed (includes R15's ResultExplainabilityLane suites — no conflict).
- `npx tsc --noEmit` → rc=0 (clean, no errors anywhere).
- Repo ↔ mirror sync verified byte-identical for all nine lane files.

## Honest limitations
- torch is measured, not assumed: on a CUDA-less host the DL selector offers no cuda
  row (auto resolves to cpu; the train route's explicit-cuda failure stays honest). No
  mps/xpu tokens — the train route's own vocabulary is auto|cpu|cuda and none wider is
  invented.
- Boosting GPU capability is probed, not introspected: xgboost's build flag alone can
  lie (this sandbox's wheel says USE_CUDA=true while the device='cuda' fit emits "No
  visible GPU is found" and runs on CPU → reported build-only, not available);
  lightgbm exposes no runtime build introspection at all, so the one-tree
  device_type='gpu' fit's own error vocabulary is the classifier. On this host no
  boosting engine measured GPU-usable → gpuEnabled=false, and the ML form shows the
  read-only CPU note.
- The ML train route constructs the boosting estimators CPU-first (a device parameter
  reaches them only through model_params), so the boosting surface is deliberately a
  read-only note — a selector there would offer a choice the route does not wire
  (exactly the fake option R16 forbids).
- Docking: none of the integrated engines (vina, autogrid4, autodock4) has a GPU
  execution mode and AutoDock-GPU is not integrated — the report says exactly that;
  per-engine availableOnHost is the locate/launch measurement (engines not installed
  on this host are reported not launchable, still CPU).
- The measurement caches once per backend process (measuredAt carries the moment); a
  hardware/driver change under a running process needs a restart to re-measure.
- Untouched per the lane rules: canvasTokens.ts, DesignDirectionsCard.tsx,
  globals.css, IntroductionPage.tsx, components/explainability/*,
  ResultExplainabilityLane* (R07/R08/R15 territory), themes, worklog/docs, no git
  commit/push, no release docs.
