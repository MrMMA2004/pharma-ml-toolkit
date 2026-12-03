"""part25 Phase-12 (items 69–75) — the dependency policy, tested.

The reuse-first policy is not prose: every clause is executable here.

* item 69: the six reused foundations import, report versions, and
  resolve to exactly ONE installed distribution each (the
  no-duplicate-install proof); the pyproject core carries them and
  never the optional extras.
* items 70–72: the four optional extras are declared in pyproject,
  carry their admission gates + scoping rules, and honour the
  lazy-import contract (the typed DependencyError with the exact pip
  command when the wheel is absent — simulated, never
  environment-dependent).
* item 73: arch / PyPortfolioOpt / vectorbt are absent from every
  core surface (the real pyproject, the Windows installer
  requirements, the shipped SBOM) — and the scanner demonstrably
  CATCHES them in a poisoned fixture.
* item 74: the three boosting engines import, report versions, and
  pass the tiny-fit DLL smoke at an explicit thread count of 1 (the
  thread-control parameters are exercised by the fit itself).
* item 75: the five-gate checklist, unproven by default, with the
  name validation.

No mocks over the real surfaces: the report functions run against the
live tree and the live venv.
"""

from __future__ import annotations

from pathlib import Path

import pytest
import tomllib

from pharmaml.exceptions import DependencyError
from pharmaml.ml.dependency_policy import (
    BOOSTING_STACK,
    CORE_STACK,
    FORBIDDEN_CORE,
    NEW_DEPENDENCY_CHECKLIST,
    OPTIONAL_EXTRAS,
    boosting_thread_policy_report,
    core_stack_report,
    dependency_policy_report,
    forbidden_core_report,
    new_dependency_checklist,
    optional_extra_available,
    require_optional_extra,
)

TOOLKIT_ROOT = Path(__file__).resolve().parent.parent
PYPROJECT = TOOLKIT_ROOT / "pyproject.toml"


def _pyproject() -> dict:
    return tomllib.loads(PYPROJECT.read_text(encoding="utf-8"))


def _core_dependency_names() -> list[str]:
    deps = _pyproject()["project"]["dependencies"]
    return [d.split(">")[0].split("<")[0].split("=")[0].split("!")[0].strip() for d in deps]


class TestItem69CoreReuse:
    """Item 69 — the six foundations, reused, never duplicated."""

    def test_the_six_foundations_are_the_registry(self):
        assert sorted(CORE_STACK) == [
            "matplotlib", "numpy", "pandas", "scikit-learn", "scipy", "torch",
        ]

    def test_import_names_map_to_distributions(self):
        # the two names that differ from their import name
        assert CORE_STACK["scikit-learn"].import_name == "sklearn"
        assert all(
            e.import_name == e.distribution or k == "scikit-learn"
            for k, e in CORE_STACK.items()
        )

    def test_core_stack_report_importable_with_versions(self):
        report = core_stack_report()
        for key in CORE_STACK:
            finding = report[key]
            assert finding["installed"], f"{key} must be importable"
            assert finding["version"], f"{key} must report a version"
            assert finding["role"] and finding["license"]

    def test_no_duplicate_installs(self):
        report = core_stack_report()
        for key in CORE_STACK:
            assert not report[key]["duplicate_install"], (
                f"{key}: providers {report[key]['providers']} — "
                "a duplicate install violates item 69"
            )
        assert report["_verdict"]["no_duplicates"] is True

    def test_pyproject_core_carries_the_foundations(self):
        names = _core_dependency_names()
        # the five runtime foundations the core declares (matplotlib +
        # torch are extras by design: reports / deep)
        for foundation in ("numpy", "pandas", "scikit-learn", "scipy"):
            assert foundation in names

    def test_pyproject_core_never_carries_the_optional_extras(self):
        names = _core_dependency_names()
        for extra in OPTIONAL_EXTRAS:
            assert extra not in names, (
                f"{extra} must stay an optional extra (items 70-72), "
                "never a core dependency"
            )


class TestItems70To72OptionalExtras:
    """Items 70–72 — the evaluated candidates behind their gates."""

    def test_the_four_candidates(self):
        assert sorted(OPTIONAL_EXTRAS) == [
            "cvxpy", "numba", "polars", "statsmodels",
        ]

    def test_every_extra_is_declared_in_pyproject(self):
        extras = _pyproject()["project"]["optional-dependencies"]
        for name in OPTIONAL_EXTRAS:
            assert name in extras, f"the {name} extra must be declared"
            assert extras[name], "the extra must carry at least one requirement"

    def test_polars_scoping_rule_forbids_the_migration(self):
        rule = OPTIONAL_EXTRAS["polars"].scoping_rule
        assert "lazy" in rule.lower()
        assert "forbid" in rule.lower() or "never" in rule.lower()

    def test_numba_gate_demands_the_benchmark(self):
        gate = OPTIONAL_EXTRAS["numba"].admission_gate
        assert "profile" in gate and "benchmark" in gate

    def test_cvxpy_gate_demands_the_solver_license_review(self):
        gate = OPTIONAL_EXTRAS["cvxpy"].admission_gate
        assert "solver" in gate and "license" in gate

    def test_lazy_import_returns_the_module_when_present(self):
        # numba + statsmodels are installed in the dev venv (statsmodels
        # is in the release SBOM's dependency closure... as an optional
        # surface here); the import proves the lazy contract's happy
        # path against the live environment.
        for name in ("numba", "statsmodels"):
            if optional_extra_available(name):
                module = require_optional_extra(name)
                assert module.__name__ == OPTIONAL_EXTRAS[name].import_name

    def test_lazy_import_raises_the_typed_error_when_absent(self, monkeypatch):
        # simulate the absent wheel: the import hook raises ImportError
        # and the surface must translate it to DependencyError carrying
        # the exact pip command (the item-75 missing-dependency gate).
        import importlib

        def _refuse(fullname: str):
            raise ImportError(f"No module named {fullname!r} (simulated)")

        monkeypatch.setattr(importlib, "import_module", _refuse)
        for name in OPTIONAL_EXTRAS:
            with pytest.raises(DependencyError) as excinfo:
                require_optional_extra(name)
            message = str(excinfo.value)
            assert "pip install" in message
            assert f".[{name}]" in message

    def test_unknown_extra_is_the_typed_error(self):
        with pytest.raises(DependencyError):
            require_optional_extra("not-a-known-extra")

    def test_probe_never_imports(self, monkeypatch):
        # the availability probe must answer find_spec-only: a broken
        # import hook cannot make the probe raise or import
        import importlib

        monkeypatch.setattr(importlib, "import_module", lambda n: (_ for _ in ()).throw(
            AssertionError("the probe must never import")
        ))
        # answer only
        assert isinstance(optional_extra_available("polars"), bool)


class TestItem73ForbiddenCore:
    """Item 73 — the finance/econometrics three stay out of the core."""

    def test_the_three_named_packages(self):
        assert sorted(FORBIDDEN_CORE) == ["PyPortfolioOpt", "arch", "vectorbt"]
        for reason in FORBIDDEN_CORE.values():
            assert "finance" in reason or "econometr" in reason

    def test_real_surfaces_are_clean(self):
        report = forbidden_core_report()
        assert report["clean"], f"forbidden hits: {report['hits']}"
        assert report["hits"] == {name: [] for name in FORBIDDEN_CORE}

    def test_scanner_catches_a_poisoned_pyproject(self):
        poisoned = (
            "[project.dependencies]\n"
            "\"numpy>=1.24\",\n"
            "\"arch>=5.9\",\n"
        )
        report = forbidden_core_report(
            pyproject_text=poisoned,
            installer_requirements_text="",
            sbom_component_names=[],
        )
        assert not report["clean"]
        assert report["hits"]["arch"] == ["pyproject.core"]

    def test_scanner_catches_a_poisoned_installer_and_sbom(self):
        report = forbidden_core_report(
            pyproject_text="",
            installer_requirements_text="vectorbt>=1.0\nPyPortfolioOpt==2.0\n",
            sbom_component_names=["numpy", "arch"],
        )
        assert report["hits"]["vectorbt"] == ["installer-requirements"]
        assert report["hits"]["PyPortfolioOpt"] == ["installer-requirements"]
        assert report["hits"]["arch"] == ["sbom"]

    def test_the_shipped_sbom_component_list_is_scanned(self):
        report = forbidden_core_report()
        # the surfaces list documents what was scanned
        assert "sbom.cdx.json components" in report["surfaces_scanned"][2]


class TestItem74BoostingReuse:
    """Item 74 — XGBoost/LightGBM/CatBoost reused + the thread policy."""

    def test_the_three_engines(self):
        assert sorted(BOOSTING_STACK) == ["catboost", "lightgbm", "xgboost"]
        thread_params = {m["thread_param"] for m in BOOSTING_STACK.values()}
        assert thread_params == {"n_jobs", "num_threads", "thread_count"}

    def test_engines_import_with_versions(self):
        report = boosting_thread_policy_report(smoke_fit=False)
        for engine in BOOSTING_STACK:
            assert report[engine]["installed"], f"{engine} must be importable"
            assert report[engine]["version"], f"{engine} must report a version"

    def test_the_dll_smoke_fit_at_one_thread(self):
        # the tiny fit proves the native shared objects load AND that
        # every engine accepts its explicit thread-count parameter —
        # the claim is the RUN (a 2-element integer prediction vector),
        # never the accuracy of a one-round two-row fit
        report = boosting_thread_policy_report(smoke_fit=True)
        for engine in BOOSTING_STACK:
            smoke = report[engine]["smoke"]
            assert smoke["ok"], f"{engine} smoke failed: {smoke.get('error')}"
            assert smoke["threads"] == 1
            assert len(smoke["predictions"]) == 2
            assert all(int(v) in (0, 1) for v in smoke["predictions"])

    def test_the_policy_statement(self):
        report = boosting_thread_policy_report(smoke_fit=False)
        assert "effective thread count" in report["_policy"]
        assert "Windows" in report["_policy"]


class TestItem75Checklist:
    """Item 75 — the five admission gates for every future name."""

    def test_the_five_gates(self):
        keys = [gate.key for gate in NEW_DEPENDENCY_CHECKLIST]
        assert keys == [
            "optional_extra", "lazy_import", "license_sbom",
            "build_size", "missing_dep_tests",
        ]

    def test_gates_start_unproven(self):
        for gate in NEW_DEPENDENCY_CHECKLIST:
            assert gate.passed is None, (
                "an unproven gate is never a pass (the honest-ledger rule)"
            )
            assert gate.rule

    def test_checklist_for_a_candidate_name(self):
        gates = new_dependency_checklist("some-future-package")
        assert len(gates) == 5
        assert all(g.passed is None for g in gates)
        assert [g.key for g in gates] == [g.key for g in NEW_DEPENDENCY_CHECKLIST]

    @pytest.mark.parametrize("bad", ["", "-leading-dash", "bad name", "pkg;rm"])
    def test_bad_names_are_refused(self, bad):
        with pytest.raises(ValueError):
            new_dependency_checklist(bad)

    def test_the_gate_rules_carry_their_clauses(self):
        rules = {gate.key: gate.rule for gate in NEW_DEPENDENCY_CHECKLIST}
        assert "optional-dependencies" in rules["optional_extra"]
        assert "DependencyError" in rules["lazy_import"]
        assert "SBOM" in rules["license_sbom"]
        assert "measured" in rules["build_size"]
        assert "absent-wheel" in rules["missing_dep_tests"]


class TestConsolidatedReport:
    """The one-call audit over the whole policy."""

    def test_report_shape(self):
        report = dependency_policy_report()
        assert report["phase"] == "part25 Phase 12 (items 69-75)"
        assert set(report["core_stack"]) >= set(CORE_STACK)
        assert set(report["optional_extras"]) == set(OPTIONAL_EXTRAS)
        assert report["forbidden_core"]["clean"]
        assert report["new_dependency_checklist"] == [
            g.key for g in NEW_DEPENDENCY_CHECKLIST
        ]

    def test_extras_findings_carry_the_gate_text(self):
        report = dependency_policy_report()
        for name, entry in OPTIONAL_EXTRAS.items():
            finding = report["optional_extras"][name]
            assert finding["admission_gate"] == entry.admission_gate
            assert finding["scoping_rule"] == entry.scoping_rule
            assert isinstance(finding["installed"], bool)
