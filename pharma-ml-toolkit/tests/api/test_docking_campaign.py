"""DOCK-2 (the roadmap's row 20) — ``POST /api/v1/docking/campaign``.

The durable, resumable docking campaign over the REAL engine
(``pharmaml.docking.workflow.run_vina_batch`` with
``skip_existing=True`` — the file-presence resume heuristic) writing
every pose + log under a DURABLE per-campaign folder in the
persistence data dir (``<data_dir>/campaigns/<campaign_id>/``), with
the pre-flight resume census (``vina_batch_progress`` — the same skip
rule, the same collision-disambiguated names) riding the submit
answer AND a dedicated read lane
(``GET /api/v1/docking/campaign/{id}/census``).

The roadmap's own acceptance, honestly tested here:

* the durable run: a PATH-shimmed stand-in vina (the bundled engines
  are Windows PEs, honestly unlaunchable on this Linux host) lets the
  REAL engine batch run end-to-end — three ligands dock, the poses
  land on disk, the post-run census reports 3/3;
* the RESUME lane: re-submitting the same campaign_id answers the
  pre-flight census "3 docked, 0 to go" and the re-run reports every
  row ``skipped=True`` (the engine's own heuristic — the hours-long
  screen re-runs in seconds);
* the ephemeral boundary: an app without a durable data dir refuses
  the campaign honestly (the exact defect DOCK-2 closes: never a
  silently-throwaway campaign);
* the crashed-ligand redo rule: a zero-byte log counts as a crashed
  job to REDO (the engine's own census semantics — fixture-pinned
  without any engine);
* the honest refusals: an unknown campaign_id (404), filename-unsafe
  ids and ligand names (422), duplicate ligand names (422).
"""

from __future__ import annotations

import os
import stat
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"

#: the stand-in vina: a PATH-shimmed shell script answering the
#: engine's own invocation surface (--out gets a non-empty pose)
#: The Windows twin of the stand-in (the release runner's API gate):
#: ``shutil.which('vina')`` resolves ``vina.bat`` through PATHEXT and
#: CreateProcess executes batch files, so the same PATH-shim trick
#: works -- delayed expansion carries the ``--out`` argument across
#: the loop, and ``%%~A`` strips the argument quotes before the
#: redirect re-quotes the path.
FAKE_VINA_BAT = """@echo off
setlocal enabledelayedexpansion
set "OUT="
set "PREV="
for %%A in (%*) do (
  if "!PREV!"=="--out" set "OUT=%%~A"
  set "PREV=%%~A"
)
if not "!OUT!"=="" (
  > "!OUT!" echo MODEL
  >> "!OUT!" echo REMARK VINA RESULT: -7.5 0 0
  >> "!OUT!" echo ENDROOT
  >> "!OUT!" echo TER
  >> "!OUT!" echo ENDMDL
)
exit /b 0
"""

FAKE_VINA = """#!/usr/bin/env bash
out=""
prev=""
for arg in "$@"; do
  if [ "$prev" = "--out" ]; then out="$arg"; fi
  prev="$arg"
done
if [ -n "$out" ]; then
  printf 'MODEL\\nREMARK VINA RESULT: -7.5 0 0\\nENDROOT\\nTER\\nENDMDL\\n' > "$out"
fi
exit 0
"""

THREE_LIGANDS = [
    {"name": "lig1", "text": "REMARK test ligand 1\nROOT\nENDROOT\nTER\nEND"},
    {"name": "lig2", "text": "REMARK test ligand 2\nROOT\nENDROOT\nTER\nEND"},
    {"name": "lig3", "text": "REMARK test ligand 3\nROOT\nENDROOT\nTER\nEND"},
]
RECEPTOR = "REMARK receptor\nROOT\nENDROOT\nTER\nEND"


def _wait_job(client: TestClient, job_id: str, headers: dict) -> str:
    state = None
    for _ in range(240):
        state = client.get(
            f"/api/v1/jobs/{job_id}", headers=headers
        ).json()["state"]
        if state in ("COMPLETED", "FAILED", "CANCELLED"):
            return state
        time.sleep(0.25)
    return state or "UNKNOWN"


@pytest.fixture()
def durable_client(tmp_path: Path):
    """A durable app with a PATH-shimmed stand-in vina (the bash
    script on POSIX, the batch twin on Windows -- the campaign
    lifecycle is the test's subject, never the engine itself)."""
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    if os.name == "nt":
        vina = bin_dir / "vina.bat"
        vina.write_text(FAKE_VINA_BAT, encoding="ascii", newline="")
    else:
        vina = bin_dir / "vina"
        vina.write_text(FAKE_VINA, encoding="utf-8")
        vina.chmod(vina.stat().st_mode | stat.S_IEXEC)
    old_path = os.environ["PATH"]
    os.environ["PATH"] = f"{bin_dir}{os.pathsep}{old_path}"
    app = create_app(token=TEST_TOKEN, data_dir=tmp_path / "data")
    try:
        with TestClient(app, base_url="http://127.0.0.1") as tc:
            yield tc
    finally:
        os.environ["PATH"] = old_path


@pytest.fixture()
def ephemeral_client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _submit(client: TestClient, **overrides) -> object:
    body = {
        "ligands": THREE_LIGANDS,
        "receptor_pdbqt": RECEPTOR,
    }
    body.update(overrides)
    return client.post(
        "/api/v1/docking/campaign", headers=auth_headers(), json=body
    )


def test_the_ephemeral_boundary_is_an_honest_refusal(ephemeral_client):
    # an app without the durable data dir NEVER silently throws a
    # campaign away — the exact defect DOCK-2 closes
    r = _submit(ephemeral_client)
    assert r.status_code == 422, r.text
    assert "durable data dir" in r.json()["detail"]


def test_the_campaign_runs_resumes_and_the_census_reads_it(
    durable_client, tmp_path: Path,
):
    client = durable_client
    # -- the durable run: three ligands dock, the poses land on disk --
    r = _submit(client)
    assert r.status_code == 200, r.text
    body = r.json()
    campaign_id = body["campaign_id"]
    # the pre-flight census rides the submit answer (nothing docked yet)
    assert body["census"] == {
        "total": 3, "docked": 0, "remaining": 3, "collisions": 0,
    }
    state = _wait_job(client, body["job"]["job_id"], auth_headers())
    assert state == "COMPLETED", f"the campaign job landed {state}"
    result = client.get(
        f"/api/v1/jobs/{body['job']['job_id']}/result",
        headers=auth_headers(),
    ).json()["result"]
    assert result["n_ligands"] == 3
    assert result["n_ok"] == 3
    assert result["n_skipped"] == 0
    # the durable folder: every pose + log survived on disk
    campaign_dir = tmp_path / "data" / "campaigns" / campaign_id
    poses = list((campaign_dir / "out").glob("*_out.pdbqt"))
    logs = list((campaign_dir / "out").glob("*.log"))
    assert len(poses) == 3
    assert len(logs) == 3
    # the post-run census reports 3/3
    assert result["census"] == {
        "total": 3, "docked": 3, "remaining": 0, "collisions": 0,
    }

    # -- the RESUME lane: re-submit the same campaign --
    r2 = _submit(client, campaign_id=campaign_id)
    assert r2.status_code == 200, r2.text
    body2 = r2.json()
    # the pre-flight census at re-submit: all three already docked
    assert body2["census"] == {
        "total": 3, "docked": 3, "remaining": 0, "collisions": 0,
    }
    state2 = _wait_job(
        client, body2["job"]["job_id"], auth_headers()
    )
    assert state2 == "COMPLETED"
    result2 = client.get(
        f"/api/v1/jobs/{body2['job']['job_id']}/result",
        headers=auth_headers(),
    ).json()["result"]
    # the roadmap's own acceptance: the completed ligands are SKIPPED
    # (the engine's own heuristic; the hours-long screen re-runs in
    # seconds)
    assert result2["n_skipped"] == 3
    assert result2["n_ok"] == 3
    for row in result2["rows"]:
        assert row["skipped"] is True

    # -- the census read lane (no job, pure filesystem truth) --
    r3 = client.get(
        f"/api/v1/docking/campaign/{campaign_id}/census",
        headers=auth_headers(),
    )
    assert r3.status_code == 200, r3.text
    assert r3.json()["census"] == {
        "total": 3, "docked": 3, "remaining": 0, "collisions": 0,
    }
    # the note states the engine's own heuristic caveats honestly
    assert "file-presence heuristic" in result2["note"]
    assert "Vina's own vocabulary" in result2["note"]

    # A campaign id is immutable with respect to receptor, ligand,
    # engine build and docking parameters.  Changing ligand text must be
    # rejected BEFORE the existing on-disk campaign inputs are overwritten.
    original_ligand = (
        campaign_dir / "ligands" / "lig1.pdbqt"
    ).read_text(encoding="utf-8")
    changed = [dict(row) for row in THREE_LIGANDS]
    changed[0]["text"] += "\nREMARK altered input\n"
    conflict = _submit(client, campaign_id=campaign_id, ligands=changed)
    assert conflict.status_code == 409, conflict.text
    assert (
        campaign_dir / "ligands" / "lig1.pdbqt"
    ).read_text(encoding="utf-8") == original_ligand
    assert (campaign_dir / "campaign.request.json").is_file()



def test_the_crashed_ligand_redo_rule(tmp_path: Path):
    # the engine's own census semantics, fixture-pinned WITHOUT any
    # engine: a zero-byte log marks a crashed job to REDO (the
    # batch_vina.py empty-log rule the engine documents)
    app = create_app(token=TEST_TOKEN, data_dir=tmp_path / "data")
    with TestClient(app, base_url="http://127.0.0.1") as client:
        campaign_dir = tmp_path / "data" / "campaigns" / "camp-fixture"
        (campaign_dir / "ligands").mkdir(parents=True)
        (campaign_dir / "out").mkdir(parents=True)
        for name in ("done", "crashed", "pending"):
            (campaign_dir / "ligands" / f"{name}.pdbqt").write_text(
                "REMARK ligand\nROOT\nENDROOT\nTER\nEND\n"
            )
        # done: pose + non-empty log -> docked
        (campaign_dir / "out" / "done_out.pdbqt").write_text("MODEL\n")
        (campaign_dir / "out" / "done.log").write_text("Vina run\n")
        # crashed: pose present but the ZERO-BYTE log -> redo
        (campaign_dir / "out" / "crashed_out.pdbqt").write_text("MODEL\n")
        (campaign_dir / "out" / "crashed.log").write_text("")
        # pending: nothing at all

        r = client.get(
            "/api/v1/docking/campaign/camp-fixture/census",
            headers=auth_headers(),
        )
        assert r.status_code == 200, r.text
        assert r.json()["census"] == {
            "total": 3, "docked": 1, "remaining": 2, "collisions": 0,
        }


def test_campaign_resume_refuses_changed_engine_binary(durable_client, tmp_path: Path):
    first = _submit(durable_client)
    assert first.status_code == 200, first.text
    body = first.json()
    assert _wait_job(durable_client, body["job"]["job_id"], auth_headers()) == "COMPLETED"

    engine_path = tmp_path / "bin" / ("vina.bat" if os.name == "nt" else "vina")
    original = engine_path.read_text(encoding="utf-8")
    marker = "\nREM modified engine identity\n" if os.name == "nt" else "\n# modified engine identity\n"
    engine_path.write_text(original + marker, encoding="utf-8")

    resumed = _submit(durable_client, campaign_id=body["campaign_id"])
    assert resumed.status_code == 409, resumed.text
    assert "engine binary" in resumed.json()["detail"]


def test_legacy_campaign_with_outputs_cannot_be_resumed_without_provenance(
    durable_client, tmp_path: Path
):
    campaign_dir = tmp_path / "data" / "campaigns" / "legacy-campaign"
    (campaign_dir / "out").mkdir(parents=True)
    (campaign_dir / "out" / "lig1_out.pdbqt").write_text("old pose\n")
    (campaign_dir / "out" / "lig1.log").write_text("old log\n")

    response = _submit(durable_client, campaign_id="legacy-campaign")
    assert response.status_code == 409, response.text
    assert "no provenance manifest" in response.json()["detail"]
    assert not (campaign_dir / "campaign.request.json").exists()


def test_the_honest_refusal_lanes(tmp_path: Path):
    app = create_app(token=TEST_TOKEN, data_dir=tmp_path / "data")
    with TestClient(app, base_url="http://127.0.0.1") as client:
        # an unknown campaign_id is a 404
        r = _submit(client, campaign_id="campaign-does-not-exist")
        assert r.status_code == 404

        # a filename-unsafe campaign_id is a 422 (no path traversal)
        r = _submit(client, campaign_id="../../etc")
        assert r.status_code == 422

        # a filename-unsafe ligand name is a 422
        r = _submit(
            client,
            ligands=[{"name": "../escape", "text": "ROOT\nENDROOT\n"}],
        )
        assert r.status_code == 422

        # a Windows device name is a 422 too: the DTO rule, not the
        # route, refuses it (one rule for every name that becomes a file)
        r = _submit(
            client,
            ligands=[{"name": "CON", "text": "ROOT\nENDROOT\n"}],
        )
        assert r.status_code == 422

        # duplicate ligand names are a 422 (the stems would collide)
        r = _submit(
            client,
            ligands=[
                {"name": "same", "text": "ROOT\nENDROOT\n"},
                {"name": "same", "text": "ROOT\nENDROOT\n"},
            ],
        )
        assert r.status_code == 422

        # the census lane's own bounds
        r = client.get(
            "/api/v1/docking/campaign/no-such-campaign/census",
            headers=auth_headers(),
        )
        assert r.status_code == 404
