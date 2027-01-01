"""part29 Phase E — the CPU temperature provider adapter.

The honest CPU-temperature engine: one probe, several providers, one
contract. The part29 §6 rules this module implements:

* **never a fabricated number** — the reading is a real sensor value or
  an explicit unavailable shape with the provider's own reason and a
  typed ``error_code``;
* **the provider adapter contract** — ``available``, ``celsius``,
  ``sensor_label``, ``provider``, ``reason``, ``last_updated``,
  ``stale``, ``error_code``;
* **CPU is not GPU** — sensor families are classified before a pick:
  CPU-package/core families are preferred, GPU families are NEVER served
  as the CPU temperature, and motherboard/other families only serve as
  the labelled fallback;
* **bounded probing** — the monitor probes at most once per
  ``min_interval`` seconds and never re-enters the provider while a
  probe is in flight (a lock, not a promise);
* **stale labelling** — a probe that fails after a valid reading serves
  the LAST valid value with ``stale=True`` (never silently dropped,
  never silently fresh).

Providers, honestly ranked:

* ``psutil`` — the in-process provider (Linux/macOS hwmon). Free,
  offline, already a packaged dependency. On Windows psutil raises
  ``NotImplementedError`` for CPU sensors (its own documented statement)
  and this module surfaces that verbatim as the reason.
* ``wmi-thermal-zone`` — the Windows fallback probe over the
  ``MSAcpi_ThermalZoneTemperature`` WMI class (zero install footprint,
  no driver, no elevation). It is only attempted on Windows and is
  structurally optional: when the ``wmi``/``pythoncom`` bridge is
  absent or the zone table is empty, the shape answers honest
  unavailable with the typed reason. The thermal-zone ACPI table is
  firmware-dependent (laptop boards expose it more often than desktops)
  and is NOT the CPU-package number a LibreHardwareMonitor run would
  give — the ``sensor_label`` always names the zone so the GUI can say
  what the number actually is.
* LibreHardwareMonitor / OpenHardwareMonitor — evaluated and EXCLUDED
  from this product: they require a kernel driver (WinRing0-class, the
  unsigned/blocked-by-core-isolation class) and a third-party .NET host
  process — exactly the "unsigned drivers or requiring another app"
  lane part29 §6 forbids without explicit product approval. The
  evaluation, with sources, lives in ``docs/audits/HARDWARE_TELEMETRY.md``.
"""

from __future__ import annotations

import math
import sys
import threading
import time
from dataclasses import dataclass, replace

PROVIDER_PSUTIL = "psutil"
PROVIDER_WMI_THERMAL_ZONE = "wmi-thermal-zone"

#: sensor families that are CPU-package/core temperature sources.
_CPU_FAMILIES = (
    "coretemp",
    "k10temp",
    "k8temp",
    "zenpower",
    "cpu_thermal",
    "cpu-thermal",
    "cpu-thermal-zone",
    "x86_pkg_temp",
    "x86-package",
    "package",
    "soc-thermal",
    "cpu",
)

#: sensor families that belong to the GPU (or another device that is
#: never the CPU) — they are NEVER served as the CPU temperature.
_GPU_FAMILIES = (
    "amdgpu",
    "radeon",
    "nouveau",
    "nvidia",
    "i915",
    "iwlwifi",
    "nvme",
    "gpu",
)

#: a reading below this is physically implausible for a die (the
#: kernel's unreadable-zone sentinel -273.15 °C included).
_MIN_PLAUSIBLE_CELSIUS = -30.0

#: the strict WMI-query bound — a hung WMI call answers after the
#: bounded wait, never a hung system route (part30 Phase 6 item 4).
_WMI_QUERY_TIMEOUT_SECONDS = 2.0

#: the documented ACPI "no reading" sentinel (2732 tenths-K ≈ 0.05 °C
#: — served by firmware that has no reading to give; refused, never
#: reported as a temperature).
_WMI_SENTINEL_TENTHS_KELVIN = 2732


@dataclass(frozen=True)
class CpuTemperatureReading:
    """The provider-adapter answer (the part29 §6 contract)."""

    provider: str
    available: bool
    celsius: float | None
    sensor_label: str | None
    reason: str | None
    error_code: str | None
    last_updated: float | None
    stale: bool

    def as_block(self) -> dict:
        """The wire shape the system route serves (additive: the r656
        fields keep their names for the frontend contract)."""
        return {
            "available": self.available,
            "celsius": self.celsius,
            "label": self.sensor_label.split(" ")[0] if self.sensor_label else None,
            "sensor_label": self.sensor_label,
            "provider": self.provider,
            "reason": self.reason,
            "error_code": self.error_code,
            "last_updated": self.last_updated,
            "stale": self.stale,
        }


def _unavailable(
    provider: str,
    reason: str,
    error_code: str | None = None,
    last_updated: float | None = None,
    stale: bool = False,
) -> CpuTemperatureReading:
    return CpuTemperatureReading(
        provider=provider,
        available=False,
        celsius=None,
        sensor_label=None,
        reason=reason,
        error_code=error_code,
        last_updated=last_updated,
        stale=stale,
    )


def _classify(family: str) -> str:
    """cpu | gpu | other — the family-name classification."""
    lowered = family.lower()
    if any(token in lowered for token in _GPU_FAMILIES):
        return "gpu"
    if any(token in lowered for token in _CPU_FAMILIES):
        return "cpu"
    return "other"


def _plausible(celsius: float) -> bool:
    return math.isfinite(celsius) and celsius > _MIN_PLAUSIBLE_CELSIUS


def _pick_from_families(readings: dict) -> tuple[str, str | None, float] | None:
    """Pick the best CPU reading from a psutil-shaped table.

    Order: CPU-classified families first (each entry's own label kept
    for the sensor_label), then other-classified families (motherboard
    zones — served only as the labelled fallback). GPU-classified
    families never yield a pick; sentinel/malformed entries never yield
    a pick. ``None`` when the table carries no plausible non-GPU
    reading.
    """
    cpu_candidates: list[tuple[str, str | None, float]] = []
    other_candidates: list[tuple[str, str | None, float]] = []
    saw_gpu_plausible = False
    for family, entries in readings.items():
        kind = _classify(family)
        for entry in entries or ():
            current = getattr(entry, "current", None)
            if current is None:
                continue
            try:
                celsius = float(current)
            except (TypeError, ValueError):
                continue
            if not _plausible(celsius):
                continue
            if kind == "gpu":
                saw_gpu_plausible = True
                continue
            entry_label = getattr(entry, "label", None)
            sensor_label = (
                f"{family} {entry_label}".strip() if entry_label else family
            )
            (cpu_candidates if kind == "cpu" else other_candidates).append(
                (family, sensor_label, celsius)
            )
    chosen = cpu_candidates or other_candidates
    if chosen:
        family, sensor_label, celsius = chosen[0]
        return family, sensor_label, celsius
    if saw_gpu_plausible:
        # every plausible reading belonged to the GPU — the CPU block
        # must answer honest unavailable, never the GPU's number
        return None
    return None


def probe_psutil(psutil_module) -> CpuTemperatureReading:
    """The in-process psutil probe (the r656 lane, upgraded to the
    adapter contract: family classification, GPU exclusion, provider
    name, error codes, crash capture)."""
    getter = getattr(psutil_module, "sensors_temperatures", None)
    if getter is None:
        return _unavailable(
            PROVIDER_PSUTIL,
            "this psutil build does not expose sensors_temperatures",
            error_code="provider-api-missing",
        )
    try:
        readings = getter()
    except NotImplementedError:
        return _unavailable(
            PROVIDER_PSUTIL,
            "the platform does not expose CPU sensors through this "
            "provider (psutil's own NotImplementedError on Windows)",
            error_code="platform-unsupported",
        )
    except Exception as exc:  # noqa: BLE001 — a provider crash must
        # surface as the typed honest shape, never take the route down
        return _unavailable(
            PROVIDER_PSUTIL,
            f"the temperature provider crashed while probing: {type(exc).__name__}",
            error_code="provider-crash",
        )
    if not readings:
        return _unavailable(
            PROVIDER_PSUTIL,
            "no CPU sensor exposed by this provider",
            error_code="sensor-table-empty",
        )
    pick = _pick_from_families(readings)
    if pick is None:
        families = sorted(readings.keys())
        return _unavailable(
            PROVIDER_PSUTIL,
            "the provider's sensors reported no usable CPU reading "
            f"(families seen: {', '.join(families)}; GPU families are "
            "never served as CPU, kernel sentinels are skipped)",
            error_code="no-usable-reading",
        )
    _, sensor_label, celsius = pick
    return CpuTemperatureReading(
        provider=PROVIDER_PSUTIL,
        available=True,
        celsius=celsius,
        sensor_label=sensor_label,
        reason=None,
        error_code=None,
        last_updated=time.time(),
        stale=False,
    )


@dataclass(frozen=True)
class _WmiProbeResult:
    """part33 Phase 1.3 — the probe's typed outcome.

    ``reading`` is the ``(celsius, zone_label)`` pair when the probe
    succeeded; ``failure_code``/``failure_reason`` carry the exact
    failure class otherwise — ``provider-import-failed`` (the
    wmi/pythoncom bridge absent), ``sensor-table-empty`` (the ACPI
    table exposed no zone), ``no-usable-reading`` (zones present but
    every reading a sentinel/implausible), ``provider-timeout`` (the
    bounded wait expired), ``provider-crash`` (COM/bridge/query
    failure). The class separation exists so the UI and Support
    diagnostics can tell a missing bridge from an empty ACPI table
    from a hung query apart — never one kitchen-sink code."""

    reading: tuple[float, str] | None = None
    failure_code: str | None = None
    failure_reason: str | None = None


class _NoopCom:
    """The no-op COM seam for the injected-factory test lane (a real
    ``CoInitialize`` is only meaningful on the querying thread against
    the real COM apartment — the seam exists so an injected bridge
    factory can drive its own query off-platform)."""

    def CoInitialize(self) -> None:
        return None

    def CoUninitialize(self) -> None:
        return None


def _wmi_thermal_zone_probe(
    bridge_factory=None,
    com_module=None,
    timeout: float = _WMI_QUERY_TIMEOUT_SECONDS,
) -> _WmiProbeResult:
    """The Windows WMI thermal-zone probe (part30 Phase 6-trued; the
    part33 Phase 1.3 typed-outcome upgrade).

    The seams are injectable so the contract tests drive the whole
    lane off-platform: ``bridge_factory(namespace=...)`` builds the WMI
    bridge (the real one is ``wmi.WMI``); ``com_module`` is the
    ``pythoncom`` seam. COM is initialized ON THE QUERYING THREAD
    (``CoInitialize``/``CoUninitialize`` bracket the query — COM's
    apartment rule: a worker thread's WMI call needs the init on THAT
    thread); the query itself is bounded by ``timeout`` — a hung WMI
    call answers the typed ``provider-timeout`` after the bounded
    wait, never a hung system route (the worker is a daemon, so an
    unkillable COM call can never block shutdown either).

    ``MSAcpi_ThermalZoneTemperature`` answers in tenths of Kelvin;
    the documented ACPI "no reading" sentinel (2732 tenths-K ≈
    0.05 °C) is refused explicitly, never served as a reading. The
    bridge is an optional dependency: when absent the outcome answers
    ``provider-import-failed`` (the frozen-sidecar packaging defect's
    own class — the sidecar's dependency set is exactly what the user
    checks first).
    """
    if bridge_factory is None or com_module is None:
        # the default lane: import the optional bridge + the COM seam
        try:
            import pythoncom  # type: ignore[import-not-found]
            import wmi  # type: ignore[import-not-found]
        except ImportError:
            if bridge_factory is not None:
                # the caller injected a bridge factory (the test
                # seam) but no COM seam: a no-op COM module keeps the
                # lane drivable off-platform — a missing REAL bridge
                # stays provider-import-failed, but an injected
                # factory must reach its own query (the timeout /
                # crash / table classes need to be exercisable)
                com_module = _NoopCom()
            else:
                return _WmiProbeResult(
                    failure_code="provider-import-failed",
                    failure_reason=(
                        "the wmi/pythoncom bridge is not importable in "
                        "this runtime (the frozen sidecar's dependency "
                        "set must carry wmi + pywin32)"
                    ),
                )
        else:
            com_module = com_module or pythoncom
            if bridge_factory is None:
                bridge_factory = wmi.WMI

    def _query() -> _WmiProbeResult:
        # Release every pywin32 COM proxy while the querying thread's
        # apartment is still initialized. Calling CoUninitialize while
        # bridge/zone wrappers remain referenced can defer IUnknown
        # Release until after apartment teardown and retain process
        # handles across repeated Resource Monitor probes.
        bridge = None
        zones = None
        zone = None
        try:
            com_module.CoInitialize()
            try:
                bridge = bridge_factory(namespace="root\\WMI")
                zones = bridge.MSAcpi_ThermalZoneTemperature()
                if not zones:
                    return _WmiProbeResult(
                        failure_code="sensor-table-empty",
                        failure_reason=(
                            "the firmware's ACPI thermal-zone table "
                            "exposed no zone (MSAcpi_ThermalZone"
                            "Temperature; laptop boards expose the "
                            "zone more often than desktops)"
                        ),
                    )
                zone = zones[0]
                kelvin_tenths = float(zone.CurrentTemperature)
                if kelvin_tenths == _WMI_SENTINEL_TENTHS_KELVIN:
                    return _WmiProbeResult(
                        failure_code="no-usable-reading",
                        failure_reason=(
                            "the zone answered the documented ACPI "
                            "'no reading' sentinel (2732 tenths-K), "
                            "not a real temperature"
                        ),
                    )
                celsius = kelvin_tenths / 10.0 - 273.15
                if not _plausible(celsius):
                    return _WmiProbeResult(
                        failure_code="no-usable-reading",
                        failure_reason=(
                            "the zone's reading is physically "
                            "implausible and was refused"
                        ),
                    )
                return _WmiProbeResult(reading=(celsius, "MSAcpi_ThermalZoneTemperature"))
            finally:
                zone = None
                zones = None
                bridge = None
                com_module.CoUninitialize()
        except Exception:  # noqa: BLE001 — optional lane, never fatal:
            return _WmiProbeResult(
                failure_code="provider-crash",
                failure_reason=(
                    "the WMI query itself failed (a missing WMI "
                    "class, a permissions refusal, or a malformed "
                    "firmware row)"
                ),
            )

    holder: list[_WmiProbeResult | None] = [None]

    def _worker() -> None:
        holder[0] = _query()

    thread = threading.Thread(
        target=_worker, daemon=True, name="pharmaml-wmi-thermal-zone"
    )
    thread.start()
    thread.join(timeout)
    if thread.is_alive():
        # the strict timeout: the bounded wait is over — the hung WMI
        # call never hangs the route (the daemon finishes or dies with
        # the process, never blocking shutdown)
        return _WmiProbeResult(
            failure_code="provider-timeout",
            failure_reason=(
                f"the WMI query did not answer within the "
                f"{timeout:.1f}s bound"
            ),
        )
    if holder[0] is None:
        # unreachable defensively (the worker always writes the
        # holder) — but a None must never masquerade as a success
        return _WmiProbeResult(
            failure_code="provider-crash",
            failure_reason="the worker produced no outcome",
        )
    return holder[0]


def _probe_wmi_thermal_zone(
    psutil_module=None,
    bridge_factory=None,
    timeout: float = _WMI_QUERY_TIMEOUT_SECONDS,
) -> CpuTemperatureReading:
    if sys.platform != "win32":
        return _unavailable(
            PROVIDER_WMI_THERMAL_ZONE,
            "the WMI thermal-zone lane only applies to Windows hosts",
            error_code="lane-not-applicable",
        )
    outcome = _wmi_thermal_zone_probe(
        bridge_factory=bridge_factory,
        timeout=timeout,
    )
    if outcome.reading is None:
        code = outcome.failure_code or "provider-crash"
        # the per-class reason, each naming the lane AND the next
        # action the user can take (Support diagnostics keep the typed
        # error_code alongside)
        next_action = {
            "provider-import-failed": (
                "check the wmi/pythoncom bridge in the frozen "
                "sidecar's dependency set"
            ),
            "sensor-table-empty": (
                "check the firmware's ACPI thermal-zone table "
                "(MSAcpi_ThermalZoneTemperature — laptop boards "
                "expose the zone more often than desktops)"
            ),
            "no-usable-reading": (
                "the firmware has no real reading to give on this "
                "device — a neutral capability state, not a fault"
            ),
            "provider-timeout": (
                "the bounded WMI wait expired — check WMI service "
                "health"
            ),
            "provider-crash": (
                "check the WMI service health and the firmware's "
                "zone row"
            ),
        }.get(code, "check the WMI thermal-zone lane")
        detail = outcome.failure_reason or "the WMI thermal-zone lane failed"
        return _unavailable(
            PROVIDER_WMI_THERMAL_ZONE,
            f"the Windows WMI thermal-zone lane: {detail} — {next_action}",
            error_code=code,
        )
    celsius, zone_name = outcome.reading
    return CpuTemperatureReading(
        provider=PROVIDER_WMI_THERMAL_ZONE,
        available=True,
        celsius=celsius,
        sensor_label=zone_name,
        reason=None,
        error_code=None,
        last_updated=time.time(),
        stale=False,
    )


class CpuTemperatureMonitor:
    """The bounded-probe caching layer one system route call goes
    through (part29 §6: strict timeout discipline, bounded polling,
    last-valid caching, stale labelling).

    ``probe()`` re-probes the providers at most once per
    ``min_interval`` seconds and at most one caller at a time (the
    lock); within the interval it serves the cached reading verbatim.
    A probe that fails AFTER a valid reading serves the last valid
    value with ``stale=True`` and the failure's own reason/error_code.
    """

    def __init__(self, psutil_module, min_interval: float | None = None) -> None:
        self._psutil = psutil_module
        if min_interval is None:
            # The installed Windows Resource Monitor polls every 2 seconds.
            # Stage-level GetProcessHandleCount profiling on the real MSI
            # showed the WMI CPU-temperature stage retaining a median of
            # nine handles per probe. A 60-second Windows default keeps
            # hardware temperature telemetry useful without activating
            # the COM/WMI fallback at the UI's full polling cadence.
            min_interval = 60.0 if sys.platform == "win32" else 2.0
        self._min_interval = max(0.0, float(min_interval))
        self._lock = threading.Lock()
        self._cached: CpuTemperatureReading | None = None
        self._last_probe_at: float = 0.0

    def probe(self, *, force: bool = False) -> CpuTemperatureReading:
        with self._lock:
            now = time.monotonic()
            if (
                not force
                and self._cached is not None
                and now - self._last_probe_at < self._min_interval
            ):
                return self._cached
            self._last_probe_at = now
            last_valid = (
                self._cached if self._cached is not None and self._cached.available
                else None
            )
            reading = probe_psutil(self._psutil)
            # The WMI fallback fires only on the psutil lane's STRUCTURAL
            # absence (the Windows class: the API missing from the build,
            # or the platform's own NotImplementedError). A provider that
            # RAN and answered an honest runtime state (an empty sensor
            # table, a crash, no usable reading) is answered as-is: the
            # injected provider's own typed reason is the actionable
            # truth, never the WMI lane's failure to re-probe it (the
            # r772 Windows catch: the sandbox-shaped tests drive fake
            # providers whose honest states must survive on win32 too).
            if (
                not reading.available
                and reading.error_code in {
                    "provider-api-missing", "platform-unsupported",
                }
                and sys.platform == "win32"
            ):
                # Preserve the WMI result even when it is unavailable:
                # its typed reason (missing bridge, empty firmware table,
                # timeout, etc.) is more actionable than the psutil API
                # absence that triggered this fallback.
                reading = _probe_wmi_thermal_zone(self._psutil)
            if reading.available or last_valid is None:
                self._cached = reading
                return reading
            # the probe failed after a valid reading: serve the last
            # valid value, honestly labelled stale, with the fresh
            # failure's reason recorded
            stale = replace(
                last_valid,
                stale=True,
                reason=reading.reason,
                error_code=reading.error_code,
                provider=last_valid.provider,
            )
            self._cached = stale
            return stale

    def reset_for_tests(self) -> None:
        with self._lock:
            self._cached = None
            self._last_probe_at = 0.0


#: the process-wide monitor (bounded probing for the system route).
_monitor: CpuTemperatureMonitor | None = None
_monitor_lock = threading.Lock()


def cpu_temperature_block(psutil_module, force: bool = False) -> dict:
    """The route-facing entry: the monitor's reading as the wire block.

    ``psutil_module`` is injected (the route passes its own imported
    psutil or ``None``) so the tests can drive fake providers through
    the same path the route rides.
    """
    global _monitor
    with _monitor_lock:
        if _monitor is None or _monitor._psutil is not psutil_module:
            _monitor = CpuTemperatureMonitor(psutil_module)
    return _monitor.probe(force=force).as_block()
