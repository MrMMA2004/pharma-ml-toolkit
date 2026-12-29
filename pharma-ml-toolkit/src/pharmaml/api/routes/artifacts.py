"""``/api/v1/artifacts`` — the artifact surface + the file
**download** contract (part10's queued row; Phase-Eight preview).

Artifact kinds, each produced by the REAL backend:

* ``figure`` — a plot built through :mod:`pharmaml.viz.figures`
  (the toolkit's own trace builders) and exported through the §17
  four-format stack (:func:`pharmaml.viz.export.export_figure` —
  PNG/SVG/TIFF/JPEG, lossless TIFF codecs, validated writes);
* ``table`` — a registered dataset written by
  :func:`pharmaml.utils.io.write_table` (CSV/TSV/XLSX);
* ``model`` — a session-trained estimator persisted by
  :func:`pharmaml.ml.persistence.save_model` as the standard
  joblib bundle with full metadata sidecar.

Download contract (verified byte-for-byte in the tests):

* exact ``Content-Length`` on the body;
* ``Content-Type`` per artifact;
* ``Content-Disposition: attachment; filename=...``;
* strong ``ETag`` = the artifact's sha256, plus
  ``X-Artifact-SHA256`` / ``X-Artifact-Kind``;
* ``HEAD`` support with the same digest headers.
"""

from __future__ import annotations

import hashlib
import io
import json
import tempfile
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal
from urllib.parse import quote

import pandas as pd
from fastapi import APIRouter, File, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, Field, field_validator

from pharmaml.exceptions import DataValidationError
from pharmaml.utils.io import safe_filename, write_table

# part29 Phase H — the heavy engine imports are DEFERRED to first call
# (the measured 383 ms chain through pharmaml.ml.persistence pulls
# sklearn into EVERY sidecar startup; the catalog/list/download lanes
# never need it — the first figure/model registration pays the one-
# time import, cached in sys.modules from then on).
from ..audit import AuditStore
from ..content_types import CONTENT_TYPES as _CONTENT_TYPES
from ..stores import (
    MAX_ARTIFACT_TOTAL_BYTES,
    MAX_ARTIFACTS,
    MAX_UPLOAD_BYTES,
    ArtifactStore,
    json_safe,
)

router = APIRouter(prefix="/artifacts", tags=["artifacts"])

_FIGURE_EXTENSIONS = {
    "PNG": ".png",
    "SVG": ".svg",
    "TIFF": ".tiff",
    "JPEG": ".jpg",
}


class ArtifactProvenance(BaseModel):
    """The Phase-8 ownership block (mirrored by the store's
    ``_normalize_provenance``): the producing workflow + the
    references.  All optional — an absent block = unowned."""

    workflow: str | None = Field(default=None, max_length=32)
    run_id: str | None = Field(default=None, max_length=64)
    job_id: str | None = Field(default=None, max_length=64)
    dataset_id: str | None = Field(default=None, max_length=64)
    model_id: str | None = Field(default=None, max_length=64)

    def block(self) -> dict | None:
        payload = {
            "workflow": self.workflow,
            "run_id": self.run_id,
            "job_id": self.job_id,
            "dataset_id": self.dataset_id,
            "model_id": self.model_id,
        }
        cleaned = {k: v for k, v in payload.items() if v}
        return cleaned or None


class FigureRequest(BaseModel):
    kind: Literal["scatter", "bar", "histogram"] = "scatter"
    x: list[float | str] = Field(min_length=1, max_length=2000)
    y: list[float] | None = None
    color: list[str] | None = None
    title: str | None = None
    format: Literal["PNG", "SVG", "TIFF", "JPEG"] = "PNG"
    dpi: int = Field(default=150, ge=72, le=300)
    filename: str | None = None
    provenance: ArtifactProvenance | None = None

    @field_validator("color")
    @classmethod
    def _color_len(cls, v, info):
        x = info.data.get("x")
        if v is not None and x is not None and len(v) != len(x):
            raise ValueError("color must be the same length as x")
        return v

    @field_validator("y")
    @classmethod
    def _y_len(cls, v, info):
        x = info.data.get("x")
        if v is not None and x is not None and len(v) != len(x):
            raise ValueError("y must be the same length as x")
        return v

    def frame(self) -> pd.DataFrame:
        data: dict = {"x": list(self.x)}
        if self.y is not None:
            data["y"] = list(self.y)
        if self.color is not None:
            data["color"] = list(self.color)
        return pd.DataFrame(data)


class ArtifactTableRequest(BaseModel):
    # renamed for a unique OpenAPI component name: a same-named
    # request model lives in routes/visualization.py (see the note
    # in routes/applicability_domain.py)
    dataset_id: str
    format: Literal["csv", "tsv", "xlsx"] = "csv"
    filename: str | None = None
    provenance: ArtifactProvenance | None = None


class ModelArtifactRequest(BaseModel):
    model_id: str
    metrics: dict | None = None
    filename: str | None = None
    provenance: ArtifactProvenance | None = None


class ArtifactBundleRequest(BaseModel):
    """The one-click "export all results" request: optional ownership
    filters narrow the bundle; no filter exports every artifact."""

    workflow: str | None = None
    run_id: str | None = None
    job_id: str | None = None
    dataset_id: str | None = None
    model_id: str | None = None
    filename: str | None = None
    provenance: ArtifactProvenance | None = None


def _safe_stem(base: str, fallback: str) -> str:
    """The user-supplied filename reduced to a portable stem.

    The penetration-test lane's finding F-356-01 (part17 §4.3
    "unsafe export names"): the raw ``Path(base).stem`` preserved
    CR/LF, quotes and other control characters, which flowed into
    the ``Content-Disposition`` header at download time — a header
    injection surface on every artifact kind. The stem is now passed
    through :func:`pharmaml.utils.io.safe_filename` (the datasets
    route's own lane), so the stored filename is a portable token
    and the download header stays a single well-formed line.
    """
    return safe_filename(Path(base).stem) or fallback


def _register_figure(req: FigureRequest, store: ArtifactStore) -> dict:
    """Build + export + register a figure artifact (real viz stack)."""
    # part29 Phase H — the deferred figure engines (first call pays)
    from pharmaml.viz.export import export_figure
    from pharmaml.viz.figures import (
        Figure,
        bar_traces,
        histogram_traces,
        render_matplotlib,
        scatter_traces,
    )

    if req.kind in ("scatter",) and req.y is None:
        raise DataValidationError("scatter needs y (same length as x)")
    frame = req.frame()
    if req.kind == "scatter":
        traces = scatter_traces(
            frame, x="x", y="y", color="color" if "color" in frame.columns else None
        )
    elif req.kind == "bar":
        traces = bar_traces(
            frame,
            x="x",
            y="y" if "y" in frame.columns else None,
            color="color" if "color" in frame.columns else None,
        )
    else:
        traces = histogram_traces(
            frame,
            x="x",
            color="color" if "color" in frame.columns else None,
        )
    figure = Figure()
    for trace in traces:
        figure.add_trace(trace)
    if req.title:
        figure.update_layout(title=req.title)
    mpl_figure = render_matplotlib(figure)
    extension = _FIGURE_EXTENSIONS[req.format]
    with tempfile.TemporaryDirectory(prefix="pharmaml-art-") as tmp:
        target = Path(tmp) / f"figure{extension}"
        result = export_figure(mpl_figure, target, dpi=float(req.dpi))
        data = target.read_bytes()
    base = req.filename or "figure"
    record = store.register(
        kind="figure",
        filename=f"{_safe_stem(base, 'figure')}{extension}",
        content_type=_CONTENT_TYPES[extension],
        data=data,
        meta={
            "figure_kind": req.kind,
            "format": result.format,
            "width": result.width,
            "height": result.height,
            "dpi": req.dpi,
            "trace_count": len(traces),
            "n_points": len(req.x),
            "export_warnings": list(result.warnings or []),
        },
        provenance=(
            req.provenance.block()
            if req.provenance is not None
            else None
        ),
    )
    return record.view()


def _register_table(
    req: ArtifactTableRequest, store, frame: pd.DataFrame
) -> dict:
    extension = f".{req.format}"
    with tempfile.TemporaryDirectory(prefix="pharmaml-art-") as tmp:
        target = Path(tmp) / f"table{extension}"
        write_table(frame, target)
        data = target.read_bytes()
    base = req.filename or "table"
    record = store.register(
        kind="table",
        filename=f"{_safe_stem(base, 'table')}{extension}",
        content_type=_CONTENT_TYPES[extension],
        data=data,
        meta={
            "rows": len(frame),
            "columns": int(frame.shape[1]),
            "column_names": [str(c) for c in frame.columns],
        },
        provenance=(
            {**(req.provenance.block() or {}), "dataset_id": req.dataset_id}
            if req.provenance is not None
            else {"dataset_id": req.dataset_id}
        ),
    )
    return record.view()


def _register_model(req: ModelArtifactRequest, store, model_record) -> dict:
    # part29 Phase H — the deferred persistence engines (first call
    # pays the one-time sklearn import; the use-sites stay identical)
    from pharmaml.ml.persistence import save_model
    from pharmaml.ml.provenance import build_environment_card

    metrics = dict(req.metrics or {})
    metrics.update(
        {
            "cv_mean": model_record.cv_mean,
            "cv_std": model_record.cv_std,
            "fit_seconds": model_record.fit_seconds,
        }
    )
    with tempfile.TemporaryDirectory(prefix="pharmaml-art-") as tmp:
        target = Path(tmp) / "model.joblib"
        save_model(
            model_record.model,
            target,
            name=model_record.name,
            task=model_record.task,
            features=model_record.features,
            best_params=model_record.best_params,
            metrics=metrics,
            target=model_record.target,
        )
        data = target.read_bytes()
    base = req.filename or f"{model_record.name}-model"
    record = store.register(
        kind="model",
        filename=f"{_safe_stem(base, 'model')}.joblib",
        content_type=_CONTENT_TYPES[".joblib"],
        data=data,
        meta={
            "model_name": model_record.name,
            "task": model_record.task,
            "features": model_record.features,
            "best_params": json_safe(model_record.best_params),
            "metrics": json_safe(metrics),
            "target": model_record.target,
            "n_train_rows": model_record.n_train_rows,
            # part24 G-9 — the environment card rides the artifact so
            # the download reproduces the machine it was built on
            # (versions, capability, seed/config hash; never secrets)
            "environment_card": build_environment_card(
                config={
                    "model_name": model_record.name,
                    "task": model_record.task,
                    "features": list(model_record.features or []),
                    "best_params": json_safe(model_record.best_params),
                    "target": model_record.target,
                    "n_train_rows": model_record.n_train_rows,
                },
            ),
        },
        provenance=(
            {
                **(req.provenance.block() or {}),
                "model_id": model_record.model_id,
                **(
                    {"dataset_id": model_record.dataset_id}
                    if model_record.dataset_id
                    else {}
                ),
            }
            if req.provenance is not None
            else {
                "model_id": model_record.model_id,
                **(
                    {"dataset_id": model_record.dataset_id}
                    if model_record.dataset_id
                    else {}
                ),
            }
        ),
    )
    return record.view()


@router.post("/figure")
def create_figure(req: FigureRequest, request: Request) -> dict:
    store: ArtifactStore = request.app.state.artifact_store
    try:
        return {"artifact": _register_figure(req, store)}
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/table")
def create_table(req: ArtifactTableRequest, request: Request) -> dict:
    store: ArtifactStore = request.app.state.artifact_store
    dataset = request.app.state.dataset_store.get(req.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    return {"artifact": _register_table(req, store, dataset.frame)}


@router.post("/model")
def create_model_artifact(
    req: ModelArtifactRequest, request: Request
) -> dict:
    store: ArtifactStore = request.app.state.artifact_store
    model_record = request.app.state.model_store.get(req.model_id)
    if model_record is None:
        raise HTTPException(status_code=404, detail="Unknown model_id.")
    return {"artifact": _register_model(req, store, model_record)}


@router.post("/export-bundle")
def export_artifact_bundle(
    req: ArtifactBundleRequest, request: Request
) -> dict:
    """Zip the matching artifacts plus a reproducibility manifest.

    One self-contained download carries every selected artifact's exact
    bytes and a ``manifest.json`` with each digest, content type,
    provenance and metadata, so a result set can be reviewed or
    reproduced elsewhere. Previously exported bundles are excluded to
    avoid recursive nesting. The bundle itself registers as a standard
    ``export-bundle`` artifact and inherits the normal download, digest
    and audit contract.
    """
    store: ArtifactStore = request.app.state.artifact_store
    views = store.list(
        workflow=req.workflow,
        run_id=req.run_id,
        job_id=req.job_id,
        dataset_id=req.dataset_id,
        model_id=req.model_id,
        limit=None,
    )
    records = []
    for view in views:
        if view.get("kind") == "export-bundle":
            continue
        record = store.get(view["artifact_id"])
        if record is not None:
            records.append(record)
    manifest_artifacts = []
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for record in records:
            archive_path = f"artifacts/{record.artifact_id}/{record.filename}"
            archive.writestr(archive_path, record.data)
            manifest_artifacts.append(
                {
                    "artifact_id": record.artifact_id,
                    "archive_path": archive_path,
                    "kind": record.kind,
                    "filename": record.filename,
                    "content_type": record.content_type,
                    "size_bytes": record.size,
                    "sha256": record.sha256,
                    "provenance": dict(record.provenance),
                    "meta": record.meta,
                }
            )
        manifest = {
            "schema": "pharmaml-artifact-bundle/1",
            "exported_at": datetime.now(timezone.utc).isoformat(),
            "filters": {
                "workflow": req.workflow,
                "run_id": req.run_id,
                "job_id": req.job_id,
                "dataset_id": req.dataset_id,
                "model_id": req.model_id,
            },
            "artifact_count": len(manifest_artifacts),
            "artifacts": manifest_artifacts,
        }
        archive.writestr(
            "manifest.json", json.dumps(manifest, indent=2, sort_keys=True)
        )
    base = req.filename or "pharmaml-results"
    registered = store.register(
        kind="export-bundle",
        filename=f"{_safe_stem(base, 'pharmaml-results')}.zip",
        content_type=_CONTENT_TYPES[".zip"],
        data=buffer.getvalue(),
        meta={
            "format": "zip",
            "artifact_count": len(manifest_artifacts),
            "manifest_schema": "pharmaml-artifact-bundle/1",
        },
        provenance=req.provenance.block() if req.provenance is not None else None,
    )
    return {
        "artifact": registered.view(),
        "artifact_count": len(manifest_artifacts),
    }


@router.post("/import-bundle")
async def import_artifact_bundle(
    request: Request, file: UploadFile = File(...)
) -> dict:
    """Import a previously exported ``export-bundle`` zip.

    The manifest is validated first: every entry's archive path must
    stay under ``artifacts/``, its bytes must hash to the manifest's
    ``sha256``, and the bundle must respect the store's count and byte
    caps. Imported artifacts enter the normal registry with sanitized
    filenames and their recorded metadata + provenance.
    """
    data = await file.read()
    if not data:
        raise HTTPException(status_code=422, detail="the bundle file is empty")
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=(
                f"the bundle exceeds the {MAX_UPLOAD_BYTES}-byte "
                "upload cap"
            ),
        )
    try:
        archive = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile as exc:
        raise HTTPException(
            status_code=422, detail="the bundle is not a valid zip archive"
        ) from exc
    validated: list[tuple[str, str, str, bytes, dict, dict]] = []
    total_bytes = 0
    with archive:
        try:
            manifest_raw = archive.read("manifest.json")
            manifest = json.loads(manifest_raw.decode("utf-8"))
        except (KeyError, json.JSONDecodeError, UnicodeDecodeError) as exc:
            raise HTTPException(
                status_code=422,
                detail="the bundle has no readable manifest.json",
            ) from exc
        if not isinstance(manifest, dict) or manifest.get("schema") != (
            "pharmaml-artifact-bundle/1"
        ):
            raise HTTPException(
                status_code=422, detail="unknown bundle manifest schema"
            )
        rows = manifest.get("artifacts")
        if not isinstance(rows, list):
            raise HTTPException(
                status_code=422,
                detail="the manifest carries no artifacts list",
            )
        if len(rows) > MAX_ARTIFACTS:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"the bundle carries more than {MAX_ARTIFACTS} "
                    "artifacts"
                ),
            )
        for index, row in enumerate(rows):
            if not isinstance(row, dict):
                raise HTTPException(
                    status_code=422,
                    detail=f"manifest artifact {index} is not an object",
                )
            archive_path = row.get("archive_path")
            if (
                not isinstance(archive_path, str)
                or not archive_path.startswith("artifacts/")
                or "\\" in archive_path
                or ".." in Path(archive_path).parts
            ):
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"manifest artifact {index} has an unsafe "
                        "archive_path"
                    ),
                )
            # Decompression-bomb guard: check the entry's DECLARED
            # uncompressed size BEFORE reading any bytes. A small zip can
            # claim gigabytes; the manifest size and the store's total
            # cap must both accept the declared size.
            try:
                info = archive.getinfo(archive_path)
            except KeyError as exc:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"manifest artifact {index} is missing from the zip"
                    ),
                ) from exc
            size_bytes = row.get("size_bytes")
            if isinstance(size_bytes, int) and info.file_size != size_bytes:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"artifact {archive_path} declared size "
                        f"{info.file_size} != manifest {size_bytes}"
                    ),
                )
            total_bytes += info.file_size
            if total_bytes > MAX_ARTIFACT_TOTAL_BYTES:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        "the bundle's declared entries exceed the artifact "
                        "store's total byte cap"
                    ),
                )
            try:
                entry = archive.read(archive_path)
            except (KeyError, IsADirectoryError) as exc:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"manifest artifact {index} is missing from the zip"
                    ),
                ) from exc
            if len(entry) != info.file_size:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"artifact {archive_path} read {len(entry)} bytes, "
                        f"declared {info.file_size}"
                    ),
                )
            digest = hashlib.sha256(entry).hexdigest()
            if digest != row.get("sha256"):
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"artifact {archive_path} failed its sha256 check"
                    ),
                )
            filename = row.get("filename")
            kind = row.get("kind")
            if (
                not isinstance(filename, str)
                or not filename
                or not isinstance(kind, str)
                or not kind
            ):
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"manifest artifact {index} is missing filename/kind"
                    ),
                )
            safe_name = safe_filename(Path(filename).name) or "artifact"
            suffix = Path(safe_name).suffix.lower()
            row_type = row.get("content_type")
            content_type = _CONTENT_TYPES.get(suffix) or (
                row_type
                if isinstance(row_type, str) and row_type
                else "application/octet-stream"
            )
            raw_meta = row.get("meta")
            meta = raw_meta if isinstance(raw_meta, dict) else {}
            raw_prov = row.get("provenance")
            provenance = raw_prov if isinstance(raw_prov, dict) else {}
            validated.append(
                (kind, safe_name, content_type, entry, meta, provenance)
            )
    store: ArtifactStore = request.app.state.artifact_store
    imported = []
    for kind, filename, content_type, entry, meta, provenance in validated:
        record = store.register(
            kind=kind,
            filename=filename,
            content_type=content_type,
            data=entry,
            meta=meta,
            provenance=provenance,
        )
        imported.append(record.view())
    return {"imported": imported, "count": len(imported)}


@router.get("")
def list_artifacts(
    request: Request,
    workflow: str | None = None,
    run_id: str | None = None,
    job_id: str | None = None,
    dataset_id: str | None = None,
    model_id: str | None = None,
    unowned: bool = False,
    limit: int | None = None,
) -> dict:
    """The registry with the Phase-8 ownership filters.

    ``unowned=true`` serves the generic Visualization surface (the
    artifacts with no workflow owner); ``workflow`` / the reference
    filters serve the workflow result cards (the artifacts under
    their producing calculation).  ``limit`` keeps the newest N.
    """
    if limit is not None and (limit < 1 or limit > 500):
        raise HTTPException(
            status_code=422, detail="limit must be between 1 and 500"
        )
    store: ArtifactStore = request.app.state.artifact_store
    artifacts = store.list(
        workflow=workflow,
        run_id=run_id,
        job_id=job_id,
        dataset_id=dataset_id,
        model_id=model_id,
        unowned=unowned,
        limit=limit,
    )
    return {"artifacts": artifacts, "count": len(artifacts)}


@router.get("/workflow-summary")
def workflow_summary(request: Request) -> dict:
    """The cross-workflow rollup (the generic Visualization's
    comparison lane): per workflow family — count, kinds, bytes,
    newest timestamp; unowned artifacts roll up under ``null``."""
    store: ArtifactStore = request.app.state.artifact_store
    return {
        "workflows": store.workflow_summary(),
        "total_artifacts": len(store.list()),
    }


@router.get("/{artifact_id}")
def artifact_view(artifact_id: str, request: Request) -> dict:
    record = request.app.state.artifact_store.get(artifact_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown artifact_id.")
    return record.view()


def _download_headers(record) -> dict[str, str]:
    # defense-in-depth for the F-356-01 lane: the stored filename is
    # sanitised at registration, and the header builder additionally
    # strips CR/LF and quote characters, so no legacy record can ever
    # break the Content-Disposition into a second header line
    clean = "".join(
        ch for ch in record.filename if ch not in '\"\r\n\x00'
    ) or "artifact"
    # HTTP header values are latin-1: a non-ASCII filename (for example
    # a dataset card named with an em dash) rides the RFC 5987
    # filename* parameter as percent-encoded UTF-8, and the quoted
    # filename= parameter stays an ASCII fallback
    ascii_name = "".join(
        ch if 32 <= ord(ch) < 127 else "_" for ch in clean
    ) or "artifact"
    if ascii_name != clean:
        disposition = (
            f"attachment; filename*=UTF-8''{quote(clean, safe='')}; "
            f'filename="{ascii_name}"'
        )
    else:
        disposition = f'attachment; filename="{ascii_name}"'
    return {
        "Content-Disposition": disposition,
        "ETag": f'"{record.sha256}"',
        "X-Artifact-SHA256": record.sha256,
        "X-Artifact-Kind": record.kind,
    }


@router.get("/{artifact_id}/download")
def download_artifact(artifact_id: str, request: Request) -> Response:
    record = request.app.state.artifact_store.get(artifact_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown artifact_id.")
    # §3.5 integrity gate: never serve bytes that no longer hash to the
    # digest the registry promises (a corrupted or tampered store row is
    # refused loudly instead of leaving the machine under a false hash).
    if hashlib.sha256(record.data).hexdigest() != record.sha256:
        raise HTTPException(
            status_code=500,
            detail=(
                "Artifact integrity check failed: the stored bytes no "
                "longer match the registered sha256."
            ),
        )
    # §3.4 conditional GET: the strong ETag is the immutable digest, so a
    # matching If-None-Match answers 304 with no body bytes transferred.
    etag = f'"{record.sha256}"'
    if_none_match = request.headers.get("if-none-match")
    if if_none_match is not None and if_none_match.strip() in (
        etag,
        record.sha256,
    ):
        return Response(
            status_code=304,
            headers={
                "ETag": etag,
                "X-Artifact-SHA256": record.sha256,
                "X-Artifact-Kind": record.kind,
            },
        )
    # part25 Phase 8 — every download is audited at the moment the
    # bytes leave the store (the digest served + the filename + the
    # provenance owner), so the trail answers "which artifact
    # versions ever left this machine" even after eviction
    audit: AuditStore = request.app.state.audit_store
    audit.record(
        "artifact.download",
        "artifact",
        artifact_id,
        detail={
            "filename": record.filename,
            "sha256": record.sha256,
            "size_bytes": record.size,
            "kind": record.kind,
            "workflow": record.workflow,
        },
    )
    return Response(
        content=record.data,
        media_type=record.content_type,
        headers=_download_headers(record),
    )


@router.head("/{artifact_id}/download")
def download_artifact_head(
    artifact_id: str, request: Request
) -> Response:
    record = request.app.state.artifact_store.get(artifact_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown artifact_id.")
    return Response(
        content=b"",
        media_type=record.content_type,
        headers={
            **_download_headers(record),
            "Content-Length": str(record.size),
        },
    )


@router.delete("/{artifact_id}")
def delete_artifact(artifact_id: str, request: Request) -> dict:
    if not request.app.state.artifact_store.evict(artifact_id):
        raise HTTPException(status_code=404, detail="Unknown artifact_id.")
    audit: AuditStore = request.app.state.audit_store
    audit.record(
        "artifact.evict",
        "artifact",
        artifact_id,
        detail={"reason": "registry eviction (user-requested)"},
    )
    return {"evicted": True, "artifact_id": artifact_id}
