# Windows GUI parity close-out — Mordred 3D Feature Factory

**Date:** 2027-01-01  
**Scope:** The legacy `playground.py` Feature Factory, current React/Tauri Windows Datasets workflow, the web-console playground card and the uploaded `xxx.ipynb` reference.

## Finding

The uploaded notebook exposes a separate Mordred 3D block (WHIM/RDF and related descriptors) alongside the nine RDKit shape descriptors. The existing Windows Feature Factory had RDKit `shape_3d` and 3D-RISM-KH, but its Mordred descriptor lane intentionally used `ignore_3D=True`. These are different descriptor families; mapping one to the other would have been scientifically incorrect.

Mordred 1.2.0 declares 1,826 descriptors in total: 1,613 2D and 213 3D. The Windows installer already pins Mordred 1.2.0 and its PyInstaller spec collects Mordred submodules, so this is a feature-completeness gap rather than a new installer dependency. The runtime still discovers descriptor names dynamically and uses that exact inventory for estimates and provenance.

## Implemented

- Added `mordred_3d` as a distinct 21st Feature Factory family and `d3.mordred_3d` catalog entry. The twenty historical playground families remain the default; Mordred 3D is opt-in.
- Reused the RDKit ETKDGv3 seed-42 / MMFF94s → UFF geometry pipeline. The lowest-energy conformer is selected by finite energy and Mordred receives the actual RDKit `confId`, not a post-filter list position.
- Added the shared 1–10 conformer control, dynamic width/memory estimate and managed derived-dataset registration. Per-molecule 3D failures preserve rows as all-NaN feature blocks with per-family failure accounting.
- Added thread-local Mordred calculators with worker-local Descriptor instances because calculator and descriptor caches are mutable; no calculator or descriptor instance is shared across parallel workers.
- Added reproducibility provenance: Mordred package version, descriptor count and SHA-256 of the exact ordered `mordred3d_*` column list. Checkpoint identity now includes ordered column names as well as width.
- Added source-level, API registration/estimate and frozen-sidecar inventory tests. The Windows frozen feature matrix has a required probe for the 213-name Mordred 1.2.0 inventory.

## Legacy-source disposition

- `playground.py`: historical evidence only; the maintained Feature Factory workflow is the React/Tauri implementation.
- `legacy/studio.py`: retired launcher; not restored to the Windows installer.
- Web-console playground: the relevant chemistry descriptor surface is implemented in the installable Datasets workflow; connector-/session-specific web-only cards are not copied into the offline desktop.
- `upload/xxx.ipynb`: Mordred 3D descriptor definitions informed this addition. The notebook's pre-split feature filtering/scaling flow remains rejected because it leaks information across validation/test boundaries.
- Uploaded Vina/AutoDock and Python-2-era preparation scripts remain excluded pending provenance, licensing, checksum, architecture and release-lifecycle verification; the maintained Meeko + managed engine lane remains authoritative.

## Validation state

The code and tests are committed on the feature branch. CI and the Windows Release workflow must still execute against the branch. The frozen inventory probe is not equivalent to an installed MSI GUI run: actual MSI creation/installation, a real dataset Mordred 3D estimate/register smoke, output CSV/XLSX checks and an installed-sidecar audit remain required before this parity item is considered release-accepted.
