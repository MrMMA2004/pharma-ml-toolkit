# Part 37 — Phase 4: CPU/GPU execution and hardware contracts

**Status:** IN PROGRESS — source merged to `main` in r785; capability matrix, VRAM guidance and fit-cleanup slice added 2027-01-03; hardware certification stays BLOCKED.  
**Branch:** `feat/part37-phase4-cpu-gpu-compute-2027-01-01`  
**Upstream:** Phase 3 branch `feat/part37-phase3-topk-selected-features-2027-01-01`  
**Hardware certification:** BLOCKED until a compatible Windows/NVIDIA host or approved GPU runner is available.

## 1. Scope and invariants

Phase 4 keeps three contracts separate:

1. **Telemetry:** what sensors and providers report, with source, freshness and typed failure.
2. **Capability:** which exact device/engine passed a bounded runtime probe and which controls may be offered.
3. **Execution provenance:** what the training call actually used, including engine/runtime version and device identity.

A requested device token, visible NVIDIA card, installed CUDA build, or GPU sensor is not proof of successful execution. No workflow may silently claim GPU use after a CPU fallback.

## 2. Completed in this implementation slice

### 2.1 Device-specific PyTorch CUDA probe

Added `pharmaml.ml.compute_devices.probe_torch_cuda_device`. For each CUDA index visible to PyTorch it:

- attempts device properties and total VRAM;
- records free VRAM when `torch.cuda.mem_get_info` is available;
- performs a tiny FP32 allocation, addition, explicit synchronization and result check on that exact `cuda:<index>`;
- independently tests FP16 and BF16 elementwise operations (the field is evidence from a small operation, not a blanket claim that every model/optimizer supports that dtype);
- reports an unavailable device with a typed `cuda-execution-failed` result when the FP32 operation fails;
- sanitizes native/provider exceptions to their class name rather than exposing machine paths or raw provider payloads;
- drops temporary tensor references and does not flush the process-wide CUDA allocator.

The API offers `cuda` for verified index 0 and `cuda:<index>` for other individually verified devices. The estimator resolves these aliases to a pinned `cuda:<index>` device string, never the process-global bare `cuda` current-device alias. `cudaAvailable` means at least one per-device FP32 execution probe passed; it no longer mirrors only `torch.cuda.is_available()`. A visible but unusable CUDA stack receives no selectable CUDA token.

### 2.2 DL execution path

The tabular PyTorch estimators now accept measured `cuda:<index>` tokens. `auto` chooses the first CUDA device that passes the actual runtime probe, otherwise it chooses CPU only after a CPU tensor operation passes. Explicit CUDA requests fail with an actionable `ModelError` when the selected index is absent or its runtime probe fails; they never fall back silently. The actual selected index is pinned at tensor placement time.

Fitted estimators retain the requested token separately from the actual resolved device. The DL training summary now carries the PyTorch version, CUDA runtime version, requested and actual device, device index/name, compute capability, total/free VRAM at the probe, actual FP32 precision used, tested precision-operation results, and the probe evidence. Seeding and RNG-state restoration are scoped to the CPU generator plus the selected CUDA index; an estimator must not perturb unrelated GPU RNG streams. The existing model response already attaches this training summary.

### 2.3 Frontend capability contract

The compute-device parser validates that:
- device row count and indices are consistent;
- `cudaAvailable` matches the per-device results;
- every advertised CUDA token maps to a device with a successful runtime probe;
- `autoResolvesTo` matches the first verified CUDA device, or CPU when no GPU passes.

The device selector labels additional CUDA indices with their own measured names. It does not expose failed or unknown tokens as available.

### 2.4 Regression coverage added

- Runtime-probe unit tests for successful FP32/FP16/BF16 operations, failed per-index allocation, sanitized errors and invalid indices.
- DL estimator tests for index-token validation, Auto's first passing GPU choice, explicit-GPU no-fallback behavior, unavailable indices and retained execution metadata.
- System API tests for per-device tokens, multi-device naming and VRAM fields.
- Frontend parser/selector tests for individual device evidence and a second CUDA device.

## 3. Existing components deliberately not rewritten

The current resource-monitor path already separates telemetry from compute capability and uses NVML plus a bounded `nvidia-smi` fallback. Its frontend polling stops while the page is hidden. The CPU-temperature adapter has typed provider failures, WMI fallback, source labels, GPU-sensor exclusion and stale-cache metadata. These remain audit targets for Phase 4's complete acceptance suite; this slice does not claim those suites have passed.

## 4. Remaining Phase 4 work

1. **Capability matrix:** make the model-family/estimator/engine matrix explicit, including tested device family, runtime/driver requirements, precision evidence and typed refusal reasons.
2. **Boosting execution:** wire supported XGBoost/LightGBM/CatBoost GPU options only where training—not merely build inspection or a small probe—actually executes on the GPU; record the resolved device in each model's provenance. Keep CPU-only estimators and docking engines honest.
3. **VRAM admission:** add conservative memory estimates and bounded batch guidance, OOM cleanup, and HPO concurrency limits that do not multiply VRAM demand. Do not invent a universal VRAM estimate without a measured baseline.
4. **Parity and reliability:** CPU/GPU deterministic-fixture parity within declared tolerances; test OOM cleanup and post-failure estimator usability.
5. **Windows distribution:** preserve the CPU-only EXE/MSI as the universal baseline; design a separate optional GPU add-on/installer with official CUDA-enabled wheels and required runtime DLLs. Never bundle NVIDIA drivers or install a monitoring service.
6. **Telemetry/thermal regression:** execute the full sensor/provider/stale/timeout/permission/firmware/hidden-tab/Windows-installed-monitor tests and correct only evidenced defects.
7. **Certification:** CPU-only hosted CI cannot certify NVIDIA execution or a packaged Windows GPU install. These remain BLOCKED until a compatible real Windows/NVIDIA host or approved GPU runner completes the matrix.

## 5. Verification boundary

**Not yet verified:** no test suite has been executed against this branch in the current workspace. The repository is accessed through GitHub file operations and there is no local checkout available for pytest, frontend tests, typecheck, packaging or the canonical skill-router CLI. Added tests are committed source, not evidence of passing tests.

The mandatory skill guidance for performance profiling, Python engineering, PyTorch patterns, scientific ML validation, security audit and desktop release QA was read. The repository router script and routing policy were inspected, but the command `python3 .agents/skills/pharmaml-skill-router/scripts/route.py ...` was **not run** because the repository checkout is unavailable.

Phase 3 remains a separate Draft PR (#158) pending required CI evidence. This Phase 4 branch is intentionally stacked on the Phase 3 branch; neither phase is marked complete or merged by this document.


### 2.5 Multi-device isolation hardening

A follow-up review found that PyTorch's bare `cuda` alias follows the process-global current device. The estimator therefore resolves a verified GPU to an explicit `cuda:<index>` string, including index 0. The training seed is applied to the CPU generator and selected CUDA generator only, and the pre-training RNG states are restored for those same generators. This avoids reseeding unrelated GPUs in a multi-tenant process. Parameterized estimator tests cover `auto`, `cuda` and `cuda:0` resolving to the explicitly pinned index-zero device.

This is source-level hardening; the branch still requires remote CI execution and real GPU validation.


## Stacked-PR CI activation

The Phase 3 base branch now includes `feat/part37-phase3-topk-selected-features-2027-01-01` in the pull-request target filters for CI, Windows Release, Skills validation and generated API/QA verification. This makes the Phase 4 PR's synthetic merge revision eligible for the same verification lanes while preserving Phase 4 as a separate Draft PR stacked on Phase 3. No check on Phase 4 is considered passed until GitHub runs it against the synthetic merge of the current Phase 3 base and this branch.


The generated-evidence refresh job now checks out the pull-request merge revision instead of the head branch alone. This is required for stacked PRs: the Phase 4 head intentionally contains only the Phase 4 delta, while its base branch supplies the latest Phase 3 fixes. The verifier therefore measures the exact merged source tree that CI evaluates.

The stacked Refresh workflow now retains the freshly generated architecture measurements and connection audit as a short-lived Actions artifact before enforcing the drift check. This allows the Phase 4 PR to consume the exact measurements from its merge tree when its inherited Phase 3 QA artifacts are stale.


## 2027-01-03 follow-up slice (capability matrix, VRAM guidance, fit cleanup)

- **Capability matrix delivered:** `pharmaml.ml.compute_capability.capability_matrix(cuda_probes)`
  declares each family's engines, tested device families, runtime
  requirements, precision evidence and typed refusal reason. Tabular DL
  lists `cuda:<index>` only for probes with `available is True`; boosting,
  classical, docking, MD and chemistry lanes stay CPU-only with explicit
  refusal reasons.
- **Conservative VRAM guidance delivered (helpers):**
  `estimate_tabular_vram_bytes`, `admit_cuda_workload` and
  `suggest_batch_size` use documented assumptions (3x parameter bytes for
  Adam, resident input/targets, 6x batch activations) and a measured
  free-VRAM budget with a safety fraction. They are not yet wired into
  the JobManager admission path.
- **Fit failure cleanup delivered:** `DeepMLP*` fit commits fitted
  attributes only after training succeeds; an out-of-memory failure
  clears the CUDA cache (when CUDA is available) and raises an actionable
  `ModelError`; any training failure leaves the estimator cleanly
  unfitted for `predict` and sklearn's `check_is_fitted`.
- **CPU parity fixture:** same-seed CPU fits of the same estimator match
  within `atol=1e-6`; execution evidence records `device_used="cpu"` and
  `precision_used="float32"`.
- **Verification:** `tests/test_compute_capability.py` 12 passed;
  `tests/test_runtime_compute_devices.py` 5 passed;
  `tests/api/test_system_compute_devices.py` 28 passed (local, Linux,
  no GPU). Not verified: real CUDA execution, real GPU parity, the
  Windows GPU build, and hosted same-SHA CI.

Remaining Phase 4 work is unchanged where not closed above: boosting GPU
execution, VRAM admission wiring in the job scheduler, a separate Windows
GPU add-on/installer, telemetry/thermal regression on Windows, and real
NVIDIA/Windows certification.
