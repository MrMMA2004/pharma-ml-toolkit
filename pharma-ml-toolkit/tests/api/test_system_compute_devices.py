"""part26 R16 — the capability-aware compute-device API lane.

``GET /api/v1/system/compute-devices`` is the honest evidence lane every
device control renders from.  No mocks on the honest surfaces: the
answer's per-family claims are whatever the real interpreter measured
(this sandbox is a CPU-only host — torch 2.14.1+cpu, no CUDA driver —
so the CPU-only expectations below are the REAL branch, not a staged
one).  The fabricated-GPU branch is pinned by monkeypatching the route
module's own probe builders with the cache busted — the lane's
composition is tested, never the hardware lied about:

* camelCase keys (the frontend's R16 lane consumes this answer
  directly) — no snake_case leakage anywhere in the family blocks;
* the DL block only offers a CUDA token after a real per-device FP32
  allocation/kernel/synchronization/result probe, and no token outside
  auto|cpu|cuda[:index] is ever invented;
* the boosting rows are exactly the three engines the toolkit wires
  (xgboost / lightgbm / catboost — no invented engines), each with a
  status from the declared vocabulary, the xgboost row consistent with
  the library's own build_info, and gpuEnabled true ONLY when a probe
  actually ran on a GPU;
* the docking rows are exactly the repo's integrated engine set (vina,
  autogrid4, autodock4 — AutoDock-GPU is NOT integrated and never
  appears), every engine honestly CPU, and no GPU-capable engine is
  fabricated;
* the once-per-process measurement cache serves identical answers and
  re-measures honestly when busted.
"""

from __future__ import annotations

import sys
import types
import warnings

import pytest
from fastapi.testclient import TestClient

import pharmaml
import pharmaml.api.routes.system as system_route
from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"

#: the boosting row's own declared status vocabulary (the route's
#: honest set — never a wider claim).
BOOSTING_STATUSES = {
    "available",
    "build-only",
    "unavailable",
    "probe-failed",
    "absent",
}

#: the boosting engines the toolkit actually wires — no more, no less.
BOOSTING_ENGINES = {"xgboost", "lightgbm", "catboost"}

#: the docking engines the repo integrates — AutoDock-GPU is NOT one.
DOCKING_ENGINES = {"vina", "autogrid4", "autodock4"}

DL_TOKEN_VOCABULARY = {"auto", "cpu", "cuda"}


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


@pytest.fixture()
def fresh_measure():
    """Bust the once-per-process cache around a test (and leave it
    busted after, so the next honest test re-measures — never serves a
    fabricated leftover)."""
    system_route._compute_report_cache = None
    yield
    system_route._compute_report_cache = None


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _get(client):
    return client.get(
        "/api/v1/system/compute-devices", headers=auth_headers()
    )


def _torch_cuda_firsthand() -> bool | None:
    """torch's own verdict, measured in the test process — None when
    torch is absent (the honest absent case, never a guess)."""
    try:
        import torch
    except ImportError:  # pragma: no cover — the venv carries torch
        return None
    return bool(torch.cuda.is_available())


def _xgboost_build_cuda_firsthand() -> bool | None:
    try:
        import xgboost
    except ImportError:  # pragma: no cover — the venv carries xgboost
        return None
    try:
        info = xgboost.build_info()
    except Exception:  # noqa: BLE001 — any failure means no claim
        return None
    if not isinstance(info, dict):
        return None
    return bool(info.get("USE_CUDA", False))


class TestAccessAndShape:
    def test_requires_the_session_token(self, client):
        r = client.get("/api/v1/system/compute-devices")
        assert r.status_code in (401, 403)

    def test_top_level_camel_case_shape(self, client):
        r = _get(client)
        assert r.status_code == 200
        body = r.json()
        for key in ("backend", "measuredAt", "computeDevices", "scope"):
            assert key in body, f"missing top-level key: {key}"
        assert body["backend"]["name"] == "pharmaml"
        assert body["backend"]["version"] == pharmaml.__version__
        families = body["computeDevices"]
        assert set(families) == {"dl", "boosting", "docking"}

    def test_family_blocks_carry_no_snake_case_keys(self, client):
        body = _get(client).json()

        def walk(node, path):
            if isinstance(node, dict):
                for key, value in node.items():
                    assert "_" not in key, (
                        f"camelCase contract violated at {path}.{key}"
                    )
                    walk(value, f"{path}.{key}")
            elif isinstance(node, list):
                for i, item in enumerate(node):
                    walk(item, f"{path}[{i}]")

        walk(body["computeDevices"], "computeDevices")

    def test_the_scope_block_rides(self, client):
        body = _get(client).json()
        scope = body["scope"]
        assert scope["implemented"] and scope["notImplemented"]
        assert "measured" in scope["note"]

    def test_the_resources_scope_points_here_for_gpu_classification(
        self, client
    ):
        # the §15 resource lane's own not-implemented set still names
        # the GPU classification row — now pointing at THIS lane
        # (the two statements stay distinct, never merged)
        body = client.get(
            "/api/v1/system/resources", headers=auth_headers()
        ).json()
        not_implemented = body["scope"]["not_implemented"]
        assert any(
            "GPU" in item and "/system/compute-devices" in item
            for item in not_implemented
        ), "the resources scope lost its GPU-classification pointer row"


class TestDlBlock:
    def test_cuda_tokens_require_each_devices_runtime_probe(self, client):
        body = _get(client).json()
        dl = body["computeDevices"]["dl"]
        expected_visible = _torch_cuda_firsthand()
        if expected_visible is None:
            assert dl["importable"] is False
            assert dl["deviceTokens"] == []
            return
        assert dl["importable"] is True
        if not expected_visible:
            assert dl["cudaAvailable"] is False
        usable = [device for device in dl["devices"] if device["available"]]
        assert dl["cudaAvailable"] is bool(usable)
        for device in dl["devices"]:
            assert "testedPrecisions" in device
            assert device["available"] is bool(
                device["errorCode"] is None
            )
        expected_tokens = ["auto", "cpu"] if dl["cpuAvailable"] else []
        expected_tokens.extend(
            "cuda" if device["index"] == 0 else f"cuda:{device['index']}"
            for device in usable
        )
        assert dl["deviceTokens"] == expected_tokens
        first_cuda = next(
            (
                "cuda" if device["index"] == 0
                else f"cuda:{device['index']}"
                for device in usable
            ),
            None,
        )
        assert dl["autoResolvesTo"] == (
            first_cuda if first_cuda is not None
            else ("cpu" if dl["cpuAvailable"] else None)
        )

    def test_cuda_devices_carry_vram_or_an_honest_null(self, client):
        # part30 phase 7 §9: every CUDA device row carries vramBytes
        # (torch.cuda.get_device_properties().total_memory) or an
        # honest null when the properties probe fails — never a
        # fabricated capacity. The CPU-only host (this sandbox's real
        # branch) keeps the device list honestly empty. The report's
        # top-level measuredAt is the §9 timestamp; the torch build and
        # cudaBuildVersion blocks already ride the DL block.
        cuda_available = _torch_cuda_firsthand()
        dl = _get(client).json()["computeDevices"]["dl"]
        if not cuda_available:
            assert dl["devices"] == []
        assert len(dl["devices"]) == dl["deviceCount"]
        for dev in dl["devices"]:
            assert "vramBytes" in dev
            assert dev["vramBytes"] is None or dev["vramBytes"] > 0
            assert "freeVramBytes" in dev
            assert dev["freeVramBytes"] is None or dev["freeVramBytes"] >= 0

    def test_offered_tokens_match_the_verdict(self, client):
        body = _get(client).json()
        dl = body["computeDevices"]["dl"]
        tokens = dl["deviceTokens"]
        cuda_tokens = [token for token in tokens if token == "cuda" or token.startswith("cuda:")]
        if dl["cudaAvailable"]:
            assert cuda_tokens
        else:
            assert not cuda_tokens, (
                "a device that failed its runtime probe must NEVER be offered"
            )
        if dl["cpuAvailable"]:
            assert "auto" in tokens and "cpu" in tokens

    def test_tokens_stay_inside_the_route_own_vocabulary(self, client):
        import re

        body = _get(client).json()
        dl = body["computeDevices"]["dl"]
        for token in dl["deviceTokens"]:
            assert token in DL_TOKEN_VOCABULARY or re.fullmatch(
                r"cuda:[1-9][0-9]*", token
            ), f"an invented device token escaped the route vocabulary: {token!r}"

    def test_cpu_only_host_is_the_honest_empty_not_a_fake(self, client):
        # this sandbox's real branch: torch 2.14.1+cpu — the honest
        # false/empty answers, never fabricated availability
        cuda_available = _torch_cuda_firsthand()
        if cuda_available is None:
            pytest.skip("torch is not installed")
        if cuda_available:
            pytest.skip("this host reports a CUDA device to torch")
        body = _get(client).json()
        dl = body["computeDevices"]["dl"]
        assert dl["cudaAvailable"] is False
        assert dl["deviceCount"] == 0
        assert dl["devices"] == []
        assert dl["deviceTokens"] == ["auto", "cpu"]
        assert dl["autoResolvesTo"] == "cpu"
        # trued r785: the phase-4 lane words the honest refusal as
        # "no CUDA token is offered" (the explicit-request contract)
        assert "no CUDA token is offered" in dl["reason"]
        assert dl["cpuAvailable"] is True

    def test_the_fabricated_cuda_branch_rides_the_composition_only(
        self, client, monkeypatch, fresh_measure
    ):
        # a simulated CUDA host: the probe builder is swapped and the
        # cache busted — the ROUTE's composition is what is tested
        # (the honest selector would offer exactly these tokens)
        measured = {
            "family": "dl",
            "engine": "torch",
            "importable": True,
            "version": "fabricated-cuda-build",
            "cpuAvailable": True,
            "cudaAvailable": True,
            "cudaBuildVersion": "12.4",
            "deviceCount": 1,
            "devices": [
                {
                    "index": 0,
                    "name": "NVIDIA GeForce RTX 4090",
                    "available": True,
                    "errorCode": None,
                    "reason": "real CUDA FP32 probe passed",
                    "computeCapability": "8.9",
                    "vramBytes": 24553775104,
                    "freeVramBytes": 20 * 1024**3,
                    "testedPrecisions": ["float32", "float16"],
                }
            ],
            "deviceTokens": ["auto", "cpu", "cuda"],
            "autoResolvesTo": "cuda",
            "reason": "torch.cuda.is_available() is True (fabricated probe)",
            "probe": "fabricated",
        }
        monkeypatch.setattr(system_route, "_dl_device_block", lambda: measured)
        body = _get(client).json()
        dl = body["computeDevices"]["dl"]
        assert dl == measured
        assert "cuda" in dl["deviceTokens"]
        assert dl["devices"][0]["name"] == "NVIDIA GeForce RTX 4090"


class TestBoostingBlock:
    def test_exactly_the_three_wired_engines_no_invented_rows(self, client):
        body = _get(client).json()
        engines = body["computeDevices"]["boosting"]["engines"]
        names = {row["name"] for row in engines}
        assert names == BOOSTING_ENGINES, (
            "the boosting family must carry exactly the wired engines"
        )
        for row in engines:
            assert row["gpuSupport"] in BOOSTING_STATUSES
            assert isinstance(row["reason"], str) and row["reason"]
            assert isinstance(row["probe"], str) and row["probe"]

    def test_xgboost_row_is_consistent_with_the_library_own_build_info(
        self, client
    ):
        body = _get(client).json()
        row = {
            e["name"]: e
            for e in body["computeDevices"]["boosting"]["engines"]
        }["xgboost"]
        build_cuda = _xgboost_build_cuda_firsthand()
        if build_cuda is None:
            return  # no build claim exposed — nothing to pin against
        if build_cuda is False:
            assert row["gpuSupport"] == "unavailable"
        else:
            # a CUDA build is never claimed usable without the probe
            # agreeing (this sandbox's real branch: the build flag says
            # true, the fit fell back to CPU → build-only)
            assert row["gpuSupport"] in {"available", "build-only"}
            assert "USE_CUDA=true" in row["reason"]

    def test_gpu_enabled_only_when_a_probe_actually_ran_on_gpu(self, client):
        body = _get(client).json()
        boosting = body["computeDevices"]["boosting"]
        available = any(
            row["gpuSupport"] == "available"
            for row in boosting["engines"]
        )
        assert boosting["gpuEnabled"] is available

    def test_the_cpu_only_reality_is_stated_not_hidden(self, client):
        # this sandbox's real branch: no boosting engine ran on a GPU
        # (lgbm: no OpenCL device; catboost: count 0; xgboost: silent
        # CPU fallback) — gpuEnabled must be the honest false
        statuses = {
            row["name"]: row["gpuSupport"]
            for row in _get(client).json()["computeDevices"]["boosting"][
                "engines"
            ]
        }
        if not any(s == "available" for s in statuses.values()):
            body = _get(client).json()
            boosting = body["computeDevices"]["boosting"]
            assert boosting["gpuEnabled"] is False
            assert "read-only" in boosting["note"]


class TestDockingBlock:
    def test_exactly_the_integrated_engines_autodock_gpu_absent(
        self, client
    ):
        body = _get(client).json()
        docking = body["computeDevices"]["docking"]
        names = {row["name"] for row in docking["engines"]}
        assert names == DOCKING_ENGINES
        assert "autodock-gpu" not in {n.lower() for n in names}

    def test_every_integrated_engine_is_honestly_cpu(self, client):
        body = _get(client).json()
        docking = body["computeDevices"]["docking"]
        for row in docking["engines"]:
            assert row["gpuCapable"] is False
            assert isinstance(row["availableOnHost"], bool)
            assert "CPU docking engine" in row["note"]
        assert docking["gpuCapableEngines"] == []
        assert docking["gpuEnabled"] is False

    def test_the_no_gpu_option_note_rides(self, client):
        body = _get(client).json()
        note = body["computeDevices"]["docking"]["note"]
        assert "AutoDock-GPU is NOT integrated" in note
        assert "no GPU option exists" in note

    def test_engine_probe_errors_do_not_disclose_host_paths(self, monkeypatch):
        private_detail = "/runner/private/engine-install"

        def fail_probe(name, settings):
            raise FileNotFoundError(private_detail)

        monkeypatch.setattr(
            "pharmaml.docking.workflow.engine_argv", fail_probe
        )

        block = system_route._docking_device_block()

        assert all(
            "FileNotFoundError" in engine["note"]
            and private_detail not in engine["note"]
            for engine in block["engines"]
        )


class TestMeasuredOnceCache:
    def test_second_query_serves_the_same_measurement(self, client):
        first = _get(client).json()
        second = _get(client).json()
        assert first == second
        assert first["measuredAt"] == second["measuredAt"]

    def test_busting_the_cache_re_measures(
        self, client, fresh_measure, monkeypatch
    ):
        calls = 0
        original_probe = system_route._dl_device_block

        def count_probe_calls():
            nonlocal calls
            calls += 1
            return original_probe()

        monkeypatch.setattr(
            system_route, "_dl_device_block", count_probe_calls
        )
        first = _get(client).json()
        system_route._compute_report_cache = None
        second = _get(client).json()
        assert first["computeDevices"] == second["computeDevices"]
        assert calls == 2
        # the re-measured answer must still be the honest host truth
        dl = second["computeDevices"]["dl"]
        expected = _torch_cuda_firsthand()
        if expected is not None:
            assert dl["cudaAvailable"] is expected


class TestLightgbmClassifier:
    """The probe's own error vocabulary — the only honest way to tell a
    CPU-only lightgbm build from a GPU build with no OpenCL device."""

    def test_a_clean_train_is_available(self):
        status, reason = system_route._lightgbm_gpu_status(None)
        assert status == "available"
        assert "trained" in reason

    def test_the_not_enabled_build_error_is_unavailable(self):
        error = RuntimeError(
            "GPU Tree Learner was not enabled in this build of LightGBM. "
            "Rebuild with GPU support or use device_type='cpu'"
        )
        status, reason = system_route._lightgbm_gpu_status(error)
        assert status == "unavailable"
        assert "CPU-only" in reason

    def test_the_opencl_error_is_build_only(self):
        status, reason = system_route._lightgbm_gpu_status(
            RuntimeError("No OpenCL device found")
        )
        assert status == "build-only"
        assert "no OpenCL device" in reason

    def test_anything_else_is_an_honest_probe_failure(self):
        private_detail = "/runner/private/model-cache.bin"
        status, reason = system_route._lightgbm_gpu_status(
            ValueError(private_detail)
        )
        assert status == "probe-failed"
        assert "ValueError" in reason
        assert private_detail not in reason

    def test_xgboost_failure_reason_omits_provider_exception(
        self, monkeypatch
    ):
        private_detail = "/runner/private/model-cache.bin"

        class FakeClassifier:
            def __init__(self, **kwargs):
                pass

            def fit(self, x, y):
                raise RuntimeError(private_detail)

        fake_xgboost = types.ModuleType("xgboost")
        fake_xgboost.__version__ = "test"
        fake_xgboost.build_info = lambda: {"USE_CUDA": True}
        fake_xgboost.XGBClassifier = FakeClassifier
        monkeypatch.setitem(sys.modules, "xgboost", fake_xgboost)

        block = system_route._xgboost_gpu_block()

        assert block["gpuSupport"] == "build-only"
        assert "RuntimeError" in block["reason"]
        assert private_detail not in block["reason"]

    def test_xgboost_fallback_reason_omits_provider_warning(
        self, monkeypatch
    ):
        private_detail = "/runner/private/model-cache.bin"

        class FakeClassifier:
            def __init__(self, **kwargs):
                pass

            def fit(self, x, y):
                warnings.warn(f"CUDA fallback: {private_detail}")

        fake_xgboost = types.ModuleType("xgboost")
        fake_xgboost.__version__ = "test"
        fake_xgboost.build_info = lambda: {"USE_CUDA": True}
        fake_xgboost.XGBClassifier = FakeClassifier
        monkeypatch.setitem(sys.modules, "xgboost", fake_xgboost)

        block = system_route._xgboost_gpu_block()

        assert block["gpuSupport"] == "build-only"
        assert "falling back to CPU" in block["reason"]
        assert private_detail not in block["reason"]

    def test_catboost_failure_reason_omits_provider_exception(
        self, monkeypatch
    ):
        private_detail = "/runner/private/model-cache.bin"

        def fail_device_probe():
            raise RuntimeError(private_detail)

        fake_catboost = types.ModuleType("catboost")
        fake_catboost.__version__ = "test"
        fake_utils = types.ModuleType("catboost.utils")
        fake_utils.get_gpu_device_count = fail_device_probe
        monkeypatch.setitem(sys.modules, "catboost", fake_catboost)
        monkeypatch.setitem(sys.modules, "catboost.utils", fake_utils)

        block = system_route._catboost_gpu_block()

        assert block["gpuSupport"] == "probe-failed"
        assert "RuntimeError" in block["reason"]
        assert private_detail not in block["reason"]
