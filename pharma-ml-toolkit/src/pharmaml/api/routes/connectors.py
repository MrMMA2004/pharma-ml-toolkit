"""``/api/v1/connectors`` — offline-first external-resource connectors.

The backend never calls a remote service at analysis time.  A user
downloads a public dump (for example a PubChem compound CSV export)
with their own tool and imports the local file here.
:mod:`pharmaml.connectors` maps the source columns to the canonical
PharmaML schema; the mapped table is cached as a downloadable CSV
artifact, and — when the caller names a target column — registered as
a dataset through the normal ``load_dataset`` + ``DatasetStore`` path.

No target is fabricated: a compound dump has no endpoint, so without
an explicit target column the route answers the mapped preview and the
cached artifact only, and says so.
"""

from __future__ import annotations

import io
import tempfile
from pathlib import Path

import pandas as pd
from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile

from pharmaml.connectors import PubChemColumnMapping, map_pubchem_compounds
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
    artifact_store: ArtifactStore = request.app.state.artifact_store
    dataset_store: DatasetStore = request.app.state.dataset_store
    filename = file.filename or "pubchem.csv"
    suffix = Path(filename).suffix.lower()
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=(
                f"Upload of {len(data)} bytes exceeds the "
                f"{MAX_UPLOAD_BYTES}-byte session cap."
            ),
        )
    source = _read_source_frame(data, suffix, filename)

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
    try:
        mapped = map_pubchem_compounds(source, mapping)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    mapped_csv = mapped.to_csv(index=False).encode("utf-8")
    stem = safe_filename(Path(filename).stem) or "pubchem"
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
            path = Path(tmp) / "pubchem-mapped.csv"
            path.write_bytes(mapped_csv)
            try:
                dataset = load_dataset(
                    path, target=target_column, task=task.strip() or None
                )
            except DataValidationError as exc:
                raise HTTPException(status_code=422, detail=str(exc)) from exc

    stats = {
        "connector": "pubchem-csv",
        "source_filename": filename,
        "rows_in": rows_in,
        "rows_out": rows_out,
    }
    artifact = artifact_store.register(
        kind="connector-pubchem-csv",
        filename=f"{stem}-pubchem-mapped.csv",
        content_type="text/csv",
        data=mapped_csv,
        meta=stats,
        provenance={"workflow": "connectors", "context": stats},
    )

    record = None
    if dataset is not None:
        record = dataset_store.register(
            dataset,
            name=f"{stem} (pubchem)",
            source_bytes=len(mapped_csv),
            source_filename=f"{stem}-pubchem-mapped.csv",
            raw_bytes=mapped_csv,
            derived={
                "workflow": "connectors",
                "kind": "pubchem-csv",
                "source_filename": filename,
                "rows_in": rows_in,
                "rows_out": rows_out,
                "rows_dropped_missing_smiles": rows_in - rows_out,
                "smiles_column": mapping.smiles,
                "target": target_column,
            },
        )

    active_mapping = {
        canonical: source_column
        for canonical, source_column in (
            ("smiles", mapping.smiles),
            ("pubchem_cid", mapping.cid),
            ("name", mapping.name),
            ("molecular_formula", mapping.molecular_formula),
            ("molecular_weight", mapping.molecular_weight),
            ("inchi", mapping.inchi),
            ("inchi_key", mapping.inchi_key),
        )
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
