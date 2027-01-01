"""Shared figure export + artifact registration for route-level charts.

Every new figure family route exports through the toolkit's own
four-format stack (:func:`pharmaml.viz.export.export_figure`), registers
exactly the exported bytes in the session artifact store, and closes the
matplotlib figure afterwards (the docking/visualization routes' own byte
contract, factored into one helper for the extended chart routes).
"""

from __future__ import annotations

import tempfile
from pathlib import Path
from typing import Any

from pharmaml.viz._compat import close_figure
from pharmaml.viz.export import export_figure

from ..content_types import CONTENT_TYPES

FIGURE_EXTENSIONS = {
    "PNG": ".png",
    "SVG": ".svg",
    "TIFF": ".tiff",
    "JPEG": ".jpg",
}


def register_figure(
    store: Any,
    figure: Any,
    filename: str,
    *,
    format: str = "PNG",
    dpi: int = 150,
    meta: dict[str, Any] | None = None,
    provenance: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Export ``figure`` to bytes, register the artifact, and close it."""
    extension = FIGURE_EXTENSIONS[format]
    try:
        with tempfile.TemporaryDirectory(prefix="pharmaml-figure-") as tmp:
            target = Path(tmp) / f"figure{extension}"
            rendered = export_figure(figure, target, dpi=float(dpi))
            data = target.read_bytes()
    finally:
        close_figure(figure)
    record = store.register(
        kind="figure",
        filename=f"{Path(filename).stem or 'figure'}{extension}",
        content_type=CONTENT_TYPES.get(extension, "application/octet-stream"),
        data=data,
        meta={
            "format": getattr(rendered, "format", format),
            "width": getattr(rendered, "width", None),
            "height": getattr(rendered, "height", None),
            "dpi": dpi,
            "export_warnings": list(getattr(rendered, "warnings", []) or []),
            **(meta or {}),
        },
        provenance=provenance,
    )
    return record.view()
