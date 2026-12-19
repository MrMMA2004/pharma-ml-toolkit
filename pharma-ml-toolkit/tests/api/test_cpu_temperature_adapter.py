"""part29 Phase E (r722) — the CPU temperature provider adapter.

The §6 test matrix, driven through the same module the system route
rides (:mod:`pharmaml.runtime.cpu_temperature`):

* valid reading (multiple sensors — the CPU family wins over the
  motherboard zone);
* the GPU-mislabel guard: GPU-only sensors NEVER answer the CPU block;
* no provider API / NotImplementedError (the Windows psutil statement) /
  empty table / malformed values / the kernel sentinel;
* provider crash → the typed honest shape, never a fabricated number;
* the bounded-polling monitor: repeated probes inside the interval hit
  the provider once; the failure-after-valid lane serves the LAST valid
  value honestly labelled ``stale``;
* the wire contract: every answer carries the full adapter field set.
"""

from __future__ import annotations

import time

import pytest

from pharmaml.runtime import cpu_temperature as ct


class _Reading:
    def __init__(self, current, label=None):
        self.current = current
        self.label = label


class _FakePsutil:
    def __init__(self, table=None, *, raise_not_implemented=False, crash=False):
        self.calls = 0
        self._table = table or {}
        self._raise_not_implemented = raise_not_implemented
        self._crash = crash

    def sensors_temperatures(self):
        self.calls += 1
        if self._raise_not_implemented:
            raise NotImplementedError("platform not supported")
        if self._crash:
            raise RuntimeError("the driver disappeared mid-probe")
        return self._table


def _fields(block: dict) -> set:
    return set(block)


FULL_FIELD_SET = {
    "available",
    "celsius",
    "label",
    "sensor_label",
    "provider",
    "reason",
    "error_code",
    "last_updated",
    "stale",
}


class TestThePickOrder:
    def test_cpu_family_wins_over_the_motherboard_zone(self):
        table = {
            "acpitz": [_Reading(41.0)],
            "coretemp": [_Reading(55.5, "Package id 0")],
        }
        pick = ct._pick_from_families(table)
        assert pick is not None
        family, sensor_label, celsius = pick
        assert family == "coretemp"
        assert sensor_label == "coretemp Package id 0"
        assert celsius == 55.5

    def test_gpu_family_is_never_picked(self):
        table = {"amdgpu": [_Reading(66.0, "edge")]}
        assert ct._pick_from_families(table) is None

    def test_gpu_and_cpu_both_present_picks_the_cpu(self):
        table = {
            "amdgpu": [_Reading(66.0)],
            "k10temp": [_Reading(48.0, "Tctl")],
        }
        pick = ct._pick_from_families(table)
        assert pick is not None and pick[0] == "k10temp" and pick[2] == 48.0

    def test_nvme_disk_family_is_not_the_cpu_fallback(self):
        table = {"nvme": [_Reading(40.0, "Composite")]}
        assert ct._pick_from_families(table) is None

    def test_motherboard_zone_serves_only_as_the_labelled_fallback(self):
        table = {"acpitz": [_Reading(41.0)]}
        pick = ct._pick_from_families(table)
        assert pick is not None and pick[0] == "acpitz"
        assert pick[1] == "acpitz"  # the label names the zone honestly


class TestProbePsutilContract:
    def test_valid_reading_carries_the_full_field_set(self):
        block = ct.probe_psutil(
            _FakePsutil({"coretemp": [_Reading(42.5)]})
        ).as_block()
        assert _fields(block) == FULL_FIELD_SET
        assert block["available"] is True
        assert block["celsius"] == 42.5
        assert block["provider"] == "psutil"
        assert block["sensor_label"] == "coretemp"
        assert block["label"] == "coretemp"
        assert block["reason"] is None and block["error_code"] is None
        assert block["stale"] is False
        assert isinstance(block["last_updated"], float)

    def test_no_provider_api(self):
        reading = ct.probe_psutil(object())  # any object without the API
        assert reading.available is False
        assert reading.error_code == "provider-api-missing"
        assert reading.reason

    def test_not_implemented_error_is_the_windows_statement(self):
        block = ct.probe_psutil(
            _FakePsutil(raise_not_implemented=True)
        ).as_block()
        assert block["available"] is False
        assert block["error_code"] == "platform-unsupported"
        assert "NotImplementedError" in block["reason"]

    def test_empty_sensor_table(self):
        block = ct.probe_psutil(_FakePsutil({})).as_block()
        assert block["available"] is False
        assert block["error_code"] == "sensor-table-empty"
        assert block["reason"] == "no CPU sensor exposed by this provider"

    def test_malformed_and_sentinel_values_are_skipped(self):
        table = {
            "coretemp": [
                _Reading(-273.15),  # the kernel sentinel
                _Reading("not-a-number"),  # malformed
                _Reading(None),  # missing
                _Reading(51.0, "Package id 0"),
            ]
        }
        block = ct.probe_psutil(_FakePsutil(table)).as_block()
        assert block["available"] is True
        assert block["celsius"] == 51.0

    def test_gpu_only_sensors_answer_honest_unavailable(self):
        table = {
            "amdgpu": [_Reading(66.0, "edge")],
            "nouveau": [_Reading(62.0)],
        }
        block = ct.probe_psutil(_FakePsutil(table)).as_block()
        assert block["available"] is False
        assert block["celsius"] is None
        assert block["error_code"] == "no-usable-reading"
        # the reason names the families seen — the evidence lane
        assert "amdgpu" in block["reason"] and "nouveau" in block["reason"]
        assert "GPU" in block["reason"]

    def test_provider_crash_is_typed_never_fatal(self):
        block = ct.probe_psutil(_FakePsutil(crash=True)).as_block()
        assert block["available"] is False
        assert block["error_code"] == "provider-crash"
        assert "RuntimeError" in block["reason"]


class TestTheMonitor:
    def test_bounded_polling_probes_once_per_interval(self):
        fake = _FakePsutil({"coretemp": [_Reading(44.0)]})
        monitor = ct.CpuTemperatureMonitor(fake, min_interval=60.0)
        first = monitor.probe()
        second = monitor.probe()
        assert fake.calls == 1, "the interval must bound the polling"
        assert first.celsius == 44.0
        assert second.celsius == 44.0

    def test_failure_after_valid_serves_last_valid_labelled_stale(self):
        fake = _FakePsutil({"coretemp": [_Reading(44.0)]})
        monitor = ct.CpuTemperatureMonitor(fake, min_interval=0.0)
        first = monitor.probe()
        assert first.available and first.celsius == 44.0

        fake._crash = True  # the provider dies
        stale = monitor.probe()
        assert stale.available is True
        assert stale.celsius == 44.0  # the LAST valid value
        assert stale.stale is True
        assert stale.error_code == "provider-crash"
        assert stale.reason and "crashed" in stale.reason
        assert stale.last_updated == first.last_updated

    def test_a_cleared_cache_answers_a_fresh_honest_unavailable(self):
        fake = _FakePsutil({"coretemp": [_Reading(44.0)]})
        monitor = ct.CpuTemperatureMonitor(fake, min_interval=0.0)
        first = monitor.probe()
        assert first.available and first.celsius == 44.0
        # the sensor table empties AND the monitor's cache is cleared
        # (the post-restart shape): the answer is a FRESH honest
        # unavailable — never the resurrected last value
        fake._table = {}
        monitor.reset_for_tests()
        unavailable = monitor.probe()
        assert unavailable.available is False
        assert unavailable.celsius is None
        assert unavailable.stale is False
        assert unavailable.error_code == "sensor-table-empty"

    def test_two_providers_two_answers_the_cache_follows_the_module(self):
        fake_a = _FakePsutil({"coretemp": [_Reading(44.0)]})
        fake_b = _FakePsutil({"k10temp": [_Reading(50.0)]})
        block_a = ct.cpu_temperature_block(fake_a)
        assert block_a["celsius"] == 44.0
        block_b = ct.cpu_temperature_block(fake_b)
        assert block_b["celsius"] == 50.0
        # and back: the monitor rebinds to the module the route passes
        block_a2 = ct.cpu_temperature_block(fake_a)
        assert block_a2["celsius"] == 44.0


class TestTheWireContract:
    def test_the_route_serves_the_full_adapter_fields(self, client):
        r = client.get("/api/v1/system/resources", headers=auth_headers())
        assert r.status_code == 200, r.text
        block = r.json()["system"]["cpu_temperature"]
        assert _fields(block) == FULL_FIELD_SET
        assert block["provider"] in ("psutil", "wmi-thermal-zone")
        assert block["stale"] is False
        if block["available"]:
            assert block["celsius"] > -30
            assert block["sensor_label"]
            assert block["last_updated"] is not None
        else:
            assert block["celsius"] is None
            assert block["reason"]


def auth_headers():
    return {"X-Session-Token": "test-session-token-0123456789"}


@pytest.fixture()
def client():
    from fastapi.testclient import TestClient

    from pharmaml.api import create_app

    app = create_app(token="test-session-token-0123456789")
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc
