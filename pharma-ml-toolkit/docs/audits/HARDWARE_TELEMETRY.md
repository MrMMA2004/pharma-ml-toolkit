# HARDWARE_TELEMETRY.md — PharmaML Studio master-prompt part29, Phase E

- **Timestamp (audit-freeze):** 2026-12-18 22:51 UTC (2026-12-19 02:21 Asia/Tehran).
- **Auditing session:** the 517th recorded run (r722), the same continuation window
  as `EXPORT_FAILURE_ANALYSIS.md` (Phases C+E in one round, the standing
  multi-phase directive).
- **Baseline:** `3fab6100c4b9c0235cae972003c8fa1a1ac29239` (= `origin/main`, the r721
  close). VERSION `1.2.296`.
- **Method:** source-first, mocked-provider tests, honest-environment statements
  (part29 §6 rules: no fabricated numbers, no GPU-as-CPU, no sentinel-as-temperature).

## 1. The provider evaluation (part29 §6's required assessment)

| Provider | License | Maintenance | Footprint | Security | Packaging impact | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| `psutil` (the in-process provider) | BSD-3 | actively maintained, already a packaged dependency (`requirements.txt`, the installer spec, the frozen PyInstaller hooks) | zero (already shipped) | none | none | **Primary** (Linux/macOS hwmon); on Windows it raises its own `NotImplementedError` for CPU sensors — surfaced verbatim as the reason |
| Windows WMI `MSAcpi_ThermalZoneTemperature` (via the `wmi` bridge) | the OS's own WMI (no third-party code; the `wmi` PyPI bridge is MIT) | OS-level (the ACPI table is firmware-dependent) | zero driver, zero elevation, offline | no driver, no elevation | Windows installer pins `WMI==1.5.1` + `pywin32==311`; PyInstaller declares `wmi`, `pythoncom`, `win32com`; required Windows-only frozen feature probe | **Packaged Windows fallback, best-effort** — an ACPI zone is NOT guaranteed to be the CPU package; the `sensor_label` names it precisely so the GUI never implies more than it is |
| LibreHardwareMonitor (https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) | MPL-2.0 (the app) — but it loads the WinRing0-class kernel driver to read MSR/super-IO | active | a .NET runtime + a resident process + a kernel driver | the driver class is unsigned/blocked by Windows core isolation (the documented CVE-abuse vector); requires elevation | would add an external app + driver to the installer — part29 §6 explicitly forbids "unsigned drivers or requiring another app without explicit product approval" | **EXCLUDED** (pending explicit owner approval, recorded) |
| Open Hardware Monitor (https://github.com/openhardwaremonitor/openhardwaremonitor) | MPL-2.0, effectively unmaintained (its own readme recommends LibreHardwareMonitor) | stale — no releases since 2010-era line | same driver class as LHM | same unsigned-driver exposure, worse maintenance | same as LHM | **EXCLUDED** (unmaintained + the same driver class) |

The evaluation rule applied: prefer the offline-compatible, maintained,
redistributable provider; avoid unsigned drivers or a required external app without
product approval. `psutil` + the WMI zone fallback are both zero-footprint;
LHM/OHM both fail the driver/app rule and are recorded as the owner's approval lane,
not silently added.

## 2. The provider adapter contract (implemented this round)

`src/pharmaml/runtime/cpu_temperature.py` — the single probe engine behind the
system route's `cpu_temperature` block:

- `available` — a real reading exists now (or the stale last-valid one).
- `celsius` — the sensor's number, never an estimate.
- `sensor_label` — the sensor's identity (the family + the entry's own label, e.g.
  `coretemp Package id 0`; the WMI zone answers `MSAcpi_ThermalZoneTemperature`).
- `provider` — `psutil` or `wmi-thermal-zone`.
- `reason` — the provider's own words for an unavailable answer (psutil's
  `NotImplementedError` statement surfaced verbatim on Windows).
- `error_code` — the typed lane: `provider-api-missing`, `platform-unsupported`,
  `sensor-table-empty`, `no-usable-reading`, `provider-crash`,
  `provider-import-failed`, `provider-timeout`, `lane-not-applicable`.
- `last_updated` — the epoch seconds of the last VALID reading (the stale value's
  own timestamp).
- `stale` — `true` only when a probe failed after a valid reading and the LAST
  valid value is being served (part29 §6's "cache last valid value briefly and label
  stale data").

Backward compatibility: the r656 four fields keep their names (`available`,
`celsius`, `label`, `reason`); the frontend parser accepts the old four-field shape
tolerantly (an older backend still parses — the safe-fallback rule) and surfaces the
new fields when present.

## 3. CPU is not GPU is not the motherboard (the classification lane)

Sensor families are classified BEFORE any pick:

- **CPU families** (preferred): `coretemp`, `k10temp`, `k8temp`, `zenpower`,
  `cpu_thermal`, `cpu-thermal-zone`, `x86_pkg_temp`, `x86-package`, `package`,
  `soc-thermal`, `cpu`.
- **Never-the-CPU families** (excluded outright): `amdgpu`, `radeon`, `nouveau`,
  `nvidia`, `i915`, `iwlwifi`, `nvme`, `gpu` — a GPU (or a wifi card or an NVMe
  disk) temperature is NEVER served as the CPU temperature (the exact mislabel
  part29 §6 forbids; the pre-this-round code took the FIRST plausible family,
  which on an AMD GPU-first hwmon order would have served the GPU's number).
- **Motherboard/other families** (`acpitz`, generic zones): served only as the
  LABELLED fallback — the `sensor_label` names the zone so the Resource Monitor
  shows what the number actually is.

The kernel sentinel discipline is preserved and tightened: non-finite and
implausibly low (< -30 °C, absolute-zero -273.15 included) readings are skipped; an
all-sentinel or GPU-only table answers honest unavailable whose reason names the
families seen (the evidence lane).

## 4. Bounded probing and the stale lane

`CpuTemperatureMonitor` (the process-wide singleton the route rides):

- probes at most once per `min_interval` (2.0 s default) — repeated `/resources`
  calls within the interval serve the cached reading (the bounded-polling rule; the
  poll-driven panel never hammers the provider);
- one caller at a time (a lock, not a promise);
- a probe that FAILS after a valid reading serves the last valid value with
  `stale: true` and the fresh failure's `reason`/`error_code` (never silently
  fresh, never silently dropped);
- a cleared cache (the post-restart shape) answers a FRESH honest unavailable —
  the last value is not resurrected across process restarts.

The GUI (Resource Monitor) renders: the value, the sensor-identity line
(`sensor_label · provider`) when available, the localized stale line when stale,
and the calm localized unavailable line with the provider's reason otherwise —
`cpuTemperatureStale` added to BOTH dictionaries (the i18n parity suite green).

## 5. The test matrix (all green this window)

`tests/api/test_cpu_temperature_adapter.py` (NEW, 13 tests) + the updated
`tests/api/test_system_telemetry.py` + `tests/test_phase17_consistency.py`:

| §6 case | Pinned by |
| --- | --- |
| Valid reading (multiple sensors) | `test_cpu_family_wins_over_the_motherboard_zone`, `test_valid_reading_carries_the_full_field_set` |
| No provider / no API | `test_no_provider_api` (`provider-api-missing`) |
| Platform unsupported (the Windows statement) | `test_not_implemented_error_is_the_windows_statement` |
| Empty table | `test_empty_sensor_table` |
| Malformed / sentinel values | `test_malformed_and_sentinel_values_are_skipped` + the r656 sentinel trio (re-pinned to the adapter's shape) |
| Multiple sensors (CPU + GPU + zone) | `test_gpu_and_cpu_both_present_picks_the_cpu`, `test_motherboard_zone_serves_only_as_the_labelled_fallback` |
| GPU-only sensors | `test_gpu_only_sensors_answer_honest_unavailable` (the reason names the families) |
| Provider crash | `test_provider_crash_is_typed_never_fatal` (`provider-crash`) |
| Bounded polling | `test_bounded_polling_probes_once_per_interval` |
| Stale value | `test_failure_after_valid_serves_last_valid_labelled_stale` |
| Timeout | the in-process psutil probe cannot hang; the Windows WMI query runs on a daemon worker with a bounded join and answers `provider-timeout` when the configured time limit is exceeded (covered by `tests/api/test_cpu_temperature_wmi.py`) |
| Permission denied | the psutil lane surfaces it as `provider-crash` (typed, never fatal to the route); the Windows elevation lane is the outstanding acceptance below |
| The wire contract | `test_the_route_serves_the_full_adapter_fields` (9-field set at `/api/v1/system/resources`) |

## 6. The Windows acceptance — packaging verified; physical sensor acceptance outstanding

The Windows installer dependency set pins `WMI==1.5.1` and `pywin32==311`;
`pharmaml_backend.spec` declares the `wmi`, `pythoncom` and `win32com`
hidden imports. The feature matrix contains the required Windows-only
`cpu-temperature-wmi-bridge` row, whose probe imports both bridges and invokes
the thermal-zone adapter inside the frozen executable. The Windows Studio CI
job freezes the real FastAPI sidecar, runs the feature probe on the built and
Tauri-staged sidecars, and performs runtime checks. This verifies that the
bridge is packaged and the probe reaches a typed outcome in the frozen process.

It does NOT prove that a particular laptop's firmware exposes a usable ACPI
thermal-zone reading, nor that the zone is the CPU package sensor. That final
acceptance remains `Not Verifiable in Current Environment` until the installed
Studio is exercised on the owner's physical Windows machine. A missing zone,
firmware sentinel, timeout or provider failure must remain an honest unavailable
state; no value is estimated. LibreHardwareMonitor remains excluded pending
explicit approval because it introduces an external service and kernel-driver
risk.

## 7. What the GUI shows (this round's frontend delta)

`frontend/src/components/system/ResourceMonitor.tsx` + `src/services/system/types.ts`
+ both dictionaries: the sensor-identity line under the temperature row, the
localized stale line, the tolerant parser (older backend → old shape parses fine),
and the new vitest case `labels a stale last-valid reading and names the sensor
family` (the panel suite 26/26 green).


## Verification addendum — 2026-12-27 (PR #89)

The active improvement branch supersedes the original audit-freeze statement
that WMI was absent from the installer. The Windows package carries the pinned
bridge and its frozen feature probe; the physical-hardware caveat above remains.
The dedicated API suite covers WMI probe behavior. The Windows Tauri CI lane
has completed the real sidecar freeze, frozen feature probe, staged-sidecar
probe and Tauri compile successfully. Physical sensor readings on the owner's
laptop remain unverified.

## Verification addendum — 2027-01-01: installed Windows handle-stage evidence

The installed MSI run
[53176284015](https://github.com/MrMMA2004/pharma-ml-toolkit/actions/runs/53176284015)
captured 122 successful `GET /api/v1/system/resources` responses. Per-stage
`GetProcessHandleCount` deltas were zero around JobManager and the remaining
system response, while the CPU-temperature probe path had a +9 median and
+9.62 mean handle delta per request (121 of 122 requests positive). This
matches the Windows fallback path: psutil's CPU sensor API is unsupported
and the adapter attempts the WMI thermal-zone probe.

The installed-Windows branch now defaults that Windows CPU-temperature probe
to a 60-second cadence instead of matching the Resource Monitor's 2-second
poll interval. Linux/macOS retains the 2-second default; explicit intervals
remain configurable. This reduces repeated WMI activation but is only a
mitigation. The COM/WMI handle lifetime has not been proven fixed, and the
owner's physical Windows sensor availability remains unverified. Re-run the
full installed MSI soak and compare per-stage deltas before changing the
hardware-telemetry status to resolved.
