"""Part 36 — improved demo assets shipped with the Windows GUI.

Pins the new real ligand/receptor demos and the honest catalog wording:
the extended 24-drug ligand library, the real aspirin PDBQT, the cleaned
1AKI receptor PDB, and the synthetic contact-geometry disclosure.
"""

from __future__ import annotations

from pathlib import Path

import pandas as pd
from rdkit import Chem

from pharmaml.api.routes import samples as samples_module
from pharmaml.docking.contacts import read_pdb_atoms, read_pdbqt_atoms

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "examples" / "data"


def _entry(sample_id: str) -> dict:
    for entry in samples_module._CATALOG:
        if entry["id"] == sample_id:
            return entry
    raise AssertionError(f"catalog lost sample {sample_id!r}")


def test_extended_ligand_library_is_clean_unique_and_includes_starter_eight() -> None:
    frame = pd.read_csv(DATA / "ligand_library_extended.csv")
    assert frame.shape == (24, 2)
    assert list(frame.columns) == ["name", "SMILES"]
    assert frame["name"].is_unique
    mols = [Chem.MolFromSmiles(str(s)) for s in frame["SMILES"]]
    assert all(mol is not None for mol in mols)
    canonical = [Chem.MolToSmiles(mol) for mol in mols if mol is not None]
    assert len(set(canonical)) == 24
    starter = pd.read_csv(DATA / "ligand_library.csv")
    assert set(starter["SMILES"]) <= set(frame["SMILES"])


def test_extended_library_catalog_entry_serves_the_file() -> None:
    entry = _entry("docking-ligand-library-extended")
    assert entry["filename"] == "ligand_library_extended.csv"
    assert entry["kind"] == "library"
    assert entry["workflows"] == ("molecular-docking", "generative-ai", "chemistry")
    assert "24" in entry["description"]


def test_aspirin_demo_ligand_is_a_real_bonded_pdbqt() -> None:
    path = DATA / "aspirin_demo_ligand.pdbqt"
    text = path.read_text(encoding="utf-8")
    assert "REMARK SMILES CC(=O)Oc1ccccc1C(=O)O" in text
    assert "ROOT" in text and "ENDROOT" in text and "BRANCH" in text
    assert "TORSDOF 4" in text
    atoms = read_pdbqt_atoms(path)
    assert len(atoms) == 14
    assert any(atom.autodock_type == "HD" for atom in atoms)
    entry = _entry("aspirin-ligand-pdbqt")
    assert entry["file_type"] == "pdbqt"
    assert "real" in entry["description"].lower()
    assert "14 atoms" in entry["description"]


def test_cleaned_lysozyme_receptor_removes_only_waters() -> None:
    raw = read_pdb_atoms(DATA / "lysozyme_1aki.pdb")
    clean = read_pdb_atoms(DATA / "lysozyme_1aki_clean.pdb")
    assert len(clean) == 1001
    assert all(atom.resname != "HOH" for atom in clean)
    assert all(atom.chain == "A" for atom in clean)
    raw_protein = [atom for atom in raw if atom.resname != "HOH"]
    assert len(raw_protein) == len(clean)
    assert [(a.serial, a.x, a.y, a.z) for a in raw_protein] == [
        (a.serial, a.x, a.y, a.z) for a in clean
    ]
    entry = _entry("lysozyme-receptor-clean")
    assert entry["filename"] == "lysozyme_1aki_clean.pdb"
    assert entry["file_type"] == "pdb"
    assert "water" in entry["description"].lower()


def test_contact_demo_ligand_description_discloses_synthetic_geometry() -> None:
    entry = _entry("demo-ligand-pdbqt")
    assert entry["filename"] == "contacts_demo_ligand.pdbqt"
    text = f"{entry['title']} {entry['description']}".lower()
    assert "synthetic" in text
    assert "not a bonded molecule" in text
    assert "aspirin-ligand-pdbqt" in entry["description"]
