"""part23 §3.1 — the real structure file import lane of
``POST /api/v1/docking/import``.

The Docking page was paste-only (a SMILES textarea for ligands, a PDB/PDBQT
textarea for the receptor, a TYPED "filename" text field — zero file inputs
across the page's 3,829 lines).  The import route opens the real-file lane
as a multipart upload of two OPTIONAL parts, at least one required:

* the transport rules answer first and are wheel-independent (mirrored
  from the md.py load lane's own order): the suffix whitelist 415, the
  datasets lane's shared 64 MiB cap 413, the empty file 422;
* a receptor (``.pdb`` / ``.pdbqt`` / ``.cif`` / ``.mmcif``) rides the
  SAME ``prepare_protein`` the paste lane serves (the engine detects
  mmCIF itself), registers the ORIGINAL upload as a ``kind="structure"``
  artifact and the cleaned receptor as the ``kind="receptor-pdbqt"``
  artifact the download lane already serves;
* a ligand (``.sdf`` / ``.mol`` / ``.smi`` / ``.smiles``) parses
  server-side with RDKit into canonical SMILES + names, every failed
  molecule a served ``{row, input, reason}`` reject row (part23 §2.1's
  reject accounting), and a file where NO molecule parses is the honest
  422 listing those rejects.
"""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"

REPO_ROOT = Path(__file__).resolve().parents[2]
CRAMBIN_PDB = REPO_ROOT / "tests" / "data" / "1crn.pdb"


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


#: the tiny passthrough receptor the existing suite pins (5 records, the
#: HOH water stripped by the re-filter -> 4 output atoms)
TINY_RECEPTOR_PDBQT = "\n".join([
    "REMARK  Name = tiny_receptor",
    _pdbqt_atom(1, "CA", "ALA", 0.0, 0.0, 0.0, "C"),
    _pdbqt_atom(2, "N", "ALA", 1.2, 0.0, 0.0, "N"),
    _pdbqt_atom(3, "O", "ALA", 2.4, 0.0, 0.0, "OA"),
    _pdbqt_atom(4, "HD", "ALA", 0.6, 1.0, 0.0, "HD"),
    _pdbqt_atom(5, "O", "HOH", 9.0, 9.0, 9.0, "OA"),
]) + "\n"

#: a REAL minimal inline PDB receptor — ONE COMPLETE alanine residue
#: (N/CA/C/O/CB, the template's own five heavy atoms; Meeko adds the
#: polar hydrogen -> 6 output atoms).  A truncated multi-residue
#: fragment is NOT honest input: Meeko's template matching rejects the
#: incomplete residue with its own PolymerCreationError.
#: (join kept one-record-per-line — the file format's own shape; the
#: FLY002 fold would hide the ATOM records in one unreadable literal)
TINY_RECEPTOR_PDB = "\n".join([  # noqa: FLY002
    "ATOM      1  N   ALA A   1      -0.953   0.749   0.000  1.00  0.00           N",
    "ATOM      2  CA  ALA A   1       0.287   0.000   0.000  1.00  0.00           C",
    "ATOM      3  C   ALA A   1       1.512   0.742   0.000  1.00  0.00           C",
    "ATOM      4  O   ALA A   1       2.422   0.079   0.000  1.00  0.00           O",
    "ATOM      5  CB  ALA A   1       0.169  -1.293  -0.275  1.00  0.00           C",
    "TER",
    "END",
]) + "\n"


def _ethanol_molblock() -> str:
    """A REAL ethanol V2000 block (3 heavy atoms, 2 bonds)."""
    # one-record-per-line mirrors the molfile's own line format (the
    # FLY002 fold would hide the CTAB records in one unreadable literal)
    return "\n".join([  # noqa: FLY002
        "ethanol",
        "  Mrv  2D",
        "",
        "  3  2  0  0  0  0            999 V2000",
        "   -1.2990   -0.2500    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0",
        "    0.0000    0.5000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0",
        "    1.2990   -0.2500    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0",
        "  1  2  1  0  0  0  0",
        "  2  3  1  0  0  0  0",
        "M  END",
    ])


def _benzoic_molblock() -> str:
    """A REAL benzoic acid V2000 block (RDKit's own output, verbatim)."""
    # verbatim RDKit output, one CTAB line per line (the FLY002 fold
    # would hide the records in one unreadable literal)
    return "\n".join([  # noqa: FLY002
        "benzoic acid",
        "     RDKit          2D",
        "",
        "  9  9  0  0  0  0  0  0  0  0999 V2000",
        "    2.5833    1.2990    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0",
        "    1.8333    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0",
        "    2.5833   -1.2990    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0",
        "    0.3333   -0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0",
        "   -0.4167    1.2990    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0",
        "   -1.9167    1.2990    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0",
        "   -2.6667    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0",
        "   -1.9167   -1.2990    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0",
        "   -0.4167   -1.2990    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0",
        "  1  2  2  0",
        "  2  3  1  0",
        "  2  4  1  0",
        "  4  5  2  0",
        "  5  6  1  0",
        "  6  7  2  0",
        "  7  8  1  0",
        "  8  9  2  0",
        "  9  4  1  0",
        "M  END",
    ])


#: the three-record SDF fixture: ethanol + benzoic acid + one broken CTAB
TWO_GOOD_ONE_BAD_SDF = (
    _ethanol_molblock()
    + "\n$$$$\n"
    + _benzoic_molblock()
    + "\n$$$$\n"
    + "broken_record\n  this is not a counts line\n\n\n$$$$\n"
)


class TestReceptorImport:

    def test_pdb_receptor_imports_and_registers_both_artifacts(self, client):
        pytest.importorskip(
            "meeko", reason="the pdb lane needs the pinned meeko extra"
        )
        data = CRAMBIN_PDB.read_bytes()
        response = client.post(
            "/api/v1/docking/import",
            files={"receptor": ("1crn.pdb", data, "chemical/x-pdb")},
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["ligand"] is None
        receptor = body["receptor"]
        # the SAME prepare_protein audit the paste lane serves (the
        # crambin-pinned numbers)
        report = receptor["report"]
        assert report["mode"] == "meeko"
        assert report["input_atoms"] == 327
        assert report["residues"] == 46
        assert report["output_atoms"] == 394
        assert report["source"] == "1crn.pdb"
        # BOTH artifacts registered: the original upload (kind structure)
        # and the cleaned receptor (kind receptor-pdbqt)
        assert receptor["original_artifact"]["kind"] == "structure"
        assert receptor["original_artifact"]["content_type"] == "chemical/x-pdb"
        assert receptor["original_artifact"]["size_bytes"] == len(data)
        assert receptor["original_artifact"]["meta"]["filename"] == "1crn.pdb"
        assert (
            receptor["cleaned_artifact_id"]
            == receptor["cleaned_artifact"]["artifact_id"]
        )
        assert receptor["cleaned_artifact"]["kind"] == "receptor-pdbqt"
        assert receptor["cleaned_artifact"]["meta"]["mode"] == "meeko"
        assert (
            receptor["cleaned_artifact"]["meta"]["imported_from_artifact_id"]
            == receptor["original_artifact_id"]
        )
        # the artifact listing carries both, digest-verified via the
        # download lane's own headers
        listing = client.get("/api/v1/artifacts", headers=auth_headers())
        assert listing.status_code == 200, listing.text
        ids = {row["artifact_id"] for row in listing.json()["artifacts"]}
        assert receptor["original_artifact_id"] in ids
        assert receptor["cleaned_artifact_id"] in ids
        original_dl = client.get(
            "/api/v1/artifacts/"
            f"{receptor['original_artifact_id']}/download",
            headers=auth_headers(),
        )
        assert original_dl.status_code == 200
        assert original_dl.content == data
        cleaned_dl = client.get(
            "/api/v1/artifacts/"
            f"{receptor['cleaned_artifact_id']}/download",
            headers=auth_headers(),
        )
        assert cleaned_dl.status_code == 200
        assert b"ATOM" in cleaned_dl.content

    def test_small_inline_pdb_pins_atom_counts_and_both_artifacts(
        self, client
    ):
        pytest.importorskip(
            "meeko", reason="the pdb lane needs the pinned meeko extra"
        )
        data = TINY_RECEPTOR_PDB.encode("utf-8")
        response = client.post(
            "/api/v1/docking/import",
            files={"receptor": ("tiny.pdb", data, "chemical/x-pdb")},
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        receptor = response.json()["receptor"]
        # the pinned Meeko audit for ONE complete alanine residue: the
        # five template heavy atoms in, the polar hydrogen added out
        assert receptor["report"]["mode"] == "meeko"
        assert receptor["report"]["input_atoms"] == 5
        assert receptor["report"]["residues"] == 1
        assert receptor["report"]["output_atoms"] == 6
        # BOTH artifacts registered, verified through the artifacts
        # listing + the download lane's own bytes
        listing = client.get("/api/v1/artifacts", headers=auth_headers())
        assert listing.status_code == 200, listing.text
        ids = {row["artifact_id"] for row in listing.json()["artifacts"]}
        assert receptor["original_artifact_id"] in ids
        assert receptor["cleaned_artifact_id"] in ids
        original_dl = client.get(
            "/api/v1/artifacts/"
            f"{receptor['original_artifact_id']}/download",
            headers=auth_headers(),
        )
        assert original_dl.status_code == 200
        assert original_dl.content == data
        assert original_dl.headers["content-type"].startswith(
            "chemical/x-pdb"
        )
        cleaned_dl = client.get(
            "/api/v1/artifacts/"
            f"{receptor['cleaned_artifact_id']}/download",
            headers=auth_headers(),
        )
        assert cleaned_dl.status_code == 200
        assert b"ATOM" in cleaned_dl.content

    def test_pdbqt_receptor_rides_the_passthrough_lane(self, client):
        response = client.post(
            "/api/v1/docking/import",
            files={
                "receptor": (
                    "tiny.pdbqt",
                    TINY_RECEPTOR_PDBQT.encode("utf-8"),
                    "text/plain",
                )
            },
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        receptor = response.json()["receptor"]
        assert receptor["report"]["mode"] == "pdbqt"
        # the passthrough pins: 5 input ATOM records, the water stripped
        assert receptor["report"]["input_atoms"] == 5
        assert receptor["report"]["waters_removed"] == 1
        assert receptor["report"]["output_atoms"] == 4
        assert receptor["original_artifact"]["content_type"] == (
            "chemical/x-pdb"
        )

    def test_receptor_without_atom_records_is_the_engine_422(self, client):
        response = client.post(
            "/api/v1/docking/import",
            files={
                "receptor": (
                    "empty.pdb",
                    b"REMARK  nothing but a remark\n",
                    "chemical/x-pdb",
                )
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422, response.text
        assert "ATOM" in response.json()["detail"] or "HETATM" in (
            response.json()["detail"]
        )


class TestLigandImport:

    def test_sdf_two_good_one_bad_yields_two_smiles_one_reject(self, client):
        response = client.post(
            "/api/v1/docking/import",
            files={
                "ligand": (
                    "library.sdf",
                    TWO_GOOD_ONE_BAD_SDF.encode("utf-8"),
                    "chemical/x-mdl-sdfile",
                )
            },
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["receptor"] is None
        ligand = body["ligand"]
        # two canonical SMILES parsed, one honest reject row
        assert ligand["n_molecules"] == 2
        assert ligand["smiles"] == ["CCO", "O=C(O)c1ccccc1"]
        assert ligand["names"] == ["ethanol", "benzoic acid"]
        assert ligand["n_rejected"] == 1
        assert len(ligand["rejected"]) == 1
        reject = ligand["rejected"][0]
        assert reject["row"] == 3
        assert reject["input"] == "broken_record"
        assert "RDKit could not parse" in reject["reason"]
        # the original file registers as a structure artifact
        assert ligand["original_artifact"]["kind"] == "structure"
        assert ligand["original_artifact"]["content_type"] == (
            "chemical/x-mdl-sdfile"
        )
        assert ligand["original_artifact"]["meta"]["n_molecules"] == 2
        assert ligand["original_artifact"]["meta"]["n_rejected"] == 1
        # the download lane serves the original bytes verbatim
        dl = client.get(
            f"/api/v1/artifacts/{ligand['original_artifact_id']}/download",
            headers=auth_headers(),
        )
        assert dl.status_code == 200
        assert dl.content == TWO_GOOD_ONE_BAD_SDF.encode("utf-8")

    def test_mol_single_record_parses(self, client):
        response = client.post(
            "/api/v1/docking/import",
            files={
                "ligand": (
                    "ethanol.mol",
                    (_ethanol_molblock() + "\n").encode("utf-8"),
                    "chemical/x-mdl-sdfile",
                )
            },
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        ligand = response.json()["ligand"]
        assert ligand["smiles"] == ["CCO"]
        assert ligand["names"] == ["ethanol"]
        assert ligand["n_rejected"] == 0

    def test_smi_file_with_names_parses(self, client):
        smi = "CCO ethanol\nCC(=O)O acetic acid\nnot_a_smiles broken\n"
        response = client.post(
            "/api/v1/docking/import",
            files={
                "ligand": (
                    "set.smi",
                    smi.encode("utf-8"),
                    "chemical/x-daylight-smiles",
                )
            },
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        ligand = response.json()["ligand"]
        # the first token is the SMILES, the rest the name (row 3 fails)
        assert ligand["smiles"] == ["CCO", "CC(=O)O"]
        assert ligand["names"] == ["ethanol", "acetic acid"]
        assert ligand["n_molecules"] == 2
        assert ligand["n_rejected"] == 1
        assert ligand["rejected"][0]["row"] == 3
        assert ligand["rejected"][0]["input"] == "not_a_smiles"
        assert ligand["original_artifact"]["content_type"] == (
            "chemical/x-daylight-smiles"
        )

    def test_smiles_alias_suffix_parses_like_smi(self, client):
        response = client.post(
            "/api/v1/docking/import",
            files={"ligand": ("set.smiles", b"CCO ethanol\n")},
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        assert response.json()["ligand"]["smiles"] == ["CCO"]

    def test_all_invalid_ligand_is_the_honest_422_with_rejects(self, client):
        smi = "not_a_smiles one\nalso_bad two\nC1CC three\n"
        response = client.post(
            "/api/v1/docking/import",
            files={"ligand": ("bad.smi", smi.encode("utf-8"))},
            headers=auth_headers(),
        )
        assert response.status_code == 422, response.text
        detail = response.json()["detail"]
        assert "no molecule" in detail
        assert "bad.smi" in detail
        # the rejects are listed (bounded to the first 10)
        assert "row 1" in detail
        assert "row 3" in detail

    def test_all_invalid_sdf_is_the_honest_422(self, client):
        broken = "broken_one\n  nope\n\n$$$$\nbroken_two\n  nope\n\n$$$$\n"
        response = client.post(
            "/api/v1/docking/import",
            files={"ligand": ("bad.sdf", broken.encode("utf-8"))},
            headers=auth_headers(),
        )
        assert response.status_code == 422, response.text
        assert "no molecule" in response.json()["detail"]


class TestTransportRules:

    def test_wrong_suffix_is_415(self, client):
        response = client.post(
            "/api/v1/docking/import",
            files={"receptor": ("protein.txt", b"hello")},
            headers=auth_headers(),
        )
        assert response.status_code == 415, response.text
        assert "Unsupported receptor file type" in response.json()["detail"]
        response = client.post(
            "/api/v1/docking/import",
            files={"ligand": ("library.xyz", b"hello")},
            headers=auth_headers(),
        )
        assert response.status_code == 415, response.text
        assert "Unsupported ligand file type" in response.json()["detail"]

    def test_empty_body_no_files_is_422(self, client):
        response = client.post(
            "/api/v1/docking/import", headers=auth_headers()
        )
        assert response.status_code == 422, response.text
        assert "at least one structure file" in response.json()["detail"]

    def test_empty_file_is_422(self, client):
        response = client.post(
            "/api/v1/docking/import",
            files={"ligand": ("empty.smi", b"")},
            headers=auth_headers(),
        )
        assert response.status_code == 422, response.text
        assert "Empty ligand upload" in response.json()["detail"]

    def test_upload_cap_enforced(self, client, monkeypatch):
        monkeypatch.setattr(
            "pharmaml.api.routes.docking.MAX_UPLOAD_BYTES", 64
        )
        payload = b"ATOM      1  N   MET     1      " * 8  # 224 bytes
        response = client.post(
            "/api/v1/docking/import",
            files={"receptor": ("protein.pdb", payload)},
            headers=auth_headers(),
        )
        assert response.status_code == 413, response.text
        assert "byte session cap" in response.json()["detail"]


class TestBothPartsTogether:

    def test_receptor_and_ligand_in_one_upload(self, client):
        response = client.post(
            "/api/v1/docking/import",
            files=[
                ("receptor", ("tiny.pdbqt", TINY_RECEPTOR_PDBQT.encode())),
                ("ligand", ("ethanol.smi", b"CCO ethanol\n")),
            ],
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["receptor"]["report"]["output_atoms"] == 4
        assert body["ligand"]["smiles"] == ["CCO"]
        # three artifacts total: both originals + the cleaned receptor
        listing = client.get("/api/v1/artifacts", headers=auth_headers())
        kinds = [row["kind"] for row in listing.json()["artifacts"]]
        assert kinds.count("structure") == 2
        assert kinds.count("receptor-pdbqt") == 1


#: part27 Phase 11 (r671) — a REAL minimal SYBYL MOL2 record: ONE
#: ethanol (C2H6O, 9 atoms, 8 bonds) with the file's own
#: @<TRIPOS>MOLECULE/ATOM/BOND tables the provenance cross-check counts.
TINY_MOL2 = "\n".join([  # noqa: FLY002
    "# ethanol.mol2 — the r671 test fixture (C2H6O, 9 atoms, 8 bonds;",
    "# the O carries exactly its two bonds: C2 + one H)",
    "@<TRIPOS>MOLECULE",
    "ethanol",
    "9 8 1 0 0",
    "SMALL",
    "NO_CHARGES",
    "",
    "",
    "@<TRIPOS>ATOM",
    "      1  C1    0.0000    0.0000    0.0000  C.3  1  UNK1  0.000",
    "      2  C2    1.5200    0.0000    0.0000  C.3  1  UNK1  0.000",
    "      3  O1    2.5100    0.8900    0.0000  O.3  1  UNK1  0.000",
    "      4  H1   -1.0900    0.0000    0.0000  H    1  UNK1  0.000",
    "      5  H2   -0.3630    1.0270    0.0000  H    1  UNK1  0.000",
    "      6  H3   -0.3630   -0.5140    0.8900  H    1  UNK1  0.000",
    "      7  H4    1.8830   -0.5140    0.8900  H    1  UNK1  0.000",
    "      8  HO    2.3230    1.8090    0.0000  H    1  UNK1  0.000",
    "      9  H5    1.8830    0.5140   -0.8900  H    1  UNK1  0.000",
    "@<TRIPOS>BOND",
    "    1    1    2  1",
    "    2    1    4  1",
    "    3    1    5  1",
    "    4    1    6  1",
    "    5    2    7  1",
    "    6    2    9  1",
    "    7    2    3  1",
    "    8    3    8  1",
]) + "\n"


class TestMol2LigandLane:
    """part27 Phase 11 (r664/r671) — the SYBYL MOL2 ligand import."""

    def test_the_mol2_round_trip_with_the_provenance(self, client):
        response = client.post(
            "/api/v1/docking/import",
            files={"ligand": ("ethanol.mol2", TINY_MOL2.encode())},
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        ligand = response.json()["ligand"]
        assert ligand["smiles"] == ["CCO"]
        assert ligand["names"] == ["ethanol"]
        assert ligand["n_molecules"] == 1
        assert ligand["n_rejected"] == 0
        # the file's OWN tables as the comparison surface: the atom/
        # bond counts agree with the @<TRIPOS> tables (9 atoms, 8 bonds
        # — the removeHs=False cross-check, never the H-stripped view)
        prov = ligand["mol2_provenance"]
        assert prov["format"] == "mol2"
        assert prov["blocks"] == 1
        molecule = prov["molecules"][0]
        assert molecule["name"] == "ethanol"
        assert molecule["table_atoms"] == 9
        assert molecule["table_bonds"] == 8
        assert molecule["parsed_atoms"] == 9
        assert molecule["parsed_bonds"] == 8
        assert "agrees with the file's own tables" in molecule["note"]

    def test_the_honest_422_for_a_broken_mol2(self, client):
        broken = "@<TRIPOS>MOLECULE\nbroken\n@@ nonsense\n"
        response = client.post(
            "/api/v1/docking/import",
            files={"ligand": ("broken.mol2", broken.encode())},
            headers=auth_headers(),
        )
        assert response.status_code == 422, response.text
        detail = response.json()["detail"]
        assert "malformed SYBYL block" in detail
        # the reject row names the record's own first line
        assert "row 1" in detail
        assert "broken" in detail

    def test_the_mol2_content_type_registers(self, client):
        response = client.post(
            "/api/v1/docking/import",
            files={"ligand": ("ethanol.mol2", TINY_MOL2.encode())},
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        listing = client.get("/api/v1/artifacts", headers=auth_headers())
        row = next(
            r for r in listing.json()["artifacts"]
            if r["kind"] == "structure" and r["filename"].endswith(".mol2")
        )
        assert row["content_type"] == "chemical/x-mol2"


class TestCanonicalLigandReconciliation:
    def test_exact_standard_inchi_matches_alternative_smiles_but_preserves_stereo(self, client):
        pytest.importorskip("rdkit.Chem.inchi")
        response = client.post(
            "/api/v1/docking/ligands/reconcile",
            headers=auth_headers(),
            json={
                "left": [
                    {"name": "benzene reference", "smiles": "c1ccccc1"},
                    {"name": "ethanol reference", "smiles": "CCO"},
                    {"name": "alanine stereo A", "smiles": "N[C@@H](C)C(=O)O"},
                ],
                "right": [
                    {"name": "benzene alternate", "smiles": "C1=CC=CC=C1"},
                    {"name": "ethanol alternate", "smiles": "OCC"},
                    {"name": "alanine stereo B", "smiles": "N[C@H](C)C(=O)O"},
                ],
            },
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["identity_basis"].startswith("exact full Standard InChI 1S")
        assert body["counts"]["exact_matches"] == 2
        assert body["counts"]["left_only"] == 1
        assert body["counts"]["right_only"] == 1
        assert {row["molecular_formula"] for row in body["matched"]} == {"C6H6", "C2H6O"}
        assert all(row["standard_inchi"].startswith("InChI=1S/") for row in body["matched"])
        assert "no separate salt stripping" in body["identity_policy"]["normalization"]

    def test_invalid_smiles_are_rejected_and_never_receive_an_identity(self, client):
        pytest.importorskip("rdkit.Chem.inchi")
        response = client.post(
            "/api/v1/docking/ligands/reconcile",
            headers=auth_headers(),
            json={
                "left": [{"name": "broken", "smiles": "C1CC"}],
                "right": [{"name": "ethanol", "smiles": "CCO"}],
            },
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["counts"]["rejected"] == 1
        assert body["rejected"][0]["side"] == "left"
        assert body["rejected"][0]["name"] == "broken"
        assert body["left_only"] == []
        assert body["right_only"][0]["standard_inchi_key"]
