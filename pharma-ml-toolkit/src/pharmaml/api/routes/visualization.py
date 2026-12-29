"""``/api/v1/visualization`` — the Image Lab workspace's API surface
over the REAL backend (part10's row four).

Every figure is built by the toolkit's own viz layer and exported
through the §17 four-format stack
(:func:`pharmaml.viz.export.export_figure`), then registered in the
session artifact store with the same download contract as
``/api/v1/artifacts`` (exact bytes, sha256 ETag, HEAD support).

* ``GET /api/v1/visualization/catalog`` — the plot families this
  route serves (statplots, pharma figures, MD series, tables,
  reports) + ``PALETTE`` + the export formats.
* ``POST /api/v1/visualization/stat`` — the statplots family
  (:func:`plot_box`, :func:`plot_histogram`, :func:`plot_ecdf`,
  :func:`plot_regression`, :func:`plot_clustermap`,
  :func:`plot_pairgrid`): the REAL stats dict plus the rendered
  figure artifact.
* ``POST /api/v1/visualization/chem`` — the chem figure families
  (:func:`plot_descriptor_distributions`,
  :func:`plot_similarity_heatmap`, :func:`plot_table_comparison`,
  :func:`plot_selfies_robustness`) over a registered dataset — the
  descriptor histograms, the Tanimoto heatmap (computed server-side
  through the toolkit's own fingerprints + :func:`tanimoto_matrix`),
  the two-table ligand-set reconciliation, and the SELFIES
  robustness experiment, each as the four-format artifact.
* ``POST /api/v1/visualization/concentration-profile`` —
  :func:`pharmaml.viz.pharma_plots.plot_concentration_profile`.
* ``POST /api/v1/visualization/dose-accumulation`` —
  :func:`pharmaml.viz.pharma_plots.plot_dose_accumulation`.
* ``POST /api/v1/visualization/md-series`` —
  :func:`pharmaml.viz.md_plots.plot_md_series` over parsed ``.xvg``
  text (one series or several).
* ``POST /api/v1/visualization/interactive`` — the VIZ-5
  figure-as-data lane (the roadmap's row 42):
  ``viz/interactive.py``'s :class:`Figure` built from posted traces +
  layout (validated through the engine's own constructors) or the
  :func:`express_figure` one-liner over a registered dataset,
  answered with the figure JSON (the PlotlyFigure preview contract,
  reusing VIZ-4's rendering) and the registered self-contained HTML
  artifact — deterministic bytes, no CDN, no JavaScript; the same
  figure always hashes the same (the acceptance pin).
* ``POST /api/v1/visualization/table`` —
  :func:`pharmaml.viz.report.export_table` (csv/tsv/xlsx/md/json/html).
* ``POST /api/v1/visualization/report`` —
  :class:`pharmaml.viz.report.HTMLReport` as a managed job: metrics,
  tables and figure sections assembled into one self-contained HTML
  artifact, with honest ``file.progress`` events per section.
"""

from __future__ import annotations

import hashlib
import json
import tempfile
from pathlib import Path
from typing import Any, Literal

import numpy as np
import pandas as pd
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from pharmaml.chem.descriptors import compute_fingerprints
from pharmaml.chem.selfies_codec import selfies_robustness_experiment
from pharmaml.chem.similarity import tanimoto_matrix
from pharmaml.chem.tables import compare_tables
from pharmaml.exceptions import DataValidationError, DependencyError
from pharmaml.viz._compat import PALETTE, close_figure
from pharmaml.viz.chem_plots import (
    plot_descriptor_distributions,
    plot_selfies_robustness,
    plot_similarity_heatmap,
    plot_table_comparison,
)
from pharmaml.viz.export import export_figure
from pharmaml.viz.interactive import (
    TEMPLATES,
    Figure,
    express_figure,
    save_interactive_html,
)
from pharmaml.viz.md_plots import plot_md_series
from pharmaml.viz.pharma_plots import (
    dose_accumulation_points,
    plot_concentration_profile,
    plot_dose_accumulation,
)
from pharmaml.viz.report import REPORT_THEMES, HTMLReport, export_table
from pharmaml.viz.statplots import (
    plot_box,
    plot_clustermap,
    plot_ecdf,
    plot_histogram,
    plot_pairgrid,
    plot_regression,
)

from ..content_types import CONTENT_TYPES as _CONTENT_TYPES
from ..events import EventType
from ..jobs import CancelledJob
from ..stores import json_safe
from .artifacts import ArtifactProvenance

router = APIRouter(prefix="/visualization", tags=["visualization"])

_MAX_POINTS = 5000
_MAX_ROWS = 5000
_MAX_SERIES = 4

#: VIZ-2 matrix kinds: the route refuses wide matrices that would turn a
#: pair grid into O(columns²) subplots or make the clustermap's O(n³)
#: seriation unbounded.  The frontend column bridge selects 2–9 columns;
#: this is the matching server-side authority (200 rows max comes from
#: ``StatRequest.matrix``'s outer list bound).
_MAX_STAT_MATRIX_COLUMNS = 9

_FIGURE_EXTENSIONS = {
    "PNG": ".png",
    "SVG": ".svg",
    "TIFF": ".tiff",
    "JPEG": ".jpg",
}
_TABLE_FORMATS = ("csv", "tsv", "xlsx", "md", "json", "html")

#: The VIZ-5 interactive lane's own honest caps — the engine accepts
#: any list, the route refuses work one figure cannot honestly carry
#: (the same 5000-point window the stat family rides; 12 traces;
#: 200x200-cells heatmaps like the matrix kinds).
_INTERACTIVE_MAX_TRACES = 12
_INTERACTIVE_MAX_HEATMAP_ROWS = 200

#: The engine's own layout-record vocabulary (``_LAYOUT_DEFAULTS``
#: mirrored route-side; the drift guard pins the two together).
_INTERACTIVE_LAYOUT_KEYS = (
    "title", "x_title", "y_title", "x_log", "y_log", "template",
)


#: part35 Phase 4 (§4.3 large visualization paths) — the stat-render
#: digest cache. A stat figure is a deterministic function of its
#: request: the same kind/values/matrix/options/seed/format renders the
#: same bytes and computes the same stats. The frontend stage block
#: re-pulls the same view on every stage re-render, so a bounded
#: per-app LRU turns every repeat render into a bytes re-register
#: (the expensive engine call + PNG write skipped). Bounded on both
#: axes: entry count and total cached bytes.
_STAT_CACHE_MAX_ENTRIES = 32
_STAT_CACHE_MAX_BYTES = 64 * 1024 * 1024


class _StatRenderCache:
    """Bounded LRU over (digest) -> (stats, bytes, n_points, kind).

    Per-application (attached to ``app.state`` in the route, so each
    ``create_app()`` — each test client, each frozen sidecar run —
    starts empty). Never grows past ``_STAT_CACHE_MAX_ENTRIES`` or
    ``_STAT_CACHE_MAX_BYTES``; an oversized render is simply not
    cached.
    """

    def __init__(self) -> None:
        self._entries: dict[str, tuple[dict, bytes, int, str]] = {}
        self._bytes = 0
        self.hits = 0
        self.misses = 0

    def get(
        self, digest: str
    ) -> tuple[dict, bytes, int, str] | None:
        entry = self._entries.get(digest)
        if entry is None:
            self.misses += 1
            return None
        # move-to-end: the LRU touch
        self._entries.pop(digest)
        self._entries[digest] = entry
        self.hits += 1
        return entry

    def put(
        self, digest: str, stats: dict, data: bytes, n_points: int, kind: str
    ) -> None:
        if len(data) > _STAT_CACHE_MAX_BYTES:
            # one render larger than the whole budget: never cached
            return
        self._entries[digest] = (stats, data, n_points, kind)
        self._bytes += len(data)
        while (
            len(self._entries) > _STAT_CACHE_MAX_ENTRIES
            or self._bytes > _STAT_CACHE_MAX_BYTES
        ):
            oldest_key = next(iter(self._entries))
            _, oldest_data, _, _ = self._entries.pop(oldest_key)
            self._bytes -= len(oldest_data)


def _stat_cache(request: Request) -> _StatRenderCache:
    cache = getattr(request.app.state, "stat_render_cache", None)
    if cache is None:
        cache = _StatRenderCache()
        request.app.state.stat_render_cache = cache
    return cache


def _stat_digest(req: StatRequest) -> str:
    """The render-relevant request fields, canonically digested.

    Every field that changes the rendered bytes or the computed stats
    participates; ``with_artifact`` does not (it only gates whether the
    bytes are requested at all).
    """
    payload = json.dumps(
        {
            "kind": req.kind,
            "values": req.values,
            "x": req.x,
            "y": req.y,
            "matrix": req.matrix,
            "row_labels": req.row_labels,
            "col_labels": req.col_labels,
            "bins": req.bins,
            "whis": req.whis,
            "n_boot": req.n_boot,
            "seed": req.seed,
            "color": req.color,
            "format": req.format,
        },
        sort_keys=True,
        separators=(",", ":"),
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _export_and_register(
    store,
    figure: Any,
    filename: str,
    format: str = "PNG",
    dpi: int = 150,
    meta: dict | None = None,
) -> dict:
    """The artifacts-route byte path: export -> bytes -> register."""
    extension = _FIGURE_EXTENSIONS[format]
    with tempfile.TemporaryDirectory(prefix="pharmaml-viz-") as tmp:
        target = Path(tmp) / f"figure{extension}"
        result = export_figure(figure, target, dpi=float(dpi))
        data = target.read_bytes()
    record = store.register(
        kind="figure",
        filename=f"{Path(filename).stem or 'figure'}{extension}",
        content_type=_CONTENT_TYPES[extension],
        data=data,
        meta={
            "format": result.format,
            "width": result.width,
            "height": result.height,
            "dpi": dpi,
            "export_warnings": list(result.warnings or []),
            **(meta or {}),
        },
    )
    return record.view()


class StatRequest(BaseModel):
    # the matrix kinds (clustermap / pairgrid) ride the DataFrame-wide
    # engines -- the roadmap's VIZ-2 row: a column set instead of one
    # column.
    kind: Literal["box", "histogram", "ecdf", "regression", "clustermap", "pairgrid"]
    values: list[float] | None = Field(
        default=None, min_length=4, max_length=_MAX_POINTS
    )
    x: list[float] | None = Field(
        default=None, min_length=4, max_length=_MAX_POINTS
    )
    y: list[float] | None = Field(
        default=None, min_length=4, max_length=_MAX_POINTS
    )
    matrix: list[list[float]] | None = Field(
        default=None, min_length=2, max_length=200
    )
    row_labels: list[str] | None = Field(default=None, max_length=200)
    col_labels: list[str] | None = Field(default=None, max_length=200)
    bins: int | str = Field(default="auto")
    whis: float = Field(default=1.5, gt=0.0, le=10.0)
    n_boot: int = Field(default=200, ge=0, le=2000)
    seed: int = Field(default=0, ge=0, le=2**31 - 1)
    color: str | None = Field(default=None, max_length=32)
    with_artifact: bool = True
    # statplots writes through its own save_figure (png/svg only);
    # the four-format export stack serves the Figure-returning routes
    format: Literal["PNG", "SVG"] = "PNG"


class ConcentrationProfileRequest(BaseModel):
    times: list[float] = Field(min_length=2, max_length=_MAX_POINTS)
    conc: list[float] = Field(min_length=2, max_length=_MAX_POINTS)
    auc: float | None = None
    title: str = "Concentration-time profile"
    format: Literal["PNG", "SVG", "TIFF", "JPEG"] = "PNG"
    dpi: int = Field(default=150, ge=72, le=300)

    @staticmethod
    def _equal(values_a: list | None, values_b: list | None) -> None:
        if values_a is None or values_b is None:
            raise ValueError("times and conc are both required")
        if len(values_a) != len(values_b):
            raise ValueError(
                f"times has {len(values_a)} points; conc has {len(values_b)}"
            )


class DoseAccumulationRequest(BaseModel):
    dose: float = Field(gt=0.0, le=1e7)
    tau: float = Field(gt=0.0, le=10000.0)
    t_half: float | None = Field(default=None, gt=0.0, le=10000.0)
    ke: float | None = Field(default=None, gt=0.0, le=100.0)
    vd: float = Field(gt=0.0, le=1e7)
    f: float = Field(default=1.0, gt=0.0, le=1.0)
    n_doses: int = Field(default=6, ge=1, le=24)
    title: str = "Repeated dosing — approach to steady state"
    format: Literal["PNG", "SVG", "TIFF", "JPEG"] = "PNG"
    dpi: int = Field(default=150, ge=72, le=300)


class MdSeriesRequest(BaseModel):
    series: dict[str, str] = Field(min_length=1, max_length=_MAX_SERIES)
    title: str | None = None
    x_label: str | None = None
    y_label: str | None = None
    format: Literal["PNG", "SVG", "TIFF", "JPEG"] = "PNG"


class ImageMatrixRequest(BaseModel):
    """Bounded numeric matrix projection for the migrated Image Lab explorer."""

    dataset_id: str = Field(min_length=1)
    columns: list[str] = Field(min_length=2, max_length=40)
    row_label: str | None = Field(default=None, max_length=256)
    row_limit: int = Field(default=200, ge=2, le=200)
    standardize: bool = False


class VisualizationTableRequest(BaseModel):
    # renamed for a unique OpenAPI component name — see
    # routes/artifacts.py
    rows: list[dict[str, Any]] = Field(min_length=1, max_length=_MAX_ROWS)
    format: Literal["csv", "tsv", "xlsx", "md", "json", "html"] = "csv"
    filename: str = "table"
    provenance: ArtifactProvenance | None = None


class ReportRequest(BaseModel):
    title: str = Field(default="PharmaML results", max_length=200)
    subtitle: str | None = Field(default=None, max_length=200)
    theme: str = "auto"
    metrics: dict[str, float | str] | None = None
    tables: list[dict[str, Any]] | None = Field(
        default=None, min_length=1, max_length=5
    )
    concentration_profile: dict[str, Any] | None = None
    dose_accumulation: dict[str, Any] | None = None
    stat: dict[str, Any] | None = None
    mode: Literal["job", "sync"] = "job"


@router.get("/catalog")
def visualization_catalog(request: Request) -> dict:
    # part33 Phase 3.3 — every catalog row names its source workflow,
    # the prerequisite upstream result, the API/plot function that owns
    # it, the actual per-route compatible formats, the computational
    # cost and the owning UI. Domain-specific families carry their
    # domain owner so the standalone Visualization workspace never
    # copies a domain view or fabricates a plot for a missing source.
    return {
        "families": [
            {
                "family": "stat",
                "kinds": [
                    "box", "histogram", "ecdf", "regression",
                    "clustermap", "pairgrid",
                ],
                "formats": ["PNG", "SVG"],
                "backend": "pharmaml.viz.statplots",
                "endpoint": "POST /api/v1/visualization/stat",
                "owner": "Visualization workspace",
                "prerequisite": (
                    "Registered numeric dataset (batch /columns bridge) "
                    "or pasted values: box/histogram/ecdf need one vector "
                    "of >=4 values; regression needs paired equal-length "
                    "x/y vectors of >=4 points; pairgrid/clustermap need "
                    "a numeric matrix of 2–200 rows x 2–9 columns"
                ),
                "cost": (
                    "Low: <=5000 points; matrix kinds are "
                    "O(columns^2 * rows) for correlation + clustering"
                ),
            },
            {
                "family": "pharma-figures",
                "kinds": ["concentration-profile", "dose-accumulation"],
                "formats": ["PNG", "SVG"],
                "backend": "pharmaml.viz.pharma_plots",
                "endpoint": (
                    "POST /api/v1/visualization/concentration-profile | "
                    "POST /api/v1/visualization/dose-accumulation"
                ),
                "owner": "PK/PD workspace (domain results)",
                "prerequisite": (
                    "PK/PD simulation or fit result with times + "
                    "concentrations (or a dose schedule with t_half/ke)"
                ),
                "cost": "Low: <=5000 points",
            },
            {
                "family": "chem-figures",
                "kinds": [
                    "descriptor-distributions",
                    "similarity-heatmap",
                    "table-comparison",
                    "selfies-robustness",
                ],
                "formats": ["PNG", "SVG"],
                "backend": "pharmaml.viz.chem_plots",
                "endpoint": "POST /api/v1/visualization/chem-figure",
                "owner": "Datasets workspace (chemistry stage)",
                "prerequisite": (
                    "Valid molecular structures for similarity heatmaps; "
                    "a descriptor matrix for descriptor distributions; "
                    "two comparable result tables for table comparison"
                ),
                "cost": (
                    "Medium: similarity heatmaps are O(n^2) over valid "
                    "molecules (fingerprint + Tanimoto)"
                ),
            },
            {
                "family": "md-series",
                "kinds": ["one or more .xvg series"],
                "formats": ["PNG", "SVG"],
                "backend": "pharmaml.viz.md_plots",
                "endpoint": "POST /api/v1/visualization/md-series",
                "owner": "Molecular Dynamics workspace",
                "prerequisite": (
                    "Parsed .xvg time series from an MD trajectory "
                    "analysis result (1..4 series)"
                ),
                "cost": "Low: <=5000 points per series",
            },
            {
                "family": "interactive",
                "kinds": [
                    "traces (scatter|bar|heatmap)",
                    "express (scatter|line|bar|histogram)",
                ],
                "formats": ["HTML"],
                "backend": "pharmaml.viz.interactive",
                "endpoint": "POST /api/v1/visualization/interactive",
                "owner": "Visualization workspace",
                "prerequisite": (
                    "Traces JSON + layout, or a registered dataset with "
                    "numeric x/y columns for the express one-liner"
                ),
                "cost": "Low: bounded trace/point caps, self-contained HTML",
            },
            {
                "family": "table",
                "formats": list(_TABLE_FORMATS),
                "backend": "pharmaml.viz.report.export_table",
                "endpoint": "POST /api/v1/visualization/table",
                "owner": "Visualization workspace (and stage-local exports)",
                "prerequisite": (
                    "Rows from pasted series, registered dataset columns or "
                    "a stage result (full-result export is separate from "
                    "bounded chart previews)"
                ),
                "cost": "Low: <=5000 rows",
            },
            {
                "family": "report",
                "kinds": ["html (metrics + tables + figures)"],
                "formats": ["HTML"],
                "backend": "pharmaml.viz.report.HTMLReport",
                "endpoint": "POST /api/v1/visualization/report",
                "owner": "Visualization workspace",
                "prerequisite": (
                    "Metrics, tables and figure artifacts from the current "
                    "session results (managed job)"
                ),
                "cost": "Medium: assembles the selected tables/figures",
            },
            {
                "family": "model-explainability",
                "kinds": [
                    "shap-summary",
                    "shap-waterfall",
                    "feature-importance",
                    "shap-heatmap",
                    "correlation-heatmap",
                    "similarity-heatmap",
                    "plif-contact-map",
                ],
                "formats": ["PNG"],
                "backend": "pharmaml.viz.ml_shap_plots",
                "endpoint": "POST /api/v1/ml/explain",
                "owner": (
                    "Machine Learning workspace (SHAP/importance); "
                    "Datasets (correlation), Molecular Docking "
                    "(PLIF/contact), Molecular Dynamics (trajectory maps)"
                ),
                "prerequisite": (
                    "A trained compatible model in the session for SHAP "
                    "(incompatible estimators return a typed 422; never "
                    "computed for an untrained imported dataset); "
                    "source-specific heatmaps require their own "
                    "prerequisites: numeric feature data for correlation, "
                    "valid molecular structures for similarity, prepared "
                    "docking structures for PLIF/contact, and model "
                    "results for feature-importance/SHAP"
                ),
                "cost": (
                    "Medium: SHAP over a bounded model-dataset sample; "
                    "heatmaps O(features^2) or O(molecules^2)"
                ),
            },
        ],
        "palette": list(PALETTE),
        "export_formats": list(_FIGURE_EXTENSIONS),
        "report_themes": list(REPORT_THEMES),
    }


@router.post("/stat")
def stat(req: StatRequest, request: Request) -> dict:
    color = req.color or PALETTE[0]
    store = request.app.state.artifact_store
    cache = _stat_cache(request)
    digest = _stat_digest(req)
    stats: dict | None = None
    artifact: dict | None = None
    n_points = 0
    extension = _FIGURE_EXTENSIONS[req.format]
    cached = cache.get(digest) if req.with_artifact else None
    if cached is not None:
        stats, data, n_points, _kind = cached
        record = store.register(
            kind="figure",
            filename=f"stat-{req.kind}{extension}",
            content_type=_CONTENT_TYPES[extension],
            data=data,
            meta={
                "family": "statplots",
                "kind": req.kind,
                "render": "cache-hit",
            },
        )
        artifact = record.view()
        return {
            "kind": req.kind,
            "n_points": int(n_points),
            "stats": json_safe(stats),
            "artifact": artifact,
            "data": (
                {"x": req.x, "y": req.y}
                if req.kind == "regression"
                else {
                    "matrix": req.matrix,
                    "row_labels": req.row_labels,
                    "col_labels": req.col_labels,
                }
                if req.kind in ("clustermap", "pairgrid")
                else {"values": req.values}
            ),
        }
    try:
        with tempfile.TemporaryDirectory(prefix="pharmaml-viz-") as tmp:
            # statplots computes the stats AND (when a path is given)
            # writes the figure through its own save_figure, closing it
            path = (
                Path(tmp) / f"stat{extension}" if req.with_artifact else None
            )
            if req.kind in ("clustermap", "pairgrid"):
                # the VIZ-2 matrix kinds: the DataFrame-wide engines
                # over a pasted column set (the roadmap's own "a column
                # set instead of one column").  The engine's own
                # DataValidationErrors (constant column, label mismatch,
                # sub-2x2 shape) surface verbatim as 422s.
                if req.matrix is None:
                    raise HTTPException(
                        status_code=422,
                        detail=f"{req.kind} needs matrix=[[...]] (at least 2 rows x 2 columns)",
                    )
                width = len(req.matrix[0])
                if any(len(row) != width for row in req.matrix):
                    raise HTTPException(
                        status_code=422,
                        detail="matrix rows must all have the same width",
                    )
                if width < 2:
                    raise HTTPException(
                        status_code=422,
                        detail=(
                            f"{req.kind} needs at least 2 columns, got {width}"
                        ),
                    )
                if width > _MAX_STAT_MATRIX_COLUMNS:
                    raise HTTPException(
                        status_code=422,
                        detail=(
                            f"{req.kind} needs at most "
                            f"{_MAX_STAT_MATRIX_COLUMNS} columns, got {width}"
                            " — bounded pairwise work; select fewer columns"
                        ),
                    )
                if req.col_labels is not None and len(req.col_labels) != width:
                    raise HTTPException(
                        status_code=422,
                        detail=(
                            f"col_labels has {len(req.col_labels)} name(s); "
                            f"the matrix has {width} column(s)"
                        ),
                    )
                frame = (
                    pd.DataFrame(req.matrix, columns=[str(c) for c in req.col_labels])
                    if req.col_labels is not None
                    else req.matrix
                )
                if req.kind == "clustermap":
                    stats = plot_clustermap(
                        frame,
                        row_labels=req.row_labels,
                        col_labels=req.col_labels,
                        path=path,
                    )
                    n_points = len(req.matrix) * width
                else:
                    stats = plot_pairgrid(frame, path)
                    n_points = len(req.matrix)
            elif req.kind == "regression":
                if req.x is None or req.y is None:
                    raise HTTPException(
                        status_code=422,
                        detail="regression needs both x=[...] and y=[...]",
                    )
                if len(req.x) != len(req.y):
                    raise HTTPException(
                        status_code=422,
                        detail=f"x has {len(req.x)} points; y has {len(req.y)}",
                    )
                stats = plot_regression(
                    req.x, req.y, path, n_boot=req.n_boot, seed=req.seed,
                    color=color,
                )
                n_points = len(req.x)
            else:
                if req.values is None:
                    raise HTTPException(
                        status_code=422,
                        detail=f"{req.kind} needs values=[...]",
                    )
                if req.kind == "box":
                    stats = plot_box(req.values, path, whis=req.whis, color=color)
                elif req.kind == "histogram":
                    stats = plot_histogram(
                        req.values, path, bins=req.bins, color=color
                    )
                else:
                    stats = plot_ecdf(req.values, path, color=color)
                n_points = len(req.values)
            if path is not None and path.exists():
                data = path.read_bytes()
                record = store.register(
                    kind="figure",
                    filename=f"stat-{req.kind}{extension}",
                    content_type=_CONTENT_TYPES[extension],
                    data=data,
                    meta={"family": "statplots", "kind": req.kind},
                )
                artifact = record.view()
                if stats is not None and data:
                    cache.put(
                        digest,
                        json_safe(stats),
                        data,
                        int(n_points),
                        req.kind,
                    )
    except (DataValidationError, DependencyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "kind": req.kind,
        "n_points": int(n_points),
        "stats": json_safe(stats),
        "artifact": artifact,
        # the VIZ-4 echo: the arrays the figure was built from —
        # the same lists the request carried, verbatim.
        "data": (
            {"x": req.x, "y": req.y}
            if req.kind == "regression"
            else {
                "matrix": req.matrix,
                "row_labels": req.row_labels,
                "col_labels": req.col_labels,
            }
            if req.kind in ("clustermap", "pairgrid")
            else {"values": req.values}
        ),
    }


class ChemFigureRequest(BaseModel):
    """The VIZ-3 chem figure request (the roadmap's row 36).

    One registered dataset + the kind's own inputs: a ``columns``
    subset for the descriptor distributions, a ``smiles_column`` for
    the similarity heatmap and the SELFIES robustness experiment, and
    a second dataset + ``id_column`` for the ligand-set comparison.
    """

    kind: Literal[
        "descriptor-distributions",
        "similarity-heatmap",
        "table-comparison",
        "selfies-robustness",
    ]
    dataset_id: str = Field(min_length=1, max_length=128)
    columns: list[str] | None = Field(default=None, min_length=1, max_length=40)
    smiles_column: str | None = Field(
        default=None, min_length=1, max_length=128
    )
    bins: int = Field(default=25, ge=2, le=200)
    max_columns: int = Field(default=9, ge=2, le=20)
    annotate: bool | None = None
    dataset_b_id: str | None = Field(default=None, min_length=1, max_length=128)
    id_column: str | None = Field(default=None, min_length=1, max_length=128)
    format: Literal["PNG", "SVG", "TIFF", "JPEG"] = "PNG"
    dpi: int = Field(default=150, ge=72, le=300)


#: The similarity/robustness lanes' molecule cap — the engines' own
#: O(n²) heatmap and the experiment's own 64-sample pool make more
#: molecules dishonest work for one figure.
_CHEM_MOLECULE_CAP = 64


@router.post("/chem")
def chem(req: ChemFigureRequest, request: Request) -> dict:
    store = request.app.state.artifact_store
    dataset_store = request.app.state.dataset_store
    record = dataset_store.get(req.dataset_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    frame = record.frame
    try:
        if req.kind == "descriptor-distributions":
            if req.columns is not None:
                unknown = [c for c in req.columns if c not in frame.columns]
                if unknown:
                    raise HTTPException(
                        status_code=422,
                        detail=(
                            "unknown column(s): "
                            + ", ".join(sorted(unknown))
                        ),
                    )
                if len(set(req.columns)) != len(req.columns):
                    raise HTTPException(
                        status_code=422,
                        detail="columns must be unique (the engine's own rule)",
                    )
            figure = plot_descriptor_distributions(
                frame,
                columns=req.columns,
                max_columns=req.max_columns,
                bins=req.bins,
            )
            meta: dict[str, Any] = {"kind": req.kind, "dataset_id": req.dataset_id}
        elif req.kind == "similarity-heatmap":
            if req.smiles_column is None:
                raise HTTPException(
                    status_code=422,
                    detail="similarity-heatmap needs smiles_column",
                )
            if req.smiles_column not in frame.columns:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"unknown smiles_column {req.smiles_column!r}; the "
                        "dataset carries: "
                        + ", ".join(map(str, frame.columns[:20]))
                    ),
                )
            smiles = [
                str(s) for s in frame[req.smiles_column].tolist() if str(s).strip()
            ]
            bits, valid_idx = compute_fingerprints(
                smiles, kind="morgan", n_bits=2048, radius=2
            )
            if len(valid_idx) == 0:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"column {req.smiles_column!r} carries no valid "
                        "SMILES — the similarity kind needs molecules"
                    ),
                )
            if len(valid_idx) > _CHEM_MOLECULE_CAP:
                valid_idx = valid_idx[:_CHEM_MOLECULE_CAP]
                bits = bits[:_CHEM_MOLECULE_CAP]
            similarity = tanimoto_matrix(bits, bits)
            labels = [str(frame.index[pos]) for pos in valid_idx]
            sim_frame = pd.DataFrame(similarity, index=labels, columns=labels)
            figure = plot_similarity_heatmap(
                sim_frame,
                annotate=req.annotate,
            )
            meta = {
                "kind": req.kind,
                "dataset_id": req.dataset_id,
                "n_valid_molecules": len(valid_idx),
                "molecule_cap": _CHEM_MOLECULE_CAP,
            }
        elif req.kind == "table-comparison":
            if req.dataset_b_id is None:
                raise HTTPException(
                    status_code=422,
                    detail="table-comparison needs dataset_b_id",
                )
            if req.id_column is None:
                raise HTTPException(
                    status_code=422,
                    detail="table-comparison needs id_column",
                )
            record_b = dataset_store.get(req.dataset_b_id)
            if record_b is None:
                raise HTTPException(status_code=404, detail="Unknown dataset_id.")
            for name, rc in (("dataset_a", record), ("dataset_b", record_b)):
                if req.id_column not in rc.frame.columns:
                    raise HTTPException(
                        status_code=422,
                        detail=(
                            f"{name}: unknown id_column {req.id_column!r}"
                        ),
                    )
            comparison = compare_tables(
                record.frame, record_b.frame, req.id_column
            )
            figure = plot_table_comparison(
                comparison,
                labels=(str(req.dataset_id), str(req.dataset_b_id)),
            )
            meta = {
                "kind": req.kind,
                "dataset_a": req.dataset_id,
                "dataset_b": req.dataset_b_id,
                "id_column": req.id_column,
            }
        else:  # selfies-robustness
            if req.smiles_column is None:
                raise HTTPException(
                    status_code=422,
                    detail="selfies-robustness needs smiles_column",
                )
            if req.smiles_column not in frame.columns:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"unknown smiles_column {req.smiles_column!r}; the "
                        "dataset carries: "
                        + ", ".join(map(str, frame.columns[:20]))
                    ),
                )
            smiles = [
                str(s) for s in frame[req.smiles_column].tolist() if str(s).strip()
            ][:256]
            report = selfies_robustness_experiment(smiles)
            figure = plot_selfies_robustness(report)
            meta = {
                "kind": req.kind,
                "dataset_id": req.dataset_id,
                "pool_size": len(smiles),
            }
    except (DataValidationError, DependencyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    view = _export_and_register(
        store, figure, f"chem-{req.kind}",
        format=req.format, dpi=req.dpi, meta=meta,
    )
    close_figure(figure)
    return {"artifact": view, **meta}


@router.post("/concentration-profile")
def concentration_profile(req: ConcentrationProfileRequest, request: Request) -> dict:
    try:
        req._equal(req.times, req.conc)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    store = request.app.state.artifact_store
    try:
        figure = plot_concentration_profile(
            req.times, req.conc, auc=req.auc, title=req.title
        )
    except (DataValidationError, DependencyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    view = _export_and_register(
        store, figure, "concentration-profile",
        format=req.format, dpi=req.dpi, meta={"n_points": len(req.times)},
    )
    close_figure(figure)
    return {
        "artifact": view,
        "n_points": len(req.times),
        # the VIZ-4 echo: the plot inputs, verbatim
        "data": {"times": req.times, "conc": req.conc},
    }


@router.post("/dose-accumulation")
def dose_accumulation(req: DoseAccumulationRequest, request: Request) -> dict:
    if (req.t_half is None) == (req.ke is None):
        raise HTTPException(
            status_code=422,
            detail="give exactly one of t_half / ke",
        )
    store = request.app.state.artifact_store
    try:
        figure = plot_dose_accumulation(
            req.dose, req.tau, t_half=req.t_half, ke=req.ke, vd=req.vd,
            f=req.f, n_doses=req.n_doses, title=req.title,
        )
    except (DataValidationError, DependencyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    # the VIZ-4 echo: the curve the figure drew — the same pure
    # function consumed the same arguments, so these arrays ARE the
    # figure's plot inputs.
    curve = dose_accumulation_points(
        req.dose, req.tau, t_half=req.t_half, ke=req.ke, vd=req.vd,
        f=req.f, n_doses=req.n_doses,
    )
    view = _export_and_register(
        store, figure, "dose-accumulation",
        format=req.format, dpi=req.dpi,
        meta={"tau": req.tau, "n_doses": req.n_doses},
    )
    close_figure(figure)
    return {
        "artifact": view,
        "tau": req.tau,
        "n_doses": req.n_doses,
        "data": {
            "times": json_safe(curve["times"]),
            "conc": json_safe(curve["conc"]),
        },
    }


@router.post("/md-series")
def md_series(req: MdSeriesRequest, request: Request) -> dict:
    from pharmaml.md.xvg import metric_stats, parse_xvg

    store = request.app.state.artifact_store
    series_map = {}
    for name, text in req.series.items():
        try:
            series_map[name] = parse_xvg(text)
        except Exception as exc:  # MDAnalysisError -> honest 422
            raise HTTPException(
                status_code=422,
                detail=f"series {name!r}: {exc}",
            ) from exc
    extension = _FIGURE_EXTENSIONS[req.format]
    try:
        with tempfile.TemporaryDirectory(prefix="pharmaml-viz-") as tmp:
            target = Path(tmp) / f"md-series{extension}"
            stats = plot_md_series(
                series_map, target, title=req.title,
                x_label=req.x_label, y_label=req.y_label,
            )
            data = target.read_bytes()
    except DependencyError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    record = store.register(
        kind="figure",
        filename=f"md-series{extension}",
        content_type=_CONTENT_TYPES[extension],
        data=data,
        meta={
            "series": list(req.series.keys()),
            "n_series": len(series_map),
        },
        provenance={"workflow": "md"},
    )
    return {
        "n_series": len(series_map),
        "series": {
            name: {
                "n_points": len(series),
                "label": series.label,
                "stats": json_safe(metric_stats(series.values)),
            }
            for name, series in series_map.items()
        },
        "plot": json_safe(stats) if isinstance(stats, dict) else None,
        "artifact": record.view(),
        # the VIZ-4 echo: the parsed .xvg series, verbatim
        "data": {
            name: {
                "x": json_safe(series.time),
                "y": json_safe(series.values),
            }
            for name, series in series_map.items()
        },
    }


class InteractiveFigureRequest(BaseModel):
    """The VIZ-5 figure-as-data request (the roadmap's row 42).

    Exactly one source lane: raw ``traces`` + ``layout`` (the plotly
    figure-as-data model — scatter/bar/heatmap traces validated through
    the engine's own constructors) OR the express spec over a
    registered dataset (``dataset_id`` + ``express_kind`` + the
    ``x``/``y``/``color`` columns — ``express_figure``, the
    plotly.express one-liner, server-side).
    """

    traces: list[dict[str, Any]] | None = Field(
        default=None, min_length=1, max_length=_INTERACTIVE_MAX_TRACES
    )
    layout: dict[str, Any] | None = None
    title: str = Field(
        default="PharmaML interactive figure", max_length=200
    )
    dataset_id: str | None = Field(
        default=None, min_length=1, max_length=128
    )
    express_kind: Literal["scatter", "line", "bar", "histogram"] | None = (
        None
    )
    x: str | None = Field(default=None, min_length=1, max_length=128)
    y: str | None = Field(default=None, min_length=1, max_length=128)
    color: str | None = Field(default=None, min_length=1, max_length=128)
    template: Literal["plotly", "plotly_white", "ggplot2", "seaborn"] = (
        "plotly"
    )


def _assert_interactive_trace_bounds(
    traces: list[dict[str, Any]],
) -> None:
    """The route's own caps, checked before the engine builds anything."""
    for index, trace in enumerate(traces):
        for axis in ("x", "y"):
            values = trace.get(axis)
            if isinstance(values, list) and len(values) > _MAX_POINTS:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"trace {index}: {axis} carries {len(values)} "
                        f"points; the interactive lane caps at "
                        f"{_MAX_POINTS}"
                    ),
                )
        grid = trace.get("z")
        if isinstance(grid, list):
            if len(grid) > _INTERACTIVE_MAX_HEATMAP_ROWS:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"trace {index}: z carries {len(grid)} rows; the "
                        "interactive lane caps at "
                        f"{_INTERACTIVE_MAX_HEATMAP_ROWS}"
                    ),
                )
            cells = sum(
                len(row) if isinstance(row, list) else 0 for row in grid
            )
            if cells > _MAX_POINTS:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"trace {index}: z carries {cells} cells; the "
                        f"interactive lane caps at {_MAX_POINTS}"
                    ),
                )


@router.post("/interactive")
def interactive(req: InteractiveFigureRequest, request: Request) -> dict:
    """The VIZ-5 lane: the figure as data + the offline HTML export.

    The engine's own determinism is the acceptance pin — the same
    figure always exports the same bytes, so the ``html_sha256`` the
    response carries is a stable fingerprint of the figure itself,
    identical across two identical requests.
    """
    if (req.traces is None) == (req.dataset_id is None):
        raise HTTPException(
            status_code=422,
            detail=(
                "give exactly one source: traces=[...] or dataset_id "
                "(the express lane)"
            ),
        )
    # the layout vocabulary is the engine's own record — unknown keys
    # are refused, never silently dropped
    layout_in = dict(req.layout or {})
    unknown = sorted(set(layout_in) - set(_INTERACTIVE_LAYOUT_KEYS))
    if unknown:
        raise HTTPException(
            status_code=422,
            detail=(
                "layout carries unknown key(s) "
                + ", ".join(unknown)
                + " — the engine's layout record is "
                + ", ".join(_INTERACTIVE_LAYOUT_KEYS)
            ),
        )
    for key in ("title", "x_title", "y_title"):
        if key in layout_in and not isinstance(layout_in[key], str):
            raise HTTPException(
                status_code=422, detail=f"layout.{key} must be a string"
            )
    for key in ("x_log", "y_log"):
        if key in layout_in and not isinstance(layout_in[key], bool):
            raise HTTPException(
                status_code=422, detail=f"layout.{key} must be a boolean"
            )
    if "template" in layout_in and layout_in["template"] not in TEMPLATES:
        raise HTTPException(
            status_code=422,
            detail=(
                "layout.template must be one of "
                + ", ".join(TEMPLATES)
                + f" — got {layout_in['template']!r}"
            ),
        )
    store = request.app.state.artifact_store
    source: str
    figure: Figure
    row_cap_applied = False
    try:
        if req.traces is not None:
            source = "traces"
            _assert_interactive_trace_bounds(req.traces)
            # the engine's own structural validation first (unknown
            # trace types, missing keys), then the constructors' own
            # numeric validation (finite lists, equal lengths,
            # rectangular z) — both surface verbatim as 422s
            checked = Figure.from_json(
                json.dumps({"data": req.traces, "layout": {}})
            )
            figure = Figure()
            for trace in checked.traces:
                if trace["type"] == "scatter":
                    figure.add_scatter(
                        trace["x"],
                        trace["y"],
                        str(trace["name"]),
                        mode=str(trace.get("mode", "lines")),
                        hovertext=trace.get("hovertext"),
                    )
                elif trace["type"] == "bar":
                    figure.add_bar(
                        trace["x"],
                        trace["y"],
                        str(trace["name"]),
                        hovertext=trace.get("hovertext"),
                    )
                else:  # heatmap — from_json admitted only the three kinds
                    figure.add_heatmap(trace["z"], trace["x"], trace["y"])
            layout_args = {
                key: layout_in[key]
                for key in _INTERACTIVE_LAYOUT_KEYS
                if key in layout_in
            }
            if layout_args:
                figure.set_layout(**layout_args)
        else:
            source = "express"
            assert (
                req.dataset_id is not None
                and req.express_kind is not None
                and req.x is not None
            )
            dataset_store = request.app.state.dataset_store
            dataset = dataset_store.get(req.dataset_id)
            if dataset is None:
                raise HTTPException(
                    status_code=404, detail="Unknown dataset_id."
                )
            frame = dataset.frame
            if len(frame) > _MAX_POINTS:
                frame = frame.head(_MAX_POINTS)
                row_cap_applied = True
            figure = express_figure(
                frame,
                req.express_kind,
                req.x,
                y=req.y,
                color=req.color,
                template=req.template,
                title=layout_in.get("title"),
            )
    except (DataValidationError, DependencyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    try:
        with tempfile.TemporaryDirectory(prefix="pharmaml-viz-") as tmp:
            target = Path(tmp) / "interactive-figure.html"
            # the engine's own log-axis honesty rides here: a log
            # layout over non-positive data refuses (422), never clips
            save_interactive_html(figure, target, title=req.title)
            data = target.read_bytes()
    except (DataValidationError, DependencyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    digest = hashlib.sha256(data).hexdigest()
    trace_types = sorted({str(trace["type"]) for trace in figure.traces})
    record = store.register(
        kind="figure",
        filename="interactive-figure.html",
        content_type=_CONTENT_TYPES[".html"],
        data=data,
        meta={
            "family": "interactive",
            "source": source,
            "n_traces": len(figure.traces),
            "trace_types": trace_types,
            "html_sha256": digest,
            **({"row_cap_applied": True} if row_cap_applied else {}),
        },
    )
    return {
        "source": source,
        "figure": {
            "data": json_safe(figure.traces),
            "layout": json_safe(figure.layout),
            # the round-trip pin: Figure.from_json(json).to_json() == json
            "json": figure.to_json(),
        },
        "n_traces": len(figure.traces),
        "trace_types": trace_types,
        "html_sha256": digest,
        "html_bytes": len(data),
        **({"row_cap_applied": True} if row_cap_applied else {}),
        "artifact": record.view(),
    }


@router.post("/matrix")
def image_lab_matrix(req: ImageMatrixRequest, request: Request) -> dict:
    """Return a bounded numeric dataset matrix and its stable row/column labels."""
    store = request.app.state.dataset_store
    record = store.get(req.dataset_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    frame = record.frame
    if not frame.columns.is_unique:
        raise HTTPException(status_code=422, detail="The selected dataset has duplicate column names.")
    if len(set(req.columns)) != len(req.columns):
        raise HTTPException(status_code=422, detail="Matrix columns must be unique.")
    missing = [column for column in req.columns if column not in frame.columns]
    if missing:
        raise HTTPException(status_code=422, detail=f"Unknown matrix columns: {missing}")
    non_numeric = [
        column for column in req.columns
        if not pd.api.types.is_numeric_dtype(frame[column])
    ]
    if non_numeric:
        raise HTTPException(
            status_code=422,
            detail=f"Matrix columns must be numeric: {non_numeric}",
        )
    if req.row_label is not None and req.row_label not in frame.columns:
        raise HTTPException(
            status_code=422,
            detail=f"Unknown row label column {req.row_label!r}.",
        )
    selected = frame.iloc[: req.row_limit]
    if selected.empty:
        raise HTTPException(status_code=422, detail="The selected dataset has no rows.")
    matrix = selected[req.columns].to_numpy(dtype=float, na_value=float("nan"))
    matrix[~np.isfinite(matrix)] = np.nan
    missing_cells = int(np.isnan(matrix).sum())
    notes: list[str] = []
    if req.standardize:
        for index in range(matrix.shape[1]):
            column = matrix[:, index]
            valid = np.isfinite(column)
            if not valid.any():
                notes.append(
                    f"{req.columns[index]}: no finite values; column remains missing"
                )
                continue
            mean = float(column[valid].mean())
            std = float(column[valid].std())
            if std <= 1e-12:
                column[valid] = 0.0
                notes.append(
                    f"{req.columns[index]}: constant column; finite entries set to zero"
                )
            else:
                column[valid] = (column[valid] - mean) / std

    if req.row_label is not None:
        labels = [
            str(value) if not pd.isna(value) else f"missing-{index + 1}"
            for index, value in enumerate(selected[req.row_label].tolist())
        ]
    else:
        labels = [str(value) for value in selected.index.tolist()]

    return json_safe({
        "dataset_id": req.dataset_id,
        "dataset_name": record.name,
        "columns": list(req.columns),
        "row_labels": labels,
        "matrix": matrix,
        "source_rows": int(len(frame)),
        "n_rows": int(matrix.shape[0]),
        "n_columns": int(matrix.shape[1]),
        "missing_cells": missing_cells,
        "truncated": len(frame) > len(selected),
        "standardization": "z-score per selected column" if req.standardize else "none",
        "notes": notes,
        "source_immutable": True,
    })


@router.post("/table")
def table(req: VisualizationTableRequest, request: Request) -> dict:
    store = request.app.state.artifact_store
    frame = pd.DataFrame(req.rows)
    extension = f".{req.format}"
    try:
        with tempfile.TemporaryDirectory(prefix="pharmaml-viz-") as tmp:
            target = Path(tmp) / f"table{extension}"
            export_table(frame, target)
            data = target.read_bytes()
    except (DataValidationError, DependencyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    base = Path(req.filename).stem or "table"
    record = store.register(
        kind="table",
        filename=f"{base}{extension}",
        content_type=_CONTENT_TYPES[extension],
        data=data,
        meta={
            "rows": len(frame),
            "columns": int(frame.shape[1]),
            "column_names": [str(c) for c in frame.columns],
        },
        provenance=req.provenance.block() if req.provenance is not None else None,
    )
    return {"artifact": record.view(), "rows": len(frame)}


def _visualization_report_body(
    title: str,
    subtitle: str | None,
    theme: str,
    metrics: dict | None,
    tables: list[dict[str, Any]] | None,
    concentration_profile: dict[str, Any] | None,
    dose_accumulation: dict[str, Any] | None,
    stat: dict[str, Any] | None,
    artifact_store=None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Job/sync body: one REAL self-contained HTML report artifact."""
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the report stage.")

    def _report(pct: int, stage: str) -> None:
        if manager is not None and job_id is not None:
            manager.report_progress(
                job_id, pct, stage, event=EventType.FILE_PROGRESS
            )

    stages: list[str] = []
    report = HTMLReport(title, subtitle=subtitle, theme=theme)
    if metrics:
        report.add_metrics(metrics)
        stages.append(f"metrics ({len(metrics)} entries)")
    _report(20, "metrics section done")
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled after the metrics section.")
    if tables:
        for spec in tables:
            frame = pd.DataFrame(spec.get("rows", []))
            if frame.empty:
                continue
            report.add_table(frame, heading=str(spec.get("heading", "table")))
        stages.append(f"tables ({len(tables)})")
    _report(40, "table sections done")
    figures = 0
    if concentration_profile:
        figure = plot_concentration_profile(
            concentration_profile.get("times", []),
            concentration_profile.get("conc", []),
            title=str(concentration_profile.get("title", "Concentration profile")),
        )
        report.add_figure(
            figure, caption=str(concentration_profile.get("caption", "profile"))
        )
        close_figure(figure)
        figures += 1
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled after the table sections.")
    if dose_accumulation:
        figure = plot_dose_accumulation(
            float(dose_accumulation.get("dose", 1.0)),
            float(dose_accumulation.get("tau", 12.0)),
            t_half=dose_accumulation.get("t_half"),
            ke=dose_accumulation.get("ke"),
            vd=float(dose_accumulation.get("vd", 50.0)),
            f=float(dose_accumulation.get("f", 1.0)),
            n_doses=int(dose_accumulation.get("n_doses", 6)),
            title=str(dose_accumulation.get("title", "Dose accumulation")),
        )
        report.add_figure(
            figure, caption=str(dose_accumulation.get("caption", "accumulation"))
        )
        close_figure(figure)
        figures += 1
    if stat:
        values = stat.get("values", [])
        with tempfile.TemporaryDirectory(prefix="pharmaml-viz-") as tmp:
            path = Path(tmp) / "stat.png"
            if stat.get("kind") == "box":
                plot_box(values, path)
            elif stat.get("kind") == "histogram":
                plot_histogram(values, path)
            elif stat.get("kind") == "ecdf":
                plot_ecdf(values, path)
            elif stat.get("kind") == "regression":
                plot_regression(stat.get("x", []), stat.get("y", []), path)
            if path.exists():
                report.add_image(
                    path, caption=str(stat.get("caption", "stat panel"))
                )
                figures += 1
    stages.append(f"figures ({figures})")
    _report(80, "figure sections done")
    if artifact_store is None:
        return {"title": title, "stages": stages, "figures": figures}
    with tempfile.TemporaryDirectory(prefix="pharmaml-viz-") as tmp:
        target = Path(tmp) / "report.html"
        report.save(target)
        data = target.read_bytes()
    record = artifact_store.register(
        kind="report",
        filename=f"{Path(title).stem or 'report'}.html",
        content_type="text/html; charset=utf-8",
        data=data,
        meta={"title": title, "figures": figures, "stages": stages},
    )
    _report(95, "report artifact registered")
    return {
        "title": title,
        "stages": stages,
        "figures": figures,
        "artifact": record.view(),
    }


@router.post("/report")
def visualization_report(req: ReportRequest, request: Request) -> dict:
    if req.theme not in REPORT_THEMES:
        raise HTTPException(
            status_code=422,
            detail=f"unknown theme {req.theme!r}; see GET /api/v1/visualization/catalog",
        )
    if req.mode == "sync":
        return {
            "mode": "sync",
            **_visualization_report_body(
                req.title, req.subtitle, req.theme, req.metrics, req.tables,
                req.concentration_profile, req.dose_accumulation, req.stat,
                artifact_store=request.app.state.artifact_store,
            ),
        }
    manager = request.app.state.job_manager
    record = manager.submit(
        "visualization.report",
        "imagelab",
        _visualization_report_body,
        configuration={
            "title": req.title,
            "theme": req.theme,
            "metrics": bool(req.metrics),
            "tables": len(req.tables or []),
            "concentration_profile": bool(req.concentration_profile),
            "dose_accumulation": bool(req.dose_accumulation),
            "stat": bool(req.stat),
        },
        title=req.title,
        subtitle=req.subtitle,
        theme=req.theme,
        metrics=req.metrics,
        tables=req.tables,
        concentration_profile=req.concentration_profile,
        dose_accumulation=req.dose_accumulation,
        stat=req.stat,
        artifact_store=request.app.state.artifact_store,
        manager=manager,
    )
    return {"mode": "job", "job": record.public()}
