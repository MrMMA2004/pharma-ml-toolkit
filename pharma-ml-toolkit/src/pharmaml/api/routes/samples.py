"""``/api/v1/samples`` — the part16 §8 (Phase 5) demo-data lane.

The directive's Phase 5: "Expose the existing sample-data functionality
in every relevant workflow … Use the actual sample-data services and
files already available in the backend. Do not invent sample datasets
and present them as existing project resources."

This route is exactly that discipline made mechanical:

* the catalog is a **curated metadata table over the REAL files** in
  ``examples/data/`` — every entry names an on-disk file that shipped
  with the repository (the examples scripts and walkthrough notebooks
  consume these same files); the runtime guard marks an entry
  ``available: false`` when its file is missing, and loading refuses;
* **preview-before-load**: the tabular preview is the RAW file head
  (``pd.read_csv`` — what the file actually contains), never the
  post-``load_dataset`` view, so the dialog never shows a shape the
  import will not deliver;
* **one-click load, four payload kinds**: ``tabular`` samples go
  through the SAME import path as a manual upload —
  :func:`pharmaml.data.load_dataset` (target auto-detection, task
  inference, non-numeric column policy) + ``DatasetStore.register``
  — so a loaded sample is an ordinary dataset record usable by every
  workspace that consumes ``dataset_id``; ``series`` samples (the
  PK concentration–time profile) return the two numeric arrays the
  PK/PD forms take verbatim (``times``/``conc`` — the routes' own
  request shape, NOT a forced dataset import the real loader would
  rightly reject: a time-series has no target column); ``library``
  samples (the SMILES compound lists) deliver the name+SMILES columns
  the chemistry/generative/docking lanes take verbatim (a SMILES
  library is not a features+target table — the real loader rightly
  refuses it, and the routes consume ``smiles: list[str]``); and
  ``text_file`` samples (the docking receptor PDB, the demo ligand
  PDBQT, the campaign DLG) return the bounded file content itself,
  which the docking/MD/visualization inputs accept verbatim;
* **no-overwrite is structural**: ``register`` always allocates a fresh
  ``ds-<uuid>`` — loading a demo sample never replaces, mutates or
  evicts user data (the eviction policy is the store's own bounded
  oldest-first rule, unchanged here);
* **cleanup where safe**: loaded samples are ordinary dataset records,
  so the existing ``DELETE /api/v1/datasets/{id}`` lane removes them —
  the catalog entry states this hint and the GUI surfaces it.

Offline by construction: everything is file reads + the local science
stack — no external API access anywhere in the lane.
"""

from __future__ import annotations

import hashlib
import json
import sys
import threading
from pathlib import Path
from typing import Any

import pandas as pd
from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, Field

from pharmaml.data import load_dataset
from pharmaml.exceptions import DataValidationError

from ..stores import DatasetStore, frame_payload

router = APIRouter(prefix="/samples", tags=["samples"])


def _samples_root() -> Path:
    """The shipped sample-data root — the part23 §1.1 resource-path
    resolver, working in BOTH deployment trees:

    * the **frozen lane** first: a PyInstaller onedir sidecar places
      every ``datas`` entry under ``sys._MEIPASS`` (the ``_internal``
      directory); the spec ships ``examples/data`` there, so the
      frozen resolver is a plain join — never the process working
      directory, never a developer absolute path, and never the
      assumption that ``Path(__file__)`` walks to the same place in
      both trees (the RC-1b defect: ``parents[4]`` meant "toolkit
      root" only in a source checkout);
    * the **source lane** fallback: the editable-tree walk
      (``src/pharmaml/api/routes/samples.py`` -> ``<repo>/examples/``
      ``data``) — exactly the files the example scripts and walkthrough
      notebooks consume.

    A ``_MEIPASS`` that does NOT hold ``examples/data`` (some other
    frozen layout) falls through to the source walk; when neither
    lane exists the returned path is simply absent and every catalog
    entry answers ``available: false`` with its per-file diagnostic —
    the honest empty state, never a crash and never a fabricated
    directory.
    """
    meipass = getattr(sys, "_MEIPASS", None)
    if meipass:
        frozen = Path(meipass) / "examples" / "data"
        if frozen.is_dir():
            return frozen
    return Path(__file__).resolve().parents[4] / "examples" / "data"


def __getattr__(name: str):
    # PEP 562: SAMPLES_DIR stays importable/attribute-accessible for
    # the existing consumers (the §8 test suite's reality probes)
    # while resolving DYNAMICALLY per access — the frozen lane can
    # patch sys._MEIPASS after import and the resolver honors it.
    if name == "SAMPLES_DIR":
        return _samples_root()
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")

#: Preview rows served for the raw-head dialog (bounded, §17.3-style).
MAX_PREVIEW_ROWS = 20

#: Text-sample content cap (the largest shipped sample is ~116 KB; the
#: cap is the guard, never the truncation-in-practice).
MAX_TEXT_CONTENT_CHARS = 1_000_000


class LoadRequest(BaseModel):
    """Optional knobs for the tabular import (mirroring the upload form).

    The curated defaults (target/task hints per sample) are applied
    when the request omits them; ``None`` explicitly defers to the
    REAL loader's auto-detection, exactly like an upload that leaves
    the fields blank.
    """

    target: str | None = Field(default=None, description=(
        "Target column override; None = the curated hint (if any) "
        "then the loader's auto-detection."
    ))
    task: str | None = Field(default=None, description=(
        "Task hint override ('classification' / 'regression'); "
        "None = the curated hint (if any) then auto-inference."
    ))


# ---------------------------------------------------------------------------
# The curated catalog — metadata over the REAL shipped files
# ---------------------------------------------------------------------------

#: One catalog entry. ``filename`` is relative to ``SAMPLES_DIR`` and
#: MUST exist on disk (the runtime guard re-verifies per request).
_CATALOG: tuple[dict[str, Any], ...] = (
    {
        "id": "qsar-classification",
        "title": "QSAR classification set",
        "filename": "qsar_classification.csv",
        "kind": "tabular",
        "file_type": "csv",
        "description": (
            "420 UNIQUE drug-like molecules (a deterministic decorated "
            "library): RDKit-computed descriptors (MolWt, MolLogP, TPSA, "
            "H-bond counts, rotatable bonds, LabuteASA, ring counts) plus "
            "a BINARY activity label from a documented reproducible rule — "
            "synthetic, labelled as such."
        ),
        "scientific_context": (
            "Structure–activity screening: descriptor space -> active/"
            "inactive decision boundary (synthetic demo data; the "
            "pre-r734 file attached random descriptors to 3 repeated "
            "molecules)."
        ),
        "workflows": ("datasets", "machine-learning", "visualization"),
        "target": "activity",
        "task": "classification",
    },
    {
        "id": "qsar-regression",
        "title": "QSAR regression set (pIC50)",
        "filename": "qsar_regression.csv",
        "kind": "tabular",
        "file_type": "csv",
        "description": (
            "Synthetic tabular regression rows: 20 seeded anonymised "
            "descriptor columns (descr_000..019, not computed from "
            "structures) with a continuous pIC50 target clipped to the "
            "assay-plausible window 3–11 — the regression counterpart of "
            "the classification set (synthetic)."
        ),
        "scientific_context": (
            "Potency modelling: predicting -log(IC50) from synthetic "
            "tabular descriptor space; the labels are a seeded synthetic "
            "signal, not experimental measurements."
        ),
        "workflows": ("datasets", "machine-learning", "visualization"),
        "target": "pIC50",
        "task": "regression",
    },
    {
        "id": "qsar-multiclass",
        "title": "QSAR multiclass set",
        "filename": "qsar_multiclass.csv",
        "kind": "tabular",
        "file_type": "csv",
        "description": (
            "Synthetic tabular multiclass rows: 20 seeded anonymised "
            "descriptor columns (descr_000..019, not computed from "
            "structures) and a four-class Target (inactive, weak, "
            "moderate, strong) — the multiclass classification lane "
            "(synthetic)."
        ),
        "scientific_context": (
            "Multi-category activity/property assignment over a seeded "
            "synthetic tabular descriptor space, not experimental data."
        ),
        "workflows": ("datasets", "machine-learning", "visualization"),
        "target": "Target",
        "task": "classification",
    },
    {
        "id": "walkthrough-classification",
        "title": "Walkthrough classification table",
        "filename": "walkthrough_classification.csv",
        "kind": "tabular",
        "file_type": "csv",
        "description": (
            "The walkthrough notebook's own synthetic classification "
            "table: 8 seeded anonymised descriptor columns "
            "(descr_00..07) and a binary Target — small, fast to train, "
            "ideal for a first end-to-end run (synthetic)."
        ),
        "scientific_context": (
            "The guided walkthrough's synthetic tabular demo table, not "
            "computed from molecular structures."
        ),
        "workflows": ("datasets", "machine-learning", "visualization"),
        "target": "Target",
        "task": "classification",
    },
    {
        "id": "walkthrough-multiclass",
        "title": "Walkthrough multiclass table",
        "filename": "walkthrough_multiclass.csv",
        "kind": "tabular",
        "file_type": "csv",
        "description": (
            "The walkthrough's synthetic three-class variant: 8 seeded "
            "anonymised descriptor columns (descr_00..07) and a "
            "three-class Target (synthetic)."
        ),
        "scientific_context": (
            "The guided multiclass walkthrough's synthetic tabular demo "
            "table, not computed from molecular structures."
        ),
        "workflows": ("datasets", "machine-learning", "visualization"),
        "target": "Target",
        "task": "classification",
    },
    {
        "id": "walkthrough-compounds",
        "title": "Walkthrough compound set (SMILES + activity)",
        "filename": "walkthrough_compounds.csv",
        "kind": "tabular",
        "file_type": "csv",
        "description": (
            "180 UNIQUE molecules — the toolkit's 12-molecule seed "
            "universe plus 168 deterministic decorated derivatives — "
            "each row carrying real RDKit descriptors, a BINARY activity "
            "label from a documented rule, and its SMILES (synthetic)."
        ),
        "scientific_context": (
            "SMILES + descriptors + activity: the chemistry-to-model "
            "bridge in one file, chemically consistent (one row, one "
            "molecule, one label)."
        ),
        "workflows": ("datasets", "machine-learning", "chemistry", "visualization"),
        "target": "activity",
        "task": "classification",
    },
    {
        "id": "descriptor-library",
        "title": "Screening library with descriptors",
        "filename": "library_with_descriptors.csv",
        "kind": "tabular",
        "file_type": "csv",
        "description": (
            "A small compound library already carrying computed "
            "physicochemical descriptors (MolWt, LogP, TPSA, H-bond "
            "counts, LabuteASA, ring counts …)."
        ),
        "scientific_context": (
            "The descriptor/fingerprint stage's demo input: a library "
            "ready for inspection, filtering and model features."
        ),
        "workflows": ("datasets", "machine-learning", "chemistry", "visualization"),
        "target": None,
        "task": None,
    },
    {
        "id": "screening-library",
        "title": "Virtual screening library (SMILES)",
        "filename": "screening_library.csv",
        "kind": "library",
        "file_type": "csv",
        "library_columns": {"name": "name", "smiles": "SMILES"},
        "description": (
            "Named compounds as SMILES — the seed input for screening, "
            "generative exploration and ligand-list docking lanes. "
            "Includes two deliberately invalid SMILES rows (planted "
            "audit cases for the data-quality demos)."
        ),
        "scientific_context": (
            "A virtual screening library: name + SMILES pairs, with two "
            "planted invalid rows kept for error-detection demos."
        ),
        "workflows": ("chemistry", "generative-ai", "molecular-docking"),
        "target": None,
        "task": None,
    },
    {
        "id": "docking-ligand-library",
        "title": "Docking ligand library",
        "filename": "ligand_library.csv",
        "kind": "library",
        "file_type": "csv",
        "library_columns": {"name": "name", "smiles": "SMILES"},
        "description": (
            "A compact starter ligand list (name + SMILES) sized for a "
            "first docking campaign — feeds ligand preparation. All eight "
            "structures are RDKit-valid (the planted invalid rows live "
            "in the data_audit fixture)."
        ),
        "scientific_context": (
            "Ligand-side input for receptor docking runs."
        ),
        "workflows": ("molecular-docking",),
        "target": None,
        "task": None,
    },
    {
        "id": "docking-ligand-library-extended",
        "title": "Extended docking ligand library (24 drugs)",
        "filename": "ligand_library_extended.csv",
        "kind": "library",
        "file_type": "csv",
        "library_columns": {"name": "name", "smiles": "SMILES"},
        "description": (
            "A broader real-drug ligand library (24 name + SMILES rows): "
            "the starter eight plus 16 chemically diverse drugs "
            "(metformin, warfarin, fluconazole, ciprofloxacin, captopril, "
            "omeprazole, chloroquine and others). Every structure is "
            "RDKit-valid with unique names and unique canonical SMILES."
        ),
        "scientific_context": (
            "A diverse, clean ligand list for docking preparation, "
            "screening and generative seed comparisons."
        ),
        "workflows": ("molecular-docking", "generative-ai", "chemistry"),
        "target": None,
        "task": None,
    },
    {
        "id": "ligand-library-planted",
        "title": "Ligand library — planted audit fixture",
        "filename": "data_audit/ligand_library_planted.csv",
        "kind": "library",
        "file_type": "csv",
        "library_columns": {"name": "name", "smiles": "SMILES"},
        "description": (
            "The SAME 8-row library plus two deliberately broken rows "
            "(not_a_smiles + an empty SMILES) — the explicit negative "
            "fixture the data-audit / ligand-prep demos run against; "
            "never a clean default."
        ),
        "scientific_context": (
            "Data-audit negative fixture: error detection and quality "
            "reporting."
        ),
        "workflows": ("molecular-docking", "datasets"),
        "target": None,
        "task": None,
    },
    {
        "id": "campaign-ligands",
        "title": "Demo campaign ligands (14 compounds)",
        "filename": "docking_campaign/ligands.csv",
        "kind": "library",
        "file_type": "csv",
        "library_columns": {"name": "name", "smiles": "SMILES"},
        "description": (
            "The 14-ligand list of the demo docking campaign (aspirin … "
            "vanillin) whose scored results ship alongside it."
        ),
        "scientific_context": (
            "The campaign's ligand roster: aspirin, ibuprofen, "
            "naproxen, paracetamol, caffeine, theophylline, metformin, "
            "benzocaine, propranolol, nicotine, atenolol, lidocaine, "
            "coumarin, vanillin."
        ),
        "workflows": ("molecular-docking",),
        "target": None,
        "task": None,
    },
    {
        "id": "seed-molecules",
        "title": "Generative seed molecules",
        "filename": "seed_molecules.csv",
        "kind": "library",
        "file_type": "csv",
        "library_columns": {"name": "name", "smiles": "smiles"},
        "description": (
            "A small named seed set (name + SMILES) for the "
            "generative-design workflow's seed stage."
        ),
        "scientific_context": (
            "Seed structures for molecule generation campaigns."
        ),
        "workflows": ("generative-ai",),
        "target": None,
        "task": None,
    },
    {
        "id": "cellline-expression",
        "title": "Cell-line expression matrix",
        "filename": "cellline_expression.csv",
        "kind": "tabular",
        "file_type": "csv",
        "description": (
            "Synthetic cell lines x gene-expression feature matrix — the "
            "deep-learning / drug-response feature side (seeded values, "
            "synthetic)."
        ),
        "scientific_context": (
            "Synthetic transcriptomic-style features for cell-line "
            "response modelling; every value is seeded, not measured."
        ),
        "workflows": ("datasets", "deep-learning", "drugresponse", "visualization"),
        "target": None,
        "task": None,
    },
    {
        "id": "cellline-screen",
        "title": "Cell-line sensitivity screen (LN_IC50 + AUC)",
        "filename": "cellline_screen.csv",
        "kind": "tabular",
        "file_type": "csv",
        "description": (
            "Cell-line / tissue / compound rows with the LN_IC50 "
            "response value and the correlated AUC column — the "
            "CLEAN, workflow-ready response (target) side of the "
            "drug-response lane (23 lines x 8 drugs, no missing, no "
            "duplicates; synthetic)."
        ),
        "scientific_context": (
            "Sensitivity labels (natural-log IC50) joining the "
            "expression matrix on cell_line."
        ),
        "workflows": ("datasets", "deep-learning", "drugresponse", "visualization"),
        "target": "LN_IC50",
        "task": "regression",
    },
    {
        "id": "cellline-screen-planted",
        "title": "Cell-line screen — planted audit fixture",
        "filename": "data_audit/cellline_screen_planted.csv",
        "kind": "tabular",
        "file_type": "csv",
        "description": (
            "The same screen with ONE duplicated assay repeat and ONE "
            "missing LN_IC50 planted — the explicit negative fixture "
            "the response-audit demos run against; never a clean "
            "default."
        ),
        "scientific_context": (
            "Data-audit negative fixture: error detection and quality "
            "reporting."
        ),
        "workflows": ("datasets", "drugresponse"),
        "target": "LN_IC50",
        "task": "regression",
    },
    {
        "id": "pk-profile",
        "title": "PK concentration–time profile",
        "filename": "pk_profile.csv",
        "kind": "series",
        "file_type": "csv",
        "series_columns": {"time": "time_h", "value": "conc_ng_ml"},
        "description": (
            "A synthetic simulated one-compartment oral concentration–"
            "time series (seeded, with 5% assay noise) — the exact input "
            "shape of the PK/PD workspace's NCA and compartment lanes "
            "(times + conc arrays)."
        ),
        "scientific_context": (
            "A synthetic single-subject concentration–time profile for "
            "non-compartmental and compartmental analysis, not measured "
            "data."
        ),
        "workflows": ("pkpd", "visualization"),
        "target": None,
        "task": None,
    },
    {
        "id": "pk-population",
        "title": "PK population concentration–time table",
        "filename": "pk_population.csv",
        "kind": "tabular",
        "file_type": "csv",
        "description": (
            "A synthetic simulated multi-subject one-compartment oral "
            "PK table: 8 subjects, 10 time points each, with per-subject "
            "dose (dose_mg) and body weight (weight_kg) columns and 5% "
            "proportional noise. The input shape of the population NLME "
            "fit step (subject, time_h, conc_ng_ml, dose_mg, weight_kg)."
        ),
        "scientific_context": (
            "Synthetic simulated population PK data for NLME and dose/"
            "covariate demonstrations, not measured patient data."
        ),
        "workflows": ("pkpd", "datasets"),
        "target": "conc_ng_ml",
        "task": "regression",
    },
    {
        "id": "lysozyme-receptor",
        "title": "Lysozyme receptor structure (1AKI)",
        "filename": "lysozyme_1aki.pdb",
        "kind": "text_file",
        "file_type": "pdb",
        "description": (
            "The classic hen egg-white lysozyme crystal structure "
            "(PDB 1AKI) — a real receptor for docking grid-box "
            "configuration, MD-style inspection and 3D visualization. "
            "This raw entry keeps the 78 crystallographic waters; use "
            "the cleaned entry for a protein-only PDB."
        ),
        "scientific_context": (
            "A complete protein receptor structure: the docking "
            "workspace's binding-site/grid-box reference and the "
            "molecular viewer's demo structure."
        ),
        "workflows": ("molecular-docking", "molecular-dynamics",
                      "visualization"),
        "target": None,
        "task": None,
    },
    {
        "id": "lysozyme-receptor-clean",
        "title": "Lysozyme receptor — cleaned (PDB)",
        "filename": "lysozyme_1aki_clean.pdb",
        "kind": "text_file",
        "file_type": "pdb",
        "description": (
            "Protein-only chain A copy of PDB 1AKI (hen egg-white "
            "lysozyme): all 1,001 protein atoms unchanged, the 78 "
            "crystallographic waters plus HETATM/CONECT records removed. "
            "A smaller, cleaner receptor for Prepare Receptor (auto-"
            "prepared to PDBQT), binding-site setup and 3D viewers."
        ),
        "scientific_context": (
            "Clean protein receptor demo: the raw crystal waters are "
            "removed, while the experimental coordinates and header "
            "provenance are preserved."
        ),
        "workflows": ("molecular-docking", "molecular-dynamics",
                      "visualization"),
        "target": None,
        "task": None,
    },
    {
        "id": "aspirin-ligand-pdbqt",
        "title": "Aspirin ligand — real 3D PDBQT",
        "filename": "aspirin_demo_ligand.pdbqt",
        "kind": "text_file",
        "file_type": "pdbqt",
        "description": (
            "A real 3D aspirin ligand in AutoDock PDBQT form, generated "
            "by the toolkit's own smiles_to_pdbqt (RDKit ETKDG + Meeko, "
            "seed 0): 14 atoms, 4 rotatable bonds, Gasteiger partial "
            "charges and AD4 atom types. Feeds pose/contact inspection "
            "and the 3D viewers."
        ),
        "scientific_context": (
            "A genuine small-molecule ligand PDBQT (aspirin) for "
            "structure/pose demonstrations and 3D visualization."
        ),
        "workflows": ("molecular-docking", "visualization"),
        "target": None,
        "task": None,
    },
    {
        "id": "demo-ligand-pdbqt",
        "title": "Contact-map geometry demo (PDBQT)",
        "filename": "contacts_demo_ligand.pdbqt",
        "kind": "text_file",
        "file_type": "pdbqt",
        "description": (
            "SYNTHETIC contact-geometry demo: ten non-bonded atoms placed "
            "clash-free 2.9–4.2 Å from real 1AKI cleft atoms — NOT a "
            "bonded molecule and not for docking preparation. Pair it "
            "with lysozyme_1aki.pdb for the contacts/PLIF demo (91 "
            "contacts over 25 residues); use aspirin-ligand-pdbqt for a "
            "real molecule in the 3D viewer, or "
            "aspirin-docked-ligand-pdbqt for the real Vina pose."
        ),
        "scientific_context": (
            "The reproducible contact-map/PLIF geometry fixture paired "
            "with the real lysozyme receptor."
        ),
        "workflows": ("molecular-docking", "visualization"),
        "target": None,
        "task": None,
    },
    {
        "id": "aspirin-docking-log",
        "title": "Demo campaign docking log (aspirin DLG)",
        "filename": "docking_campaign/01_aspirin/r.dlg",
        "kind": "text_file",
        "file_type": "dlg",
        "description": (
            "The aspirin run of the demo docking campaign — an "
            "AutoDock4-style result log with a clustering histogram, "
            "ready for the DLG parsing / scoring lanes."
        ),
        "scientific_context": (
            "Docked-result inspection: cluster energies and the "
            "campaign's scored outcome."
        ),
        "workflows": ("molecular-docking",),
        "target": None,
        "task": None,
    },
    {
        "id": "amr-demo-cohort",
        "title": "AMR demo isolate cohort (SYNTHETIC)",
        "filename": "amr_demo_cohort.csv",
        "kind": "tabular",
        "file_type": "csv",
        "description": (
            "The 16-row SYNTHETIC demo AST panel — 8 isolates with "
            "16 AST observations across 8 antimicrobials (variable "
            "per-isolate panels), including organism, specimen, "
            "MIC/disk values and the breakpoint engine's "
            "S/R/NO_BREAKPOINT verdicts (every row carries data_status = "
            "SYNTHETIC_DEMO). A target-less surveillance table: "
            "preview/inspection through this catalog, one-click "
            "cohort load through the bacteriology workspace's own "
            "POST /amr/isolates/demo-cohort lane; the features+"
            "target import rightly refuses it (the cellline-"
            "expression precedent)."
        ),
        "scientific_context": (
            "Susceptibility surveillance input: isolate metadata "
            "joined to interpreted AST observations for antibiogram "
            "and resistance-trend analysis."
        ),
        "workflows": ("bacteriology-amr",),
        "target": None,
        "task": None,
    },
    {
        "id": "lysozyme-receptor-pdbqt",
        "title": "Lysozyme receptor — prepared PDBQT (chain A)",
        "filename": "lysozyme_1aki.pdbqt",
        "kind": "text_file",
        "file_type": "pdbqt",
        "description": (
            "Meeko-prepared chain-A receptor from lysozyme_1aki_clean.pdb "
            "(1,262 atoms, Gasteiger charges, AD4 atom types, polar "
            "hydrogens): the exact receptor used for the shipped real "
            "Vina docking result. Ready for Vina/AutoDock4 box setup "
            "without a local receptor-preparation step."
        ),
        "scientific_context": (
            "Prepared docking receptor for the 1AKI demo; atom types and "
            "charges come from Meeko 0.9.0 / RDKit 2026.09.3."
        ),
        "workflows": ("molecular-docking", "visualization"),
        "target": None,
        "task": None,
    },
    {
        "id": "aspirin-docked-ligand-pdbqt",
        "title": "Aspirin docked in lysozyme — real Vina pose",
        "filename": "aspirin_docked_1aki_vina.pdbqt",
        "kind": "text_file",
        "file_type": "pdbqt",
        "description": (
            "REAL AutoDock Vina 1.2.7 result (seed 42, exhaustiveness 8): "
            "nine aspirin poses docked into the prepared 1AKI receptor, "
            "top score -5.204 kcal/mol. A bonded 14-atom ligand with "
            "valid PDBQT records — the default contacts/PLIF and 3D "
            "viewer pose; pair it with lysozyme_1aki_clean.pdb."
        ),
        "scientific_context": (
            "A genuine docking output for pose/contact inspection; the "
            "score is a docking estimate, not an experimental affinity."
        ),
        "workflows": ("molecular-docking", "visualization"),
        "target": None,
        "task": None,
    },
    {
        "id": "docking-campaign-overview",
        "title": "Demo docking campaign — overview README",
        "filename": "docking_campaign/README.md",
        "kind": "text_file",
        "file_type": "md",
        "description": (
            "The demo docking campaign's own audit summary: 12 complete "
            "runs, one missing log (08_benzocaine), one incomplete run "
            "(10_nicotine). Describes what each folder contains and how "
            "the campaign audit classifies it."
        ),
        "scientific_context": (
            "Campaign-level provenance and audit context for the "
            "shipped docking logs."
        ),
        "workflows": ("molecular-docking",),
        "target": None,
        "task": None,
    },
    {
        "id": "ibuprofen-docking-log",
        "title": "Demo campaign docking log (ibuprofen DLG)",
        "filename": "docking_campaign/02_ibuprofen/r.dlg",
        "kind": "text_file",
        "file_type": "dlg",
        "description": (
            "The completed ibuprofen run of the demo docking campaign — "
            "an AutoDock4-style result log with a clustering histogram, "
            "ready for DLG parsing and scoring lanes."
        ),
        "scientific_context": (
            "Docked-result inspection: cluster energies for a second "
            "campaign ligand."
        ),
        "workflows": ("molecular-docking",),
        "target": None,
        "task": None,
    },
    {
        "id": "nicotine-incomplete-log",
        "title": "Demo campaign log — incomplete run (nicotine)",
        "filename": "docking_campaign/10_nicotine/r.dlg",
        "kind": "text_file",
        "file_type": "dlg",
        "description": (
            "The deliberately INCOMPLETE nicotine campaign run (missing "
            "r.dpf): the negative audit case that demonstrates "
            "incomplete-run detection. Never a complete result."
        ),
        "scientific_context": (
            "Campaign audit negative fixture: shows how a truncated or "
            "unfinished docking run is flagged."
        ),
        "workflows": ("molecular-docking",),
        "target": None,
        "task": None,
    },
    {
        "id": "benzocaine-missing-readme",
        "title": "Demo campaign — missing-log audit case (benzocaine)",
        "filename": "docking_campaign/08_benzocaine/README.md",
        "kind": "text_file",
        "file_type": "md",
        "description": (
            "The deliberately MISSING_LOG benzocaine campaign folder: "
            "only this README explains why no r.dlg exists. The negative "
            "audit fixture for missing docking output."
        ),
        "scientific_context": (
            "Campaign audit negative fixture: explains a missing "
            "docking result instead of hiding it."
        ),
        "workflows": ("molecular-docking",),
        "target": None,
        "task": None,
    },
    {
        "id": "delaney-solubility",
        "title": "Delaney ESOL aqueous solubility (real data)",
        "filename": "delaney_solubility.csv",
        "kind": "tabular",
        "file_type": "csv",
        "description": (
            "REAL experimental aqueous solubility (1,144 compounds; "
            "Delaney 2004, MIT-licensed PatWalters/solubility mirror): "
            "compound_id, SMILES, measured logS (mol/L) and the ESOL "
            "prediction. All source rows are kept, including 21 repeated "
            "SMILES rows, so the real duplicate-measurement structure "
            "stays visible."
        ),
        "scientific_context": (
            "Measured solubility modelling and descriptor/visualization "
            "demos; target logS_measured, not a synthetic label."
        ),
        "workflows": ("datasets", "machine-learning", "visualization"),
        "target": "logS_measured",
        "task": "regression",
    },
    {
        "id": "md-demo-topology",
        "title": "MD demo topology — 12-residue peptide (PDB)",
        "filename": "md_demo_topology.pdb",
        "kind": "text_file",
        "file_type": "pdb",
        "description": (
            "SYNTHETIC format-valid MD topology: a 12-residue ALA "
            "peptide (60 atoms) with PDB ATOM records. Its 60-atom "
            "order matches md_demo_trajectory.pdb for MD load/topology "
            "demos; not an experimental structure."
        ),
        "scientific_context": (
            "Synthetic topology demo for MD loading, RMSD/Rg and "
            "trajectory inspection lanes."
        ),
        "workflows": ("molecular-dynamics", "visualization"),
        "target": None,
        "task": None,
    },
    {
        "id": "md-demo-trajectory",
        "title": "MD demo trajectory — 8-model PDB",
        "filename": "md_demo_trajectory.pdb",
        "kind": "text_file",
        "file_type": "pdb",
        "description": (
            "SYNTHETIC multi-model MD trajectory: eight frames of the "
            "12-residue / 60-atom peptide from md_demo_topology.pdb, "
            "with deterministic backbone motion. Load it with the demo "
            "topology for the MD trajectory lane."
        ),
        "scientific_context": (
            "Synthetic trajectory demo for RMSD, radius of gyration "
            "and frame inspection; not simulation data from a force field."
        ),
        "workflows": ("molecular-dynamics", "visualization"),
        "target": None,
        "task": None,
    },
    {
        "id": "md-demo-colvar",
        "title": "MD demo COLVAR (XVG)",
        "filename": "md_demo_colvar.xvg",
        "kind": "text_file",
        "file_type": "xvg",
        "description": (
            "SYNTHETIC GROMACS-style XVG with 41 time points "
            "(0–10 ns): C-alpha RMSD (Å) and radius of gyration (Å) "
            "for the MD demo trajectory. Header uses standard "
            "#! FIELDS and @ legend lines."
        ),
        "scientific_context": (
            "Synthetic time-series demo for the MD COLVAR/XGX "
            "visualization lane; not a production simulation observable."
        ),
        "workflows": ("molecular-dynamics", "visualization"),
        "target": None,
        "task": None,
    },
    {
        "id": "ibuprofen-ligand-pdbqt",
        "title": "Ibuprofen ligand — real 3D PDBQT",
        "filename": "ibuprofen_demo_ligand.pdbqt",
        "kind": "text_file",
        "file_type": "pdbqt",
        "description": (
            "A real 3D ibuprofen ligand in AutoDock PDBQT form "
            "(16 atoms, generated by smiles_to_pdbqt with RDKit ETKDG "
            "+ Meeko, seed 0): ready for docking preparation and 3D "
            "viewer demos."
        ),
        "scientific_context": (
            "Genuine small-molecule ligand PDBQT for docking and "
            "structure visualization."
        ),
        "workflows": ("molecular-docking", "visualization"),
        "target": None,
        "task": None,
    },
    {
        "id": "naproxen-ligand-pdbqt",
        "title": "Naproxen ligand — real 3D PDBQT",
        "filename": "naproxen_demo_ligand.pdbqt",
        "kind": "text_file",
        "file_type": "pdbqt",
        "description": (
            "A real 3D naproxen ligand in AutoDock PDBQT form "
            "(18 atoms, generated by smiles_to_pdbqt with RDKit ETKDG "
            "+ Meeko, seed 0): ready for docking preparation and 3D "
            "viewer demos."
        ),
        "scientific_context": (
            "Genuine small-molecule ligand PDBQT for docking and "
            "structure visualization."
        ),
        "workflows": ("molecular-docking", "visualization"),
        "target": None,
        "task": None,
    },
    {
        "id": "paracetamol-ligand-pdbqt",
        "title": "Paracetamol ligand — real 3D PDBQT",
        "filename": "paracetamol_demo_ligand.pdbqt",
        "kind": "text_file",
        "file_type": "pdbqt",
        "description": (
            "A real 3D paracetamol (acetaminophen) ligand in AutoDock "
            "PDBQT form (13 atoms, generated by smiles_to_pdbqt with "
            "RDKit ETKDG + Meeko, seed 0): ready for docking preparation "
            "and 3D viewer demos."
        ),
        "scientific_context": (
            "Genuine small-molecule ligand PDBQT for docking and "
            "structure visualization."
        ),
        "workflows": ("molecular-docking", "visualization"),
        "target": None,
        "task": None,
    },
    {
        "id": "caffeine-ligand-pdbqt",
        "title": "Caffeine ligand — real 3D PDBQT",
        "filename": "caffeine_demo_ligand.pdbqt",
        "kind": "text_file",
        "file_type": "pdbqt",
        "description": (
            "A real 3D caffeine ligand in AutoDock PDBQT form "
            "(14 atoms, generated by smiles_to_pdbqt with RDKit ETKDG "
            "+ Meeko, seed 0): ready for docking preparation and 3D "
            "viewer demos."
        ),
        "scientific_context": (
            "Genuine small-molecule ligand PDBQT for docking and "
            "structure visualization."
        ),
        "workflows": ("molecular-docking", "visualization"),
        "target": None,
        "task": None,
    },
    {
        "id": "amr-demo-cohort-extended",
        "title": "AMR extended demo cohort (SYNTHETIC)",
        "filename": "amr_demo_cohort_extended.csv",
        "kind": "tabular",
        "file_type": "csv",
        "description": (
            "An EXTENDED synthetic demo AST panel: 26 interpreted "
            "cells over all 12 synthetic isolates, adding ampicillin, "
            "gentamicin, ceftriaxone, meropenem and linezolid "
            "observations to the core 16-row panel. The core "
            "amr_demo_cohort.csv is unchanged; every row here is "
            "labelled SYNTHETIC_DEMO and interpreted by the same "
            "breakpoint engine."
        ),
        "scientific_context": (
            "Synthetic surveillance demo for antibiogram/resistance "
            "review; not real patient or isolate data."
        ),
        "workflows": ("bacteriology-amr", "datasets"),
        "target": None,
        "task": None,
    },
    {
        "id": "amr-demo-amrfinder",
        "title": "AMRFinderPlus demo output — resistance genes (SYNTHETIC)",
        "filename": "amr_demo_amrfinder.txt",
        "kind": "text_file",
        "file_type": "txt",
        "description": (
            "SYNTHETIC multi-record AMRFinderPlus-style TSV showing "
            "three beta-lactamase hits (TEM-1, CTX-M-15, KPC-2) with "
            "standard columns for the bacteriology genetics lane "
            "preview/paste demo. Not a real isolate's tool output."
        ),
        "scientific_context": (
            "Resistance-gene annotation demo in a standard "
            "AMRFinderPlus column layout."
        ),
        "workflows": ("bacteriology-amr",),
        "target": None,
        "task": None,
    },
    {
        "id": "pk-profile-iv",
        "title": "PK IV bolus concentration–time profile",
        "filename": "pk_profile_iv.csv",
        "kind": "series",
        "file_type": "csv",
        "series_columns": {"time": "time_h", "value": "conc_ng_ml"},
        "description": (
            "A synthetic one-compartment IV bolus profile (250 mg, "
            "48 time points to 24 h, seeded 4% noise): the IV pair to "
            "the existing oral pk_profile.csv for NCA/compartment "
            "comparisons."
        ),
        "scientific_context": (
            "Synthetic IV concentration–time series for PK analysis "
            "demos, not measured data."
        ),
        "workflows": ("pkpd", "visualization"),
        "target": None,
        "task": None,
    },
    {
        "id": "pk-population-covariates",
        "title": "PK population table — oral + covariates",
        "filename": "pk_population_covariates.csv",
        "kind": "tabular",
        "file_type": "csv",
        "description": (
            "A synthetic oral population PK table with covariates: 12 "
            "subjects x 10 time points (120 rows), dose_mg, weight_kg, "
            "age_years, sex and creatinine_clearance_ml_min. Built for "
            "NLME and covariate-effect demos; the existing "
            "pk_population.csv stays unchanged."
        ),
        "scientific_context": (
            "Synthetic population PK data for NLME and covariate "
            "demonstrations, not measured patient data."
        ),
        "workflows": ("pkpd", "datasets"),
        "target": "conc_ng_ml",
        "task": "regression",
    },
)

_INDEX: dict[str, dict[str, Any]] = {e["id"]: e for e in _CATALOG}

#: The workflow tags the GUI filter accepts (the ten workspace ids
#: + the two capability lanes that name their consumers).
_WORKFLOW_TAGS: frozenset[str] = frozenset(
    {
        "introduction", "datasets", "machine-learning", "deep-learning",
        "generative-ai", "molecular-docking", "pkpd",
        "molecular-dynamics", "bacteriology-amr", "visualization",
        "chemistry", "drugresponse",
    }
)

#: File-content enrichment cache: (mtime_ns, size) -> dict — the files
#: are static per session; a touched file re-hashes.
_stats_lock = threading.Lock()
_stats_cache: dict[str, tuple[int, int, dict[str, Any]]] = {}


def _file_stats(path: Path, key: str) -> dict[str, Any]:
    """size + sha256 for a sample file, cached by (mtime_ns, size)."""
    try:
        st = path.stat()
    except OSError:
        return {"size_bytes": None, "sha256": None}
    stamp = (st.st_mtime_ns, st.st_size)
    with _stats_lock:
        cached = _stats_cache.get(key)
        if cached is not None and cached[:2] == stamp:
            return cached[2]
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    payload = {"size_bytes": int(st.st_size), "sha256": digest}
    with _stats_lock:
        _stats_cache[key] = (stamp[0], stamp[1], payload)
    return payload


def clear_stats_cache() -> int:
    """Drop every cached sample-file stat (part16 §15.5 cleanup lane).

    The ONLY derived cache this backend holds: the catalog's
    size/sha256 enrichment entries, keyed by the shipped sample
    files' (mtime_ns, size) stamps — re-derived on the next catalog
    read, never user data. Returns the number of entries dropped.
    """
    with _stats_lock:
        dropped = len(_stats_cache)
        _stats_cache.clear()
    return dropped


def _resolve(entry: dict[str, Any]) -> Path:
    return _samples_root() / str(entry["filename"])


#: The part23 §1.1 manifest: ``examples/samples_manifest.json``, built
#: by ``tools/build_samples_manifest.py`` from this catalog and shipped
#: in the frozen bundle's datas. Loaded once per process; ``None`` when
#: absent (the source checkout before the first build, or a stripped
#: tree) — the catalog then states the manifest's absence honestly
#: instead of guessing.
_MANIFEST: dict[str, Any] | None = None
_MANIFEST_LOADED = False
_MANIFEST_LOCK = threading.Lock()


def _load_manifest() -> dict[str, Any] | None:
    global _MANIFEST, _MANIFEST_LOADED
    with _MANIFEST_LOCK:
        if not _MANIFEST_LOADED:
            _MANIFEST_LOADED = True
            path = _samples_root().parent / "samples_manifest.json"
            try:
                _MANIFEST = json.loads(path.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                _MANIFEST = None
        return _MANIFEST


def reset_manifest_cache() -> None:
    """Drop the cached manifest (the test lane's scratch-root probe —
    the same role ``clear_stats_cache`` plays for the stats cache)."""
    global _MANIFEST, _MANIFEST_LOADED
    with _MANIFEST_LOCK:
        _MANIFEST = None
        _MANIFEST_LOADED = False


def _manifest_validation(views: list[dict[str, Any]]) -> dict[str, Any]:
    """Validate every manifest entry against the installed files
    (part23 §1.1: at first catalog access). Per-file diagnostics — a
    missing or corrupted file is NAMED, never a reason to hide the
    other entries."""
    manifest = _load_manifest()
    if manifest is None:
        return {
            "present": False,
            "validated": False,
            "entries": 0,
            "mismatches": [],
            "missing": [],
            "note": (
                "samples_manifest.json is not shipped next to "
                "examples/data — install-integrity validation is off "
                "(the catalog's per-entry availability guard still runs)"
            ),
        }
    by_id = {str(e.get("sample_id")): e for e in manifest.get("entries", [])}
    mismatches: list[dict[str, Any]] = []
    missing: list[str] = []
    for view in views:
        sid = str(view["sample_id"])
        record = by_id.get(sid)
        if record is None:
            mismatches.append({
                "sample_id": sid,
                "issue": "not in the shipped manifest",
            })
            continue
        if not view["available"]:
            missing.append(sid)
            continue
        expected = record.get("sha256")
        actual = view.get("sha256")
        if expected and actual and expected != actual:
            mismatches.append({
                "sample_id": sid,
                "issue": "sha256 mismatch — the file changed on disk",
                "expected_sha256": expected,
                "actual_sha256": actual,
            })
    return {
        "present": True,
        "validated": True,
        "entries": len(by_id),
        "mismatches": mismatches,
        "missing": missing,
        "note": (
            "Every installed sample file validated against the shipped "
            "manifest (size + sha256 per entry); a mismatch is a "
            "per-file diagnostic, never a hidden entry"
        ),
    }


def _entry_view(entry: dict[str, Any]) -> dict[str, Any]:
    """The JSON catalog view of one curated entry + runtime guard."""
    path = _resolve(entry)
    available = path.is_file()
    stats = _file_stats(path, str(entry["id"])) if available else {
        "size_bytes": None, "sha256": None,
    }
    return {
        "sample_id": entry["id"],
        "title": entry["title"],
        "filename": str(entry["filename"]),
        "kind": entry["kind"],
        "file_type": entry["file_type"],
        "series_columns": entry.get("series_columns"),
        "library_columns": entry.get("library_columns"),
        "description": entry["description"],
        "scientific_context": entry["scientific_context"],
        "workflows": list(entry["workflows"]),
        "target": entry["target"],
        "task": entry["task"],
        "size_bytes": stats["size_bytes"],
        "sha256": stats["sha256"],
        "available": available,
        "cleanup": (
            "Loaded demo datasets are ordinary dataset records — "
            "removable via DELETE /api/v1/datasets/{dataset_id}."
        ),
    }


def _get_entry(sample_id: str) -> dict[str, Any]:
    entry = _INDEX.get(sample_id)
    if entry is None:
        raise HTTPException(
            status_code=404,
            detail=f"Unknown sample_id {sample_id!r}.",
        )
    if not _resolve(entry).is_file():
        raise HTTPException(
            status_code=404,
            detail=(
                f"Sample {sample_id!r} is listed but its file "
                f"{entry['filename']!r} is missing from the shipped "
                "examples/data directory."
            ),
        )
    return entry


# ---------------------------------------------------------------------------
# The surface
# ---------------------------------------------------------------------------

@router.get("")
def list_samples(workflow: str | None = Query(default=None)) -> dict:
    """The catalog — optionally filtered to one workflow tag.

    Every entry re-verifies its file on disk (``available``), so the
    GUI can never offer an invented dataset: the listing IS the
    shipped ``examples/data`` reality.
    """
    if workflow is not None and workflow not in _WORKFLOW_TAGS:
        raise HTTPException(
            status_code=422,
            detail=(
                f"Unknown workflow tag {workflow!r}; known: "
                + ", ".join(sorted(_WORKFLOW_TAGS))
            ),
        )
    entries = [
        _entry_view(e) for e in _CATALOG
        if workflow is None or workflow in e["workflows"]
    ]
    return {
        "count": len(entries),
        "workflow": workflow,
        "samples": entries,
        "manifest": _manifest_validation(entries),
    }


@router.get("/{sample_id}/preview")
def sample_preview(
    sample_id: str,
    limit: int = Query(default=8, ge=1, le=MAX_PREVIEW_ROWS),
) -> dict:
    """Preview-before-load: the RAW file, never the imported view.

    Tabular: the raw CSV head (columns, dtypes, full row count,
    bounded rows). Text files: the first ``limit`` lines with the true
    line count. A preview never registers anything.
    """
    entry = _get_entry(sample_id)
    path = _resolve(entry)
    if entry["kind"] in {"tabular", "series", "library"}:
        try:
            frame = pd.read_csv(path)
        except Exception as exc:  # malformed file = a clean 422
            raise HTTPException(
                status_code=422,
                detail=f"Sample file unreadable: {exc}",
            ) from exc
        payload = frame_payload(frame, limit)
        return {
            "sample_id": sample_id,
            "kind": entry["kind"],
            **payload,
        }
    text = path.read_text(encoding="utf-8", errors="replace")
    lines = text.splitlines()
    return {
        "sample_id": sample_id,
        "kind": "text_file",
        "columns": [],
        "n_rows": len(lines),
        "returned": min(limit, len(lines)),
        "truncated": len(lines) > limit,
        "lines": lines[:limit],
        "size_bytes": path.stat().st_size,
    }


@router.post("/{sample_id}/load")
def load_sample(
    sample_id: str,
    request: Request,
    req: LoadRequest | None = None,
) -> dict:
    """One-click load into the relevant workflow.

    ``tabular``: the SAME import path as a manual upload — the REAL
    :func:`pharmaml.data.load_dataset` (target auto-detection, task
    inference, non-numeric policy) + ``DatasetStore.register``, always
    a FRESH record (no overwrite of user data, structurally).

    ``series``: the two numeric arrays (``times``/``conc``) the PK/PD
    forms take verbatim. ``library``: the name+SMILES columns the
    chemistry/generative/docking lanes take verbatim.

    ``text_file``: the bounded file content itself (sha256-pinned) —
    the docking/MD/visualization inputs take it verbatim.
    """
    entry = _get_entry(sample_id)
    path = _resolve(entry)
    if entry["kind"] == "library":
        # the SMILES compound lists: the chemistry/generative/docking
        # lanes consume ``smiles: list[str]`` — delivering the name+
        # SMILES columns IS the one-click load (the real loader rightly
        # refuses these as features+target tables; forcing the dataset
        # import would be the dishonest shortcut).
        columns = entry["library_columns"]
        try:
            frame = pd.read_csv(path)
        except Exception as exc:
            raise HTTPException(
                status_code=422,
                detail=f"Sample file unreadable: {exc}",
            ) from exc
        missing = [
            name for name in columns.values() if name not in frame.columns
        ]
        if missing:
            raise HTTPException(
                status_code=422,
                detail=f"Library columns missing from the file: {missing}",
            )
        names = [str(v) for v in frame[columns["name"]].tolist()]
        smiles = [str(v) for v in frame[columns["smiles"]].tolist()]
        return {
            "mode": "sync",
            "kind": "library",
            "sample_id": sample_id,
            "columns": {"name": columns["name"], "smiles": columns["smiles"]},
            "names": names,
            "smiles": smiles,
            "n_molecules": len(smiles),
        }
    if entry["kind"] == "series":
        # the PK/PD lanes take times/conc arrays directly — delivering
        # the two parsed columns IS the one-click load for this kind
        # (the real loader rightly refuses a no-target import; forcing
        # it would be the dishonest shortcut).
        columns = entry["series_columns"]
        try:
            frame = pd.read_csv(path)
        except Exception as exc:
            raise HTTPException(
                status_code=422,
                detail=f"Sample file unreadable: {exc}",
            ) from exc
        missing = [
            name for name in columns.values() if name not in frame.columns
        ]
        if missing:
            raise HTTPException(
                status_code=422,
                detail=f"Series columns missing from the file: {missing}",
            )
        times = [float(v) for v in frame[columns["time"]].tolist()]
        conc = [float(v) for v in frame[columns["value"]].tolist()]
        return {
            "mode": "sync",
            "kind": "series",
            "sample_id": sample_id,
            "columns": {"time": columns["time"], "value": columns["value"]},
            "times": times,
            "conc": conc,
            "n_points": len(times),
        }
    if entry["kind"] == "tabular":
        target = req.target if req is not None and req.target else (
            entry["target"]
        )
        task = req.task if req is not None and req.task else entry["task"]
        raw = path.read_bytes()
        store: DatasetStore = request.app.state.dataset_store
        try:
            dataset = load_dataset(path, target=target, task=task)
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        record = store.register(
            dataset,
            name=f"Demo — {entry['title']}",
            source_bytes=len(raw),
            source_filename=str(entry["filename"]),
            raw_bytes=raw,
        )
        return {
            "mode": "sync",
            "kind": "tabular",
            "sample_id": sample_id,
            "dataset": record.view(preview_rows=10),
        }
    text = path.read_text(encoding="utf-8", errors="replace")
    truncated = len(text) > MAX_TEXT_CONTENT_CHARS
    return {
        "mode": "sync",
        "kind": "text_file",
        "sample_id": sample_id,
        "filename": str(entry["filename"]),
        "file_type": entry["file_type"],
        "size_bytes": path.stat().st_size,
        "sha256": _file_stats(path, str(entry["id"]))["sha256"],
        "n_lines": len(text.splitlines()),
        "content": text[:MAX_TEXT_CONTENT_CHARS],
        "truncated": truncated,
    }
