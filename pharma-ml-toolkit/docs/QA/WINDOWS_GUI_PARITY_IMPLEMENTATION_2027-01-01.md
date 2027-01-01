# Windows Installable GUI Parity Audit and Implementation — 2027-01-01

## Scope and method

This is a source-level audit of the supported React + TypeScript + Tauri desktop GUI and its FastAPI/Python backend, compared with the retired Python GUI surface, the Web Console Playground components, and the repository's `upload/` inventory.

The supported installable product is the desktop application under `pharma-ml-toolkit/frontend`; `legacy/studio.py` and the retired PySide sources are archival compatibility material, not the supported Windows entry point. The Web Console tree at repository root is a separate product surface and is not modified by this implementation.

The active web Playground is the Next.js surface at `src/components/explorer/playground.tsx` and its `src/components/explorer/playground/` component directory; its shared legacy-action bridge is `scripts/studio_bridge.py`. The supported desktop product is the React/Tauri application under `pharma-ml-toolkit/frontend`. `pharma-ml-toolkit/legacy/studio.py` is archival/deprecated, not the supported Windows entry point. The tracked `playground.py` snapshots are under historical scratch/quarantine paths (`scratch/quarantine_r450`, `scratch/quarantine_r480` and `scratch/r337-wip`), so they are not treated as the canonical active Playground or as a source to copy into the installer.

The review covered those GUI entry/source references, the Web Playground component catalogue and bridge, the active desktop workflow pages/services, existing parity notes, and the paths and file types in `upload/`. Text-based source and prompt material was inspected where readable. Binary archives/executables and embedded PDF content were not exhaustively unpacked or visually audited; no binary or third-party executable was copied into the installer. Accordingly, this report distinguishes verified source gaps from follow-up validation rather than claiming a byte-for-byte audit of every uploaded artifact.

## What already exists in the installable desktop GUI

The following are already represented by active desktop pages or services and should not be re-implemented as duplicate panels:

- **Datasets:** registered dataset import/preview, validation, cleaning and standardization, descriptor/fingerprint generation, exact descriptor catalog selection, split/leakage review, table reshape/merge utilities, and stage-level result/export handling.
- **ML/DL:** core supervised/unsupervised/semi-supervised workflow surfaces, advanced validation and uncertainty panels, experiment provenance/manifests, and deep-learning workflows. Some expanded features are still on separate unmerged branches or pull requests and are not considered part of `main`.
- **PK/PD:** the existing quick-calculator area includes IV infusion, therapeutic drug monitoring, and renal-dose calculations; existing PK/PD APIs and panels remain the source of truth.
- **Docking:** pocket extraction, campaign file utilities, and staged handling of docking inputs/results already exist in the supported frontend.
- **Molecular dynamics:** the supported workflow already has GROMACS study imports and batch summaries for the accepted input surface, including `.xvg` and `.ndx` handling.
- **Generative/cheminformatics:** active desktop panels cover score transforms, molecular similarity scanning, scaffold analytics and other chemistry operations. These were not duplicated in this change.

The parity matrix and recent workflow migrations are useful evidence, but a capability-level match does not prove every old control, default, or edge case is identical. Exact parameter-level parity remains a separate QA task.

## Verified gap addressed

### Dataset-wide, actual-molecule Tanimoto matrix

The active desktop Datasets workflow already had two related but non-equivalent features:

1. A **query-to-dataset similarity scan**: one or more reference SMILES are compared with a registered dataset and only matching pairs are returned.
2. A **throughput benchmark**: seeded synthetic fingerprints are run through the production matrix kernel, but the matrix is intentionally discarded and only performance/integrity metrics are returned.

Neither supplied the retired Image Lab / Playground experience of an actual **all-vs-all matrix for the selected dataset**, shown as a heatmap with a thresholded list of unique molecule pairs. A downloadable static similarity-heatmap artifact was also not equivalent to an inline interactive matrix with source-row labels and pair inspection.

### Implemented on the feature branch

The new bounded route and desktop panel restore that capability without implementing Tanimoto math in TypeScript:

- `POST /api/v1/chemistry/similarity/matrix` reads one registered dataset and a selected SMILES column.
- The backend reuses `compute_fingerprints` and `tanimoto_matrix` from the existing RDKit/Python scientific engine.
- The endpoint refuses fewer than two source rows and refuses more than **64 source rows**. It does not silently truncate a larger dataset. The cap bounds the quadratic matrix and JSON response; users must create/select a smaller derived dataset for this specific visualization.
- Invalid SMILES are retained in an explicit rejected-row report and are not silently misaligned with heatmap labels.
- The response includes the square matrix, original source row indices, SMILES labels, unique upper-triangle pairs at or above the chosen threshold, summary statistics, and engine/settings provenance.
- The Datasets → Visualize workflow now has controls for SMILES column, threshold, fingerprint family, bit count and Morgan radius.
- The inline heatmap, thresholded pair table and rejected-row table are exposed through the workflow's existing `StageResultPayload` so the shared stage-level export/download section remains the single export path. Docking pose summary metrics and cluster membership are likewise attached to the existing Interactions stage export.

### Scientific and runtime boundaries

- The selected registered dataset is the only source of molecule strings; the route does not accept an unrelated, client-invented matrix.
- Morgan/RDKit fingerprinting and Tanimoto calculation remain in the Python engine.
- The cap is an explicit product constraint, not a claim that 64 is the mathematical maximum. Larger all-vs-all work should be a separately designed managed/chunked job with measured memory reservation and cancellation semantics, not an unbounded synchronous API call.
- The matrix values are not recomputed in the frontend.
- The endpoint's typed dependency error is surfaced if RDKit is unavailable.

### Docking pose evaluation and clustering

A second parameter-level difference was confirmed between the Web Playground and the installable Windows GUI:

- The Playground's pose-RMSD lane returned more than the per-pose RMSD vector. It surfaced mean/median and P25/P75, the fractions below 2 Å and 5 Å, best RMSD, centroid-distance summary, minimum intra-ligand distance, self-clash fraction, and the greedy pose clusters at a user-selected threshold.
- The Windows GUI previously called the same backend endpoint but rendered only the raw RMSD vector. The scientific implementation `pose_evaluation_report` already existed in `pharmaml.docking.pose_rmsd`; the missing piece was API exposure and desktop presentation.

The feature branch now:
- Adds a validated `cluster_threshold` request field (default 2.0 Å, maximum 15 Å).
- Returns the same Python engine's detailed metrics and zero-based cluster membership alongside the existing per-pose RMSD values.
- Adds a threshold input, KPI summary, per-pose table, cluster membership view, and the engine's text summary to the Windows Docking workflow.
- Includes the detailed metric rows and cluster membership in the existing Docking interaction-stage export.
- Keeps the one-atom compatibility case: raw RMSD remains supported, while clash-based diagnostics are explicitly `null` because a one-atom ligand has no intra-ligand atom pair to evaluate.
- Adds API tests for full metrics/clustering, threshold sensitivity, and the one-atom compatibility path, plus frontend parser tests for report validity and complete cluster partitioning.

The implementation reuses the existing scientific engine; it does not reimplement RMSD, centroid, self-clash or clustering calculations in the UI.

## Files changed

- `src/pharmaml/api/routes/chemistry.py` — bounded endpoint and Pydantic request contract.
- `tests/api/test_chemistry_similarity.py` — route tests for matrix/pair values, invalid-row provenance, row cap, missing dataset/column, minimum valid molecules and RDKit dependency refusal.
- `contracts/openapi.json` — new route and request schema.
- `frontend/src/types/api.d.ts` — generated-contract counterpart for the endpoint and request DTO.
- `frontend/src/services/chemistry/client.ts` — typed request/result model and defensive response parser.
- `frontend/src/features/datasets/SimilarityMatrixPanel.tsx` — interactive heatmap, pair table, rejected-row details and bounded controls.
- `frontend/src/features/datasets/DatasetsPage.tsx` — mount the panel in Visualize and merge its rows/figure into the shared stage export.
- `frontend/src/features/datasets/__tests__/SimilarityMatrixPanel.test.tsx` — UI contract and bounds/error tests.
- `src/pharmaml/api/routes/docking.py` — expose the existing full pose-evaluation report and configurable cluster threshold.
- `tests/api/test_docking_pkpd_md_viz_ad.py` — API coverage for pose metrics, threshold-controlled clusters and single-atom compatibility.
- `frontend/src/services/docking/client.ts` — typed pose-evaluation response and strict cluster/statistics validation.
- `frontend/src/services/docking/__tests__/poseRmsd.test.ts` — frontend response-parser tests.
- `frontend/src/features/docking/DockingPage.tsx` — threshold control, pose metrics, cluster view and stage-export rows.
- `contracts/openapi.json` and `frontend/src/types/api.d.ts` — documented cluster-threshold request field.

## Upload-folder handling

The `upload/` tree includes a mixture of readable Python scripts, prompt/design material, PDFs, notebooks and binary/archive assets. Readable scientific code was treated as a source of feature requirements, not as production code to copy wholesale. In particular, hard-coded filesystem paths, embedded assumptions, and unverified dependencies in standalone research scripts are not appropriate to insert directly into the packaged application.

No uploaded executable, archive, or bundled docking binary was added to the Windows installer by this parity change. Such assets require separate license, provenance, architecture, security and packaging checks before redistribution.

## Not included / follow-up audit items

The following were deliberately not represented as shipped desktop functionality merely because related PRs or source components exist:

- SELFIES codec/structure conversion parity and expanded offline ChEMBL/PubChem connectors.
- Mordred 3D feature generation and the related feature-factory controls.
- Top-K feature-selection action/selection UX and expanded hyperparameter optimization.
- Per-device CPU/GPU execution and model save/reuse/import workflows.
- Full, metric-by-metric equivalence between the uploaded GROMACS analysis script and every desktop MD result panel.
- A complete parameter-by-parameter comparison of every archived PySide widget and every Web Playground card.
- Binary/archive extraction and visual review of all PDF/notebook attachments in `upload/`.

These are separate workstreams; some are represented by open PRs rather than code merged into `main`. They should be reviewed against the current branch state before implementation to prevent duplicate work.

## Validation status

This change adds backend tests and frontend component/parser tests for both the bounded Tanimoto matrix and the Docking pose-evaluation diagnostics, updates the OpenAPI contract and TypeScript types, and keeps all product UI text English-only. The repository was not available as a local checkout in this execution environment, so local `pytest`, `vitest`, TypeScript build, and Windows installer smoke tests were not executed here. CI results must be checked on the pull request before merge. The packaged WebView2/Tauri installer still requires a Windows runner or device for end-to-end validation.

## Engineering guidance consulted

- `pharmaml-skill-router` routing policy (manually inspected; the local router CLI was unavailable without a checkout).
- `python-patterns`, `python-testing`, `fastapi-patterns`, `api-design`.
- `react-patterns`, `react-testing`.
- `specialized/stage-visualization`, `specialized/performance-profiling`.

The implementation preserves the existing modular-monolith/local-first desktop architecture and uses the existing workflow-owned visualization/download contract.
