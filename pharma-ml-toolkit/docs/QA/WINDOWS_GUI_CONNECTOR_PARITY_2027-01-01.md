# Windows Studio offline connector parity — 2027-01-01

## Scope and decision

This follow-up closes the outstanding connection between the existing offline compound-dump mapper and the installable Windows Studio. The implementation target is the maintained React + TypeScript frontend hosted by Tauri 2 and the local FastAPI/Python sidecar. The retired Tkinter Playground and PySide6 Studio remain historical evidence only; neither is restored as an entry point.

The review cross-checked:

- The current Windows Datasets Import stage and typed dataset/artifact services.
- The existing `pharmaml.connectors` engine and its PubChem mapping contract.
- The legacy Playground/Studio and Web Console parity inventories, including Chem Lab and data-import surfaces.
- The prior `OPEN_ITEMS.md` entry identifying the connector frontend/cache import as pending.
- The `upload/` inventory and the earlier source disposition for archived scripts, notebooks and external docking binaries.

The confirmed gap was not a missing scientific mapper: `pharmaml.connectors` already mapped local PubChem CSV data. The gap was that the mapper had no registered FastAPI endpoint or installable Windows Import panel. The branch also extends the same typed mapper family to ChEMBL exports.

## Implemented on this branch

### Backend and data lifecycle

- Added session-protected `POST /api/v1/connectors/pubchem/import` and `POST /api/v1/connectors/chembl/import` multipart routes.
- Added the ChEMBL canonical mapping while retaining the existing PubChem mapping.
- Reads local UTF-8 CSV, TSV or TXT dumps only. The backend does not call PubChem, ChEMBL or any other remote service.
- Applies the existing session upload-byte cap and returns typed 415/413/422 refusals for unsupported suffixes, oversized uploads, malformed input, missing SMILES columns and invalid target selections.
- Drops missing/blank SMILES rows and reports the exact input/output/drop counts and active source-to-canonical column mapping.
- Caches the mapped CSV in the existing ArtifactStore with connector provenance and a downloadable SHA-256-bearing artifact record.
- Registers a derived dataset through the existing loader and DatasetStore only when the user explicitly supplies a valid target column. Without a target, the response is cache-only; no endpoint, labels or dataset are fabricated.
- Validates the target before artifact registration so invalid requests do not leave partial artifacts or datasets.

### Installable Windows UI

- Added an **External connectors (offline CSV)** panel inside the existing **Datasets → Import** stage; no new workspace or navigation entry was introduced.
- Supports PubChem and ChEMBL source presets with editable source-column mappings, optional metadata columns, optional target and task selection, mapped preview, row accounting, artifact download and explicit dataset selection.
- Uses the normal dataset refresh/selection callback after target-backed imports, so downstream Datasets/ML/DL workflows reuse the one existing Dataset Registry.
- Uses the existing artifact save path rather than a parallel download implementation.
- Added English connector strings to both locale dictionaries to preserve the repository's English-only application UI policy.

### Contracts and tests

- Added both multipart operations and request schemas to `contracts/openapi.json`.
- Updated generated TypeScript declarations for the two routes and multipart request schemas.
- Added mapper tests for PubChem and ChEMBL, API tests for cache-only imports, target-backed registration, custom column mapping, TSV parsing, typed refusals, upload limits and no-side-effect validation, plus React component tests for the import, dataset selection, artifact save and error states.
- Added a source-level parity guard covering router registration, mapper delegation, frontend mounting, bilingual dictionary shape and the no-network boundary.
- Added a required `offline-compound-connectors` row to the frozen-backend feature matrix so the release probe imports the new FastAPI router inside the PyInstaller sidecar.

## Deliberate non-ports

- No live PubChem/ChEMBL network query, API key, OAuth flow or remote-service dependency was introduced. The product remains local-first and offline-capable.
- No raw script/notebook or external binary from `upload/` was copied into the installer. The archived docking scripts, Vina executables and data notebooks remain subject to their prior provenance, licensing, scientific-validity and packaging decisions.
- No second molecular identity or SMILES implementation was created; the mapper remains a small schema adapter, not a chemical equivalence engine.
- No target is inferred from compound metadata or a filename.

## Verification boundary

The source changes and regression tests are committed to this feature branch. They have **not** been executed in a local checkout in this connector-only session. A hosted CI run must pass API tests, frontend typecheck/build, Vitest and the repository's OpenAPI/route drift guards. The installed Windows acceptance runner now uploads a local PubChem fixture through the visible Datasets Import panel, verifies row accounting and target-backed Dataset provenance, invokes the native Save dialog for the mapped Artifact, and checks its SHA-256 read-back. The Windows release workflow must then build and install the candidate MSI and exercise connector import, dataset registration, artifact download and SHA-256 verification in the installed WebView2 application. Until those runs pass, this is an implemented source-level parity port, not an installer-accepted release.
