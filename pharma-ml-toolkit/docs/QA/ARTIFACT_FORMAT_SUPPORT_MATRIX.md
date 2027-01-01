# Artifact Format Support Matrix

_Every exportable format literal declared in the backend route contracts (extracted from the `Literal[...]` annotations — the same source the OpenAPI contract exports)._

| Route module | Formats | Default |
|---|---|---|
| src/pharmaml/api/routes/amr.py | PNG, SVG, TIFF, JPEG | PNG |
| src/pharmaml/api/routes/artifacts.py | PNG, SVG, TIFF, JPEG | PNG |
| src/pharmaml/api/routes/artifacts.py | csv, tsv, xlsx | csv |
| src/pharmaml/api/routes/docking.py | pdbqt, pdb | pdbqt |
| src/pharmaml/api/routes/docking.py | PNG, SVG, TIFF, JPEG | PNG |
| src/pharmaml/api/routes/visualization.py | PNG, SVG | PNG |
| src/pharmaml/api/routes/visualization.py | PNG, SVG, TIFF, JPEG | PNG |
| src/pharmaml/api/routes/visualization.py | PNG, SVG, TIFF, JPEG | PNG |
| src/pharmaml/api/routes/visualization.py | PNG, SVG, TIFF, JPEG | PNG |
| src/pharmaml/api/routes/visualization.py | csv, tsv, xlsx, md, json, html | csv |
| src/pharmaml/api/routes/visualization.py | PNG, SVG, TIFF, JPEG | PNG |

The stage-level `Download` section (frontend `StageVisualizationDownload`)
rides the table export lane `csv / tsv / xlsx / md / json / html`
plus the HTML report and the digest-verified artifact save lane.

