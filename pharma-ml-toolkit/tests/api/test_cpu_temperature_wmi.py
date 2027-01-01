"""part30 Phase 6 + part33 Phase 1.3 — the Windows WMI thermal-zone
probe's own contract.

The reported defect: "CPU temperature not available from this
provider — no value is estimated" — on the frozen Windows installer
the reading can never appear because the ``wmi``/``pythoncom`` bridge
is not in the installer dependency set (the ``import wmi`` inside the
fallback probe dies with ImportError, answered as the honest-but-empty
unavailable shape).

The master prompt's item-4 contract this file pins red-first:

* **COM init per worker thread** — the probe initializes COM on the
  thread it queries from (the recording seam asserts the init
  precedes the query);
* **strict timeout** — a hung WMI query answers the honest
  unavailable after the bounded wait, never a hung system route;
* **tenths Kelvin → Celsius** conversion verified;
* **sentinel rejection** — the documented ACPI "no reading" sentinel
  (2732 tenths-K ≈ 0.05 °C) is refused, never served as a reading;
* **the missing-class / crash lanes stay typed honest shapes**;
* **the installer dependency set carries the bridge** (the frozen
  sidecar can actually import it — the packaging pins).

part33 Phase 1.3 (the differentiated failure classes): the probe's
outcome object names the exact failure class —
``provider-import-failed`` / ``sensor-table-empty`` /
``no-usable-reading`` / ``provider-timeout`` / ``provider-crash`` —
so the UI and Support diagnostics can tell a missing bridge from an
empty ACPI table from a hung query (never one kitchen-sink code).
"""

from __future__ import annotations

import time

import pytest

from pharmaml.runtime import cpu_temperature as ct


class _Zone:
    def __init__(self, kelvin_tenths):
        self.CurrentTemperature = kelvin_tenths


class _Bridge:
    def __init__(self, zones, delay: float = 0.0):
        self._zones = zones
        self._delay = delay

    def MSAcpi_ThermalZoneTemperature(self):
        if self._delay:
            time.sleep(self._delay)
        return self._zones


class _RecordingCom:
    """The fake pythoncom seam: records the per-thread init calls."""

    def __init__(self):
        self.events: list[str] = []

    def CoInitialize(self):
        self.events.append("init")

    def CoUninitialize(self):
        self.events.append("uninit")


def _factory(zones, delay=0.0):
    def make(namespace=None):
        assert namespace == "root\\WMI"
        return _Bridge(zones, delay)
    return make


class TestTheWmiThermalZoneProbe:

    def test_tenths_kelvin_convert_to_celsius(self):
        com = _RecordingCom()
        outcome = ct._wmi_thermal_zone_probe(
            bridge_factory=_factory([_Zone(3145)]),
            com_module=com,
        )
        assert outcome.reading is not None
        celsius, zone_name = outcome.reading
        assert celsius == pytest.approx(41.35)
        assert zone_name == "MSAcpi_ThermalZoneTemperature"
        assert outcome.failure_code is None

    def test_com_is_initialized_on_the_query_thread(self):
        com = _RecordingCom()
        ct._wmi_thermal_zone_probe(
            bridge_factory=_factory([_Zone(3100)]),
            com_module=com,
        )
        assert com.events[0] == "init", "CoInitialize must precede the query"
        assert com.events[-1] == "uninit"


    def test_com_wrappers_are_released_before_apartment_uninitialization(self):
        events = []

        class _TrackedZone:
            CurrentTemperature = 3100

            def __del__(self):
                events.append("zone-released")

        class _TrackedBridge:
            def MSAcpi_ThermalZoneTemperature(self):
                return [_TrackedZone()]

            def __del__(self):
                events.append("bridge-released")

        class _TrackedCom:
            def CoInitialize(self):
                events.append("init")

            def CoUninitialize(self):
                assert "zone-released" in events
                assert "bridge-released" in events
                events.append("uninit")

        outcome = ct._wmi_thermal_zone_probe(
            bridge_factory=lambda namespace=None: _TrackedBridge(),
            com_module=_TrackedCom(),
        )

        assert outcome.reading is not None
        assert events[0] == "init"
        assert events.index("zone-released") < events.index("uninit")
        assert events.index("bridge-released") < events.index("uninit")
        assert events[-1] == "uninit"

    def test_the_acpi_sentinel_is_rejected(self):
        # 2732 tenths-K = 0.05 °C — the documented firmware "no reading"
        outcome = ct._wmi_thermal_zone_probe(
            bridge_factory=_factory([_Zone(2732)]),
            com_module=_RecordingCom(),
        )
        assert outcome.reading is None
        assert outcome.failure_code == "no-usable-reading"

    def test_implausible_values_are_rejected(self):
        # 100 tenths-K = 10 K = -263.15 °C — far below the plausible band
        outcome = ct._wmi_thermal_zone_probe(
            bridge_factory=_factory([_Zone(100)]),
            com_module=_RecordingCom(),
        )
        assert outcome.reading is None
        assert outcome.failure_code == "no-usable-reading"

    def test_a_hung_query_answers_after_the_strict_timeout(self):
        # the bridge sleeps far past the timeout: the probe returns
        # within the bound (the system route never hangs)
        started = time.monotonic()
        outcome = ct._wmi_thermal_zone_probe(
            bridge_factory=_factory([_Zone(3100)], delay=5.0),
            com_module=_RecordingCom(),
            timeout=0.2,
        )
        elapsed = time.monotonic() - started
        assert outcome.reading is None
        assert outcome.failure_code == "provider-timeout"
        assert elapsed < 2.0, f"the probe overran its bound: {elapsed:.2f}s"

    def test_an_empty_zone_table_is_unavailable(self):
        outcome = ct._wmi_thermal_zone_probe(
            bridge_factory=_factory([]),
            com_module=_RecordingCom(),
        )
        assert outcome.reading is None
        assert outcome.failure_code == "sensor-table-empty"

    def test_a_missing_wmi_class_is_typed_never_fatal(self):
        def broken(namespace=None):
            raise RuntimeError("no such class on this firmware")

        outcome = ct._wmi_thermal_zone_probe(
            bridge_factory=broken,
            com_module=_RecordingCom(),
        )
        assert outcome.reading is None
        assert outcome.failure_code == "provider-crash"

    def test_a_crashing_zone_attribute_is_never_fatal(self):
        class _BadZone:
            @property
            def CurrentTemperature(self):
                raise OSError("malformed firmware row")

        outcome = ct._wmi_thermal_zone_probe(
            bridge_factory=_factory([_BadZone()]),
            com_module=_RecordingCom(),
        )
        assert outcome.reading is None
        assert outcome.failure_code == "provider-crash"


class TestWindowsWmiProbeCadence:

    def test_windows_default_cadence_avoids_reprobing_wmi_every_ui_poll(
        self, monkeypatch
    ):
        monkeypatch.setattr("sys.platform", "win32")
        monkeypatch.setattr(
            ct,
            "probe_psutil",
            lambda _psutil: ct._unavailable(
                "psutil",
                "CPU sensor API is unsupported on this Windows host",
                error_code="platform-unsupported",
            ),
        )
        wmi_calls = []
        unavailable = ct._unavailable(
            "wmi-thermal-zone",
            "the ACPI thermal-zone table exposed no usable sensor",
            error_code="sensor-table-empty",
        )

        def probe_wmi(_psutil):
            wmi_calls.append(1)
            return unavailable

        monkeypatch.setattr(ct, "_probe_wmi_thermal_zone", probe_wmi)
        monitor = ct.CpuTemperatureMonitor(object())

        first = monitor.probe()
        second = monitor.probe()

        assert first.error_code == "sensor-table-empty"
        assert second.error_code == "sensor-table-empty"
        assert monitor._min_interval == 60.0
        assert len(wmi_calls) == 1

    def test_non_windows_default_cadence_remains_two_seconds(self, monkeypatch):
        monkeypatch.setattr("sys.platform", "linux")
        monitor = ct.CpuTemperatureMonitor(object())
        assert monitor._min_interval == 2.0


class TestTheUnavailableReason:

    def test_the_windows_unavailable_reason_carries_the_next_action(
        self, monkeypatch
    ):
        # drive the Windows lane regardless of this host's platform
        monkeypatch.setattr("sys.platform", "win32")
        reading = ct._probe_wmi_thermal_zone(
            None,
            bridge_factory=_factory([]),
        )
        assert reading.available is False
        # part33 Phase 1.3 — the typed class (an empty ACPI table, not
        # the old kitchen-sink code)
        assert reading.error_code == "sensor-table-empty"
        # the diagnostic reason names the lane AND the next action
        # (what the user can check: the bridge, the firmware zone)
        assert "wmi" in reading.reason.lower()
        assert "check" in reading.reason.lower()
        assert "firmware" in reading.reason.lower()


class TestTheDifferentiatedWmiFailureClasses:
    """part33 Phase 1.3 — every WMI-lane failure class answers its own
    typed error_code (the UI/Support lane must be able to tell a
    missing bridge from an empty table from a hung query apart)."""

    def _no_bridge_import(self, monkeypatch):
        import builtins

        real_import = builtins.__import__

        def no_bridge(name, *args, **kwargs):
            if name in ("wmi", "pythoncom"):
                raise ImportError(f"No module named {name!r}")
            return real_import(name, *args, **kwargs)

        monkeypatch.setattr(builtins, "__import__", no_bridge)

    def test_the_missing_bridge_is_provider_import_failed(
        self, monkeypatch
    ):
        self._no_bridge_import(monkeypatch)
        outcome = ct._wmi_thermal_zone_probe()
        assert outcome.reading is None
        assert outcome.failure_code == "provider-import-failed"

    def test_the_route_level_unavailable_carries_the_typed_code(
        self, monkeypatch
    ):
        # the route-level reading (the wire shape) carries the typed
        # error_code the frontend/Support lane consumes
        monkeypatch.setattr("sys.platform", "win32")
        self._no_bridge_import(monkeypatch)
        reading = ct._probe_wmi_thermal_zone(None)
        assert reading.available is False
        assert reading.error_code == "provider-import-failed"
        assert "bridge" in reading.reason.lower()

    def test_the_timeout_class_reaches_the_route_reading(
        self, monkeypatch
    ):
        monkeypatch.setattr("sys.platform", "win32")
        reading = ct._probe_wmi_thermal_zone(
            None,
            bridge_factory=_factory([_Zone(3100)], delay=5.0),
            timeout=0.2,
        )
        assert reading.available is False
        assert reading.error_code == "provider-timeout"

    def test_the_crash_class_reaches_the_route_reading(
        self, monkeypatch
    ):
        def broken(namespace=None):
            raise RuntimeError("COM failure")

        monkeypatch.setattr("sys.platform", "win32")
        reading = ct._probe_wmi_thermal_zone(
            None,
            bridge_factory=broken,
        )
        assert reading.available is False
        assert reading.error_code == "provider-crash"

    def test_the_sentinel_class_reaches_the_route_reading(
        self, monkeypatch
    ):
        monkeypatch.setattr("sys.platform", "win32")
        reading = ct._probe_wmi_thermal_zone(
            None,
            bridge_factory=_factory([_Zone(2732)]),
        )
        assert reading.available is False
        assert reading.error_code == "no-usable-reading"


    def test_monitor_reports_the_wmi_failure_not_the_psutil_api_gap(
        self, monkeypatch
    ):
        """The Windows monitor must preserve the fallback's typed failure."""
        monkeypatch.setattr("sys.platform", "win32")
        expected = ct._unavailable(
            "wmi-thermal-zone",
            "the wmi/pythoncom bridge is not importable; check the frozen Windows sidecar",
            error_code="provider-import-failed",
        )
        monkeypatch.setattr(
            ct, "_probe_wmi_thermal_zone", lambda _psutil: expected
        )
        monitor = ct.CpuTemperatureMonitor(object(), min_interval=0.0)
        reading = monitor.probe(force=True)
        assert reading.available is False
        assert reading.provider == "wmi-thermal-zone"
        assert reading.error_code == "provider-import-failed"
        assert "wmi/pythoncom" in reading.reason.lower()


class TestTheInstallerDependencySet:

    def test_the_installer_requirements_carry_the_wmi_bridge(self):
        """The frozen sidecar must actually carry the wmi/pythoncom
        bridge — the reported 'never produces a reading' root cause."""
        text = (
            __import__("pathlib")
            .Path("packaging/windows/installer-requirements.txt")
            .read_text(encoding="utf-8")
            .lower()
        )
        assert "wmi==" in text, "the wmi bridge pin is absent"
        assert "pywin32" in text, "the pythoncom (pywin32) pin is absent"

    def test_the_freeze_spec_collects_the_wmi_hiddenimports(self):
        text = (
            __import__("pathlib")
            .Path("packaging/windows/pharmaml_backend.spec")
            .read_text(encoding="utf-8")
        )
        assert '"wmi"' in text or "'wmi'" in text
        assert "pythoncom" in text or "win32com" in text

    def test_the_toolkit_requirements_pin_wmi_windows_only(self):
        text = (
            __import__("pathlib")
            .Path("requirements.txt")
            .read_text(encoding="utf-8")
            .lower()
        )
        # the marker-gated pin (the Linux QA chain never installs it)
        assert "wmi" in text
        assert "win32" in text

    def test_the_frozen_feature_matrix_requires_the_wmi_bridge_on_windows(self):
        matrix = __import__("json").loads(
            __import__("pathlib")
            .Path("packaging/windows/frozen_backend_feature_matrix.json")
            .read_text(encoding="utf-8")
        )
        rows = [
            row for row in matrix["features"]
            if row.get("feature") == "cpu-temperature-wmi-bridge"
        ]
        assert len(rows) == 1
        row = rows[0]
        assert row["status"] == "required"
        assert row["platforms"] == ["win32"]
        assert row["sourceModule"] == "pharmaml.runtime.cpu_temperature"
        assert {"wmi==1.5.1", "pywin32==311"} <= set(row["pinnedPackages"])
        probe = row["importProbe"]
        assert "import wmi" in probe
        assert "import pythoncom" in probe
        assert "_wmi_thermal_zone_probe" in probe
        assert "provider-import-failed" in probe
