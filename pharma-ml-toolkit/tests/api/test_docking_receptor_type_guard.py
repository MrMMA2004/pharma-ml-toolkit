"""r762 — the pre-launch AD4 receptor atom-type guard (the 'O' class).

The exactly-observed Windows failure (the user's preserved diagnostic
log, v1.2.307-era build)::

    autogrid4.exe: ERROR:
    receptor file contains unknown type: 'O'
    add parameters for it to the parameter library first

is the raw-PDB-element leak class: a receptor PDBQT produced outside
the Meeko receptor-preparation lane carries element symbols in the
AutoDock type column ('O' where the AD4 parameter library only knows
OA/OS).  The engine answered only AFTER it had spawned and burned the
launch; the r762 guard refuses the class BEFORE any work starts:

* ``unknown_receptor_atom_types`` — the detector (verbatim tokens,
  after the general-type mapping; wrong-case variants refused — the
  engine reads the column verbatim);
* ``receptor_atom_type_refusal`` — the typed remediation message;
* ``validate_receptor_atom_types`` — the path-raising wrapper;
* the ``POST /api/v1/docking/dock`` route validates ``receptor_pdbqt``
  text up front in BOTH modes (before the engine check);
* ``dock_smiles_array`` refuses before ligand preparation or engine
  resolution (engine == autodock4);
* ``run_autodold4``'s campaign lane refuses ``r.pdbqt`` before the
  autogrid spawn (a typed not-ok result, never an engine failure log).
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.docking.preparation import (
    receptor_atom_type_refusal,
    unknown_receptor_atom_types,
    validate_receptor_atom_types,
)
from pharmaml.exceptions import DataValidationError

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _pdbqt_atom(serial: int, name: str, resname: str, x: float, y: float,
                z: float, atom_type: str) -> str:
    return (
        f"ATOM  {serial:5d} {name:>4s} {resname:>3s} A   1    "
        f"{x:8.3f}{y:8.3f}{z:8.3f}{1.0:6.2f}{0.0:6.2f}    0.000 {atom_type:>2s}"
    )


#: the user's exact class: raw element symbols where AD4 wants OA/OS
BAD_RECEPTOR_PDBQT = "\n".join([
    "REMARK  Name = leaked_element_symbols",
    _pdbqt_atom(1, "CA", "ALA", 0.0, 0.0, 0.0, "C"),
    _pdbqt_atom(2, "N", "ALA", 1.2, 0.0, 0.0, "N"),
    _pdbqt_atom(3, "O", "ALA", 2.4, 0.0, 0.0, "O"),
    _pdbqt_atom(4, "OXT", "ALA", 3.0, 0.0, 0.0, "O"),
]) + "\n"

#: a correctly prepared receptor (the toolkit's own Meeko lane shape)
GOOD_RECEPTOR_PDBQT = "\n".join([
    "REMARK  Name = meeko_prepared",
    _pdbqt_atom(1, "CA", "ALA", 0.0, 0.0, 0.0, "C"),
    _pdbqt_atom(2, "N", "ALA", 1.2, 0.0, 0.0, "N"),
    _pdbqt_atom(3, "O", "ALA", 2.4, 0.0, 0.0, "OA"),
    _pdbqt_atom(4, "HD", "ALA", 0.6, 1.0, 0.0, "HD"),
    _pdbqt_atom(5, "SD", "MET", 4.0, 1.0, 0.0, "SA"),
]) + "\n"

#: the general types Meeko sometimes emits — mapped through, accepted
GENERAL_TYPE_PDBQT = "\n".join([
    "REMARK  Name = general_types",
    _pdbqt_atom(1, "CA", "ALA", 0.0, 0.0, 0.0, "CG0"),
    _pdbqt_atom(2, "O", "ALA", 2.4, 0.0, 0.0, "OG"),
]) + "\n"


# ---------------------------------------------------------------------------
# the detector + the refusal
# ---------------------------------------------------------------------------

def test_detector_names_the_leaked_element_symbols():
    assert unknown_receptor_atom_types(BAD_RECEPTOR_PDBQT) == ["O"]


def test_detector_accepts_the_meeko_lane_types():
    assert unknown_receptor_atom_types(GOOD_RECEPTOR_PDBQT) == []


def test_detector_maps_general_types_through():
    assert unknown_receptor_atom_types(GENERAL_TYPE_PDBQT) == []


def test_detector_refuses_the_wrong_case_variant():
    wrong_case = "\n".join([
        _pdbqt_atom(1, "CL", "ALA", 0.0, 0.0, 0.0, "CL"),
    ]) + "\n"
    # the engine reads the column verbatim: 'CL' is not 'Cl'
    assert unknown_receptor_atom_types(wrong_case) == ["CL"]


def test_refusal_names_the_type_and_the_remediation():
    message = receptor_atom_type_refusal(["O"])
    assert "the AD4 grid parameter library does not know" in message
    assert "'O'" in message
    assert "receptor-preparation lane" in message
    assert "Meeko pipeline" in message


def test_validate_raises_the_typed_422(tmp_path: Path):
    path = tmp_path / "leaked.pdbqt"
    path.write_text(BAD_RECEPTOR_PDBQT, encoding="utf-8")
    with pytest.raises(DataValidationError) as raised:
        validate_receptor_atom_types(path)
    assert "'O'" in str(raised.value)


def test_validate_passes_the_prepared_receptor(tmp_path: Path):
    path = tmp_path / "prepared.pdbqt"
    path.write_text(GOOD_RECEPTOR_PDBQT, encoding="utf-8")
    validate_receptor_atom_types(path)  # no raise


# ---------------------------------------------------------------------------
# the route-level guard (both modes, before the engine check)
# ---------------------------------------------------------------------------

def test_dock_route_refuses_the_leaked_receptor_before_engines(client):
    """The user's exact flow: POST /docking/dock with engine=autodock4
    and a raw-element-symbol receptor answers the typed 422 up front —
    before the engine-availability boundary (this host carries no
    autogrid4; the refusal proves the guard fired first)."""
    response = client.post(
        "/api/v1/docking/dock",
        headers=auth_headers(),
        json={
            "smiles": ["CCO"],
            "receptor_pdbqt": BAD_RECEPTOR_PDBQT,
            "engine": "autodock4",
            "mode": "sync",
        },
    )
    assert response.status_code == 422, response.text
    detail = json.dumps(response.json())
    assert "the AD4 grid parameter library does not know" in detail
    assert "Meeko pipeline" in detail


def test_dock_route_leaves_vina_receptor_typing_to_vina(client):
    """Vina computes its own typing — the guard is the AD4 lane's own
    class only; a vina request with the same receptor is NOT refused by
    this guard (it proceeds to the engine boundary)."""
    response = client.post(
        "/api/v1/docking/dock",
        headers=auth_headers(),
        json={
            "smiles": ["CCO"],
            "receptor_pdbqt": BAD_RECEPTOR_PDBQT,
            "engine": "vina",
            "mode": "sync",
        },
    )
    assert response.status_code != 422 or "AD4 grid parameter" not in json.dumps(
        response.json()
    )


def test_dock_route_accepts_the_prepared_receptor_at_the_guard(client):
    """A correctly prepared receptor passes the guard (the request then
    rides the engine boundary as before — never the type refusal)."""
    response = client.post(
        "/api/v1/docking/dock",
        headers=auth_headers(),
        json={
            "smiles": ["CCO"],
            "receptor_pdbqt": GOOD_RECEPTOR_PDBQT,
            "engine": "autodock4",
            "mode": "sync",
        },
    )
    body = json.dumps(response.json())
    assert "AD4 grid parameter library does not know" not in body


# ---------------------------------------------------------------------------
# the dock_smiles_array pre-work guard
# ---------------------------------------------------------------------------

def test_dock_smiles_array_refuses_before_any_work(tmp_path: Path):
    """The pre-work class: the guard fires BEFORE engine resolution and
    before any ligand preparation (no engine binaries exist on this
    host — a guard that fired late would answer the engine 422 instead
    of the typed refusal)."""
    from pharmaml.docking.smiles_docking import dock_smiles_array

    receptor = tmp_path / "leaked.pdbqt"
    receptor.write_text(BAD_RECEPTOR_PDBQT, encoding="utf-8")
    with pytest.raises(DataValidationError) as raised:
        dock_smiles_array(
            smiles=["CCO"],
            receptor=str(receptor),
            out_dir=str(tmp_path / "campaign"),
            engine="autodock4",
            center=(0.0, 0.0, 0.0),
            size=(22.5, 22.5, 22.5),
        )
    assert "'O'" in str(raised.value)
    # no ligand folder was ever prepared — the launch never started
    assert not (tmp_path / "campaign").exists()


def test_dock_smiles_array_prepared_receptor_passes_the_guard(tmp_path: Path):
    """The Meeko-shaped receptor passes the type guard and proceeds to
    the next boundary — whatever that boundary is on this HOST (the
    r763 Windows-lane catch: the shipped ``engines/*.exe`` make the
    Windows Release runner a bundled-engine host, where the campaign
    completes instead of raising the missing-engine refusal — the
    r762 assumption that the engine is absent everywhere was
    host-specific and failed the Windows API gate with DID NOT RAISE).
    The typed refusal is never about a prepared receptor either way:
    an exception never carries the type-guard words, and a completion
    is itself the proof the guard passed (a typed refusal would have
    raised before any engine work began)."""
    from pharmaml.docking.smiles_docking import dock_smiles_array

    receptor = tmp_path / "prepared.pdbqt"
    receptor.write_text(GOOD_RECEPTOR_PDBQT, encoding="utf-8")
    try:
        dock_smiles_array(
            smiles=["CCO"],
            receptor=str(receptor),
            out_dir=str(tmp_path / "campaign2"),
            engine="autodock4",
            center=(0.0, 0.0, 0.0),
            size=(22.5, 22.5, 22.5),
        )
        # the bundled-engine host (the Windows Release runner): the
        # campaign completed — the guard passed by construction.
    except Exception as exc:  # noqa: BLE001 — the environmental
        # boundary on engine-less hosts (the Linux CI class) — never
        # the type refusal
        assert "AD4 grid parameter library does not know" not in str(exc)


# ---------------------------------------------------------------------------
# the campaign lane's run_autodock4 preflight (typed not-ok, no spawn)
# ---------------------------------------------------------------------------

def test_run_autodock4_refuses_the_gpf_referenced_leaked_receptor(tmp_path: Path):
    """The GPF's own receptor directive is checked before AutoGrid spawns."""
    from pharmaml.docking.workflow import run_autodock4

    work = tmp_path / "ligand01"
    work.mkdir()
    (work / "r.gpf").write_text(
        "ligand_types C\nreceptor alternate_receptor.pdbqt\nnpts 40 40 40\n",
        encoding="utf-8",
    )
    # Deliberately do not create the conventional r.pdbqt. The engine reads
    # alternate_receptor.pdbqt because that is what the GPF actually names.
    (work / "alternate_receptor.pdbqt").write_text(
        BAD_RECEPTOR_PDBQT, encoding="utf-8"
    )
    result = run_autodock4(work)
    assert result.ok is False
    assert "preflight" in str(result.error)
    assert "'O'" in str(result.error)
    assert "alternate_receptor.pdbqt" in str(result.error)
    # the engine never spawned: no glg, no failure log
    assert not (work / "r.glg").exists()
    assert not (work / "autogrid4.failure.log").exists()




@pytest.mark.parametrize(
    "reference",
    [
        "../outside_receptor.pdbqt",
        r"..\outside_receptor.pdbqt",
        r"C:\outside_receptor.pdbqt",
        r"\\server\share\outside_receptor.pdbqt",
        "/tmp/outside_receptor.pdbqt",
    ],
)
def test_run_autodock4_refuses_posix_and_windows_gpf_paths(
    tmp_path: Path, reference: str
):
    """GPF paths are a single component on both supported host families."""
    from pharmaml.docking.workflow import run_autodock4

    work = tmp_path / "ligand_escape"
    work.mkdir()
    (work / "r.gpf").write_text(
        f"ligand_types C\nreceptor {reference}\n", encoding="utf-8"
    )
    result = run_autodock4(work)
    assert result.ok is False
    assert "single safe filename inside the docking run directory" in str(result.error)
    assert not (work / "r.glg").exists()
    assert not (work / "autodock4.failure.log").exists()


def test_run_autodock4_refuses_a_gpf_receptor_symlink_escape(tmp_path: Path):
    """Resolving the GPF reference must not follow a symlink outside work."""
    from pharmaml.docking.workflow import run_autodock4

    work = tmp_path / "ligand_symlink"
    work.mkdir()
    outside = tmp_path / "outside_receptor.pdbqt"
    outside.write_text(BAD_RECEPTOR_PDBQT, encoding="utf-8")
    linked = work / "linked_receptor.pdbqt"
    try:
        linked.symlink_to(outside)
    except (OSError, NotImplementedError):
        pytest.skip("symlink creation is not permitted on this host")
    (work / "r.gpf").write_text(
        "ligand_types C\nreceptor linked_receptor.pdbqt\n", encoding="utf-8"
    )
    result = run_autodock4(work)
    assert result.ok is False
    assert "symlink escape" in str(result.error)
    assert not (work / "r.glg").exists()
    assert not (work / "autogrid4.failure.log").exists()


def test_run_autodock4_refuses_a_missing_gpf_receptor(tmp_path: Path):
    """An unresolved GPF reference must never be deferred to AutoGrid."""
    from pharmaml.docking.workflow import run_autodock4

    work = tmp_path / "ligand_missing"
    work.mkdir()
    (work / "r.gpf").write_text(
        "ligand_types C\nreceptor not_present.pdbqt\n", encoding="utf-8"
    )
    result = run_autodock4(work)
    assert result.ok is False
    assert "receptor preflight" in str(result.error)
    # r769 (the db-safety wave): the explicit is_file() refusal now
    # fires ahead of the OSError class -- the message names the missing
    # reference instead of the generic "missing or unreadable" wording
    # (which stays the OSError-catch path's own message).
    assert "is not a file" in str(result.error)
    assert not (work / "r.glg").exists()
    assert not (work / "autogrid4.failure.log").exists()
