"""``/api/v1/connectors`` — offline-first external-resource connectors.

The backend never calls a remote service at analysis time.  A user
downloads a public dump (for example a PubChem compound CSV export or
a ChEMBL molecule CSV export) with their own tool and imports the local
file here.  :mod:`pharmaml.connectors` maps the source columns to the
canonical PharmaML schema; the mapped table is cached as a downloadable
CSV artifact, and — when the caller names a target column — registered
as a dataset through the normal ``load_dataset`` + ``DatasetStore`` path.

No target is fabricated: a compound dump has no endpoint, so without
an explicit target column the route answers the mapped preview and the
cached artifact only, and says so.
"""

from __future__ import annotations

import io
import tempfile
from pathlib import Path
from typing import Any, Callable

import pandas as pd
from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile

from pharmaml.connectors import (
    ChemblColumnMapping,
    PubChemColumnMapping,
    map_chembl_compounds,
    map_pubchem_compounds,
)
from pharmaml.data import load_dataset
from pharmaml.exceptions import DataValidationError
from pharmaml.utils.io import safe_filename

from ..stores import (
    MAX_UPLOAD_BYTES,
    ArtifactStore,
    DatasetStore,
    json_safe,
)

router = APIRouter(prefix="/connectors", tags=["connectors"])

#: The local dump families the connector reads (delimiter is sniffed).
ALLOWED_CONNECTOR_SUFFIXES = {".csv", ".tsv", ".txt"}


def _read_source_frame(data: bytes, suffix: str, filename: str) -> pd.DataFrame:
    """Parse one local CSV/TSV dump into a frame (never touches the network)."""
    if suffix not in ALLOWED_CONNECTOR_SUFFIXES:
        raise HTTPException(
            status_code=415,
            detail=(
                f"Unsupported connector file type {suffix or '<none>'!r}; "
                "allowed: "
                + ", ".join(sorted(ALLOWED_CONNECTOR_SUFFIXES))
            ),
        )
    if not data:
        raise HTTPException(status_code=422, detail="Empty upload.")
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Connector file {filename!r} is not valid UTF-8 text",
        ) from exc
    if not text.strip():
        raise HTTPException(status_code=422, detail="Empty upload.")
    header = text.splitlines()[0]
    if "\t" in header or suffix == ".tsv":
        separator = "\t"
    elif "," in header:
        separator = ","
    elif ";" in header:
        separator = ";"
    else:
        separator = None
    try:
        return pd.read_csv(
            io.StringIO(text),
            sep=separator,
            engine="python" if separator is None else "c",
        )
    except Exception as exc:  # noqa: BLE001 - pandas raises several shapes
        raise HTTPException(
            status_code=422,
            detail=f"Could not parse connector file {filename!r}: {exc}",
        ) from exc


def _optional(value: str) -> str | None:
    cleaned = value.strip()
    return cleaned or None


async def _read_connector_upload(file: UploadFile) -> tuple[str, bytes]:
    """Read one uploaded dump, enforcing the session upload cap."""
    filename = file.filename or "dump.csv"
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=(
                f"Upload of {len(data)} bytes exceeds the "
                f"{MAX_UPLOAD_BYTES}-byte session cap. Split the file "
                "into smaller parts and import them one at a time."
            ),
        )
    return filename, data


def _finish_import(
    request: Request,
    *,
    connector: str,
    filename: str,
    source: pd.DataFrame,
    mapped: pd.DataFrame,
    mapping_pairs: tuple[tuple[str, str | None], ...],
    target: str,
    task: str,
) -> dict:
    """Cache the mapped CSV and (with a target) register it as a dataset."""
    artifact_store: ArtifactStore = request.app.state.artifact_store
    dataset_store: DatasetStore = request.app.state.dataset_store
    mapped_csv = mapped.to_csv(index=False).encode("utf-8")
    stem = safe_filename(Path(filename).stem) or "dump"
    family = connector.removesuffix("-csv")
    columns = [str(c) for c in mapped.columns]
    rows_in = int(len(source))
    rows_out = int(len(mapped))

    # Validate every request-level input before any side effect, so a 422
    # never leaves a cached artifact (or a half-registered dataset) behind.
    target_column = target.strip()
    if target_column and target_column not in mapped.columns:
        raise HTTPException(
            status_code=422,
            detail=(
                f"target column {target_column!r} is not in the mapped "
                f"table; mapped columns: {columns}"
            ),
        )
    dataset = None
    if target_column:
        with tempfile.TemporaryDirectory(prefix="pharmaml-connector-") as tmp:
            path = Path(tmp) / "mapped.csv"
            path.write_bytes(mapped_csv)
            try:
                dataset = load_dataset(
                    path, target=target_column, task=task.strip() or None
                )
            except DataValidationError as exc:
                raise HTTPException(status_code=422, detail=str(exc)) from exc

    stats = {
        "connector": connector,
        "source_filename": filename,
        "rows_in": rows_in,
        "rows_out": rows_out,
    }
    artifact = artifact_store.register(
        kind=f"connector-{connector}",
        filename=f"{stem}-{family}-mapped.csv",
        content_type="text/csv",
        data=mapped_csv,
        meta=stats,
        provenance={"workflow": "connectors", "context": stats},
    )

    record = None
    if dataset is not None:
        record = dataset_store.register(
            dataset,
            name=f"{stem} ({family})",
            source_bytes=len(mapped_csv),
            source_filename=f"{stem}-{family}-mapped.csv",
            raw_bytes=mapped_csv,
            derived={
                "workflow": "connectors",
                "kind": connector,
                "source_filename": filename,
                "rows_in": rows_in,
                "rows_out": rows_out,
                "rows_dropped_missing_smiles": rows_in - rows_out,
                "smiles_column": mapping_pairs[0][1],
                "target": target_column,
            },
        )

    active_mapping = {
        canonical: source_column
        for canonical, source_column in mapping_pairs
        if source_column and canonical in mapped.columns
    }
    return json_safe(
        {
            **stats,
            "rows_dropped_missing_smiles": rows_in - rows_out,
            "columns": columns,
            "mapping": active_mapping,
            "engine": "pharmaml.connectors",
            "preview": mapped.head(10).to_dict("records"),
            "artifact": artifact.view(),
            "dataset": record.view(preview_rows=10) if record is not None else None,
            "target": target_column or None,
            "note": (
                "mapped table cached as an artifact; no dataset registered "
                "because no target column was chosen"
                if record is None
                else "mapped table cached as an artifact and registered as a dataset"
            ),
        }
    )


def _mapped(
    source: pd.DataFrame,
    mapper: Callable[[pd.DataFrame, Any], pd.DataFrame],
    mapping: Any,
) -> pd.DataFrame:
    try:
        return mapper(source, mapping)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/pubchem/import")
async def import_pubchem_csv(
    request: Request,
    file: UploadFile = File(..., description="Local PubChem compound CSV export"),
    smiles_column: str = Form("SMILES"),
    cid_column: str = Form("CID"),
    name_column: str = Form("IUPACName"),
    molecular_formula_column: str = Form("MolecularFormula"),
    molecular_weight_column: str = Form("MolecularWeight"),
    inchi_column: str = Form("InChI"),
    inchi_key_column: str = Form("InChIKey"),
    target: str = Form(""),
    task: str = Form(""),
) -> dict:
    """Map a local PubChem CSV dump through :mod:`pharmaml.connectors`.

    The mapped table is cached as a downloadable CSV artifact.  When
    ``target`` names a column present in the mapped table, the same
    table is registered as a dataset through the normal loader; blank
    ``target`` registers nothing (a compound dump has no endpoint, so
    no target is invented).  A missing SMILES source column, an
    unknown target column and an unparseable table are typed 422s.
    """
    filename, data = await _read_connector_upload(file)
    source = _read_source_frame(data, Path(filename).suffix.lower(), filename)
    if not smiles_column.strip():
        raise HTTPException(
            status_code=422,
            detail="smiles_column must name the source SMILES column",
        )
    mapping = PubChemColumnMapping(
        smiles=smiles_column.strip(),
        cid=_optional(cid_column),
        name=_optional(name_column),
        molecular_formula=_optional(molecular_formula_column),
        molecular_weight=_optional(molecular_weight_column),
        inchi=_optional(inchi_column),
        inchi_key=_optional(inchi_key_column),
    )
    mapped = _mapped(source, map_pubchem_compounds, mapping)
    return _finish_import(
        request,
        connector="pubchem-csv",
        filename=filename,
        source=source,
        mapped=mapped,
        mapping_pairs=(
            ("smiles", mapping.smiles),
            ("pubchem_cid", mapping.cid),
            ("name", mapping.name),
            ("molecular_formula", mapping.molecular_formula),
            ("molecular_weight", mapping.molecular_weight),
            ("inchi", mapping.inchi),
            ("inchi_key", mapping.inchi_key),
        ),
        target=target,
        task=task,
    )


@router.post("/chembl/import")
async def import_chembl_csv(
    request: Request,
    file: UploadFile = File(..., description="Local ChEMBL molecule CSV export"),
    smiles_column: str = Form("canonical_smiles"),
    chembl_id_column: str = Form("molecule_chembl_id"),
    name_column: str = Form("pref_name"),
    molecular_formula_column: str = Form("molecular_formula"),
    molecular_weight_column: str = Form("molecular_weight"),
    inchi_column: str = Form("inchi"),
    inchi_key_column: str = Form("inchi_key"),
    target: str = Form(""),
    task: str = Form(""),
) -> dict:
    """Map a local ChEMBL molecule CSV dump through :mod:`pharmaml.connectors`.

    Same contract as the PubChem import: cache-only without ``target``,
    dataset registration with an explicit mapped ``target`` column.
    """
    filename, data = await _read_connector_upload(file)
    source = _read_source_frame(data, Path(filename).suffix.lower(), filename)
    if not smiles_column.strip():
        raise HTTPException(
            status_code=422,
            detail="smiles_column must name the source SMILES column",
        )
    mapping = ChemblColumnMapping(
        smiles=smiles_column.strip(),
        chembl_id=_optional(chembl_id_column),
        name=_optional(name_column),
        molecular_formula=_optional(molecular_formula_column),
        molecular_weight=_optional(molecular_weight_column),
        inchi=_optional(inchi_column),
        inchi_key=_optional(inchi_key_column),
    )
    mapped = _mapped(source, map_chembl_compounds, mapping)
    return _finish_import(
        request,
        connector="chembl-csv",
        filename=filename,
        source=source,
        mapped=mapped,
        mapping_pairs=(
            ("smiles", mapping.smiles),
            ("chembl_id", mapping.chembl_id),
            ("name", mapping.name),
            ("molecular_formula", mapping.molecular_formula),
            ("molecular_weight", mapping.molecular_weight),
            ("inchi", mapping.inchi),
            ("inchi_key", mapping.inchi_key),
        ),
        target=target,
        task=task,
    )
