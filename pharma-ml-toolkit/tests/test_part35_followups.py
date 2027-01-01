"""Part 35 follow-up items — workflow assets, preflight, persisted runs,
custom specs, node cache/telemetry, provenance, PK covariates, multitask API.

Every test uses the real engines/routes; no fabricated result is pinned.
"""

from __future__ import annotations

import io
import json
import os
import stat
import subprocess
import sys
import zipfile
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.runtime.persistence import Persistence
from pharmaml.workflow import assets as assets_module
from pharmaml.workflow.assets import (
    MAX_ASSET_BYTES,
    resolve_asset_refs,
    save_workflow_asset,
    stored_asset,
)
from pharmaml.workflow.contracts import STEP_REGISTRY
from pharmaml.workflow.engine import NodeSpec, WorkflowEngine, WorkflowSpec
from pharmaml.workflow.preflight import preflight_workflow
from pharmaml.workflow.runners import _run_docking_vina, _run_pkpd_nlme
from pharmaml.workflow.templates import TEMPLATE_REGISTRY


def _records(n: int = 24) -> list[dict]:
    smiles = [
        "CCO", "CCCO", "CCCCO", "c1ccccc1", "CC(=O)O", "CCN",
        "CC(C)O", "COC", "OCCO", "CC(=O)N", "c1ccncc1", "CCCl",
    ]
    return [
        {"smiles": smiles[i % len(smiles)], "pIC50": round(3.0 + 0.2 * i, 3)}
        for i in range(n)
    ]


TOKEN = "part35-followup-token-0123456789"
AUTH = {"X-Session-Token": TOKEN}
ROOT = Path(__file__).resolve().parents[1]


def _fake_vina(tmp_path) -> str:
    """An executable that writes a two-pose Vina output PDBQT.

    The r774 Windows twin (the run-128 catch, the same class as the
    phase5 heal): a POSIX shell stub is not a valid Win32 application
    (WinError 193), so Windows gets a .bat twin; the docking resolver's
    non-PE pass-through accepts either.
    """
    if os.name == "nt":
        script = tmp_path / "fake-vina.bat"
        script.write_text(
            "@echo off\r\n"
            "setlocal enabledelayedexpansion\r\n"
            'set "out="\r\n'
            'set "prev="\r\n'
            "for %%a in (%*) do (\r\n"
            '  if "!prev!"=="--out" set "out=%%a"\r\n'
            '  set "prev=%%a"\r\n'
            ")\r\n"
            '> "!out!" echo REMARK VINA RESULT:    -7.5      0.000      0.000\r\n'
            '>> "!out!" echo REMARK VINA RESULT:    -6.2      1.234      2.345\r\n'
            '>> "!out!" echo END\r\n'
            "exit /b 0\r\n",
            encoding="utf-8",
        )
        return str(script)
    script = tmp_path / "fake-vina"
    script.write_text(
        "#!/bin/sh\n"
        'out=""\nprev=""\n'
        'for a in "$@"; do\n'
        '  if [ "$prev" = "--out" ]; then out="$a"; fi\n'
        '  prev="$a"\n'
        "done\n"
        'cat > "$out" <<\'EOT\'\n'
        "REMARK VINA RESULT:    -7.5      0.000      0.000\n"
        "REMARK VINA RESULT:    -6.2      1.234      2.345\n"
        "END\nEOT\nexit 0\n"
    )
    script.chmod(script.stat().st_mode | stat.S_IEXEC)
    return str(script)


def _pdbqt_text() -> bytes:
    return (
        b"ROOT\n"
        b"ATOM      1  C1  LIG L   1      34.5 19.5 -9.0  1.00 0.00 0.000 C\n"
        b"ENDROOT\nTORSDOF 0\n"
    )


# -- item 1: asset upload lane ------------------------------------------------


class TestAssets:
    def test_save_and_resolve_asset_refs(self, tmp_path, monkeypatch):
        monkeypatch.setattr(assets_module, "asset_root", lambda: tmp_path)
        meta = save_workflow_asset("lig.pdbqt", _pdbqt_text(), root=tmp_path)
        assert meta["ref"].startswith("asset:")
        path = stored_asset(meta["asset_id"], root=tmp_path)
        assert path.read_bytes() == _pdbqt_text()
        spec = WorkflowSpec(
            name="a",
            nodes={
                "dock": NodeSpec(
                    node_id="dock",
                    step_id="docking.vina",
                    params={"receptor": meta["ref"], "ligand": meta["ref"]},
                )
            },
        )
        resolved = resolve_asset_refs(spec, root=tmp_path)
        assert resolved.nodes["dock"].params["receptor"] == str(path)
        # the original spec is not mutated
        assert spec.nodes["dock"].params["receptor"] == meta["ref"]

    def test_bad_suffix_empty_and_traversal_are_refused(self, tmp_path):
        with pytest.raises(ValueError, match="unsupported file type"):
            save_workflow_asset("x.exe", b"data", root=tmp_path)
        with pytest.raises(ValueError, match="empty"):
            save_workflow_asset("x.pdbqt", b"", root=tmp_path)
        with pytest.raises(ValueError, match="bare file name"):
            save_workflow_asset("../x.pdbqt", b"data", root=tmp_path)
        with pytest.raises(ValueError, match="size|cap|bytes"):
            save_workflow_asset("x.pdbqt", b"x" * (MAX_ASSET_BYTES + 1),
                                root=tmp_path)
        with pytest.raises(ValueError, match="invalid asset id"):
            stored_asset("../../etc/passwd", root=tmp_path)
        with pytest.raises(ValueError, match="no stored asset"):
            stored_asset("0" * 32, root=tmp_path)

    def test_missing_asset_ref_names_node_and_param(self, tmp_path, monkeypatch):
        monkeypatch.setattr(assets_module, "asset_root", lambda: tmp_path)
        spec = WorkflowSpec(
            name="a",
            nodes={
                "dock": NodeSpec(
                    node_id="dock",
                    step_id="docking.vina",
                    params={"receptor": "asset:" + "a" * 32},
                )
            },
        )
        with pytest.raises(ValueError, match="node 'dock'.*'receptor'"):
            resolve_asset_refs(spec)

    def test_upload_route_and_vina_run_with_asset_refs(
        self, tmp_path, monkeypatch
    ):
        data_dir = tmp_path / "data"
        monkeypatch.setattr(assets_module, "asset_root", lambda: tmp_path)
        app = create_app(token=TOKEN, data_dir=str(data_dir))
        with TestClient(app, base_url="http://127.0.0.1") as client:
            bad = client.post(
                "/api/v1/workflow/assets",
                headers=AUTH,
                files={"file": ("evil.exe", b"x", "application/octet-stream")},
            )
            assert bad.status_code == 422
            good = client.post(
                "/api/v1/workflow/assets",
                headers=AUTH,
                files={"file": ("lig.pdbqt", _pdbqt_text(), "text/plain")},
            )
            assert good.status_code == 200, good.text
            ref = good.json()["ref"]
            spec = WorkflowSpec(
                name="asset-run",
                nodes={
                    "dock": NodeSpec(
                        node_id="dock",
                        step_id="docking.vina",
                        params={
                            "receptor": ref,
                            "ligand": ref,
                            "vina_bin": _fake_vina(tmp_path),
                        },
                    )
                },
            ).to_dict()
            run = client.post(
                "/api/v1/workflow/run",
                headers=AUTH,
                json={"spec": spec, "mode": "sync"},
            )
            assert run.status_code == 200, run.text
            body = run.json()["run"]
            assert body["state"] == "COMPLETED"
            node = body["nodes"][0]
            assert node["artifacts"][0]["summary"]["n_poses"] == 2


# -- item 2: preflight --------------------------------------------------------


class TestPreflight:
    def test_research_pipeline_preflight_reports_check_lists(self):
        spec = TEMPLATE_REGISTRY["research-pipeline"]
        report = preflight_workflow(spec)
        assert report["schema"] == "pharmaml-workflow-preflight/1"
        assert report["valid"] is True
        assert len(report["nodes"]) == len(spec.nodes)
        for node in report["nodes"]:
            names = {check["name"] for check in node["checks"]}
            assert {"step", "parameters", "inputs"} <= names
        assert report["topological_order"] is not None

    def test_missing_files_and_binary_make_docking_node_not_ready(self):
        spec = WorkflowSpec(
            name="dock",
            nodes={
                "dock": NodeSpec(
                    node_id="dock",
                    step_id="docking.vina",
                    params={
                        "receptor": "/no/such/receptor.pdbqt",
                        "ligand": "/no/such/ligand.pdbqt",
                        "vina_bin": "definitely-no-vina-binary-xyz",
                    },
                )
            },
        )
        report = preflight_workflow(spec)
        assert report["ready"] is False
        checks = {c["name"]: c for c in report["nodes"][0]["checks"]}
        assert checks["file:receptor"]["ok"] is False
        assert checks["file:ligand"]["ok"] is False
        assert checks["executable"]["ok"] is False

    def test_unknown_step_is_reported_not_raised(self):
        spec = WorkflowSpec(
            name="bad",
            nodes={"x": NodeSpec(node_id="x", step_id="no.such.step")},
        )
        report = preflight_workflow(spec)
        assert report["valid"] is False
        assert report["nodes"][0]["checks"][0]["ok"] is False

    def test_preflight_route(self, tmp_path):
        app = create_app(token=TOKEN, data_dir=str(tmp_path / "data"))
        with TestClient(app, base_url="http://127.0.0.1") as client:
            r = client.post(
                "/api/v1/workflow/preflight",
                headers=AUTH,
                json={"template": "minimal-regression"},
            )
            assert r.status_code == 200, r.text
            body = r.json()
            assert body["ready"] is True
            assert body["node_count"] == 6
            unknown = client.post(
                "/api/v1/workflow/preflight",
                headers=AUTH,
                json={"template": "no-such-template"},
            )
            assert unknown.status_code == 422


# -- items 4 + 10: persisted runs + custom specs ------------------------------


class TestPersistedRunsAndSpecs:
    def test_runs_survive_a_restart_and_compare_still_works(
        self, tmp_path, monkeypatch
    ):
        from pharmaml.api.routes import workflow as workflow_route

        data_dir = tmp_path / "data"
        app = create_app(token=TOKEN, data_dir=str(data_dir))
        run_ids = []
        with TestClient(app, base_url="http://127.0.0.1") as client:
            for _ in range(2):
                r = client.post(
                    "/api/v1/workflow/run",
                    headers=AUTH,
                    json={"template": "minimal-regression", "mode": "sync"},
                )
                assert r.status_code == 200, r.text
                run_ids.append(r.json()["run"]["run_id"])
            listing = client.get("/api/v1/workflow/runs", headers=AUTH).json()
            assert {row["run_id"] for row in listing["runs"]} >= set(run_ids)

        # fresh process picture: a new empty in-session ledger
        monkeypatch.setattr(
            workflow_route, "_ENGINE", WorkflowEngine()
        )
        app2 = create_app(token=TOKEN, data_dir=str(data_dir))
        with TestClient(app2, base_url="http://127.0.0.1") as client:
            detail = client.get(
                f"/api/v1/workflow/runs/{run_ids[0]}", headers=AUTH
            )
            assert detail.status_code == 200, detail.text
            assert detail.json()["state"] == "COMPLETED"
            inspect = client.get(
                f"/api/v1/workflow/runs/{run_ids[0]}/inspect", headers=AUTH
            )
            assert inspect.status_code == 200, inspect.text
            assert inspect.json()["producer"]["run_id"] == run_ids[0]
            listing = client.get("/api/v1/workflow/runs", headers=AUTH).json()
            assert listing["persisted"] is True
            compare = client.post(
                "/api/v1/workflow/compare",
                headers=AUTH,
                json={"run_ids": run_ids},
            )
            assert compare.status_code == 200, compare.text
            assert compare.json()["compatible"] is True

    def test_persistence_run_ledger_is_bounded(self, tmp_path):
        persistence = Persistence(tmp_path / "db")
        for index in range(6):
            persistence.save_workflow_run({
                "run_id": f"r{index}",
                "workflow_name": "w",
                "state": "COMPLETED",
                "seed": 1,
                "started_at": f"2026-01-0{index + 1}T00:00:00Z",
                "completed_at": f"2026-01-0{index + 1}T00:00:01Z",
                "reproducibility": {},
                "inputs_summary": {},
                "node_counts": {"COMPLETED": 0},
                "nodes": [],
            }, keep_last=3)
        assert [r["run_id"] for r in persistence.list_workflow_runs()] == [
            "r5", "r4", "r3",
        ]

    def test_persisted_run_serves_raw_frames_and_fitted_models(
        self, tmp_path, monkeypatch
    ):
        import io

        from pharmaml.api.routes import workflow as workflow_route
        from pharmaml.ml.persistence import load_model

        data_dir = tmp_path / "data"
        app = create_app(token=TOKEN, data_dir=str(data_dir))
        with TestClient(app, base_url="http://127.0.0.1") as client:
            r = client.post(
                "/api/v1/workflow/run",
                headers=AUTH,
                json={"template": "minimal-regression", "mode": "sync"},
            )
            assert r.status_code == 200, r.text
            run = r.json()["run"]
            run_id = run["run_id"]
            by_node = {node["node_id"]: node for node in run["nodes"]}
            frame_artifact = next(
                a for a in by_node["import"]["artifacts"]
                if a["kind"] == "dataframe"
            )
            model_artifact = next(
                a for a in by_node["train"]["artifacts"]
                if a["kind"] == "model"
            )
            assert frame_artifact["raw"]["kind"] == "frame"
            assert model_artifact["raw"]["kind"] == "model"

            frame_url = (
                f"/api/v1/workflow/runs/{run_id}/nodes/import/"
                "artifacts/dataset/download"
            )
            resp = client.get(frame_url, headers=AUTH)
            assert resp.status_code == 200, resp.text
            assert resp.headers["content-type"].startswith("text/csv")
            assert resp.headers["x-raw-kind"] == "frame"
            assert len(resp.headers["x-artifact-sha256"]) == 64
            frame = pd.read_csv(io.BytesIO(resp.content))
            assert len(frame) == frame_artifact["summary"]["rows"]

            model_url = (
                f"/api/v1/workflow/runs/{run_id}/nodes/train/"
                "artifacts/model/download"
            )
            model_resp = client.get(model_url, headers=AUTH)
            assert model_resp.status_code == 200, model_resp.text
            assert model_resp.headers["x-raw-kind"] == "model"
            assert model_resp.content
            bundle_path = tmp_path / "downloaded.joblib"
            bundle_path.write_bytes(model_resp.content)
            estimator, metadata = load_model(bundle_path)
            assert hasattr(estimator, "predict")
            assert metadata["task"] == "regression"
            assert len(frame) > 0

            # plain JSON report/metric outputs now serve their JSON bytes
            metrics_artifact = next(
                a for a in by_node["evaluate"]["artifacts"]
                if a["kind"] == "metrics"
            )
            assert metrics_artifact["raw"]["kind"] == "json"
            metrics_url = (
                f"/api/v1/workflow/runs/{run_id}/nodes/evaluate/"
                "artifacts/metrics/download"
            )
            metrics_resp = client.get(metrics_url, headers=AUTH)
            assert metrics_resp.status_code == 200, metrics_resp.text
            assert metrics_resp.headers["content-type"].startswith(
                "application/json"
            )
            assert metrics_resp.headers["x-raw-kind"] == "json"
            decoded = json.loads(metrics_resp.content)
            assert isinstance(decoded, dict) and decoded

            # the whole run downloads as one zip with a manifest
            archive_url = f"/api/v1/workflow/runs/{run_id}/raw"
            archive_resp = client.get(archive_url, headers=AUTH)
            assert archive_resp.status_code == 200, archive_resp.text
            assert archive_resp.headers["content-type"].startswith(
                "application/zip"
            )
            assert archive_resp.headers["x-raw-kind"] == "archive"
            assert len(archive_resp.headers["x-artifact-sha256"]) == 64
            with zipfile.ZipFile(io.BytesIO(archive_resp.content)) as archive:
                names = archive.namelist()
                assert "manifest.json" in names
                manifest = json.loads(archive.read("manifest.json"))
                assert (
                    manifest["schema"]
                    == "pharmaml-workflow-raw-archive/1"
                )
                assert manifest["run_id"] == run_id
                member_names = {
                    row["name"] for row in manifest["files"]
                }
                assert member_names <= set(names)
                assert any(name.endswith(".csv") for name in names)
                assert any(name.endswith(".joblib") for name in names)
                assert any(
                    name.endswith(".json") and name != "manifest.json"
                    for name in names
                )

            # non-raw artifact kind stays summary-only with a typed 404
            split_url = (
                f"/api/v1/workflow/runs/{run_id}/nodes/split/"
                "artifacts/split/download"
            )
            assert client.get(split_url, headers=AUTH).status_code == 404
            missing = client.get(
                f"/api/v1/workflow/runs/{run_id}/nodes/nope/"
                "artifacts/dataset/download",
                headers=AUTH,
            )
            assert missing.status_code == 404
            assert (
                client.get(
                    "/api/v1/workflow/runs/no-such-run/nodes/import/"
                    "artifacts/dataset/download",
                    headers=AUTH,
                ).status_code
                == 404
            )
            assert (
                client.get(
                    "/api/v1/workflow/runs/no-such-run/raw", headers=AUTH
                ).status_code
                == 404
            )

        # a fresh process picture: downloads still work from the vault
        monkeypatch.setattr(workflow_route, "_ENGINE", WorkflowEngine())
        app2 = create_app(token=TOKEN, data_dir=str(data_dir))
        with TestClient(app2, base_url="http://127.0.0.1") as client:
            again = client.get(frame_url, headers=AUTH)
            assert again.status_code == 200, again.text
            assert again.content == resp.content
            again_model = client.get(model_url, headers=AUTH)
            assert again_model.status_code == 200, again_model.text
            assert again_model.content == model_resp.content
            again_archive = client.get(archive_url, headers=AUTH)
            assert again_archive.status_code == 200, again_archive.text
            assert again_archive.content == archive_resp.content

    def test_evicted_workflow_runs_delete_their_raw_vault_files(self, tmp_path):
        persistence = Persistence(tmp_path / "db")
        refs = []
        for index in range(3):
            saved = persistence.vault.save(
                "workflow-run-raw", f"raw-{index}".encode(), ".bin"
            )
            refs.append(saved["storage_rel"])
            persistence.save_workflow_run(
                {
                    "run_id": f"r{index}",
                    "workflow_name": "w",
                    "state": "COMPLETED",
                    "seed": 1,
                    "started_at": f"2026-01-0{index + 1}T00:00:00Z",
                    "completed_at": f"2026-01-0{index + 1}T00:00:01Z",
                    "reproducibility": {},
                    "inputs_summary": {},
                    "node_counts": {"COMPLETED": 1},
                    "nodes": [
                        {
                            "node_id": "n",
                            "artifacts": [
                                {
                                    "port": "p",
                                    "raw": {
                                        "storage_rel": saved["storage_rel"]
                                    },
                                }
                            ],
                        }
                    ],
                },
                keep_last=2,
            )
        assert [r["run_id"] for r in persistence.list_workflow_runs()] == [
            "r2", "r1",
        ]
        assert not persistence.vault.exists(refs[0])
        assert persistence.vault.exists(refs[1])
        assert persistence.vault.exists(refs[2])

    def test_custom_specs_crud_and_persistence(self, tmp_path):
        data_dir = tmp_path / "data"
        spec = TEMPLATE_REGISTRY["minimal-regression"].to_dict()
        app = create_app(token=TOKEN, data_dir=str(data_dir))
        with TestClient(app, base_url="http://127.0.0.1") as client:
            bad = client.post(
                "/api/v1/workflow/specs",
                headers=AUTH,
                json={"name": "bad", "spec": {"name": "bad", "nodes": [
                    {"node_id": "x", "step_id": "no.such.step"}
                ]}},
            )
            assert bad.status_code == 422
            saved = client.post(
                "/api/v1/workflow/specs",
                headers=AUTH,
                json={"name": "my qsar", "description": "d", "spec": spec},
            )
            assert saved.status_code == 200, saved.text
            spec_id = saved.json()["spec_id"]
            listing = client.get(
                "/api/v1/workflow/specs", headers=AUTH
            ).json()
            assert [item["spec_id"] for item in listing["specs"]] == [spec_id]
            got = client.get(
                f"/api/v1/workflow/specs/{spec_id}", headers=AUTH
            )
            assert got.status_code == 200
            assert got.json()["spec"]["name"] == spec["name"]

        app2 = create_app(token=TOKEN, data_dir=str(data_dir))
        with TestClient(app2, base_url="http://127.0.0.1") as client:
            got = client.get(
                f"/api/v1/workflow/specs/{spec_id}", headers=AUTH
            )
            assert got.status_code == 200, got.text
            deleted = client.delete(
                f"/api/v1/workflow/specs/{spec_id}", headers=AUTH
            )
            assert deleted.status_code == 200
            assert client.get(
                f"/api/v1/workflow/specs/{spec_id}", headers=AUTH
            ).status_code == 404


# -- items 7 + 9: cache, telemetry -------------------------------------------


class TestCacheAndTelemetry:
    def test_second_run_reuses_cached_nodes_and_param_change_recomputes(self):
        engine = WorkflowEngine()
        spec = TEMPLATE_REGISTRY["minimal-regression"]
        initial = {"records": _records()}
        first = engine.execute(spec, initial_inputs=initial, seed=42,
                               use_cache=True)
        second = engine.execute(spec, initial_inputs=initial, seed=42,
                                use_cache=True)
        assert first.state == "COMPLETED"
        assert all(not node.cached for node in first.nodes)
        assert all(node.cached for node in second.nodes)

        split_node_id = next(
            node_id for node_id, node in spec.nodes.items()
            if node.step_id == "ml.split"
        )
        changed = WorkflowSpec.from_dict(spec.to_dict())
        changed.nodes[split_node_id].params["test_size"] = 0.3
        third = engine.execute(changed, initial_inputs=initial, seed=42,
                               use_cache=True)
        by_id = {node.node_id: node for node in third.nodes}
        assert by_id[split_node_id].cached is False
        cached_other = [
            node for node in third.nodes if node.node_id != split_node_id
        ]
        assert any(node.cached for node in cached_other)

        no_cache = engine.execute(spec, initial_inputs=initial, seed=42,
                                  use_cache=False)
        assert all(not node.cached for node in no_cache.nodes)

    def test_nodes_carry_workload_and_peak_rss_telemetry(self):
        engine = WorkflowEngine()
        run = engine.execute(
            TEMPLATE_REGISTRY["minimal-regression"],
            initial_inputs={"records": _records()},
        )
        for node in run.nodes:
            assert node.workload == "cpu_numeric"
            assert node.peak_rss_bytes is None or node.peak_rss_bytes > 0
        public = run.nodes[0].public()
        assert {"cached", "workload", "peak_rss_bytes"} <= set(public)


# -- item 5: provenance -------------------------------------------------------


class TestProvenance:
    def test_vina_provenance_records_executable_and_file_digests(
        self, tmp_path
    ):
        ligand = tmp_path / "lig.pdbqt"
        ligand.write_text(_pdbqt_text().decode())
        report = _run_docking_vina({}, {
            "receptor": str(ligand),
            "ligand": str(ligand),
            "vina_bin": _fake_vina(tmp_path),
        })["vina_report"]
        provenance = report["provenance"]
        # the stem comparison holds across the POSIX stub and the
        # Windows .bat twin (r774)
        assert Path(provenance["executable"]).stem == "fake-vina"
        assert len(provenance["ligand"]["sha256"]) == 64
        assert provenance["receptor"]["bytes"] == ligand.stat().st_size
        assert provenance["output"]["bytes"] > 0

    def test_reproducibility_block_lists_installed_libraries(self):
        engine = WorkflowEngine()
        run = engine.execute(
            TEMPLATE_REGISTRY["minimal-regression"],
            initial_inputs={"records": _records()},
        )
        libraries = run.reproducibility["libraries"]
        assert "numpy" in libraries and "pandas" in libraries
        assert all(isinstance(v, str) for v in libraries.values())


# -- item 6: NLME dose/weight covariates --------------------------------------


class TestNlmeCovariates:
    def _iv_rows(self) -> pd.DataFrame:
        rows = []
        cl, volume, dose0, ka = 2.0, 20.0, 20.0, None
        del ka
        ke = cl / volume
        subjects = [
            ("S1", dose0, 70.0),
            ("S2", 40.0, 70.0),
            ("S3", 20.0, 87.5),
            ("S4", 30.0, 61.25),
        ]
        for subject, dose, weight in subjects:
            rel = weight / 70.0
            for time in (0.5, 1.0, 2.0, 4.0, 8.0, 12.0):
                import math

                conc = (
                    dose / (volume * rel)
                    * float(math.exp(-ke * rel**-0.25 * time))
                )
                rows.append({
                    "subject": subject,
                    "time": time,
                    "conc": round(conc, 8),
                    "dose": dose,
                    "weight": weight,
                })
        return pd.DataFrame(rows)

    def test_dose_and_weight_columns_recover_the_reference_clearance(self):
        frame = self._iv_rows()
        report = _run_pkpd_nlme({"dataset": frame}, {
            "time_column": "time",
            "conc_column": "conc",
            "subject_column": "subject",
            "route": "iv",
            "dose": 20.0,
            "volume": 20.0,
            "dose_column": "dose",
            "weight_column": "weight",
            "reference_weight_kg": 70.0,
            "error_model": "additive",
            "sigma0": "0.001",
            "theta0": "0.6931471805599453",
            "omega0": "0.0001",
            "outer_maxiter": 40,
        })["nlme_report"]
        assert report["covariates"]["dose_column"] == "dose"
        assert report["covariates"]["weight_column"] == "weight"
        assert report["estimates"]["cl"] == pytest.approx(2.0, abs=0.1)

    def test_weight_column_is_refused_for_the_oral_route(self):
        frame = self._iv_rows()
        with pytest.raises(ValueError, match="iv allometric"):
            _run_pkpd_nlme({"dataset": frame}, {
                "time_column": "time",
                "conc_column": "conc",
                "subject_column": "subject",
                "route": "oral",
                "weight_column": "weight",
            })

    def test_bad_dose_value_is_refused_verbatim(self):
        frame = self._iv_rows()
        frame.loc[frame["subject"] == "S1", "dose"] = -1.0
        with pytest.raises(ValueError, match="dose must be positive"):
            _run_pkpd_nlme({"dataset": frame}, {
                "time_column": "time",
                "conc_column": "conc",
                "subject_column": "subject",
                "dose_column": "dose",
            })


# -- item 8: multitask API ----------------------------------------------------


class TestMultitaskApi:
    def test_train_route_runs_the_masked_engine(self, tmp_path):
        app = create_app(token=TOKEN, data_dir=str(tmp_path / "data"))
        frame = pd.DataFrame({
            "x1": [0.0, 1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0,
                   8.0, 9.0, 10.0, 11.0],
            "x2": [1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.0,
                   1.0, 0.0, 1.0, 0.0],
            "tox": [1.0, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0,
                    5.5, 6.0, 6.5, 7.0],
            "sol": [0.1, 0.2, None, 0.4, 0.5, 0.6, 0.7, 0.8,
                    0.9, 1.0, 1.1, 1.2],
        })
        csv = frame.to_csv(index=False).encode()
        with TestClient(app, base_url="http://127.0.0.1") as client:
            up = client.post(
                "/api/v1/datasets",
                headers=AUTH,
                files={"file": ("multi.csv", csv, "text/csv")},
                data={"target": "tox", "task": "regression", "mode": "sync"},
            )
            assert up.status_code in (200, 201), up.text
            body = up.json()
            dataset_id = (
                body.get("dataset_id")
                or (body.get("dataset") or {}).get("dataset_id")
            )
            assert dataset_id
            r = client.post(
                "/api/v1/ml/multitask/train",
                headers=AUTH,
                json={
                    "dataset_id": dataset_id,
                    "feature_columns": ["x1", "x2"],
                    "task_columns": ["tox", "sol"],
                    "test_size": 0.25,
                    "random_state": 0,
                },
            )
            assert r.status_code == 200, r.text
            result = r.json()["result"]
            assert result["schema"] == "pharmaml-multitask/1"
            assert len(result["per_task"]) == 2
            assert result["mask"]["per_task"][1]["n_missing"] == 1
            missing_ds = client.post(
                "/api/v1/ml/multitask/train",
                headers=AUTH,
                json={
                    "dataset_id": "nope",
                    "feature_columns": ["x1"],
                    "task_columns": ["tox", "sol"],
                },
            )
            assert missing_ds.status_code == 404
            bad_cols = client.post(
                "/api/v1/ml/multitask/train",
                headers=AUTH,
                json={
                    "dataset_id": dataset_id,
                    "feature_columns": ["nope"],
                    "task_columns": ["tox", "sol"],
                },
            )
            assert bad_cols.status_code == 422


# -- item 3: Vina acceptance lane pins ---------------------------------------


class TestVinaAcceptanceLane:
    def test_workflow_and_script_ship_with_pdbqt_fixtures(self):
        workflow = (ROOT.parent / ".github" / "workflows"
                    / "vina-acceptance.yml")
        assert workflow.is_file()
        text = workflow.read_text(encoding="utf-8")
        assert "autodock-vina" in text
        assert "tools/vina_acceptance.py" in text
        receptor = ROOT / "tests" / "fixtures" / "vina_acceptance_receptor.pdbqt"
        ligand = ROOT / "tests" / "fixtures" / "vina_acceptance_ligand.pdbqt"
        assert receptor.read_text(encoding="utf-8").count("ATOM") >= 3
        assert "ROOT" in ligand.read_text(encoding="utf-8")
        assert (ROOT / "tools" / "vina_acceptance.py").is_file()

    def test_probe_refuses_a_missing_binary_instead_of_faking(self):
        proc = subprocess.run(
            [sys.executable, str(ROOT / "tools" / "vina_acceptance.py"),
             "--vina-bin", "definitely-no-vina-binary-xyz"],
            capture_output=True, text=True, cwd=str(ROOT), timeout=120,
            check=False,
        )
        assert proc.returncode != 0
        assert "FAILED" in proc.stderr


def test_step_registry_still_has_24_steps():
    assert len(STEP_REGISTRY) == 24
