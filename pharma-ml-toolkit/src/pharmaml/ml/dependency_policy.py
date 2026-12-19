"""The dependency policy — part25 Phase 12 (items 69–75): reuse first.

The master prompt's Phase-12 text is a governance clause, not a feature
ask: the scientific stack the toolkit already ships (NumPy, pandas,
SciPy, scikit-learn, matplotlib, PyTorch) is THE stack; every new name
must earn its place through an optional extra, a lazy import, a
license/SBOM record, a build-size note and missing-dependency tests
(item 75); and three finance/econometrics packages (arch,
PyPortfolioOpt, vectorbt) are named as out-of-scope for the core
(item 73).  This module is that policy made executable:

* :data:`CORE_STACK` + :func:`core_stack_report` (item 69) — the six
  reused foundations, each verified importable, its live version
  read, and its import name proven to resolve to exactly ONE
  installed distribution (the no-duplicate-install proof: a vendored
  second copy or a shadowing fork would show as two).
* :data:`OPTIONAL_EXTRAS` + :func:`optional_extra_available` /
  :func:`require_optional_extra` (items 70–72) — the four evaluated
  candidates, each carrying its extra name, its install hint, its
  admission gate (the benchmark/evidence bar) and its scoping rule:
  polars for lazy/streaming large data ONLY, never a DataFrame
  migration (item 70); numba for profiled hot loops only, after the
  benchmark, with the first-run compile + Windows packaging caveats
  carried (item 71); statsmodels for inference/diagnostics/GLM/time
  series (item 72a); CVXPY for REAL constrained optimization only,
  behind a solver/license check (item 72b).
* :data:`FORBIDDEN_CORE` + :func:`forbidden_core_report` (item 73) —
  arch, PyPortfolioOpt and vectorbt must never appear in the core
  dependency surfaces (pyproject ``[project.dependencies]``, the
  Windows installer requirements, the shipped SBOM).
* :data:`BOOSTING_STACK` + :func:`boosting_thread_policy_report`
  (item 74) — the existing XGBoost/LightGBM/CatBoost surface reused
  (never re-installed): the native thread policy (every estimator's
  thread control honours the resolved effective count, no
  oversubscription) and the portable DLL smoke (a tiny fit proves the
  native shared objects load; the Windows CI lane is the full DLL
  gate).
* :data:`NEW_DEPENDENCY_CHECKLIST` + :func:`new_dependency_checklist`
  (item 75) — the five admission gates every future dependency name
  must pass, returned as the checklist a reviewer signs.
* :func:`dependency_policy_report` — the consolidated audit: the core
  reuse proof, the extras declarations, the forbidden scan, the
  booster policy, all in one report dict.

The honest scope, stated once: this module POLICIES dependencies, it
never installs them.  Importing it stays stdlib-only (the six core
names are imported lazily inside the report functions — the module is
safe to import in a dependency-free environment, where the report
degrades to the honest "not installed" findings).

Examples
--------
>>> from pharmaml.ml.dependency_policy import (
...     CORE_STACK, FORBIDDEN_CORE, NEW_DEPENDENCY_CHECKLIST,
...     OPTIONAL_EXTRAS, new_dependency_checklist,
... )
>>> sorted(CORE_STACK)
['matplotlib', 'numpy', 'pandas', 'scikit-learn', 'scipy', 'torch']
>>> sorted(FORBIDDEN_CORE)
['PyPortfolioOpt', 'arch', 'vectorbt']
>>> [gate.key for gate in NEW_DEPENDENCY_CHECKLIST]
['optional_extra', 'lazy_import', 'license_sbom', 'build_size', 'missing_dep_tests']
>>> sorted(OPTIONAL_EXTRAS)
['cvxpy', 'numba', 'polars', 'statsmodels']
>>> new_dependency_checklist("polars")[0].key
'optional_extra'
>>> report = new_dependency_checklist("some-future-name")
>>> len(report), all(g.passed is None for g in report)
(5, True)
"""

from __future__ import annotations

import importlib
import importlib.metadata
import importlib.util
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from pharmaml.exceptions import DependencyError

__all__ = [
    "BOOSTING_STACK",
    "CORE_STACK",
    "FORBIDDEN_CORE",
    "NEW_DEPENDENCY_CHECKLIST",
    "OPTIONAL_EXTRAS",
    "CoreStackEntry",
    "DependencyGate",
    "OptionalExtraEntry",
    "boosting_thread_policy_report",
    "core_stack_report",
    "dependency_policy_report",
    "forbidden_core_report",
    "new_dependency_checklist",
    "optional_extra_available",
    "require_optional_extra",
]


# --------------------------------------------------------------------------- #
# item 69 — the reused scientific stack (no duplicate installs)
# --------------------------------------------------------------------------- #


@dataclass(frozen=True)
class CoreStackEntry:
    """One reused foundation: import name, distribution name, role, license."""

    import_name: str
    distribution: str
    role: str
    license: str


#: The six foundations the toolkit reuses (item 69) — the ONLY scientific
#: stack the core may import eagerly.  Every other name in the file is an
#: optional extra behind a lazy import.
CORE_STACK: dict[str, CoreStackEntry] = {
    "numpy": CoreStackEntry(
        import_name="numpy",
        distribution="numpy",
        role="the array substrate every numeric surface stands on",
        license="BSD-3-Clause",
    ),
    "pandas": CoreStackEntry(
        import_name="pandas",
        distribution="pandas",
        role="the labelled-table layer (DataFrames, the I/O lanes)",
        license="BSD-3-Clause",
    ),
    "scipy": CoreStackEntry(
        import_name="scipy",
        distribution="scipy",
        role="the scientific functions (stats, optimize, interpolate)",
        license="BSD-3-Clause AND Apache-2.0",
    ),
    "scikit-learn": CoreStackEntry(
        import_name="sklearn",
        distribution="scikit-learn",
        role="the classical ML estimators + model selection",
        license="BSD-3-Clause",
    ),
    "matplotlib": CoreStackEntry(
        import_name="matplotlib",
        distribution="matplotlib",
        role="the plotting backend (the reports extra pins it)",
        license="PSF-2.0 AND MIT",
    ),
    "torch": CoreStackEntry(
        import_name="torch",
        distribution="torch",
        role="the deep-learning tensors + autograd (the deep extra)",
        license="BSD-3-Clause",
    ),
}


def _installed_distributions_providing(import_name: str) -> list[str]:
    """Every installed distribution that provides ``import_name``.

    The no-duplicate-install probe: a vendored second copy or a
    shadowing fork of the same import name shows up as more than one
    provider.  (This walks the installed metadata, not ``sys.path``
    file names — a namespace package is still one provider.)
    """
    providers: list[str] = []
    try:
        for dist in importlib.metadata.distributions():
            files = dist.files or []
            top: set[str] = set()
            try:
                name = dist.metadata["Name"] if dist.metadata is not None else None
            except KeyError:  # pragma: no cover - unnamed dists skip
                name = None
            for f in files:
                parts = str(f).split("/", 1)
                if len(parts) == 2 and not parts[0].endswith(".egg-info"):
                    top.add(parts[0])
            if name and (import_name in top or name.lower() == import_name.lower()):
                providers.append(name)
    except Exception:  # noqa: BLE001 - broken metadata environments degrade honestly
        return []
    return sorted(set(providers))


def core_stack_report() -> dict[str, Any]:
    """Audit the six reused foundations (item 69), live.

    For each: importable (find_spec, no import), the live version when
    installed, and the duplicate-install verdict — the import name must
    resolve to exactly one installed distribution (the expected one).
    """
    findings: dict[str, Any] = {}
    for key, entry in CORE_STACK.items():
        spec = importlib.util.find_spec(entry.import_name)
        providers = _installed_distributions_providing(entry.import_name)
        installed = spec is not None
        version: str | None = None
        if installed:
            try:
                version = importlib.metadata.version(entry.distribution)
            except importlib.metadata.PackageNotFoundError:  # pragma: no cover
                version = None
        duplicates = [p for p in providers if p.lower() != entry.distribution.lower()]
        findings[key] = {
            "import_name": entry.import_name,
            "distribution": entry.distribution,
            "role": entry.role,
            "license": entry.license,
            "installed": installed,
            "version": version,
            "providers": providers,
            "duplicate_install": bool(duplicates or len(providers) > 1),
        }
    findings["_verdict"] = {
        "reused": sorted(CORE_STACK),
        "all_installed": all(
            findings[k]["installed"] for k in CORE_STACK  # type: ignore[index]
        ),
        "no_duplicates": not any(
            findings[k]["duplicate_install"] for k in CORE_STACK  # type: ignore[index]
        ),
    }
    return findings


# --------------------------------------------------------------------------- #
# items 70–72 — the optional extras, each behind its admission gate
# --------------------------------------------------------------------------- #


@dataclass(frozen=True)
class OptionalExtraEntry:
    """One optional extra: the install hint, the gates, the scoping rule."""

    extra: str
    import_name: str
    purpose: str
    admission_gate: str
    scoping_rule: str
    license: str
    note: str = ""


#: The four evaluated candidates (items 70–72).  None is a core
#: dependency; each is an optional extra whose surface imports lazily
#: and answers the typed :class:`~pharmaml.exceptions.DependencyError`
#: with its pip hint when the wheel is absent.
OPTIONAL_EXTRAS: dict[str, OptionalExtraEntry] = {
    "polars": OptionalExtraEntry(
        extra="polars",
        import_name="polars",
        purpose="lazy / streaming frames for datasets too large for pandas",
        admission_gate=(
            "a workload benchmark on a REAL oversized dataset showing the "
            "pandas path failing (memory/time) where the polars lazy path "
            "succeeds — recorded before the surface lands"
        ),
        scoping_rule=(
            "the lazy/streaming lane ONLY: migrating the toolkit's "
            "DataFrames to polars is forbidden (item 70) — pandas stays "
            "the table layer everywhere else"
        ),
        license="MIT",
    ),
    "numba": OptionalExtraEntry(
        extra="numba",
        import_name="numba",
        purpose="JIT-compiled hot loops",
        admission_gate=(
            "a profile showing the loop dominates a real workload, then a "
            "before/after benchmark (item 71) — never a speculative speedup"
        ),
        scoping_rule=(
            "profiled hot loops only; the first-run JIT compile cost is "
            "stated in the surface's docs and the Windows packaging note "
            "(the frozen app pre-compiles or warms the cache at startup)"
        ),
        license="BSD-2-Clause",
        note=(
            "already in the release SBOM as a shap runtime dependency "
            "(numba + llvmlite); the extra covers DIRECT toolkit use"
        ),
    ),
    "statsmodels": OptionalExtraEntry(
        extra="statsmodels",
        import_name="statsmodels",
        purpose="inferential statistics, diagnostics, GLM, time series",
        admission_gate=(
            "a statistical surface the scipy-based modules genuinely lack "
            "(item 72) — e.g. a GLM family or an ACF/PACF diagnostic the "
            "toolkit cannot compute today"
        ),
        scoping_rule=(
            "inferential/diagnostic lanes only; the existing scipy-based "
            "t-tests/ANOVA/normality surfaces (ml/stats, ml/inferential, "
            "ml/formula) stay scipy and are never rewritten on statsmodels"
        ),
        license="BSD-3-Clause",
    ),
    "cvxpy": OptionalExtraEntry(
        extra="cvxpy",
        import_name="cvxpy",
        purpose="real constrained optimization problems",
        admission_gate=(
            "a REAL constrained-optimization workload (item 72) where "
            "scipy.optimize fails or is the wrong tool, AND a solver/"
            "license review recorded (the default solvers' licenses are "
            "checked before the surface ships)"
        ),
        scoping_rule=(
            "constrained optimization only; unconstrained fits stay "
            "scipy/sklearn; the solver must be selectable and its license "
            "stated in the surface's docs"
        ),
        license="Apache-2.0",
    ),
}


def optional_extra_available(name: str) -> bool:
    """Probe an optional extra with ``find_spec`` (no import, no cost)."""
    entry = OPTIONAL_EXTRAS.get(name)
    if entry is None:
        return False
    return importlib.util.find_spec(entry.import_name) is not None


def require_optional_extra(name: str) -> Any:
    """Lazily import an optional extra or raise the typed, actionable error.

    The lazy-import contract every optional surface uses (item 75):
    the heavy import happens INSIDE the calling function, never at
    module import time, and the missing-wheel case raises
    :class:`~pharmaml.exceptions.DependencyError` carrying the exact
    pip command.
    """
    entry = OPTIONAL_EXTRAS.get(name)
    if entry is None:
        raise DependencyError(
            f"unknown optional extra {name!r} "
            f"(one of {sorted(OPTIONAL_EXTRAS)})"
        )
    try:
        return importlib.import_module(entry.import_name)
    except ImportError as exc:
        raise DependencyError(_extra_install_hint(name)) from exc


def _extra_install_hint(name: str) -> str:
    return (
        f"the {name} surface requires the {name} package — from the "
        f"toolkit package root run: "
        f"python -m pip install -e '.[{name}]'"
    )


# --------------------------------------------------------------------------- #
# item 73 — the forbidden-core list (finance/econometrics domains)
# --------------------------------------------------------------------------- #


#: Packages whose domain (finance/econometrics) is out of scope for a
#: pharma ML toolkit's core (item 73): never in pyproject's core
#: dependencies, the Windows installer requirements, or the SBOM.
FORBIDDEN_CORE: dict[str, str] = {
    "arch": "ARCH/GARCH volatility models — econometrics",
    "PyPortfolioOpt": "portfolio optimization — finance",
    "vectorbt": "backtesting — finance",
}

# the distribution names as they appear in requirement lines (case-
# insensitive match handles pyportfolioopt-style spellings)
_FORBIDDEN_PATTERN = re.compile(
    r"^\s*(" + "|".join(re.escape(n) for n in FORBIDDEN_CORE) + r")\b",
    re.IGNORECASE,
)


def forbidden_core_report(
    pyproject_text: str | None = None,
    installer_requirements_text: str | None = None,
    sbom_component_names: list[str] | None = None,
) -> dict[str, Any]:
    """Scan the core dependency surfaces for the forbidden names.

    The three surfaces default to the real files when the caller does
    not pass texts (the pyproject core section, the Windows installer
    requirements, the shipped SBOM component list); the optional
    arguments exist so tests can scan fixtures directly.
    """
    if pyproject_text is None:
        pyproject_text = _read_repo_text(
            Path(__file__).resolve().parents[3] / "pyproject.toml"
        )
    if installer_requirements_text is None:
        installer_requirements_text = _read_repo_text(
            Path(__file__).resolve().parents[3]
            / "packaging"
            / "windows"
            / "installer-requirements.txt"
        )
    if sbom_component_names is None:
        sbom_component_names = _sbom_component_names()

    # the pyproject CORE dependencies: the lines of [project.dependencies]
    # (the optional-dependencies tables are exempt — but the forbidden
    # three are not declared anywhere, item 73 says core)
    core_lines = _pyproject_core_dependency_lines(pyproject_text)

    hits: dict[str, list[str]] = {name: [] for name in FORBIDDEN_CORE}
    for surface, lines in (
        ("pyproject.core", core_lines),
        ("installer-requirements", [
            ln for ln in installer_requirements_text.splitlines()
        ]),
        ("sbom", list(sbom_component_names)),
    ):
        for line in lines:
            match = _FORBIDDEN_PATTERN.match(str(line))
            if match:
                hits[match.group(1)].append(surface)
    # the SBOM match is exact-name (component lists carry bare names)
    for name in FORBIDDEN_CORE:
        for component in sbom_component_names:
            if str(component).lower() == name.lower():
                hits[name].append("sbom")

    return {
        "forbidden": dict(FORBIDDEN_CORE),
        "hits": {k: sorted(set(v)) for k, v in hits.items()},
        "clean": not any(hits.values()),
        "surfaces_scanned": [
            "pyproject [project.dependencies]",
            "packaging/windows/installer-requirements.txt",
            "packaging/sbom/sbom.cdx.json components",
        ],
    }


def _pyproject_core_dependency_lines(pyproject_text: str) -> list[str]:
    """The lines inside ``[project.dependencies]`` (comments, TOML
    quotes and trailing commas stripped, so ``"arch>=5.9",`` reads
    as the requirement name ``arch``)."""
    lines: list[str] = []
    inside = False
    for raw in pyproject_text.splitlines():
        stripped = raw.strip()
        if stripped.startswith("[") and stripped.endswith("]"):
            inside = stripped == "[project.dependencies]"
            continue
        if inside and stripped and not stripped.startswith("#"):
            cleaned = stripped.strip('"').strip("'").rstrip(",").strip()
            if cleaned:
                lines.append(cleaned)
    return lines


def _read_repo_text(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8")
    except OSError:  # pragma: no cover - frozen/odd layouts degrade honestly
        return ""


def _sbom_component_names() -> list[str]:
    import json

    sbom_path = (
        Path(__file__).resolve().parents[3]
        / "packaging"
        / "sbom"
        / "sbom.cdx.json"
    )
    try:
        payload = json.loads(_read_repo_text(sbom_path))
    except (OSError, ValueError):  # pragma: no cover
        return []
    return [
        str(component.get("name", ""))
        for component in payload.get("components", [])
    ]


# --------------------------------------------------------------------------- #
# item 74 — the boosting stack reuse + the native thread policy
# --------------------------------------------------------------------------- #


#: The three gradient-boosting engines the toolkit already ships (the
#: ``boosting`` extra + the ML registry's families) — reused, never
#: re-installed (item 74).  Each row: the registry family key, the
#: import name, the thread-count parameter the toolkit passes, and the
#: native library's own env override.
BOOSTING_STACK: dict[str, dict[str, str]] = {
    "xgboost": {
        "import_name": "xgboost",
        "thread_param": "n_jobs",
        "env_override": "OMP_NUM_THREADS",
        "dll_note": "libxgboost.so/.dll rides the wheel",
    },
    "lightgbm": {
        "import_name": "lightgbm",
        "thread_param": "num_threads",
        "env_override": "OMP_NUM_THREADS",
        "dll_note": "lib_lightgbm.so/.dll rides the wheel",
    },
    "catboost": {
        "import_name": "catboost",
        "thread_param": "thread_count",
        "env_override": "CATBOOST_NUM_THREADS",
        "dll_note": "libcatboostmodel + the CUDA stubs ride the wheel",
    },
}


def boosting_thread_policy_report(*, smoke_fit: bool = True) -> dict[str, Any]:
    """The item-74 audit over the reused boosting engines.

    * import + live version of each engine (the reuse proof);
    * the thread-control verification: a tiny estimator of each family
      accepts the explicit thread count (the registry's n_jobs
      passthrough) — the no-oversubscription policy is that the
      toolkit NEVER spawns more native threads than the resolved
      effective count (``-1`` only as the user's explicit choice);
    * the DLL smoke: the tiny fit itself proves the native shared
      objects load and execute on this platform; the full Windows DLL
      matrix is the packaging CI lane's job (stated, not re-run here).
    """
    report: dict[str, Any] = {}
    for key, meta in BOOSTING_STACK.items():
        finding: dict[str, Any] = {
            "import_name": meta["import_name"],
            "thread_param": meta["thread_param"],
            "env_override": meta["env_override"],
            "dll_note": meta["dll_note"],
        }
        spec = importlib.util.find_spec(meta["import_name"])
        finding["installed"] = spec is not None
        if spec is not None:
            try:
                finding["version"] = importlib.metadata.version(meta["import_name"])
            except importlib.metadata.PackageNotFoundError:  # pragma: no cover
                finding["version"] = None
            if smoke_fit:
                finding["smoke"] = _booster_smoke_fit(key)
        report[key] = finding
    report["_policy"] = (
        "the toolkit passes the resolved effective thread count to every "
        "native engine (n_jobs / num_threads / thread_count); -1 (all "
        "cores) is only ever the user's explicit choice, never a default "
        "— the constrained-machine TerminatedWorkerError lesson; the "
        "Windows DLL matrix is the packaging CI lane's gate"
    )
    return report


def _booster_smoke_fit(engine: str) -> dict[str, Any]:
    """A tiny fit proving the native library loads and runs.

    Two rows, two features, one boosting round — the smallest fit that
    still exercises the native shared objects (the DLL smoke).  The
    claim is the RUN, not the accuracy: a one-round booster on two
    rows is not a model, and the smoke never reads its predictions as
    a quality verdict — the shape and determinism are the evidence.
    """
    import numpy as np

    x = np.array([[0.0, 1.0], [1.0, 0.0]])
    y = np.array([0, 1])
    try:
        if engine == "xgboost":
            import xgboost as xgb

            model = xgb.XGBClassifier(
                n_estimators=1, max_depth=1, n_jobs=1, verbosity=0
            )
            model.fit(x, y)
            preds = model.predict(x).tolist()
        elif engine == "lightgbm":
            import lightgbm as lgb

            model = lgb.LGBMClassifier(
                n_estimators=1, max_depth=1, num_threads=1, verbosity=-1
            )
            model.fit(x, y)
            # the asarray narrowing: the lightgbm stub's predict union
            # (ndarray | Any | list) has no .tolist on its list arm -- the
            # asarray no-op on the real ndarray keeps behaviour identical
            # while satisfying the strict checker
            preds = np.asarray(model.predict(x)).tolist()
        else:  # catboost
            from catboost import CatBoostClassifier

            model = CatBoostClassifier(
                iterations=1, depth=1, thread_count=1, verbose=False
            )
            model.fit(x, y)
            preds = model.predict(x).astype(int).ravel().tolist()
        return {"ok": True, "predictions": preds, "threads": 1}
    except Exception as exc:  # noqa: BLE001 - the honest failure, never a silent pass
        return {"ok": False, "error": f"{type(exc).__name__}: {exc}"[:200]}


# --------------------------------------------------------------------------- #
# item 75 — the new-dependency checklist
# --------------------------------------------------------------------------- #


@dataclass(frozen=True)
class DependencyGate:
    """One admission gate: its key, the rule, and the reviewer's verdict.

    ``passed`` is ``None`` until evidence lands — an unproven gate is
    never counted as passed (the honest-ledger rule).
    """

    key: str
    rule: str
    passed: bool | None = None
    evidence: str = ""


#: The five admission gates every new dependency must pass (item 75).
NEW_DEPENDENCY_CHECKLIST: tuple[DependencyGate, ...] = (
    DependencyGate(
        key="optional_extra",
        rule=(
            "declared in pyproject [project.optional-dependencies] under a "
            "named extra — never in [project.dependencies] (the core stays "
            "the six reused foundations)"
        ),
    ),
    DependencyGate(
        key="lazy_import",
        rule=(
            "imported INSIDE the calling function only; the module-level "
            "import surface never pulls it; the missing wheel raises the "
            "typed DependencyError carrying the exact pip command"
        ),
    ),
    DependencyGate(
        key="license_sbom",
        rule=(
            "license recorded in the surface's docs AND the component "
            "registers in the release SBOM when the release workflow "
            "installs it (the SBOM is the shipped inventory)"
        ),
    ),
    DependencyGate(
        key="build_size",
        rule=(
            "the build-size delta measured (the wheel's download + install "
            "footprint) and stated in the extra's pyproject comment — the "
            "frozen Windows build's size budget is explicit"
        ),
    ),
    DependencyGate(
        key="missing_dep_tests",
        rule=(
            "tests cover the absent-wheel path (the DependencyError with "
            "the pip hint) and the present-wheel path — the surface works "
            "honestly in dependency-free and full environments alike"
        ),
    ),
)


def new_dependency_checklist(name: str) -> list[DependencyGate]:
    """The item-75 checklist for a candidate dependency name.

    All five gates start unproven (``passed=None``) — the reviewer
    fills each with evidence; an unproven gate is never a pass.
    """
    if not name or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", name):
        raise ValueError(
            f"dependency name must be a package name, got {name!r}"
        )
    return [
        DependencyGate(key=gate.key, rule=gate.rule)
        for gate in NEW_DEPENDENCY_CHECKLIST
    ]


# --------------------------------------------------------------------------- #
# the consolidated audit
# --------------------------------------------------------------------------- #


def dependency_policy_report(*, smoke_fit: bool = False) -> dict[str, Any]:
    """The full Phase-12 audit: core reuse, extras, forbidden, boosters.

    The booster smoke fit is off by default in the consolidated report
    (it fits three native models); the dedicated
    :func:`boosting_thread_policy_report` call runs it.
    """
    return {
        "phase": "part25 Phase 12 (items 69-75)",
        "core_stack": core_stack_report(),
        "optional_extras": {
            name: {
                "extra": entry.extra,
                "purpose": entry.purpose,
                "admission_gate": entry.admission_gate,
                "scoping_rule": entry.scoping_rule,
                "license": entry.license,
                "note": entry.note,
                "installed": optional_extra_available(name),
            }
            for name, entry in OPTIONAL_EXTRAS.items()
        },
        "forbidden_core": forbidden_core_report(),
        "boosting_stack": boosting_thread_policy_report(smoke_fit=smoke_fit),
        "new_dependency_checklist": [
            gate.key for gate in NEW_DEPENDENCY_CHECKLIST
        ],
    }
