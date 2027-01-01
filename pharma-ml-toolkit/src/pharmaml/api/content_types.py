"""The shared artifact/visualization MIME registry.

One canonical extension -> Content-Type map used by the artifact download
route, the visualization export routes, and the export contract audit.
Keeping one source prevents MIME drift between producers and their
downloads (part33 §3.4/§3.5).
"""

from __future__ import annotations

CONTENT_TYPES: dict[str, str] = {
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".tiff": "image/tiff",
    ".tif": "image/tiff",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".csv": "text/csv; charset=utf-8",
    ".tsv": "text/tab-separated-values; charset=utf-8",
    ".xlsx": (
        "application/vnd.openxmlformats-officedocument"
        ".spreadsheetml.sheet"
    ),
    ".md": "text/markdown; charset=utf-8",
    ".json": "application/json",
    ".html": "text/html; charset=utf-8",
    ".pdf": "application/pdf",
    ".joblib": "application/octet-stream",
    ".zip": "application/zip",
    # structure / trajectory originals (docking + MD routes)
    ".pdb": "chemical/x-pdb",
    ".pdbqt": "chemical/x-pdb",
    ".cif": "chemical/x-mmcif",
    ".mmcif": "chemical/x-mmcif",
    ".sdf": "chemical/x-mdl-sdfile",
    ".mol": "chemical/x-mdl-sdfile",
    ".mol2": "chemical/x-mol2",
    ".smi": "chemical/x-daylight-smiles",
    ".smiles": "chemical/x-daylight-smiles",
    ".gro": "text/plain; charset=utf-8",
    ".psf": "text/plain; charset=utf-8",
    ".xtc": "application/octet-stream",
    ".dcd": "application/octet-stream",
    ".trr": "application/octet-stream",
    ".tpr": "application/octet-stream",
}

__all__ = ["CONTENT_TYPES"]
