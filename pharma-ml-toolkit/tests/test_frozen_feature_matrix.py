"""part33 Phase 1.5 — the frozen backend feature-matrix guards.

The machine-readable manifest
(``packaging/windows/frozen_backend_feature_matrix.json``) is the
release gate's own input: these tests pin its structure and its
source-level truth so a row can never drift from the repository:

* every row carries the required keys (feature/route/sourceModule/
  importProbe/assets/status) with honest types;
* every ``sourceModule`` actually resolves in this source tree;
* the import-probe statements are executable Python and a
  representative trio actually executes green in this venv (the
  full ``--source`` lane runs the whole matrix; the receipt rides the
  window's worklog);
* the Windows release workflow carries the step-13b gate (the frozen
  ``--dist`` probe on the real onedir exe) and ``backend_entry.py``
  exposes the ``--feature-probe`` mode the probe launches;
* the MD-01 row stays pinned: MDAnalysis is a REQUIRED row whose
  probe asserts ``mdanalysis_available()`` — the regression that
  reached the installed build (source green, frozen 422) can never
  silently ride again.
"""

from __future__ import annotations

import ast
import importlib.util
import json
from pathlib import Path

import pytest

TOOLKIT = Path(__file__).resolve().parents[1]
MATRIX = TOOLKIT / "packaging" / "windows" / "frozen_backend_feature_matrix.json"
PROBE = TOOLKIT / "packaging" / "windows" / "frozen_feature_probe.py"
ENTRY = TOOLKIT / "packaging" / "windows" / "backend_entry.py"
WORKFLOW = TOOLKIT.parent / ".github" / "workflows" / "windows-release.yml"

REQUIRED_KEYS = (
    "feature",
    "route",
    "sourceModule",
    "pinnedPackages",
    "importProbe",
    "assets",
    "status",
)


def _matrix() -> dict:
    return json.loads(MATRIX.read_text(encoding="utf-8"))


def _rows() -> list[dict]:
    return _matrix()["features"]


class TestTheMatrixStructure:

    def test_the_matrix_parses_with_the_schema_and_features(self):
        data = _matrix()
        assert data["schema"] == "pharmaml-frozen-backend-features/1"
        rows = data["features"]
        assert isinstance(rows, list) and len(rows) >= 20, (
            "the matrix must cover the full backend feature surface"
        )

    def test_every_row_carries_the_required_keys_with_honest_types(self):
        for row in _rows():
            for key in REQUIRED_KEYS:
                assert key in row, f"{row.get('feature')} misses {key}"
            assert isinstance(row["feature"], str) and row["feature"]
            assert isinstance(row["route"], str) and row["route"]
            assert isinstance(row["sourceModule"], str) and row["sourceModule"]
            assert isinstance(row["importProbe"], str) and row["importProbe"]
            assert row["status"] in ("required", "optional")
            for asset in row["assets"]:
                assert {"package", "path"} <= set(asset), (
                    f"{row['feature']}: an asset row misses package/path"
                )
            platforms = row.get("platforms", ["all"])
            assert platforms and all(
                p in ("all", "win32", "linux", "darwin") for p in platforms
            )

    def test_every_source_module_resolves_in_source(self):
        missing = []
        for row in _rows():
            spec = importlib.util.find_spec(row["sourceModule"])
            if spec is None:
                missing.append(row["sourceModule"])
        assert not missing, f"sourceModules that do not resolve: {missing}"

    def test_every_import_probe_is_executable_python(self):
        for row in _rows():
            ast.parse(row["importProbe"], mode="exec"), (
                f"{row['feature']}: the importProbe is not valid Python"
            )

    def test_the_md_row_is_required_and_asserts_availability(self):
        """The MD-01 regression pin: the trajectory lane is a required
        row whose probe asserts the real availability, so a frozen
        sidecar that lost MDAnalysis fails the release gate loudly."""
        md = [r for r in _rows() if r["feature"] == "md-trajectory-readers"]
        assert len(md) == 1
        row = md[0]
        assert row["status"] == "required"
        assert "mdanalysis_available()" in row["importProbe"]
        assert any(
            a["package"] == "MDAnalysis" for a in row["assets"]
        ), "the MDAnalysis native-reader asset must stay declared"


class TestTheRepresentativeProbes:

    def test_the_statplots_probe_executes_green(self):
        row = next(
            r for r in _rows() if r["feature"] == "viz-statplots"
        )
        exec(compile(row["importProbe"], "<probe>", "exec"), {})  # noqa: S102

    def test_the_md_readers_probe_executes_green(self):
        row = next(
            r for r in _rows() if r["feature"] == "md-trajectory-readers"
        )
        exec(compile(row["importProbe"], "<probe>", "exec"), {})  # noqa: S102

    def test_the_mordred_3d_inventory_probe_executes_green(self):
        pytest.importorskip("mordred")
        row = next(
            r for r in _rows() if r["feature"] == "chemistry-mordred-3d-feature-family"
        )
        exec(compile(row["importProbe"], "<probe>", "exec"), {})  # noqa: S102

    def test_the_export_backends_probe_executes_green(self):
        row = next(
            r for r in _rows() if r["feature"] == "viz-export-backends"
        )
        exec(compile(row["importProbe"], "<probe>", "exec"), {})  # noqa: S102

    def test_the_declared_assets_resolve_in_this_venv(self):
        import importlib.resources

        checked = 0
        for row in _rows():
            if row["status"] != "required":
                continue
            for asset in row["assets"]:
                base = importlib.resources.files(asset["package"])
                assert (base / asset["path"]).exists(), (
                    f"{row['feature']}: asset {asset['package']}/"
                    f"{asset['path']} does not resolve"
                )
                checked += 1
        assert checked >= 8, "the asset lane must actually cover the set"


class TestTheReleaseGateWiring:

    def test_the_probe_runner_exists_with_both_modes(self):
        text = PROBE.read_text(encoding="utf-8")
        assert "--source" in text and "--dist" in text
        assert "frozen_backend_feature_matrix.json" in text

    def test_backend_entry_exposes_the_feature_probe_mode(self):
        text = ENTRY.read_text(encoding="utf-8")
        assert "--feature-probe" in text
        assert "PROBE-OK" in text and "PROBE-FAIL" in text

    def test_the_windows_release_workflow_carries_step_13b(self):
        if not WORKFLOW.is_file():  # the zip checkout (no .github) — skip
            pytest.skip("the workflow rides the repository root")
        text = WORKFLOW.read_text(encoding="utf-8")
        assert "13b. Frozen backend feature-matrix probe" in text, (
            "the release gate must run the frozen feature probe (step 13b)"
        )
        assert "frozen_feature_probe.py --dist" in text


class TestOfflineCompoundConnectorProbe:
    def test_offline_compound_connectors_are_a_required_frozen_feature(self):
        rows = [
            row for row in _rows()
            if row["feature"] == "offline-compound-connectors"
        ]
        assert len(rows) == 1
        row = rows[0]
        assert row["status"] == "required"
        assert "/api/v1/connectors/pubchem/import" in row["route"]
        assert "/api/v1/connectors/chembl/import" in row["route"]
        assert row["sourceModule"] == "pharmaml.api.routes.connectors"
        assert "import pharmaml.api.routes.connectors" in row["importProbe"]
