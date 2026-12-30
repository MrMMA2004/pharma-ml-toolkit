"""The Docking workspace's lane use cases (part27 Phase 4, the docking
route-family migration; R463, the R441/R460/R462 facade pattern).

The orchestration below moved verbatim from
``pharmaml/api/routes/docking.py``: the lane bodies that used to live
inside the route module are now Application-layer use cases —
``engine_catalog`` (the route's ``_engine_catalog``, the live engine
catalog projection the ``GET /engines`` lane serves),
``parse_ligand_structure`` (the RDKit server-side ligand parse with
part23 §2.1's honest reject accounting), ``dock_smiles_batch`` (the
dock lane's ``_dock_body``, the job/sync body over the REAL
``dock_smiles_array``), ``campaigns_root`` / ``campaign_census`` (the
campaign lane's durable-root + resume-census machinery) and
``run_docking_campaign`` (the route's ``_campaign_body`` closure, the
durable resumable campaign over ``run_vina_batch``).

**Ports** (the adapter supplies the live objects; this module performs
no ``pharmaml.api`` import — the direction api → application →
runtime → domain is enforced by
``tests/test_architecture_boundaries_r441.py``):

``manager`` / ``job_id``
    The duck-typed Job-Manager port; the ligand-level progress reports
    ride it (the per-finished-ligand percent + stage wording).
``persistence``
    A duck-typed persistence port (``.data_dir``) for
    ``campaigns_root`` — the durable campaigns folder root.

**Cancellation** raises :class:`UseCaseCancelled` at exactly the
sites the pre-migration bodies raised ``CancelledJob`` (the same
stage wording — "Cancelled before the docking stage." / "Cancelled
before the campaign stage." / "Cancelled between campaign ligands
(after N)"); the API facades translate it back into the Job Manager's
``CancelledJob`` so the managed-job contract is unchanged.  The
engine's own :class:`~pharmaml.exceptions.JobCancelled` re-translates
through the use-case signal the same way (partial results preserved —
the job lands CANCELLED, never FAILED).

**The honest 422s** the bodies carried as ``HTTPException(422)``
translate to :class:`DataValidationError` with the identical message
(the app-level handler answers the same ``422 {"detail": ...}`` wire
shape every route served; the reachable sites are pre-flighted by the
route anyway — the in-body copies are the defensive duplicates).

The science is 100% the existing domain engines
(:mod:`pharmaml.docking.workflow`,
:mod:`pharmaml.docking.smiles_docking`, RDKit); nothing here
reimplements an algorithm.
"""

from __future__ import annotations

import tempfile
from pathlib import Path
from typing import Any

from pharmaml.application.descriptors import UseCaseCancelled
from pharmaml.docking.smiles_docking import dock_smiles_array
from pharmaml.docking.workflow import (
    engine_argv,
    locate_engine_binary,
    run_vina_batch,
    vina_batch_progress,
)
from pharmaml.exceptions import (
    DataValidationError,
    DependencyError,
    DockingError,
)
from pharmaml.exceptions import (
    JobCancelled as BackendJobCancelled,
)
from pharmaml.runtime.stores import json_safe

__all__ = [
    "ENGINES",
    "campaign_census",
    "campaigns_root",
    "canonical_ligand_identity",
    "dock_smiles_batch",
    "engine_catalog",
    "parse_ligand_structure",
    "run_docking_campaign",
    "summarize_mol2",
]

#: the engines the catalog probes (the bundled vina / autogrid4 /
#: autodock4 Windows PE binaries the workflow layer resolves) — the
#: NETWORKS-precedent public registry the engine catalog and the
#: system route's device block both iterate (one source)
ENGINES = ("vina", "autogrid4", "autodock4")

#: the bounded snippet a rejected SDF/MOL record contributes to its
#: ``input`` field (the record's own title line)
_IMPORT_SNIPPET_CHARS = 80


#: the SYBYL MOL2 multi-molecule record marker (part27 Phase 11 — the
#: ``@<TRIPOS>MOLECULE`` sections delimit one record each)
_MOL2_MOLECULE_MARKER = "@<TRIPOS>MOLECULE"


def _split_mol2_blocks(text: str) -> list[str]:
    """Split SYBYL MOL2 text into its ``@<TRIPOS>MOLECULE`` records.

    A multi-molecule ``.mol2`` carries one ``@<TRIPOS>MOLECULE`` section
    per molecule; the split re-attaches the marker so each block is a
    self-contained MOL2 record ``MolFromMol2Block`` can parse.  Leading
    comment/blank text before the first marker is not a molecule and is
    dropped (the count stays the file's own records).
    """
    parts = text.split(_MOL2_MOLECULE_MARKER)
    blocks: list[str] = []
    for part in parts[1:]:
        block = _MOL2_MOLECULE_MARKER + part
        if part.strip():
            blocks.append(block)
    return blocks


def _count_mol2_rows(block: str, section: str) -> int:
    """Count one MOL2 section's own data rows (textual, parse-free)."""
    marker = f"@<TRIPOS>{section}"
    count = 0
    inside = False
    for line in block.splitlines():
        stripped = line.strip()
        if stripped.startswith("@<TRIPOS>"):
            inside = stripped == marker
            continue
        if inside and stripped and not stripped.startswith("#"):
            count += 1
    return count


def summarize_mol2(text: str) -> dict[str, Any]:
    """The MOL2 provenance cross-check (part27 Phase 11, r664).

    The file's OWN tables are the comparison surface: a per-block
    re-parse with ``removeHs=False`` so the atom/bond counts are the
    file's own ``@<TRIPOS>ATOM`` / ``@<TRIPOS>BOND`` tables' counts,
    never the H-stripped view a sanitize-default parse would give; a
    block that fails the count-parse still carries its tables counted
    textually with the parse's own honest note (never a guessed
    number).  Served as ``mol2_provenance`` on the import answer.
    """
    Chem = require_rdkit()
    blocks = _split_mol2_blocks(text)
    molecules: list[dict[str, Any]] = []
    for index, block in enumerate(blocks, start=1):
        lines = block.splitlines()
        # the MOLECULE section's first data line is the molecule's own name
        name = lines[1].strip() if len(lines) > 1 else f"molecule {index}"
        mol = Chem.MolFromMol2Block(block, removeHs=False)
        table_atoms = _count_mol2_rows(block, "ATOM")
        table_bonds = _count_mol2_rows(block, "BOND")
        molecule_row: dict[str, Any] = {
            "name": name or f"molecule {index}",
            "table_atoms": table_atoms,
            "table_bonds": table_bonds,
        }
        if mol is None:
            molecule_row["parsed_atoms"] = None
            molecule_row["parsed_bonds"] = None
            molecule_row["note"] = (
                "the block failed the RDKit MOL2 parse — the counts stay "
                "the file's own tables, never guessed"
            )
        else:
            molecule_row["parsed_atoms"] = mol.GetNumAtoms()
            molecule_row["parsed_bonds"] = mol.GetNumBonds()
            agrees = (
                mol.GetNumAtoms() == table_atoms
                and mol.GetNumBonds() == table_bonds
            )
            molecule_row["note"] = (
                "the parse agrees with the file's own tables"
                if agrees
                else "the parse differs from the file's own tables "
                "(the file's tables are the stated surface)"
            )
        molecules.append(molecule_row)
    return {
        "format": "mol2",
        "blocks": len(blocks),
        "molecules": molecules,
    }


def engine_catalog() -> list[dict[str, Any]]:
    """The live engine catalog: what ``locate_engine_binary`` finds on
    this host, whether ``engine_argv`` can actually launch it, plus
    the per-entry boundary note (moved verbatim from the route's
    ``_engine_catalog``; behavior-identical)."""
    entries: list[dict[str, Any]] = []
    boundary: str | None = None
    for name in ENGINES:
        path = locate_engine_binary(name, None)
        entry: dict[str, Any] = {
            "name": name,
            "bundled": path is not None,
            "binary": Path(path).name if path is not None else None,
            "launchable": False,
        }
        try:
            engine_argv(name, None)
            entry["launchable"] = True
        except DockingError as exc:
            if boundary is None:
                boundary = str(exc)
        entries.append(entry)
    for entry in entries:
        entry["boundary_note"] = (
            boundary
            if not entry["launchable"]
            else "engine resolves and launches on this host"
        )
    return entries


def require_rdkit():
    """Import and return RDKit's ``Chem`` module or raise the typed 422.

    RDKit is an optional wheel: importing it at module scope killed the
    API server on hosts without the ``chem`` extra. Every chem surface
    in the package (see ``pharmaml.chem.descriptors.require_rdkit``)
    uses this lazy-gate pattern; this module keeps its own copy so the
    message names the ligand-parse surface it guards.
    """
    try:
        from rdkit import Chem
    except ImportError as exc:
        raise DependencyError(
            "RDKit is required for structure parsing. "
            "From the toolkit package root, run:  python -m pip install -e '.[chem]'"
        ) from exc
    return Chem


def canonical_ligand_identity(smiles: str) -> dict[str, str]:
    """Return a stereo-preserving canonical identity from RDKit.

    The exact reconciliation key is the full Standard InChI, not the
    display name, formula, or a filename. Standard InChI normalization is
    explicitly part of this contract; there is no separate salt stripping,
    charge neutralization, tautomer enumeration, or substructure matching.
    """
    Chem = require_rdkit()
    try:
        from rdkit.Chem import inchi, rdMolDescriptors
    except ImportError as exc:
        raise DependencyError(
            "RDKit InChI support is required for canonical ligand reconciliation."
        ) from exc

    source = str(smiles).strip()
    if not source or len(source) > 2000:
        raise DataValidationError("SMILES must be non-empty and at most 2,000 characters.")
    molecule = Chem.MolFromSmiles(source)
    if molecule is None:
        raise DataValidationError("RDKit could not parse this SMILES.")
    try:
        canonical_smiles = Chem.MolToSmiles(
            molecule, canonical=True, isomericSmiles=True
        )
        standard_inchi = inchi.MolToInchi(molecule)
        standard_inchi_key = inchi.MolToInchiKey(molecule)
        formula = rdMolDescriptors.CalcMolFormula(molecule)
    except Exception as exc:
        raise DependencyError(
            f"RDKit could not produce a canonical Standard InChI identity: {exc}"
        ) from exc
    if not standard_inchi.startswith("InChI=1S/") or not standard_inchi_key:
        raise DependencyError(
            "The installed RDKit build did not return a valid Standard InChI/InChIKey."
        )
    return {
        "canonical_isomeric_smiles": canonical_smiles,
        "standard_inchi": standard_inchi,
        "standard_inchi_key": standard_inchi_key,
        "molecular_formula": formula,
        "identity_status": "verified",
        "identity_basis": "RDKit Standard InChI 1S; stereochemistry retained where specified",
    }


def parse_ligand_structure(
    text: str, suffix: str
) -> tuple[list[str], list[str], list[dict[str, Any]]]:
    """Parse the ligand structure text server-side with RDKit (moved
    verbatim from the route's ``_parse_ligand_structure``;
    behavior-identical).

    The backend stays the scientific authority (part23 §3.1: no RDKit
    work in TypeScript).  ``.sdf`` rides ``Chem.SDMolSupplier`` over the
    whole text (a multi-molecule SDF yields a list), ``.mol`` the
    single-record ``Chem.MolFromMolBlock``, and ``.smi`` / ``.smiles``
    the per-line ``SMILES name`` dialect — the first
    whitespace-delimited token is the SMILES, the rest the name.

    Returns ``(smiles, names, rejected)``: the canonical SMILES
    (``Chem.MolToSmiles``), the names (the SDF record titles / the
    rest-of-line names), and one ``{row, input, reason}`` reject row per
    molecule that failed to parse — part23 §2.1's reject accounting,
    never a silent drop.
    """
    Chem = require_rdkit()
    smiles: list[str] = []
    names: list[str] = []
    rejected: list[dict[str, Any]] = []
    if suffix == ".sdf":
        supplier = Chem.SDMolSupplier()
        supplier.SetData(text)
        rows = list(supplier)
        # the $$$$-delimited records, for the bounded snippet a reject
        # carries (its own title line — honest, never the whole CTAB)
        records = [record.strip() for record in text.split("$$$$")]
        if records and records[-1] == "":
            records.pop()
    elif suffix == ".mol":
        rows = [Chem.MolFromMolBlock(text)]
        records = [text.strip()]
    elif suffix == ".mol2":
        # part27 Phase 11 (r664) — the SYBYL MOL2 lane: each
        # ``@<TRIPOS>MOLECULE`` record parses through RDKit's own
        # MOL2 reader into canonical SMILES + the MOLECULE-record name;
        # every failed record is a served reject row (the record's own
        # name line as the bounded snippet), never a silent drop.
        blocks = _split_mol2_blocks(text)
        for row, block in enumerate(blocks, start=1):
            lines = block.splitlines()
            name_line = lines[1].strip() if len(lines) > 1 else f"record {row}"
            mol = Chem.MolFromMol2Block(block)
            if mol is None:
                rejected.append(
                    {
                        "row": row,
                        "input": name_line[:_IMPORT_SNIPPET_CHARS],
                        "reason": "RDKit could not parse this MOL2 record "
                        "(malformed SYBYL block)",
                    }
                )
                continue
            smiles.append(Chem.MolToSmiles(mol))
            names.append(
                mol.GetProp("_Name").strip() if mol.HasProp("_Name") else ""
            )
        return smiles, names, rejected
    else:  # .smi / .smiles — the SMILES-name dialect, one per line
        for row, line in enumerate(text.splitlines(), start=1):
            stripped = line.strip()
            if stripped == "":
                continue
            tokens = stripped.split()
            raw = tokens[0]
            mol = Chem.MolFromSmiles(raw)
            if mol is None:
                rejected.append(
                    {
                        "row": row,
                        "input": raw[:_IMPORT_SNIPPET_CHARS],
                        "reason": f"RDKit could not parse the SMILES {raw!r}",
                    }
                )
                continue
            smiles.append(Chem.MolToSmiles(mol))
            names.append(" ".join(tokens[1:]))
        return smiles, names, rejected
    for row, mol in enumerate(rows, start=1):
        if mol is None:
            snippet = (
                records[row - 1].splitlines()[0]
                if row - 1 < len(records) and records[row - 1] != ""
                else f"record {row}"
            )
            rejected.append(
                {
                    "row": row,
                    "input": snippet[:_IMPORT_SNIPPET_CHARS],
                    "reason": "RDKit could not parse this MOL/SDF record "
                    "(malformed CTAB)",
                }
            )
            continue
        smiles.append(Chem.MolToSmiles(mol))
        names.append(
            mol.GetProp("_Name").strip() if mol.HasProp("_Name") else ""
        )
    return smiles, names, rejected


def dock_smiles_batch(
    smiles: list[str],
    receptor_pdbqt: str,
    engine: str,
    center: tuple[float, float, float],
    size: tuple[float, float, float],
    spacing: float,
    exhaustiveness: int,
    num_modes: int,
    workers: int,
    seed: int,
    timeout_s: float,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """The dock lane's job/sync body: the REAL ``dock_smiles_array``
    over a temp workspace (moved verbatim from the route's
    ``_dock_body``; behavior-identical).

    The backend's own ``progress(done, total, note)`` callback drives
    ``job.progress`` events per finished ligand and returning
    ``False`` from the adapter when the job's cancel flag is set
    triggers the backend's native ``JobCancelled`` (partial results
    preserved — the job lands CANCELLED, never FAILED).
    """
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled before the docking stage.")

    def progress_adapter(done: int, total: int, note: Any = None) -> bool:
        if manager is not None and job_id is not None:
            pct = min(99, int(100.0 * done / max(1, total)))
            stage = f"ligand {done}/{total}"
            if note:
                stage = f"{stage} ({note})"
            manager.report_progress(job_id, pct, stage)
        # returning False stops the batch at its own checkpoint: the
        # backend raises its native JobCancelled with partial results
        return not (cancel_event is not None and cancel_event.is_set())

    with tempfile.TemporaryDirectory(prefix="pharmaml-dock-run-") as tmp:
        receptor = Path(tmp) / "receptor.pdbqt"
        receptor.write_text(receptor_pdbqt)
        out_dir = Path(tmp) / "results"
        try:
            frame = dock_smiles_array(
                smiles,
                receptor,
                out_dir,
                engine=engine,
                center=center,
                size=size,
                spacing=spacing,
                exhaustiveness=exhaustiveness,
                num_modes=num_modes,
                workers=workers,
                seed=seed,
                timeout_s=timeout_s,
                keep_folders=False,
                progress=progress_adapter,
            )
        except BackendJobCancelled as exc:
            raise UseCaseCancelled(str(exc)) from exc
        except DockingError as exc:
            raise DataValidationError(str(exc)) from exc
    rows = frame.to_dict(orient="records")
    n_ok = sum(1 for r in rows if r.get("ok"))
    return {
        "n_ligands": len(rows),
        "n_ok": n_ok,
        "n_failed": len(rows) - n_ok,
        "rows": json_safe(rows),
    }


def campaigns_root(persistence) -> Path:
    """The durable campaigns root under the persistence data dir
    (moved verbatim from the route's ``_campaign_root``; the
    persistence PORT replaces the Request, and the ephemeral-session
    refusal is the application layer's ``DataValidationError`` — the
    same ``422 {"detail": ...}`` wire shape the app handler serves)."""
    if persistence is None:
        raise DataValidationError(
            "the campaign lane needs the durable data dir "
            "(create_app(data_dir=...) or PHARMAML_STUDIO_DATA) — "
            "an ephemeral session never silently throws a campaign "
            "away (the exact defect DOCK-2 closes)"
        )
    root = Path(persistence.data_dir) / "campaigns"
    root.mkdir(parents=True, exist_ok=True)
    return root


def campaign_census(campaign_dir: Path) -> dict:
    """The pre-flight resume census over one campaign's folders (moved
    verbatim from the route's ``_census_view``; behavior-identical —
    ``vina_batch_progress``, the engine's own skip rule)."""
    try:
        progress = vina_batch_progress(
            campaign_dir / "ligands", campaign_dir / "out"
        )
    except DockingError as exc:
        raise DataValidationError(str(exc)) from exc
    return {
        "total": int(progress.total),
        "docked": int(progress.docked),
        "remaining": int(progress.remaining),
        "collisions": int(progress.collisions),
    }


def run_docking_campaign(
    conf_path: Path,
    ligands_dir: Path,
    out_dir: Path,
    workers: int,
    timeout_s: float,
    skip_existing: bool,
    n_total: int,
    campaign_id: str,
    campaign_dir: Path,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """DOCK-2 — the durable, resumable docking campaign's job body
    (moved verbatim from the route's ``_campaign_body`` closure;
    behavior-identical).

    ``run_vina_batch(skip_existing=...)`` over the DURABLE
    per-campaign folder: cancellation lands BETWEEN ligands through
    the engine's own ``on_ligand`` seam — every pose already promoted
    stays on disk (the durable folder IS the partial result) — and the
    post-run census rides the submit answer's own view.
    """
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled before the campaign stage.")

    def on_ligand(index: int) -> None:
        # the cancellation seam (the engine's own hook): a mid-run
        # cancel lands BETWEEN ligands — every pose already promoted
        # stays on disk (the durable folder IS the partial result)
        if cancel_event is not None and cancel_event.is_set():
            raise UseCaseCancelled(
                f"Cancelled between campaign ligands (after {index})"
            )
        if manager is not None and job_id is not None:
            manager.report_progress(
                job_id,
                min(90, int(90.0 * index / max(1, n_total))),
                f"campaign ligand {index + 1}/{n_total}",
            )

    try:
        results = run_vina_batch(
            conf_path,
            ligands_dir,
            out_dir,
            max_parallel=workers,
            timeout_s=timeout_s,
            skip_existing=skip_existing,
            on_ligand=on_ligand,
        )
    except DockingError as exc:
        raise DataValidationError(str(exc)) from exc

    if manager is not None and job_id is not None:
        manager.report_progress(job_id, 92, "the post-run census")
    post_census = campaign_census(campaign_dir)
    # the engine's own rows: one DockingRunResult per ligand (the
    # stem rides the log/pose filename); part27 Phase 11 (r666) — each
    # failed row carries its own structured report (None on ok rows)
    rows = [
        {
            "log_file": str(result.log_file) if result.log_file else None,
            "ok": bool(result.ok),
            "skipped": bool(result.skipped),
            "seconds": float(result.seconds),
            "error": result.error,
            "diagnostics": result.diagnostics,
        }
        for result in results
    ]
    n_ok = sum(1 for r in rows if r["ok"])
    n_skipped = sum(1 for r in rows if r["skipped"])
    return {
        "campaign_id": campaign_id,
        "n_ligands": len(rows),
        "n_ok": n_ok,
        "n_failed": len(rows) - n_ok,
        "n_skipped": n_skipped,
        "rows": rows,
        "census": post_census,
        "note": (
            "the durable, resumable campaign over the REAL engine: "
            "run_vina_batch(skip_existing) writing every pose + log "
            "under the campaign folder — cancel at ligand N and every "
            "completed pose survives on disk; re-submit with the same "
            "campaign_id only after the API manifest has matched "
            "the receptor and ligand content, docking parameters and "
            "Vina executable bytes. The low-level engine skip rule is "
            "still a file-presence heuristic and is not a standalone "
            "provenance check. The conf is Vina's own vocabulary (the box "
            "sized in Å directly; spacing is stated, never applied)."
        ),
    }
