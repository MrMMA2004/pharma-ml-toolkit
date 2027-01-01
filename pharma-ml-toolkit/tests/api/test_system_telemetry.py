"""Part23 §1.3 — the Resource Monitor's real-telemetry contract.

The user-reported failure: "Resource Monitor displaying only disk
information" in the INSTALLED application.  The read-only audit named
the root cause (RC-3): the route is psutil-OPTIONAL by design, the
installer's dependency set never shipped psutil, so the frozen sidecar
ran the stdlib fallback whose honest subset is disk-only — the dev venv
(psutil present) could never see it.

This suite pins all three legs of the fix:

* **the packaged dependency contract** — ``installer-requirements.txt``
  must carry psutil (the rich monitor source) and the frozen-sidecar
  spec must collect it: the packaging omission is a REGRESSION class,
  guarded red here, not just fixed once;
* **the rich lane** — with psutil importable the snapshot answers the
  full CPU/memory/swap/process picture (this environment's lane);
* **the degraded lane, honestly** — with psutil import-blocked (the
  pre-fix installed app's exact condition) the answer degrades to the
  stated stdlib subset: disk-only, nulled numbers, the note saying so —
  never fabricated values;
* **the GPU telemetry lane (part23 §1.3's new scope)** — optional
  NVIDIA telemetry via pynvml with ONE bounded ``nvidia-smi`` fallback
  probe; this host has NO NVIDIA interface, so the honest answer is
  ``available: false`` with a real reason, an empty device list, and
  the telemetry-unavailable vs GPU-compute-unsupported distinction.
  Mocked-driver lanes pin the parsing contract: the driver's own
  answers projected verbatim, ``[Not Supported]``/``[N/A]`` fields
  becoming honest nulls, never numbers.

``Never fabricate GPU information'' (§1.3) and ``Never use hardcoded
fake values as runtime resource telemetry'' (§3) are the red lines:
every value in the answer either came from a real interface or is an
honest null.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"

TOOLKIT_ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}



class _FakeReading:
    """The minimal psutil-like sensor entry for the r656 guard."""

    current = 42.5


class _FakeUnavailableReading:
    current = -273.15


class TestPackagedDependencyContract:
    """RC-3's packaging half: psutil must ship in the installer set."""

    def test_installer_requirements_carries_psutil(self):
        reqs = (
            TOOLKIT_ROOT / "packaging" / "windows" / "installer-requirements.txt"
        ).read_text(encoding="utf-8")
        pinned = [
            line
            for line in reqs.splitlines()
            if line.strip().startswith("psutil")
        ]
        assert pinned, (
            "part23 §1.3: the installer dependency set must carry the "
            "resource monitor's rich source — without it the installed "
            "app answers the disk-only stdlib fallback (the reported "
            "failure)"
        )

    def test_frozen_spec_collects_psutil(self):
        spec = (
            TOOLKIT_ROOT / "packaging" / "windows" / "pharmaml_backend.spec"
        ).read_text(encoding="utf-8")
        assert "psutil" in spec, (
            "part23 §1.3: the frozen sidecar must collect psutil "
            "(hiddenimports) so the lazy in-function import resolves "
            "in the onedir tree"
        )


class TestRichTelemetryLane:
    """The psutil-present lane (the dev environment and, post-fix, the
    installed app)."""

    def test_snapshot_answers_full_host_picture(self, client):
        r = client.get("/api/v1/system/resources", headers=auth_headers())
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["source"] == "psutil"
        system = body["system"]
        assert system["cpu_count"] and system["cpu_count"] >= 1
        assert isinstance(system["cpu_percent"], (int, float))
        assert isinstance(system["memory"]["total"], int)
        assert system["memory"]["total"] > 0
        assert system["memory"]["available"] > 0
        assert isinstance(system["swap"]["total"], int)
        assert system["disk"]["total"] > 0

    def test_cpu_temperature_is_real_or_explained_never_estimated(
        self, client, monkeypatch
    ):
        """part27 Phase 17 (r656) — the CPU temperature block carries a
        REAL sensor reading or the provider's own reason; a missing
        sensor never becomes a fabricated number."""
        r = client.get("/api/v1/system/resources", headers=auth_headers())
        assert r.status_code == 200, r.text
        block = r.json()["system"]["cpu_temperature"]
        # part29 Phase E — the adapter contract: the r656 four fields
        # plus provider/sensor_label/error_code/last_updated/stale
        assert set(block) == {
            "available", "celsius", "label", "reason",
            "sensor_label", "provider", "error_code",
            "last_updated", "stale",
        }
        if block["available"]:
            assert isinstance(block["celsius"], float)
            assert block["celsius"] > -30  # a physically plausible reading
            assert block["label"]
            assert block["reason"] is None
        else:
            assert block["celsius"] is None
            assert block["reason"], "unavailable without a reason is silent"

    def test_cpu_temperature_windows_platform_answers_honest_unavailable(
        self, client, monkeypatch
    ):
        """psutil's own NotImplementedError (the Windows statement)
        surfaces as the reason — never an exception, never a number."""
        import pharmaml.api.routes.system as sysroute

        class FakePsutilNoSensors:
            @staticmethod
            def sensors_temperatures():
                raise NotImplementedError("platform not supported")

        block = sysroute._cpu_temperature_block(FakePsutilNoSensors)
        assert block == {
            "available": False,
            "celsius": None,
            "label": None,
            "sensor_label": None,
            "provider": "psutil",
            "reason": (
                "the platform does not expose CPU sensors through this "
                "provider (psutil's own NotImplementedError on Windows)"
            ),
            "error_code": "platform-unsupported",
            "last_updated": None,
            "stale": False,
        }

    def test_cpu_temperature_empty_sensor_table_is_honest_unavailable(
        self,
    ):
        """No exposed sensor family answers unavailable-with-reason."""
        import pharmaml.api.routes.system as sysroute

        class FakePsutilEmpty:
            @staticmethod
            def sensors_temperatures():
                return {}

        block = sysroute._cpu_temperature_block(FakePsutilEmpty)
        assert block["available"] is False
        assert block["celsius"] is None
        assert block["reason"] == "no CPU sensor exposed by this provider"

    def test_cpu_temperature_real_reading_carries_label(
        self,
    ):
        """A provider with a real reading answers available with the
        sensor family's own label — never a re-derived value."""
        import pharmaml.api.routes.system as sysroute

        class FakePsutilReal:
            @staticmethod
            def sensors_temperatures():
                return {"coretemp": [_FakeReading()]}

        block = sysroute._cpu_temperature_block(FakePsutilReal)
        assert block == {
            "available": True,
            "celsius": 42.5,
            "label": "coretemp",
            "sensor_label": "coretemp",
            "provider": "psutil",
            "reason": None,
            "error_code": None,
            "last_updated": block["last_updated"],
            "stale": False,
        }
        assert isinstance(block["last_updated"], float)

    def test_cpu_temperature_sentinel_is_never_returned_as_a_temperature(
        self,
    ):
        """Kernel drivers report an unreadable sensor as absolute zero
        (-273.15 °C — the GitHub Actions Linux runner's acpitz zone).
        That sentinel is not a temperature: the block answers honest
        unavailable with a reason."""
        import pharmaml.api.routes.system as sysroute

        class _Sentinel:
            current = -273.15

        class FakePsutilAbsoluteZero:
            @staticmethod
            def sensors_temperatures():
                return {"acpitz": [_Sentinel()]}

        block = sysroute._cpu_temperature_block(FakePsutilAbsoluteZero)
        assert block["available"] is False
        assert block["celsius"] is None
        assert block["label"] is None
        assert block["reason"]

    def test_cpu_temperature_skips_sentinel_and_uses_plausible_family(
        self,
    ):
        """A sentinel family is skipped; a later real reading is used
        with its own family label."""
        import pharmaml.api.routes.system as sysroute

        class _Sentinel:
            current = -273.15

        class _Real:
            current = 51.0

        class FakePsutilMixed:
            @staticmethod
            def sensors_temperatures():
                return {
                    "acpitz": [_Sentinel()],
                    "coretemp": [_Real()],
                }

        block = sysroute._cpu_temperature_block(FakePsutilMixed)
        assert block == {
            "available": True,
            "celsius": 51.0,
            "label": "coretemp",
            "sensor_label": "coretemp",
            "provider": "psutil",
            "reason": None,
            "error_code": None,
            "last_updated": block["last_updated"],
            "stale": False,
        }
        assert isinstance(block["last_updated"], float)

    def test_cpu_temperature_skips_sensor_sentinel_and_uses_real_reading(
        self,
    ):
        """A Linux thermal-zone sentinel is unavailable, not a sensor
        value; a later real CPU reading must still be considered."""
        import pharmaml.api.routes.system as sysroute

        class FakePsutilSentinel:
            @staticmethod
            def sensors_temperatures():
                return {
                    "thermal_zone0": [_FakeUnavailableReading()],
                    "coretemp": [_FakeReading()],
                }

        block = sysroute._cpu_temperature_block(FakePsutilSentinel)
        assert block == {
            "available": True,
            "celsius": 42.5,
            "label": "coretemp",
            "sensor_label": "coretemp",
            "provider": "psutil",
            "reason": None,
            "error_code": None,
            "last_updated": block["last_updated"],
            "stale": False,
        }

    def test_cpu_temperature_with_only_sentinels_is_honest_unavailable(
        self,
    ):
        import pharmaml.api.routes.system as sysroute

        class FakePsutilSentinel:
            @staticmethod
            def sensors_temperatures():
                return {"thermal_zone0": [_FakeUnavailableReading()]}

        block = sysroute._cpu_temperature_block(FakePsutilSentinel)
        assert block == {
            "available": False,
            "celsius": None,
            "label": None,
            "sensor_label": None,
            "provider": "psutil",
            "reason": (
                "the provider's sensors reported no usable CPU reading "
                "(families seen: thermal_zone0; GPU families are never "
                "served as CPU, kernel sentinels are skipped)"
            ),
            "error_code": "no-usable-reading",
            "last_updated": None,
            "stale": False,
        }

    def test_process_block_answers_rss_and_threads(self, client):
        r = client.get("/api/v1/system/resources", headers=auth_headers())
        proc = r.json()["process"]
        assert proc["pid"] > 0
        assert proc["memory_rss_bytes"] and proc["memory_rss_bytes"] > 0
        assert proc["num_threads"] and proc["num_threads"] >= 1


class TestDegradedLaneHonesty:
    """The pre-fix installed app's exact condition, pinned honest."""

    @pytest.fixture()
    def degraded_client(self, monkeypatch):
        # block the psutil import exactly as the frozen sidecar without
        # the packaged dependency experiences it
        real_import = __builtins__["__import__"] if isinstance(
            __builtins__, dict
        ) else __builtins__.__import__

        def _blocked(name, *args, **kwargs):
            if name == "psutil":
                raise ImportError("No module named 'psutil' (packaged-set probe)")
            return real_import(name, *args, **kwargs)

        monkeypatch.setitem(sys.modules, "psutil", None)  # cache-block
        import builtins

        monkeypatch.setattr(builtins, "__import__", _blocked)
        app = create_app(token=TEST_TOKEN)
        with TestClient(app, base_url="http://127.0.0.1") as tc:
            yield tc

    def test_disk_only_degradation_is_stated_never_fabricated(
        self, degraded_client
    ):
        r = degraded_client.get(
            "/api/v1/system/resources", headers=auth_headers()
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["source"] == "stdlib-fallback"
        system = body["system"]
        # the honest subset: cpu_count + loadavg + disk
        assert system["cpu_count"] >= 1
        assert system["disk"]["total"] > 0
        # the absent numbers are NULLS, never zeros or fakes
        assert system["cpu_percent"] is None
        assert system["memory"] is None
        assert system["swap"] is None
        assert system["notes"], "the degradation must say so in prose too"


class TestGpuTelemetryLane:
    """Part23 §1.3's optional NVIDIA telemetry — the honest-absent lane
    on this host (no NVIDIA interface), plus the mocked-driver parsing
    contracts."""

    def test_absent_driver_answers_honest_unavailable(self, client):
        r = client.get("/api/v1/system/resources", headers=auth_headers())
        gpu = r.json()["gpu"]
        assert gpu["available"] is False
        assert gpu["devices"] == []
        assert gpu["source"] == "none"
        assert gpu["reason"]
        # §1.3's explicit distinction: telemetry unavailable vs GPU
        # compute unsupported — two different statements
        assert "compute" in gpu["note"].lower() or "cpu" in gpu["note"].lower()

    def test_nvidia_smi_fallback_parses_the_drivers_own_answers(
        self, client, monkeypatch, tmp_path
    ):
        from pharmaml.api.routes import system as system_module

        # a fake nvidia-smi that answers like a real driver: one GPU,
        # power draw NOT SUPPORTED (the honest [N/A] lane)
        fake = tmp_path / "nvidia-smi"
        fake.write_text(
            "#!/bin/sh\n"
            "echo 'NVIDIA GeForce RTX 4070, 37, 8123, 12282, 61, "
            "566.36, [Not Supported]'\n"
        )
        fake.chmod(0o755)

        def _fake_run(cmd, *args, **kwargs):
            class P:
                returncode = 0
                stdout = (
                    "NVIDIA GeForce RTX 4070, 37, 8123, 12282, 61, "
                    "566.36, [Not Supported]\n"
                )
                stderr = ""
            return P()

        monkeypatch.setattr(
            system_module.subprocess, "run", _fake_run
        )
        block = system_module._gpu_block()
        assert block["available"] is True
        assert block["source"] == "nvidia-smi"
        assert len(block["devices"]) == 1
        dev = block["devices"][0]
        assert dev["name"] == "NVIDIA GeForce RTX 4070"
        assert dev["utilization_percent"] == 37.0
        assert dev["memory_used_mb"] == 8123.0
        assert dev["memory_total_mb"] == 12282.0
        assert dev["temperature_c"] == 61.0
        assert dev["driver_version"] == "566.36"
        # [Not Supported] must become an honest null, never a number
        assert dev["power_draw_w"] is None

    def test_nvidia_smi_timeout_degrades_to_unavailable(
        self, client, monkeypatch
    ):
        import subprocess as real_subprocess

        from pharmaml.api.routes import system as system_module

        def _timeout(cmd, *args, **kwargs):
            raise real_subprocess.TimeoutExpired(cmd="nvidia-smi", timeout=2)

        monkeypatch.setattr(system_module.subprocess, "run", _timeout)
        block = system_module._gpu_block()
        assert block["available"] is False
        assert block["devices"] == []

    def test_nvidia_smi_garbage_output_never_fabricates(
        self, client, monkeypatch
    ):
        from pharmaml.api.routes import system as system_module

        def _garbage(cmd, *args, **kwargs):
            class P:
                returncode = 0
                stdout = ";;;\n"
                stderr = ""

            return P()

        monkeypatch.setattr(system_module.subprocess, "run", _garbage)
        block = system_module._gpu_block()
        assert block["available"] is False
        assert block["devices"] == []


class TestResourceHandleProfile:
    """The installed Windows soak can attribute handle growth to one route stage."""

    def test_handle_profile_is_absent_without_the_ci_flag(
        self, client, monkeypatch
    ):
        import pharmaml.api.routes.system as sysroute

        monkeypatch.delenv("PHARMAML_RESOURCE_PROFILE_HANDLES", raising=False)
        monkeypatch.setattr(sysroute, "_resource_handle_profile_enabled", lambda: False)
        response = client.get("/api/v1/system/resources", headers=auth_headers())
        assert response.status_code == 200
        assert "resource_profile" not in response.json()

    def test_handle_profile_measures_each_resource_stage_without_opening_handles(
        self, client, monkeypatch
    ):
        import pharmaml.api.routes.system as sysroute

        counts = iter([100, 100, 101, 105, 106, 107, 111])
        monkeypatch.setattr(sysroute, "_resource_handle_profile_enabled", lambda: True)
        monkeypatch.setattr(sysroute, "_resource_process_handle_count", lambda: next(counts))

        response = client.get("/api/v1/system/resources", headers=auth_headers())

        assert response.status_code == 200, response.text
        assert response.json()["resource_profile"] == {
            "before_job_manager": 100,
            "after_job_manager": 100,
            "before_cpu_temperature": 101,
            "after_cpu_temperature": 105,
            "after_system": 106,
            "after_process": 107,
            "after_gpu": 111,
        }
