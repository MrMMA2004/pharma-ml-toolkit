"""``/api/v1/system/resources`` — part13 §15's resource-monitoring lane.

A READ-ONLY snapshot over three surfaces: the host (CPU / memory / swap /
disk), this backend process (RSS / threads / CPU), and the JobManager's
own queue depth by state. §15's own constraint is preserved verbatim:
"Preserve the existing JobManager. Improve only where evidence identifies
a real gap" — the manager's bounded concurrency (the expensive-job
semaphore), progress reporting and cooperative cancellation are untouched;
this lane only makes the resource picture the audit named as the gap
visible to the GUI/API consumer.

psutil (§15's own reference, and — since part23 §1.3 — a packaged
installer dependency, so the installed app runs the rich lane too) is
used when importable and NEVER required: without it the lane degrades
to the standard library's honest subset (cpu_count, POSIX loadavg,
shutil disk usage, resource rusage) and the answer's ``source`` flag
states ``stdlib-fallback`` with the absent numbers explicitly nulled
and noted. GPU telemetry (part23 §1.3) is optional and honest: the
driver's own readings via pynvml or ONE bounded nvidia-smi probe, or
the explicit unavailable state — never fabricated, never a fake
value, and never confused with GPU compute support.

The scope block rides every answer so the not-implemented set is a
machine-readable contract, not prose: job priorities, checkpointing,
recovery-after-interruption and per-job memory estimates stay honestly
queued for a later small reversible lane.
"""

from __future__ import annotations

import contextlib
import importlib
import logging
import logging.handlers
import os
import platform
import shutil
import subprocess
import sys
import threading
import warnings
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request

import pharmaml
from pharmaml.runtime.cpu_temperature import (
    cpu_temperature_block as _monitored_cpu_temperature_block,
)
from pharmaml.runtime.compute_devices import probe_torch_cuda_device

from ..observability import recent_log_ring, redact_text

router = APIRouter(prefix="/system", tags=["system"])

_JOB_STATES = (
    "QUEUED",
    "RUNNING",
    "CANCELLATION_REQUESTED",
    "CANCELLED",
    "COMPLETED",
    "FAILED",
)
_ACTIVE_STATES = ("QUEUED", "RUNNING", "CANCELLATION_REQUESTED")

_SCOPE = {
    "implemented": [
        ("host CPU/memory/swap/disk snapshot (psutil when importable, "
         "else the honest stdlib subset with nulled absent numbers; "
         "psutil ships in the installer dependency set since part23 "
         "§1.3 — the installed app no longer runs disk-only)"),
        "this backend process's own RSS/threads/CPU snapshot",
        "the JobManager queue depth by state (read-only)",
        ("optional NVIDIA GPU telemetry (part23 §1.3): pynvml when "
         "importable, else ONE bounded nvidia-smi probe; the honest "
         "unavailable state when neither answers — telemetry and "
         "compute support are distinct statements"),
    ],
    "not_implemented": [
        "job priorities",
        "checkpointing",
        "recovery after interruption",
        "per-job memory estimates",
        ("GPU COMPUTE capability classification + device selection "
         "inside THIS resource snapshot — the part26 R16 lane serves "
         "the classification at /system/compute-devices (telemetry "
         "above stays the monitor's own contract; the two statements "
         "never merge)"),
    ],
    "note": (
        "Read-only snapshot lane: the JobManager itself is unchanged — "
        "its bounded concurrency, progress reporting and cooperative "
        "cancellation stay exactly as they are (§15's preserve rule). "
        "psutil is optional; without it the source flag says "
        "stdlib-fallback and the absent numbers are nulled, never "
        "fabricated."
    ),
}

_GPU_NOTE = (
    "Optional NVIDIA telemetry (part23 §1.3): the driver's own answers "
    "via pynvml when importable, else ONE bounded nvidia-smi probe — "
    "never simulated. Telemetry UNAVAILABLE (no NVIDIA interface) is a "
    "different statement from GPU COMPUTE unsupported: this block is "
    "the monitor's telemetry contract; the compute-capability "
    "classification is the §2.2 lane. CPU-only operation is fully "
    "supported either way."
)

#: the nvidia-smi query vocabulary (part23 §1.3's field list: model,
#: utilization, memory used/total, temperature, driver, power only
#: when genuinely available).
_SMI_FIELDS = (
    "name",
    "utilization.gpu",
    "memory.used",
    "memory.total",
    "temperature.gpu",
    "driver_version",
    "power.draw",
)


def _smi_number(raw: str) -> float | None:
    """A nvidia-smi numeric cell or ``None`` — ``[Not Supported]`` and
    ``[N/A]`` are the driver's own honest statements and become honest
    nulls, never parsed-into-garbage numbers (§1.3: power only when
    genuinely available)."""
    try:
        return float(raw.strip())
    except (TypeError, ValueError):
        return None


def _gpu_via_pynvml() -> list[dict] | None:
    """The NVML lane: ``nvidia-ml-py`` (import name ``pynvml``) when
    the environment provides it — the driver's own readings, projected
    verbatim. ``None`` when the interface is absent (the caller falls
    back, never fabricates)."""
    try:
        import pynvml

        pynvml.nvmlInit()
    except Exception:  # noqa: BLE001 — absent interface is an answer
        return None
    devices: list[dict] = []
    try:
        count = int(pynvml.nvmlDeviceGetCount())
        for index in range(count):
            handle = pynvml.nvmlDeviceGetHandleByIndex(index)
            name = pynvml.nvmlDeviceGetName(handle)
            if isinstance(name, bytes):  # old pynvml returned bytes
                name = name.decode("utf-8", "replace")
            util = memory = temp = power = None
            with contextlib.suppress(Exception):
                rates = pynvml.nvmlDeviceGetUtilizationRates(handle)
                util = float(rates.gpu)
            with contextlib.suppress(Exception):
                mem = pynvml.nvmlDeviceGetMemoryInfo(handle)
                memory = (float(mem.used), float(mem.total))
            with contextlib.suppress(Exception):
                temp = float(
                    pynvml.nvmlDeviceGetTemperature(
                        handle, pynvml.NVML_TEMPERATURE_GPU
                    )
                )
            with contextlib.suppress(Exception):
                power = float(pynvml.nvmlDeviceGetPowerUsage(handle)) / 1000.0
            driver = pynvml.nvmlSystemGetDriverVersion()
            if isinstance(driver, bytes):
                driver = driver.decode("utf-8", "replace")
            devices.append({
                "name": str(name),
                "utilization_percent": util,
                "memory_used_mb": memory[0] / (1024 * 1024)
                if memory else None,
                "memory_total_mb": memory[1] / (1024 * 1024)
                if memory else None,
                "temperature_c": temp,
                "driver_version": str(driver) if driver else None,
                "power_draw_w": power,
            })
    finally:
        with contextlib.suppress(Exception):
            pynvml.nvmlShutdown()
    return devices or None


def _gpu_via_nvidia_smi() -> list[dict] | None:
    """The bounded fallback: ONE ``nvidia-smi`` probe, 2-second
    timeout, no retries, no polling loop — the driver's CSV answers
    parsed verbatim. ``None`` when the binary is absent, times out,
    fails, or answers nothing parseable (§1.3: handle missing drivers
    and unsupported hardware without crashing the monitor)."""
    try:
        proc = subprocess.run(
            [
                "nvidia-smi",
                f"--query-gpu={','.join(_SMI_FIELDS)}",
                "--format=csv,noheader,nounits",
            ],
            capture_output=True,
            text=True,
            timeout=2,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    if proc.returncode != 0 or not proc.stdout.strip():
        return None
    devices: list[dict] = []
    for line in proc.stdout.strip().splitlines():
        cells = [cell.strip() for cell in line.split(",")]
        if len(cells) != len(_SMI_FIELDS):
            continue  # a malformed row is skipped, never guessed at
        devices.append({
            "name": cells[0] or None,
            "utilization_percent": _smi_number(cells[1]),
            "memory_used_mb": _smi_number(cells[2]),
            "memory_total_mb": _smi_number(cells[3]),
            "temperature_c": _smi_number(cells[4]),
            "driver_version": cells[5] or None,
            "power_draw_w": _smi_number(cells[6]),
        })
    return devices or None


def _gpu_block() -> dict:
    """The part23 §1.3 GPU telemetry answer: real readings or the
    honest unavailable state — the two statements are never confused."""
    devices = _gpu_via_pynvml()
    source = "pynvml"
    if devices is None:
        devices = _gpu_via_nvidia_smi()
        source = "nvidia-smi"
    if devices is None:
        return {
            "available": False,
            "source": "none",
            "devices": [],
            "reason": (
                "no NVIDIA driver interface answered (neither pynvml "
                "nor a bounded nvidia-smi probe)"
            ),
            "note": _GPU_NOTE,
        }
    return {
        "available": True,
        "source": source,
        "devices": devices,
        "note": _GPU_NOTE,
    }


def _loadavg_or_none() -> list[float] | None:
    """POSIX 1/5/15-minute load; ``None`` where ``os.getloadavg`` is
    unavailable (Windows) — the honest null, never a fabricated zero."""
    try:
        return [round(float(x), 2) for x in os.getloadavg()]
    except (AttributeError, OSError):
        return None


def _disk_block() -> dict:
    usage = shutil.disk_usage(Path.cwd())
    return {
        "path": str(Path.cwd()),
        "total": usage.total,
        "used": usage.used,
        "free": usage.free,
    }


def _psutil_system(
    handle_profile: dict[str, int | None] | None = None,
) -> dict | None:
    """The rich block when psutil is importable, else ``None``.

    The optional handle-profile seam is activated only by the installed
    Windows CI soak. It splits ordinary psutil host sampling from the
    COM/WMI temperature fallback so per-request handle growth can be
    attributed to the correct substage.
    """
    try:
        import psutil
    except Exception:  # noqa: BLE001 — optionality is the designed state
        return None
    vm = psutil.virtual_memory()
    sw = psutil.swap_memory()
    cpu_percent = psutil.cpu_percent(interval=None)
    disk = _disk_block()
    if handle_profile is not None:
        handle_profile["before_cpu_temperature"] = _resource_process_handle_count()
    cpu_temperature = _monitored_cpu_temperature_block(psutil)
    if handle_profile is not None:
        handle_profile["after_cpu_temperature"] = _resource_process_handle_count()
    return {
        "cpu_count": os.cpu_count(),
        # non-blocking since-last-call semantics (psutil's own contract:
        # the first observation after import is 0.0 — stated, not hidden)
        "cpu_percent": cpu_percent,
        "loadavg": _loadavg_or_none(),
        "memory": {
            "total": vm.total,
            "available": vm.available,
            "used": vm.used,
            "percent": vm.percent,
        },
        "swap": {
            "total": sw.total,
            "used": sw.used,
            "free": sw.free,
            "percent": sw.percent,
        },
        "disk": disk,
        # part29 Phase E — the provider-adapter lane (the bounded-probe
        # monitor: psutil primary, the WMI thermal-zone fallback on
        # Windows, last-valid caching with stale labelling)
        "cpu_temperature": cpu_temperature,
    }

# A kernel driver reports an unreadable thermal zone as absolute zero
# (-273.15 °C). That sentinel is not a temperature: the GitHub Actions
# Linux runner exposes it from the acpitz family.


def _cpu_temperature_block(psutil_module) -> dict:
    """The one-shot provider probe (the r656 name kept for its own
    direct tests): part29 Phase E routes this through the runtime
    adapter's full contract — the family classification (CPU preferred,
    GPU never, motherboard only as the labelled fallback), the provider
    name, the sensor identity, the typed error codes, and the
    crash-capture lane. The ROUTE itself goes through the
    :func:`monitored <pharmaml.runtime.cpu_temperature.cpu_temperature_block>`
    wrapper (the bounded-probe caching layer with stale labelling);
    this direct lane stays the per-call probe the unit contract drives.
    """
    from pharmaml.runtime.cpu_temperature import probe_psutil

    return probe_psutil(psutil_module).as_block()


def _stdlib_system() -> dict:
    """The honest fallback subset: every psutil-only number is explicitly
    nulled and noted rather than fabricated."""
    return {
        "cpu_count": os.cpu_count(),
        "cpu_percent": None,
        "loadavg": _loadavg_or_none(),
        "memory": None,
        "swap": None,
        "disk": _disk_block(),
        "cpu_temperature": {
            "available": False,
            "celsius": None,
            "label": None,
            "sensor_label": None,
            "provider": "psutil",
            "reason": (
                "CPU temperature is absent without psutil "
                "(the optional §15 reference) — never estimated"
            ),
            "error_code": "provider-not-installed",
            "last_updated": None,
            "stale": False,
        },
        "notes": [
            ("memory, swap and cpu_percent are absent without psutil "
             "(the optional §15 reference) — nulled, never fabricated"),
        ],
    }


def _process_block() -> dict:
    """This backend process's own footprint (psutil when importable,
    POSIX ``resource`` rusage as the degraded RSS source)."""
    block: dict = {
        "pid": os.getpid(),
        "cpu_percent": None,
        "memory_rss_bytes": None,
        "num_threads": None,
    }
    try:
        import psutil

        proc = psutil.Process(os.getpid())
        block["cpu_percent"] = proc.cpu_percent(interval=None)
        block["memory_rss_bytes"] = proc.memory_info().rss
        block["num_threads"] = proc.num_threads()
    except Exception:  # noqa: BLE001 — fall through to the rusage source
        with contextlib.suppress(Exception):
            import resource  # POSIX fallback

            ru = resource.getrusage(resource.RUSAGE_SELF)
            # ru_maxrss is KiB on Linux — the platform this suite pins
            block["memory_rss_bytes"] = ru.ru_maxrss * 1024
    return block


# Optional CI-only instrumentation for the installed Windows soak. This
# uses GetCurrentProcess (a pseudo-handle) rather than OpenProcess, so
# measuring the count does not itself allocate a process handle.
_RESOURCE_HANDLE_PROFILE_ENV = "PHARMAML_RESOURCE_PROFILE_HANDLES"
_RESOURCE_HANDLE_PROFILE_LOCK = threading.Lock()
_RESOURCE_HANDLE_COUNT_READER = None


def _resource_handle_profile_enabled() -> bool:
    return (
        sys.platform == "win32"
        and os.environ.get(_RESOURCE_HANDLE_PROFILE_ENV) == "1"
    )


def _resource_process_handle_count() -> int | None:
    """Read this process's handle count without opening another process handle."""
    global _RESOURCE_HANDLE_COUNT_READER
    if sys.platform != "win32":
        return None
    try:
        import ctypes

        with _RESOURCE_HANDLE_PROFILE_LOCK:
            reader = _RESOURCE_HANDLE_COUNT_READER
            if reader is None:
                kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
                get_current_process = kernel32.GetCurrentProcess
                get_current_process.restype = ctypes.c_void_p
                get_handle_count = kernel32.GetProcessHandleCount
                get_handle_count.argtypes = (
                    ctypes.c_void_p,
                    ctypes.POINTER(ctypes.c_ulong),
                )
                get_handle_count.restype = ctypes.c_int

                def reader() -> int | None:
                    count = ctypes.c_ulong()
                    ok = get_handle_count(
                        get_current_process(), ctypes.byref(count)
                    )
                    return int(count.value) if ok else None

                _RESOURCE_HANDLE_COUNT_READER = reader
        return reader()
    except Exception:  # noqa: BLE001 — diagnostics must never break telemetry
        return None


@router.get("/resources")
def resources(request: Request) -> dict:
    """The §15 resource snapshot (see the module docstring for scope)."""
    handle_profile: dict[str, int | None] | None = None
    if _resource_handle_profile_enabled():
        handle_profile = {
            "before_job_manager": _resource_process_handle_count(),
        }

    state = request.app.state
    jobs = state.job_manager.list_jobs()
    if handle_profile is not None:
        handle_profile["after_job_manager"] = _resource_process_handle_count()

    by_state = {s: 0 for s in _JOB_STATES}
    for job in jobs:
        job_state = job.get("state")
        if job_state in by_state:
            by_state[job_state] += 1

    rich = _psutil_system(handle_profile)
    if handle_profile is not None:
        handle_profile["after_system"] = _resource_process_handle_count()

    process = _process_block()
    if handle_profile is not None:
        handle_profile["after_process"] = _resource_process_handle_count()

    gpu = _gpu_block()
    if handle_profile is not None:
        handle_profile["after_gpu"] = _resource_process_handle_count()

    response = {
        "source": "psutil" if rich is not None else "stdlib-fallback",
        "backend": {"name": "pharmaml", "version": pharmaml.__version__},
        "system": rich if rich is not None else _stdlib_system(),
        "process": process,
        "jobs": {
            "active": sum(by_state[s] for s in _ACTIVE_STATES),
            "by_state": by_state,
            "note": (
                "In-session ledger off the JobManager's own list (the "
                "SQLite job history outlives the process — the "
                "persistence contract is unchanged)."
            ),
        },
        "gpu": gpu,
        "scope": _SCOPE,
    }
    if handle_profile is not None:
        response["resource_profile"] = handle_profile
    return response


# ---------------------------------------------------------------------------
# part16 §15.5 — the diagnostics/recovery surface (the roadmap #6 remainder:
# the audit's "diagnostics/recovery: partial" row closed over this lane).
#
# The directive's own checklist, made read-only and honest:
#   * backend health diagnostics     -> the health probe exists (routes/health);
#     this lane adds the depth: the dependency + scientific-tool
#     availability checks, the storage health, the crash diagnostics,
#     the log configuration report, and the recoverable job state.
#   * "Do not delete user data during diagnostic or cleanup operations"
#     -> the cleanup lane's target list is ENUMERATED (the samples
#     stats cache — this backend's only derived cache) and the answer's
#     preserved list names every user-data surface; the tests pin the
#     guarantee by mutating user data, cleaning, and asserting nothing
#     moved.
# ---------------------------------------------------------------------------

#: (import name, role, tier) — the requirements.txt vocabulary, pinned.
#: ``tier`` is the file's own honest split: "required" rows are the
#: core the toolkit cannot boot without; "optional" rows are the
#: feature sets the file documents as opt-in (chemistry, docking,
#: boosting, SHAP, deep learning, the rich monitor source).
_DEPENDENCY_PROBES: tuple[tuple[str, str, str], ...] = (
    ("numpy", "the numeric core (the 1.26.4 pin)", "required"),
    ("pandas", "the dataframe layer", "required"),
    ("scipy", "the scientific routines", "required"),
    ("sklearn", "the estimator families", "required"),
    ("joblib", "the parallel + model persistence layer", "required"),
    ("openpyxl", "the xlsx read/write lane", "required"),
    ("rdkit", "the chemistry core (SMILES, descriptors, fingerprints)",
     "optional"),
    ("torch", "the deep-learning estimators + generative", "optional"),
    ("matplotlib", "the figure rendering", "optional"),
    ("xgboost", "the gradient-boosting family", "optional"),
    ("lightgbm", "the gradient-boosting family", "optional"),
    ("catboost", "the gradient-boosting family", "optional"),
    ("shap", "the explanation values", "optional"),
    ("selfies", "the robust molecular string codec", "optional"),
    ("mordred", "the descriptor engine", "optional"),
    ("meeko", "the docking preparation (SMILES -> PDBQT)", "optional"),
    ("gemmi", "the structure-file handling", "optional"),
    ("MDAnalysis", "the real trajectory file loading (MD-5)", "optional"),
    ("fastapi", "this API", "required"),
    ("uvicorn", "this server", "required"),
    ("pydantic", "the request validation", "required"),
    ("psutil", "the resource monitor's rich source", "optional"),
)

_DIAG_SCOPE = {
    "implemented": [
        ("dependency availability checks (the requirements.txt "
         "vocabulary, import + version per probe)"),
        ("scientific-tool availability checks (rdkit / torch / "
         "selfies with functional probes — the §15.4 grammar start "
         "reused, a tiny tensor op, the codec round-trip)"),
        ("storage health (the persistence status + the data-dir disk "
         "block + the database/vault sizes, or the honest ephemeral "
         "note)"),
        ("crash diagnostics (the ten most recent FAILED jobs with "
         "their errors, from the SQLite history when persistent)"),
        "logs (the logging configuration report, read-only)",
        ("recoverable job state (the persisted counts by state + the "
         "in-session view; the SQLite history outlives the process)"),
        ("safe cache cleanup (POST /system/cache/cleanup — the "
         "enumerated derived cache only)"),
        ("a local diagnostics bundle identity (schema tag + "
         "generated_at) with the platform census (OS / release / "
         "machine / Python implementation / frozen flag)"),
        ("recent sanitized log records (a bounded in-memory ring: "
         "bearer/token-shaped values and user-home paths redacted, "
         "message length capped)"),
        ("recent job summaries (the last 20 jobs: state, timestamps, "
         "duration, sanitized error)"),
        ("request correlation IDs (X-Request-ID response header on "
         "every response; slow or failed requests recorded in the ring)"),
    ],
    "not_implemented": [
        ("log file streaming or download of the on-disk log files "
         "(the configuration report and the bounded in-memory ring are "
         "included instead)"),
        ("automatic job resume after a crash (checkpointing stays the "
         "queued scope item the resource lane named)"),
        ("crash analytics beyond the recorded job errors (the "
         "history's own vocabulary is the surface)"),
        ("OpenTelemetry or any external telemetry export (deliberately "
         "out of the offline-first runtime; this JSON answer is the "
         "local export bundle)"),
    ],
    "note": (
        "§15.5's own rule verbatim: 'Do not delete user data during "
        "diagnostic or cleanup operations.' The cleanup lane's target "
        "list is enumerated — the samples stats cache is this "
        "backend's only derived cache — and every user-data surface "
        "(datasets, trained models, generative priors, artifacts, "
        "user preferences, the job history) is named preserved in the "
        "answer."
    ),
}


def _dependency_block() -> list[dict]:
    """Import + version per probe; a failure is a REPORTED state, not
    an exception (a broken dependency is exactly what this lane is
    for)."""
    rows: list[dict] = []
    for name, role, tier in _DEPENDENCY_PROBES:
        try:
            module = importlib.import_module(name)
        except Exception as exc:  # noqa: BLE001 — the availability is the answer
            rows.append({
                "name": name,
                "role": role,
                "tier": tier,
                "importable": False,
                "version": None,
                "error": type(exc).__name__,
            })
            continue
        rows.append({
            "name": name,
            "role": role,
            "tier": tier,
            "importable": True,
            "version": str(getattr(module, "__version__", None) or ""),
            "error": None,
        })
    return rows


def _scientific_tools() -> list[dict]:
    """The §15.5 scientific-tool probes with functional checks.

    ``functional_probe`` is ``True``/``False`` when the tool ran its
    probe, or ``None`` when the tool is absent (the import failed) —
    absent is stated, never probed, and never fabricated.
    """
    tools: list[dict] = []

    # rdkit — the §15.4 two-stage start (grammar parse) reused.
    try:
        import rdkit
        from rdkit import Chem

        parsed = Chem.MolFromSmiles("CCO")
        tools.append({
            "name": "rdkit",
            "version": str(rdkit.__version__),
            "importable": True,
            "functional_probe": parsed is not None,
            "probe": "Chem.MolFromSmiles('CCO') is not None",
        })
    except Exception:  # noqa: BLE001
        tools.append({
            "name": "rdkit",
            "version": None,
            "importable": False,
            "functional_probe": None,
            "probe": "Chem.MolFromSmiles('CCO') is not None",
        })

    # torch — a tiny tensor op (2-element add, no network, no files).
    try:
        import torch

        tensor = torch.tensor([1.0, 2.0]) + torch.tensor([1.0, 1.0])
        tools.append({
            "name": "torch",
            "version": torch.__version__,
            "importable": True,
            "functional_probe": bool(
                abs(float(tensor.sum().item()) - 5.0) < 1e-6
            ),
            "probe": "torch.tensor([1,2]) + torch.tensor([1,1]) == [2,3]",
        })
    except Exception:  # noqa: BLE001
        tools.append({
            "name": "torch",
            "version": None,
            "importable": False,
            "functional_probe": None,
            "probe": "torch.tensor([1,2]) + torch.tensor([1,1]) == [2,3]",
        })

    # selfies — the codec round-trip (pure Python, stdlib-only).
    try:
        import selfies as sf

        encoded = sf.encoder("CCO")
        decoded = sf.decoder(encoded) if encoded is not None else None
        tools.append({
            "name": "selfies",
            "version": sf.__version__,
            "importable": True,
            "functional_probe": decoded is not None,
            "probe": "selfies.decoder(selfies.encoder('CCO'))",
        })
    except Exception:  # noqa: BLE001
        tools.append({
            "name": "selfies",
            "version": None,
            "importable": False,
            "functional_probe": None,
            "probe": "selfies.decoder(selfies.encoder('CCO'))",
        })

    return tools


def _storage_block(request: Request) -> dict:
    """The §15.5 storage health: persistence status + disk + sizes."""
    persistence = request.app.state.persistence
    if persistence is None:
        return {
            "persistent": False,
            "reason": (
                "ephemeral session — no data_dir was configured, so "
                "nothing is written to disk (the part11 Phase-Eleven "
                "contract); the disk block below is the process's "
                "working directory"
            ),
            "disk": _disk_block(),
            "database": None,
            "vault_bytes": None,
            "integrity": None,
        }
    status = persistence.status()
    data_dir = Path(str(persistence.data_dir))
    db_path = data_dir / "studio.db"
    vault_dir = data_dir / "vault"
    vault_bytes = 0
    if vault_dir.is_dir():
        for f in vault_dir.rglob("*"):
            if f.is_file():
                with contextlib.suppress(OSError):
                    vault_bytes += f.stat().st_size
    return {
        "persistent": True,
        "data_dir": str(data_dir),
        "disk": _disk_block(),
        "database": {
            "file": "studio.db",
            "size_bytes": (
                db_path.stat().st_size if db_path.is_file() else None
            ),
            "schema_version": status.get("schema_version"),
            "journal_mode": status.get("journal_mode"),
        },
        "tables": status.get("tables"),
        "vault_bytes": vault_bytes,
        "integrity": status.get("integrity"),
    }


def _crash_block(request: Request) -> dict:
    """The §15.5 crash diagnostics: the recent FAILED jobs, bounded."""
    persistence = request.app.state.persistence
    limit = 10
    if persistence is not None:
        rows = [
            r for r in persistence.list_job_history(limit=200)
            if r.get("state") == "FAILED"
        ][:limit]
        source = (
            "sqlite job history (the FAILED rows survive restarts)"
        )
    else:
        rows = [
            j for j in request.app.state.job_manager.list_jobs()
            if j.get("state") == "FAILED"
        ][:limit]
        source = "in-session JobManager ledger (ephemeral session)"
    return {
        "source": source,
        "recent_failed": [
            {
                "job_id": r.get("job_id"),
                "operation": r.get("operation"),
                "workspace": r.get("workspace"),
                "error": r.get("error"),
                "completed_at": r.get("completed_at"),
            }
            for r in rows
        ],
    }


def _logs_block() -> dict:
    """The §15.5 log surface: the configuration, read-only."""
    root = logging.getLogger()
    level = logging.getLevelName(root.getEffectiveLevel())
    handlers: list[dict] = []
    log_file: str | None = None
    for handler in root.handlers:
        if isinstance(handler, logging.FileHandler):
            kind = "rotating-file" if isinstance(
                handler, logging.handlers.RotatingFileHandler
            ) else "file"
            log_file = handler.baseFilename
            handlers.append({"kind": kind, "path": handler.baseFilename})
        elif isinstance(handler, logging.StreamHandler):
            handlers.append({"kind": "console"})
        else:
            handlers.append({"kind": handler.__class__.__name__})
    return {
        "level": level,
        "handlers": handlers,
        "log_file": log_file,
        "note": (
            "read-only configuration report — the content streaming "
            "lane is queued scope (see the not-implemented list); "
            "the logger module's rotating file handler is available "
            "to hosts via configure_logging()"
        ),
    }


def _recovery_block(request: Request) -> dict:
    """The §15.5 recoverable job state, honestly split."""
    state = request.app.state
    in_session = {s: 0 for s in _JOB_STATES}
    for job in state.job_manager.list_jobs():
        job_state = job.get("state")
        if job_state in in_session:
            in_session[job_state] += 1
    persistence = state.persistence
    if persistence is not None:
        rows = persistence.list_job_history(limit=1000)
        persisted: dict[str, int] = {}
        for row in rows:
            persisted[row.get("state", "?")] = (
                persisted.get(row.get("state", "?"), 0) + 1
            )
        source = "sqlite job history (survives the process)"
    else:
        persisted = {}
        source = "none — ephemeral session keeps no history"
    return {
        "persisted_by_state": persisted,
        "in_session_by_state": in_session,
        "source": source,
        "note": (
            "the FAILED/COMPLETED rows are the recoverable record "
            "(inspectable + the job-history API); QUEUED/RUNNING rows "
            "from a dead process are honestly NOT resumed — "
            "checkpointing stays the queued scope item the resource "
            "lane named, and the two views (persisted history vs the "
            "in-session manager) never pretend to be one"
        ),
    }


def _platform_block() -> dict:
    """The platform census of the local diagnostics bundle."""
    return {
        "system": platform.system(),
        "release": platform.release(),
        "machine": platform.machine(),
        "python_implementation": platform.python_implementation(),
        "frozen": bool(getattr(sys, "frozen", False)),
    }


def _job_duration_ms(
    started: str | None, completed: str | None
) -> float | None:
    """Duration in milliseconds when both ISO timestamps parse."""
    if not started or not completed:
        return None
    try:
        start = datetime.fromisoformat(str(started).replace("Z", "+00:00"))
        end = datetime.fromisoformat(str(completed).replace("Z", "+00:00"))
        return round(max(0.0, (end - start).total_seconds() * 1000.0), 1)
    except (TypeError, ValueError):
        return None


def _recent_jobs_block(request: Request) -> dict:
    """The last 20 job summaries (state, timestamps, duration, error)."""
    state = request.app.state
    persistence = state.persistence
    limit = 20
    if persistence is not None:
        rows = persistence.list_job_history(limit=limit)
        source = "sqlite job history (the last 20 rows, newest first)"
    else:
        rows = list(reversed(state.job_manager.list_jobs()))[:limit]
        source = "in-session JobManager ledger (ephemeral session)"
    jobs: list[dict] = []
    for row in rows:
        error = row.get("error")
        jobs.append({
            "job_id": row.get("job_id"),
            "operation": row.get("operation"),
            "workspace": row.get("workspace"),
            "state": row.get("state"),
            "created_at": row.get("created_at"),
            "started_at": row.get("started_at"),
            "completed_at": row.get("completed_at"),
            "duration_ms": _job_duration_ms(
                row.get("started_at"), row.get("completed_at")
            ),
            "error": redact_text(str(error), 300) if error else None,
        })
    return {"source": source, "count": len(jobs), "jobs": jobs}


def _recent_logs_block() -> dict:
    """The bounded, sanitized, in-memory recent-log ring."""
    ring = recent_log_ring()
    records = ring.recent()
    return {
        "source": (
            "bounded in-memory ring (not persisted; cleared on restart)"
        ),
        "capacity": ring.capacity,
        "count": len(records),
        "records": records,
        "note": (
            "sanitized at the source: bearer/token-shaped values and "
            "user-home paths are redacted, messages are length-capped; "
            "slow (>= 1000 ms) or failed (>= 400) requests are recorded "
            "with their X-Request-ID; on-disk log streaming stays queued"
        ),
    }


@router.get("/diagnostics")
def system_diagnostics(request: Request) -> dict:
    """The §15.5 read-only diagnostics answer (see the section notes).

    part34 Phase 6 (r765): the same answer doubles as the local
    diagnostics export bundle (``bundle_schema`` + ``generated_at``),
    extended with the platform census, the bounded sanitized recent-log
    ring and the recent job summaries — all local, nothing exported.
    """
    return {
        "bundle_schema": "pharmaml-diagnostics-bundle/1",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "backend": {
            "name": "pharmaml",
            "version": pharmaml.__version__,
            "python": sys.version.split()[0],
        },
        "platform": _platform_block(),
        "dependencies": _dependency_block(),
        "scientific_tools": _scientific_tools(),
        "storage": _storage_block(request),
        "crash": _crash_block(request),
        "recent_jobs": _recent_jobs_block(request),
        "recent_logs": _recent_logs_block(),
        "logs": _logs_block(),
        "recovery": _recovery_block(request),
        "scope": _DIAG_SCOPE,
    }


@router.get("/presets")
def presets() -> dict:
    """The INT-4 memory-aware execution presets, evidenced.

    The single source of truth is the existing
    ``pharmaml.utils.resources`` engine (part6 §17 E, Phase 5): the
    ``PRESETS`` resource policies over the two knobs the code already
    honours (joblib ``n_jobs`` via ``utils.compute`` and the streaming
    reader's ``chunk_rows``), ``preset_for_low_memory``'s honest
    recommendation (``eco`` only when memory was EVIDENCED and is under
    the engine's own 2 GiB threshold — an unknown memory size is never
    a low-memory signal), and the live ``snapshot()`` the
    recommendation was made against. The API layer PROJECTS the engine
    verbatim — no preset is re-declared here, so the settings panel and
    the engine can never drift apart.

    The lane is read-only: ``stored_preset`` is reported as the
    session's current echo (the env override the GUI passes through),
    never mutated by this GET.
    """
    from pharmaml.utils import resources as res

    snap = res.snapshot()
    return {
        "presets": [
            {
                "key": preset.key,
                "label": preset.label,
                "n_jobs": preset.n_jobs,
                "chunk_rows": preset.chunk_rows,
                "trades": preset.trades,
            }
            for preset in res.PRESETS
        ],
        "recommendation": {
            "preset": res.preset_for_low_memory(),
            # the engine's own default threshold, reported verbatim
            # (2 << 30 bytes = 2 GiB) — the drift guard pins the pair.
            "threshold_bytes": 2 << 30,
            "rule": (
                "eco only when snapshot().memory_bytes is not None and "
                "is under the threshold; otherwise balanced — an "
                "unknown memory size is never a low-memory signal "
                "(§17 E honesty)"
            ),
        },
        "snapshot": {
            "cpu_count": snap.cpu_count,
            "memory_bytes": snap.memory_bytes,
            "memory_source": snap.memory_source,
        },
        "stored_preset": res.stored_preset(),
    }


@router.post("/cache/cleanup")
def cache_cleanup(request: Request) -> dict:
    """§15.5's safe cache cleanup — the enumerated derived cache only.

    The samples stats cache (this backend's only derived cache — see
    ``routes/samples.clear_stats_cache``) is dropped; it re-derives on
    the next catalog read. EVERY user-data surface is named preserved
    and is untouched: the route holds no reference to the stores, the
    persistence, or the vault, and the tests pin the guarantee.
    """
    from .samples import clear_stats_cache

    dropped = clear_stats_cache()
    return {
        "cleared": {
            "samples_stats_entries": dropped,
        },
        "preserved": [
            "datasets (the dataset store + the uploaded source bytes)",
            "trained models (the registry + the vault payloads)",
            "generative priors",
            "artifacts",
            "user preferences",
            "the job history (the SQLite audit trail)",
            "experiment runs (the §15.2 lineage)",
        ],
        "note": (
            "§15.5 verbatim: 'Do not delete user data during "
            "diagnostic or cleanup operations.' The cleared list is "
            "the complete inventory of this backend's derived caches; "
            "nothing outside it is touched."
        ),
    }


# ---------------------------------------------------------------------------
# part26 R16 — the capability-aware compute-device report: CPU/GPU choice
# for DL, GPU-enabled boosting and the supported docking engines, with NO
# fake GPU selector anywhere.
#
# One read-only lane, ``GET /api/v1/system/compute-devices``, answers the
# question every device control needs BEFORE it renders: which device
# tokens does THIS host actually support, per engine family?  Every claim
# is MEASURED at runtime, never assumed:
#
#   * dl (torch) — the import, a tiny CPU tensor op (the same functional
#     probe the diagnostics lane runs), ``torch.cuda.is_available()``,
#     the device count and each device's own name; ``deviceTokens`` is
#     the honest selectable list (``cuda`` appears ONLY when torch
#     reports a device — on a CUDA-less host the token is absent, and
#     an explicit ``cuda`` request would fail honestly, never silently
#     fall back).
#   * boosting — per installed engine (xgboost / lightgbm / catboost),
#     the library's OWN build report where it exposes one plus a bounded
#     one-tree GPU probe, because a build flag alone can lie: this very
#     sandbox's xgboost wheel reports ``USE_CUDA=true`` while a
#     ``device='cuda'`` fit emits xgboost's own "No visible GPU is
#     found, setting device to CPU" warning and runs on the CPU.  The
#     statuses never invent support: ``available`` (the probe ran on
#     the GPU), ``build-only`` (the build carries GPU code but no
#     device answered), ``unavailable`` (measured CPU-only), and the
#     honest ``absent`` / ``probe-failed`` states.
#   * docking — the repo's own integrated engine set (vina, autogrid4,
#     autodock4; AutoDock-GPU is NOT integrated), each with the same
#     locate/launch measurement ``GET /api/v1/docking/engines`` runs.
#     None of these engines has a GPU execution mode, so the honest
#     docking answer is exactly that — a read-only note, never a
#     fabricated GPU option.
#
# The measurement runs once per backend process (the first query) and the
# answer carries its own ``measuredAt``; a restart re-measures.  The keys
# are camelCase by contract — the frontend's R16 lane consumes this
# answer directly.
# ---------------------------------------------------------------------------

#: the boosting GPU-probe fixture: 8 rows, 2 features, 2 classes — the
#: smallest frame the one-tree fits accept (bounded by construction).
def _boost_probe_xy() -> tuple:
    import numpy as np

    x = np.array([[0.0, 1.0], [1.0, 0.0], [1.0, 1.0], [0.0, 0.0]] * 2)
    y = np.array([0, 1, 1, 0] * 2)
    return x, y


#: serialises the boosting probes (``warnings.catch_warnings`` is
#: process-global; the lock keeps a concurrent report query from
#: interleaving with another thread's warnings).
_BOOSTING_PROBE_LOCK = threading.Lock()


def _dl_device_block() -> dict:
    """The torch family's measured device report (auto|cpu|cuda[:index]).

    Each advertised CUDA token is backed by a real per-device FP32
    allocation, kernel execution, synchronization and result check. The
    presence of a card or torch.cuda.is_available() alone is insufficient.
    """
    try:
        import torch
    except Exception as exc:  # noqa: BLE001 — the absence is the answer
        return {
            "family": "dl",
            "engine": "torch",
            "importable": False,
            "version": None,
            "cpuAvailable": False,
            "cudaAvailable": False,
            "cudaBuildVersion": None,
            "deviceCount": 0,
            "devices": [],
            "deviceTokens": [],
            "autoResolvesTo": None,
            "reason": (
                f"torch is not importable ({type(exc).__name__}) — no DL "
                "device claim is made"
            ),
            "probe": (
                "import torch / CPU tensor operation / per-device CUDA "
                "FP32 allocation + addition + synchronize + result check"
            ),
        }
    version = str(torch.__version__)
    cuda_build = getattr(torch.version, "cuda", None)
    try:
        tensor = torch.tensor([1.0, 2.0]) + torch.tensor([1.0, 1.0])
        cpu_ok = bool(abs(float(tensor.sum().item()) - 5.0) < 1e-6)
    except Exception:  # noqa: BLE001 — a failed op is a reported state
        cpu_ok = False
    try:
        cuda_visible = bool(torch.cuda.is_available())
    except Exception:  # noqa: BLE001 — a broken stack is a reported state
        cuda_visible = False

    devices: list[dict] = []
    count = 0
    if cuda_visible:
        try:
            count = max(0, int(torch.cuda.device_count()))
        except Exception:  # noqa: BLE001 — report no visible devices
            count = 0
        for index in range(count):
            devices.append(probe_torch_cuda_device(torch, index))

    usable_devices = [item for item in devices if item["available"]]
    cuda_ok = bool(usable_devices)
    tokens: list[str] = ["auto", "cpu"] if cpu_ok else []
    for device in usable_devices:
        index = int(device["index"])
        tokens.append("cuda" if index == 0 else f"cuda:{index}")
    auto_resolves = (
        ("cuda" if usable_devices[0]["index"] == 0
         else f"cuda:{usable_devices[0]['index']}")
        if usable_devices else ("cpu" if cpu_ok else None)
    )

    if cuda_ok:
        names = ", ".join(
            f"device {item['index']} ({item['name'] or 'name unavailable'})"
            for item in usable_devices
        )
        failed = len(devices) - len(usable_devices)
        suffix = f"; {failed} visible device(s) failed the runtime probe" if failed else ""
        reason = (
            f"real CUDA FP32 execution probes passed on {names}{suffix}; "
            "only those tested device tokens are offered"
        )
    elif cuda_visible:
        failures = sorted({
            item.get("errorCode") or "cuda-execution-failed"
            for item in devices
        })
        reason = (
            "torch.cuda.is_available() is True, but no visible CUDA device "
            "passed the per-device FP32 allocation/kernel probe "
            f"({', '.join(failures) if failures else 'no visible devices'}); "
            "no CUDA token is offered"
        )
        if cpu_ok:
            reason += " and auto resolves to CPU"
    elif cpu_ok:
        build_note = (
            f"the build's CUDA version is {cuda_build}"
            if cuda_build
            else "the build carries no CUDA runtime (a CPU-only build)"
        )
        reason = (
            f"torch.cuda.is_available() is False on this host (torch "
            f"{version}; {build_note}) — no CUDA token is offered; an "
            "explicit CUDA request would fail honestly (never a silent CPU "
            "fallback), and auto resolves to CPU"
        )
    else:
        reason = (
            f"torch {version} imported but the tiny CPU tensor op failed — "
            "no device claim is made"
        )
    return {
        "family": "dl",
        "engine": "torch",
        "importable": True,
        "version": version,
        "cpuAvailable": cpu_ok,
        "cudaAvailable": cuda_ok,
        "cudaBuildVersion": str(cuda_build) if cuda_build else None,
        "deviceCount": count,
        "devices": devices,
        "deviceTokens": tokens,
        "autoResolvesTo": auto_resolves,
        "reason": reason,
        "probe": (
            "torch CPU tensor operation / torch.cuda.is_available() / "
            "torch.cuda.device_count() / per-device CUDA FP32 allocation + "
            "kernel execution + synchronize + result check; optional FP16/BF16"
        ),
    }


def _lightgbm_gpu_status(error: BaseException | None) -> tuple[str, str]:
    """Classify the tiny ``device_type='gpu'`` probe's outcome from the
    library's own error vocabulary — the only honest way to tell a
    CPU-only lightgbm build from a GPU build with no OpenCL device
    (lightgbm exposes no compile-flag introspection at runtime)."""
    if error is None:
        return (
            "available",
            ("the device_type='gpu' probe fit trained — the installed "
             "build ran the GPU tree learner"),
        )
    message = str(error)
    if "was not enabled" in message or "GPU Tree Learner" in message:
        return (
            "unavailable",
            "the installed build is CPU-only (GPU Tree Learner is not enabled)",
        )
    if "OpenCL" in message:
        return (
            "build-only",
            ("the build carries the GPU tree learner but no OpenCL device "
             "answered"),
        )
    return (
        "probe-failed",
        f"the GPU probe failed with {type(error).__name__}",
    )


def _lightgbm_gpu_block() -> dict:
    try:
        import lightgbm
    except Exception as exc:  # noqa: BLE001 — the absence is the answer
        return {
            "name": "lightgbm",
            "importable": False,
            "version": None,
            "gpuSupport": "absent",
            "reason": (
                f"lightgbm is not importable ({type(exc).__name__}) — no "
                "claim is made"
            ),
            "probe": "import lightgbm",
        }
    x, y = _boost_probe_xy()
    try:
        lightgbm.train(
            {
                "objective": "binary",
                "device_type": "gpu",
                "verbose": -1,
                "min_data_in_bin": 1,
                "min_data_in_leaf": 1,
                "num_leaves": 2,
                "max_bin": 8,
            },
            lightgbm.Dataset(x, label=y),
            num_boost_round=1,
        )
        error: BaseException | None = None
    except Exception as exc:  # noqa: BLE001 — the failure IS the answer
        error = exc
    status, reason = _lightgbm_gpu_status(error)
    return {
        "name": "lightgbm",
        "importable": True,
        "version": str(getattr(lightgbm, "__version__", "") or ""),
        "gpuSupport": status,
        "reason": reason,
        "probe": (
            "one lightgbm.train(device_type='gpu') fit over 8 rows, "
            "1 tree — the error vocabulary separates a CPU-only build "
            "from a GPU build with no OpenCL device"
        ),
    }


def _xgboost_gpu_block() -> dict:
    """xgboost: the build's own claim (``build_info``) AND a bounded
    one-tree ``device='cuda'`` fit.  The fit is the honest half — on a
    GPU-less host xgboost does NOT raise; it warns ("No visible GPU is
    found, setting device to CPU") and silently runs on the CPU, so the
    warnings are captured and any GPU-related one means the cuda lane
    did not actually run."""
    try:
        import xgboost
    except Exception as exc:  # noqa: BLE001 — the absence is the answer
        return {
            "name": "xgboost",
            "importable": False,
            "version": None,
            "gpuSupport": "absent",
            "reason": (
                f"xgboost is not importable ({type(exc).__name__}) — no "
                "claim is made"
            ),
            "probe": "import xgboost",
        }
    version = str(getattr(xgboost, "__version__", "") or "")
    build_cuda: bool | None = None
    try:
        info = xgboost.build_info()
        if isinstance(info, dict):
            build_cuda = bool(info.get("USE_CUDA", False))
    except Exception:  # noqa: BLE001 — old builds expose no build_info
        build_cuda = None
    base = {
        "name": "xgboost",
        "importable": True,
        "version": version,
        "probe": (
            "xgboost.build_info() + one XGBClassifier(device='cuda') fit "
            "over 8 rows, 1 tree (warnings captured — xgboost silently "
            "falls back to CPU on a GPU-less host)"
        ),
    }
    build_claim = (
        "the build itself reports USE_CUDA=true"
        if build_cuda
        else (
            "the build itself reports USE_CUDA=false"
            if build_cuda is False
            else "the build exposes no build_info claim"
        )
    )
    if build_cuda is False:
        return {
            **base,
            "gpuSupport": "unavailable",
            "reason": (
                "the installed build reports USE_CUDA=false "
                "(xgboost.build_info()) — CPU-only build"
            ),
        }
    x, y = _boost_probe_xy()
    try:
        with warnings.catch_warnings(record=True) as caught:
            warnings.simplefilter("always")
            model = xgboost.XGBClassifier(
                device="cuda", n_estimators=1, max_depth=1
            )
            model.fit(x, y)
        fallback = [
            str(entry.message)
            for entry in caught
            if "gpu" in str(entry.message).lower()
            or "cuda" in str(entry.message).lower()
        ]
    except Exception as exc:  # noqa: BLE001 — the failure IS the answer
        return {
            **base,
            "gpuSupport": "build-only" if build_cuda else "probe-failed",
            "reason": (
                f"the device='cuda' probe fit raised {type(exc).__name__} "
                f"({build_claim})"
            ),
        }
    if fallback:
        return {
            **base,
            "gpuSupport": "build-only",
            "reason": (
                "the device='cuda' probe fit completed only by falling "
                "back to CPU (xgboost reported a GPU/CUDA fallback; "
                f"{build_claim}) — no CUDA device "
                "ran the fit"
            ),
        }
    return {
        **base,
        "gpuSupport": "available",
        "reason": (
            "the device='cuda' probe fit ran with no CPU-fallback warning "
            f"({build_claim})"
        ),
    }


def _catboost_gpu_block() -> dict:
    """catboost: the library's own ``get_gpu_device_count()`` — the
    measured count, never an assumption."""
    try:
        import catboost
        from catboost.utils import get_gpu_device_count
    except Exception as exc:  # noqa: BLE001 — the absence is the answer
        return {
            "name": "catboost",
            "importable": False,
            "version": None,
            "gpuSupport": "absent",
            "reason": (
                f"catboost is not importable ({type(exc).__name__}) — no "
                "claim is made"
            ),
            "probe": "import catboost",
        }
    try:
        count = int(get_gpu_device_count())
    except Exception as exc:  # noqa: BLE001 — the failure IS the answer
        return {
            "name": "catboost",
            "importable": True,
            "version": str(getattr(catboost, "__version__", "") or ""),
            "gpuSupport": "probe-failed",
            "reason": (
                f"catboost's own get_gpu_device_count() raised "
                f"{type(exc).__name__}"
            ),
            "probe": "catboost.utils.get_gpu_device_count()",
        }
    if count > 0:
        status = "available"
        reason = f"catboost's own get_gpu_device_count() returned {count}"
    else:
        status = "unavailable"
        reason = (
            "catboost's own get_gpu_device_count() returned 0 — no GPU "
            "device for the GPU task type"
        )
    return {
        "name": "catboost",
        "importable": True,
        "version": str(getattr(catboost, "__version__", "") or ""),
        "gpuSupport": status,
        "reason": reason,
        "probe": "catboost.utils.get_gpu_device_count()",
    }


def _boosting_device_block() -> dict:
    """The boosting family's measured per-engine GPU report.  The ML
    train route constructs the boosting estimators CPU-first (a device
    parameter reaches them only through the ``model_params``
    passthrough), so the honest frontend surface over this block is a
    read-only note — never a fake GPU selector."""
    with _BOOSTING_PROBE_LOCK:
        engines = [
            _xgboost_gpu_block(),
            _lightgbm_gpu_block(),
            _catboost_gpu_block(),
        ]
    gpu_enabled = any(row["gpuSupport"] == "available" for row in engines)
    return {
        "family": "boosting",
        "gpuEnabled": gpu_enabled,
        "engines": engines,
        "note": (
            "Every row is a runtime measurement on this host (the "
            "library's own build report where it exposes one, plus a "
            "bounded one-tree GPU probe) — never an assumption. "
            "'available' means the probe actually ran on the GPU; "
            "'build-only' means the build carries GPU code but no device "
            "answered. The ML train route constructs the boosting "
            "estimators CPU-first, so the boosting forms render this "
            "block as a read-only Compute note — a device selector here "
            "would offer a choice the route does not wire."
        ),
    }


def _docking_device_block() -> dict:
    """The docking family's engine report: the repo's own integrated
    engine set, each measured with the same locate/launch probe the
    ``/docking/engines`` catalog runs.  None of the integrated engines
    has a GPU execution mode (AutoDock-GPU is NOT integrated) — stated
    exactly, never papered over with a fake option."""
    # R463: the engine registry moved with the catalog machinery into
    # the application layer (the owning module, one source — the same
    # class as the NETWORKS registry the dl lane rides).
    from pharmaml.application.docking import ENGINES
    from pharmaml.docking.workflow import engine_argv

    engines: list[dict] = []
    for name in ENGINES:
        launchable = False
        boundary = None
        try:
            engine_argv(name, None)
            launchable = True
        except Exception as exc:  # noqa: BLE001 — the boundary is the answer
            boundary = type(exc).__name__
        engines.append(
            {
                "name": name,
                "gpuCapable": False,
                "availableOnHost": launchable,
                "note": (
                    "CPU docking engine — no GPU execution mode"
                    + (
                        ""
                        if launchable
                        else f"; not launchable on this host: {boundary}"
                    )
                ),
            }
        )
    return {
        "family": "docking",
        "gpuEnabled": False,
        "engines": engines,
        "gpuCapableEngines": [],
        "note": (
            "None of this toolkit's integrated docking engines (vina, "
            "autogrid4, autodock4) has a GPU execution mode, and "
            "AutoDock-GPU is NOT integrated — so no GPU option exists for "
            "docking on any host and none is offered. availableOnHost per "
            "engine is the same locate/launch measurement "
            "GET /api/v1/docking/engines runs."
        ),
    }


_COMPUTE_SCOPE = {
    # camelCase by this lane's own contract (the whole answer is
    # camelCase — the "not_implemented" house vocabulary is rendered
    # here as "notImplemented" so the frontend mirrors one case).
    "implemented": [
        (
            "the DL family's measured device report (torch import + a "
            "tiny CPU tensor op + per-device CUDA FP32 allocation/kernel "
            "execution/synchronization/result checks; only passing device "
            "indices are offered, with per-device VRAM and precision probes)"
        ),
        (
            "the boosting family's measured per-engine GPU report "
            "(xgboost's own build_info + a bounded one-tree "
            "device='cuda' fit with the CPU-fallback warnings captured; "
            "lightgbm's bounded one-tree device_type='gpu' fit; "
            "catboost's own get_gpu_device_count)"
        ),
        (
            "the docking family's engine report (the repo's own "
            "integrated set — vina, autogrid4, autodock4 — each with the "
            "same locate/launch probe the /docking/engines catalog runs; "
            "no integrated engine has a GPU mode)"
        ),
    ],
    "notImplemented": [
        (
            "non-CUDA device tokens for DL (mps/xpu): the train route's "
            "own vocabulary is auto|cpu|cuda and no wider token is "
            "invented here"
        ),
        (
            "a boosting/docking GPU device selector: the measured report "
            "drives a read-only note (the routes wire no GPU parameter "
            "for these families — a selector would be the fake option "
            "R16 forbids)"
        ),
    ],
    "note": (
        "Every claim in this answer is measured at runtime on this host, "
        "never assumed. The measurement runs once per backend process "
        "(the first query — measuredAt carries the moment); a restart "
        "re-measures. CPU-only hosts are the designed state, not a "
        "degraded one: absent GPU options stay absent, never disabled "
        "pretenders."
    ),
}

#: the once-per-process measured report (None until the first query).
_compute_report_cache: dict | None = None


def _compute_devices_report() -> dict:
    """Build the R16 capability report — once per backend process; the
    hardware and the installed builds do not change under a running
    process, and ``measuredAt`` states the moment of measurement."""
    global _compute_report_cache
    if _compute_report_cache is not None:
        return _compute_report_cache
    report = {
        "backend": {"name": "pharmaml", "version": pharmaml.__version__},
        "measuredAt": datetime.now(timezone.utc).isoformat(),
        "computeDevices": {
            "dl": _dl_device_block(),
            "boosting": _boosting_device_block(),
            "docking": _docking_device_block(),
        },
        "scope": _COMPUTE_SCOPE,
    }
    _compute_report_cache = report
    return report


@router.get("/compute-devices")
def compute_devices() -> dict:
    """part26 R16 — the capability-aware compute-device report.

    The honest evidence lane every device control renders from: the
    measured per-family device options (camelCase keys by contract —
    the frontend's R16 lane consumes this answer directly).  A GPU
    option appears only where a runtime measurement says one runs; a
    CUDA-less host gets exactly that statement, never a fake selector.
    """
    return _compute_devices_report()


# ---------------------------------------------------------------------------
# part27 Phase 8 (r603 — the thirty-rounds firing) — the ComputeScheduler
# read-only state lane: the live budget readout the Performance
# Monitoring panel and any honest UI surface render from.  One GET,
# camelCase keys by the R16 contract convention.


@router.get("/compute-scheduler")
def compute_scheduler_state(request: Request) -> dict:
    """part27 Phase 8 — the central compute lane's live budget state.

    The global worker/native-thread/RAM budgets, what is in use right
    now, and the admission telemetry history (requested vs admitted
    workers per job, every clamp advisory verbatim).  When the backend
    runs WITHOUT the scheduler wired (the standalone library lane),
    the answer says exactly that — an honest ``enabled: false``, never
    a fabricated budget.
    """
    scheduler = getattr(request.app.state, "compute_scheduler", None)
    if scheduler is None:
        return {
            "enabled": False,
            "note": (
                "The central ComputeScheduler is not wired on this "
                "backend instance; the per-job parallelism policy "
                "(ml.parallelism) still governs training workers."
            ),
            "measuredAt": datetime.now(timezone.utc).isoformat(),
        }
    state = scheduler.state()
    return {
        "enabled": True,
        "measuredAt": datetime.now(timezone.utc).isoformat(),
        "workerBudget": {
            "maxTotalWorkers": state["max_total_workers"],
            "inUse": state["workers_in_use"],
            "free": state["workers_free"],
        },
        "nativeThreadBudget": {
            "maxTotalThreads": state["max_native_threads"],
            "inUse": state["native_threads_in_use"],
            "free": state["native_threads_free"],
        },
        "ramBudget": {
            "budgetBytes": state["ram_budget_bytes"],
            "inUseBytes": state["ram_in_use_bytes"],
            "freeBytes": state["ram_free_bytes"],
        },
        "liveJobs": state["live_jobs"],
        "admissions": scheduler.telemetry()[-20:],
    }


_PREFLIGHT_ITEMS = (
    ("rdkit", "RDKit", "Chemistry and ML", ["chem", "ml", "pkpd", "docking", "md", "generative"]),
    ("meeko", "Meeko", "Docking ligand preparation", ["docking"]),
    ("torch", "PyTorch", "Deep learning and neural generative models", ["dl", "semi-supervised", "generative", "ml"]),
    ("matplotlib", "Matplotlib", "Figures and report export", ["visualization", "pkpd", "md", "docking"]),
    ("selfies", "SELFIES", "SELFIES generative encoding", ["generative"]),
    ("MDAnalysis", "MDAnalysis", "MD trajectory file loading", ["md"]),
)


def _module_present(name: str) -> bool:
    import importlib.util

    try:
        return importlib.util.find_spec(name) is not None
    except (ImportError, ValueError):
        return False


@router.post("/shutdown", status_code=202)
def system_shutdown(request: Request) -> dict:
    """Ask the loopback backend to stop gracefully (the host's close lane).

    The Tauri sidecar supervisor calls this endpoint with the session
    token when the desktop app closes or restarts the backend, so the
    backend runs the SAME envelope-first graceful shutdown the signal
    lanes run (the shutdown envelope reaches open WebSocket clients
    first, the JobManager drains, the process exits 0) instead of
    burning the supervisor's forced-kill window on a healthy sidecar.

    Only the loopback runner (``pharmaml.api.server.serve``) arms the
    stop callback; an embedded app created by ``create_app`` answers
    HTTP 503 with that reason (never a silent no-op).  Authentication,
    loopback Host and Origin are enforced by the same route guard as
    every other REST call — no anonymous client can stop the backend.
    """
    callback = getattr(request.app.state, "request_shutdown", None)
    if callback is None:
        raise HTTPException(
            status_code=503,
            detail=(
                "this backend instance has no shutdown lane — the "
                "shutdown request is served only by the loopback runner "
                "(pharmaml.api.server.serve), never by an embedded app"
            ),
        )
    callback()
    return {
        "status": "shutting_down",
        "note": (
            "the graceful shutdown begins now: the shutdown envelope "
            "reaches open WebSocket clients first, then the JobManager "
            "drains and the process exits 0"
        ),
    }


@router.get("/preflight")
def preflight() -> dict:
    """Report optional dependencies and docking engines missing on this host.

    Pure metadata probes: never imports the heavy wheels, never fails the
    request. The client shows the list before a stage fails at run time.
    """
    missing: list[dict] = []
    for module, label, purpose, workspaces in _PREFLIGHT_ITEMS:
        if not _module_present(module):
            missing.append(
                {
                    "id": module,
                    "label": label,
                    "purpose": purpose,
                    "workspaces": list(workspaces),
                }
            )
    docking_missing: list[str] = []
    docking_launchable: list[str] = []
    try:
        from pharmaml.application.docking import engine_catalog

        for entry in engine_catalog():
            if entry.get("launchable"):
                docking_launchable.append(str(entry["name"]))
            else:
                docking_missing.append(str(entry["name"]))
    except Exception as exc:  # noqa: BLE001 — a probe failure is reported, not raised
        logging.getLogger(__name__).debug(
            "preflight docking engine catalog probe failed: %s", exc
        )
    return {
        "ready": not missing and not docking_missing,
        "missing": missing,
        "docking": {
            "launchable": docking_launchable,
            "missing": docking_missing,
        },
        "checked_at": datetime.now(timezone.utc).isoformat(),
    }
