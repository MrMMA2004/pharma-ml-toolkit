# CUDA and PyTorch Distribution — Phase 7 Audit (part30)

**Date:** 2026-12-20 · **Round:** r732 (the 527th recorded run window)
**Checkout:** v1.2.299 source tree, CI at `02d54922` at the window open.
**Scope:** the part30 Phase 7 contract over the actual source — device
selection, honest capability reporting, distribution strategy, and the
§9 support-bundle record. No Windows/GPU hardware exists in this
sandbox; every hardware-bound claim below is labeled honestly.

## 1. The vocabulary contract (verified in source)

Every tabular DL estimator resolves devices through one token
vocabulary — `auto | cpu | cuda` — validated at construction with a
typed refusal (never a wider token, never a silent substitute):

| Module | Vocabulary | `_resolve_device()` | Explicit `cuda` on a CUDA-less host |
|---|---|---|---|
| `ml/neural.py` (112, 613–630) | auto\|cpu\|cuda | measured `torch.cuda.is_available()` | `ModelError("device='cuda' requested but no CUDA device is visible to torch")` → honest 422 |
| `ml/cnn.py` (114, 426–433) | same | same | same class |
| `ml/transformer.py` (98, 398–405) | same | same | same class |
| `ml/autoencoder.py` (102, 364–371) | same | same | same class |
| `generative/gan.py` (104, 350–357) | same | same | same class |
| `generative/diffusion.py` (108, 363–370) | same | same | same class |
| `generative/rnn.py` (181–186) | cpu-only by design | `device != "cpu"` → `DataValidationError("SmillsRnn is CPU-only...")` | refused up front |
| `ml/gnn.py`, `ml/mpnn.py` | no device param (CPU path) | — | — |

The API layer converts the estimator refusal to an honest 422
(`api/__init__.py` 274–283). No lane anywhere silently retrains,
silently falls back, or fabricates a device. `auto` selects CUDA only
when `torch.cuda.is_available()` measures True at fit time.

## 2. The honest reporting contract (exact strings)

`GET /api/v1/system/compute-devices` → `_dl_device_block()`
(`api/routes/system.py` 911–1026) emits, on this CPU-only host:

- `"torch.cuda.is_available() is False on this host (torch 2.14.1+cpu; the build carries no CUDA runtime (a CPU-only build)) — the cuda token is NOT offered; an explicit cuda request would fail honestly (never a silent CPU fallback), and auto resolves to cpu here"`
- The reason distinguishes the **CPU-only build** (`torch.version.cuda is None`) from a **CUDA build without a visible device** (`"the build's CUDA version is {cuda_build}"`) — the Phase 7 §2 requirement: a CPU-only PyTorch build is never reported as "no GPU".
- Torch not importable / tiny-op failure → `"no DL device claim is made"`.
- `deviceTokens == ["auto", "cpu"]` on this host — the cuda token is **not offered**; the frontend `DeviceSelector` renders exactly those options (never a fake GPU selector) and `unmeasuredDlDeviceOptions()` never offers `cuda` unverified.
- Boosting/docking rows state the CPU-only reality (`_xgboost_gpu_block` captures the "No visible GPU is found, setting device to CPU" fallback class honestly); GPU **telemetry**-unavailable is stated as a distinct class from GPU **compute** support (scope block, `ResourceMonitor` renders both).
- `ml/provenance.py::_gpu_capability()` records `available: false` with null driver/runtime fields on CPU-only builds in the provenance card.

## 3. This round's §9 gap closed (red-first)

The support-bundle record previously carried torch build
(`version`), `torch.version.cuda` (`cudaBuildVersion`), device names,
and the report-level timestamp (`measuredAt`) — but **no per-device
VRAM**. Closed this round: every CUDA device row in the DL block now
carries `vramBytes` (`torch.cuda.get_device_properties(i).total_memory`),
an honest `null` when the properties probe fails — never a fabricated
capacity. Driver version remains the telemetry lane's record
(`/system/resources` GPU block, pynvml/nvidia-smi probes) — the
compute lane does not duplicate it; the two lanes' scopes are stated
in the report's scope block. Tests: `tests/api/test_system_compute_devices.py`
`test_cuda_devices_carry_vram_or_an_honest_null` (the CPU-only real
branch: honest empty list) + the fabricated-CUDA composition row
pinned with `vramBytes: 24553775104` (28 passed total in the suite).

## 4. Distribution strategy decision (§3, quantified)

| Option | Wheel class | Approx. size impact | Compatibility | Decision |
|---|---|---|---|---|
| CPU-only standard (current) | `torch==2.14.1` from `https://download.pytorch.org/whl/cpu` | the ~190 MB linux/cpu wheel; the Windows/cpu wheel rides the installer set | every Windows 10/11 x64 host, no NVIDIA requirement | **CHOSEN — the standard installer stays CPU-first** |
| CUDA-class single bundle | `torch==2.14.1+cu*` from the official cu-index | the cu wheel family adds multi-GB (the CUDA runtime DLL payload) on top of the CPU wheel | requires an NVIDIA GPU **and** a matching driver; PyInstaller freeze size grows accordingly | REJECTED as default — the installer would more than double for every user to serve the GPU minority |
| Optional GPU-enabled add-on | the documented cu index URL (requirements.txt 94–99) + a separate installer variant | added only when the owner opts in | driver must pre-exist (never bundled — §4) | **the sanctioned future lane** — requires explicit owner approval per the standing directive; no driver or resident-process bundling ever |

The requirements.txt documents the CPU index URL (the
`test_torch_cpu_index_documented` gate pins it). The frozen installer
deliberately installs the CPU wheel — a **package decision**, and the
diagnostics state it exactly that way (§2 above): "the build carries no
CUDA runtime (a CPU-only build)" — never "the computer has no GPU".

## 5. Test inventory (the Phase 7 evidence)

- `tests/test_gpu_honesty.py` — auto→cpu without CUDA; explicit cuda
  raises `ModelError` matching `"no CUDA device is visible"`;
  resource presets never claim GPU.
- `tests/api/test_system_compute_devices.py` — 28 tests: camelCase
  shape, first-hand CUDA verdict, offered-token == verdict, vocabulary
  containment, the honest CPU-only empty (not a fake), the fabricated
  CUDA composition (incl. `vramBytes`), cache semantics, boosting/
  docking honesty rows.
- `tests/api/test_dl_architectures.py` — `device_used ∈ (cpu, cuda)`,
  `device_requested == "auto"` default; catalog `gpu.classification ==
  "cuda-capable"`.
- `tests/test_neural.py` / `tests/test_transformer.py` — bad token
  (`"tpu"`) refusals; `tests/test_generative.py` — SmilesRnn CPU-only
  refusal.
- Frontend: `DeviceSelector.test.tsx` (8), `DeviceSelectorLane.test.tsx`
  (4 — "a CPU-only host shows NO cuda option"), `compute.test.ts`,
  `ResourceMonitor.test.tsx`.
- **Not run (honest boundary):** CUDA wheel on compatible GPU, old
  driver, low-VRAM, packaged EXE/MSI acceptance — no Windows/NVIDIA
  hardware in this sandbox; the CI Windows lanes are the substitute
  evidence class, and the physical acceptance remains the owner's
  standing item (part29 §3/§14 records).

## 6. Verdict

Phase 7's source-level contract is CLOSED on this tree: the honest
vocabulary, the never-silent-fallback refusals, the CPU-only-build
wording (never "no GPU"), the measured report with per-device VRAM
(this round's gap), the CPU-first distribution decision quantified,
and the optional-CUDA lane documented behind the owner-approval gate.
The hardware-bound acceptance items remain open and honestly recorded —
they cannot be closed from this sandbox.
