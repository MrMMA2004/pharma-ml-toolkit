"""part30 Phase 6 — the Windows WMI thermal-zone probe's own contract.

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
        reading = ct._wmi_thermal_zone_probe(
            bridge_factory=_factory([_Zone(3145)]),
            com_module=com,
        )
        assert reading is not None
        celsius, zone_name = reading
        assert celsius == pytest.approx(41.35)
        assert zone_name == "MSAcpi_ThermalZoneTemperature"

    def test_com_is_initialized_on_the_query_thread(self):
        com = _RecordingCom()
        ct._wmi_thermal_zone_probe(
            bridge_factory=_factory([_Zone(3100)]),
            com_module=com,
        )
        assert com.events[0] == "init", "CoInitialize must precede the query"
        assert com.events[-1] == "uninit"

    def test_the_acpi_sentinel_is_rejected(self):
        # 2732 tenths-K = 0.05 °C — the documented firmware "no reading"
        reading = ct._wmi_thermal_zone_probe(
            bridge_factory=_factory([_Zone(2732)]),
            com_module=_RecordingCom(),
        )
        assert reading is None

    def test_implausible_values_are_rejected(self):
        # 100 tenths-K = 10 K = -263.15 °C — far below the plausible band
        reading = ct._wmi_thermal_zone_probe(
            bridge_factory=_factory([_Zone(100)]),
            com_module=_RecordingCom(),
        )
        assert reading is None

    def test_a_hung_query_answers_after_the_strict_timeout(self):
        # the bridge sleeps far past the timeout: the probe returns
        # within the bound (the system route never hangs)
        started = time.monotonic()
        reading = ct._wmi_thermal_zone_probe(
            bridge_factory=_factory([_Zone(3100)], delay=5.0),
            com_module=_RecordingCom(),
            timeout=0.2,
        )
        elapsed = time.monotonic() - started
        assert reading is None
        assert elapsed < 2.0, f"the probe overran its bound: {elapsed:.2f}s"

    def test_an_empty_zone_table_is_unavailable(self):
        reading = ct._wmi_thermal_zone_probe(
            bridge_factory=_factory([]),
            com_module=_RecordingCom(),
        )
        assert reading is None

    def test_a_missing_wmi_class_is_typed_never_fatal(self):
        def broken(namespace=None):
            raise RuntimeError("no such class on this firmware")

        reading = ct._wmi_thermal_zone_probe(
            bridge_factory=broken,
            com_module=_RecordingCom(),
        )
        assert reading is None

    def test_a_crashing_zone_attribute_is_never_fatal(self):
        class _BadZone:
            @property
            def CurrentTemperature(self):
                raise OSError("malformed firmware row")

        reading = ct._wmi_thermal_zone_probe(
            bridge_factory=_factory([_BadZone()]),
            com_module=_RecordingCom(),
        )
        assert reading is None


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
        assert reading.error_code == "wmi-zone-unavailable"
        # the diagnostic reason names the lane AND the next action
        # (what the user can check: the bridge, the firmware zone)
        assert "wmi" in reading.reason.lower()
        assert "check" in reading.reason.lower()
        assert "firmware" in reading.reason.lower()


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
