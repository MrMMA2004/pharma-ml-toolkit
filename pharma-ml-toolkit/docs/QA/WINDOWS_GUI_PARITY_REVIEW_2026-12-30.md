# Windows Studio Legacy / Web GUI Parity Review — 2026-12-30

## Executive summary

The supported installable Windows product is the React + TypeScript frontend hosted by Tauri, backed by the local FastAPI/Python service. The retired Python launcher and archived Playground are historical evidence only; they are not valid packaging entry points and must not be reintroduced as parallel applications.

The audit compared:

- Archived legacy desktop implementation and UI tests under `legacy/ui/pages/` and `legacy/tests_ui/`.
- Historical Playground copies under `scratch/r337-wip/` and `scratch/quarantine_*/`.
- The current installable Studio frontend under `frontend/src/features/`, its service clients, backend routes, and shared workflow shell.
- The separate Next.js Web Console cards under `src/components/explorer/playground/`.
- The full `upload/` inventory, including old scripts, notebooks, executables, screenshots, design prompts, and project archives.

The clearest safe parity gap was the legacy **Table Tools** surface. Its eight operations already had validated Python engines and tests, but the installable Datasets workflow did not expose them. This gap is implemented on branch `feat/windows-gui-legacy-parity-2026-12-30` as a single Datasets Inspect panel, without adding a ninth stage or mutating source datasets.

## Product boundaries and source findings

### Supported installable Windows Studio

The shipping UI comprises ten workflows:

1. Introduction
2. Datasets
3. Machine Learning
4. Deep Learning
5. Generative AI
6. Molecular Docking
7. PK/PD
8. Molecular Dynamics Analysis
9. Bacteriology & AMR
10. Visualization

The current architecture is the local-first React/Vite + Tauri 2 + FastAPI/Python application. Existing workflow boundaries, session-secured API, local persistence, typed service clients, artifact download, and visualization/export patterns remain authoritative.

### Retired / archived desktop GUI

- `legacy/studio.py` is a retired launcher shim, not a feature-complete desktop implementation. It must not become the installer entry point again.
- The archived UI contains 29 page/dialog modules and 74 UI test modules. They are useful for discovering workflows and interaction details, but their widgets, Qt lifecycle, state handling, and direct service assumptions are not suitable for copying into the current React/Tauri application.
- Historical page areas reviewed include chemistry, data explorer, table tools, biology, ML, DL, unsupervised learning, Best of ML, foundations, generative AI, docking, PK/PD, molecular dynamics, ResponseAI, utilities, image lab, model analysis, dialogs for calibration, uncertainty, validation, split audit, preparation, experiment manifest, and campaign workflows.
- The old Playground code is retained under scratch/quarantine paths. Its broad tab inventory includes Home, Chemistry, PK/PD, Cell Lines, Docking, Data & ML, Unsupervised, Deep Learning, Foundations, Best of ML, ResponseAI, Generative, and Utilities. It must not be run as a second supported application or bundled in the Windows installer.

### Separate Web Console

The Web Console has its own card directory and 31 playground components. It is not the Windows Studio frontend and its browser constraints differ from an installed, local-first application.

Relevant Web Console surfaces include data tools, feature factory, ML/DL playgrounds, biology playground, response AI, chem lab, ligand preparation/reconciliation, docking extras/parser, Vina folder scan, generative extras, consensus re-score, MCTS, heatmap explorer, MD analysis, PK simulator, PD effect, calibration, diagnostics, and session reports.

A web card is not automatically a Windows parity requirement. Porting is justified only when there is a supported backend engine, a safe local data path, a clear domain workflow owner, and tests. Browser-only file-system assumptions and remote-only UI should not be copied into the offline desktop.

### Uploaded materials

The `upload/` inventory contains 60 entries. The content falls into four practical groups:

- Design-system and architecture prompts / blocker registers / documentation.
- Historical screenshots, notebooks, reference scripts, and code extracts.
- Legacy docking executables, configuration files, and wrappers.
- Project archives and miscellaneous pasted material.

The following disposition rules were applied:

| Uploaded source | Audit disposition | Reason |
|---|---|---|
| `MD_analysis.py` | Do not copy | Its analysis domain overlaps the supported MD workflow and current `pharmaml.md` engines. Compare only for an explicitly missing analysis method. |
| `Applicability_domain_analysis.py` | Reference only | Current ML Applicability Domain implementation is authoritative; avoid a second AD pipeline. |
| `fak_ml.ipynb` | Do not duplicate | Its feature-generation role overlaps the maintained Feature Factory / descriptor engines. |
| `xxx.ipynb` | Reject as an implementation template | Preprocessing/selection before the train/test split creates leakage risk. |
| `D2.py` | Reject as a direct port | Fixed high parallelism and broad warning suppression are unsafe on varied Windows hardware. |
| `pred.py` | Reference only | Pickle-centric inference and hand-maintained feature ordering are weaker than the current model-bundle / feature-manifest contract. |
| `pdbfromsmile.py`, `pdbqtgeneration.py`, old Vina wrappers | Do not port | Hard-coded paths, legacy MGLTools / Python assumptions, and unmanaged executables are not suitable for the packaged product. |
| Vina binaries and extracted executable folders | Do not bundle from upload | Binary provenance, licensing, architecture, checksums, and installer lifecycle must be handled through the maintained dependency/release process. |
| Design-system / master prompts | Reference only | Adopt only requirements that remain consistent with the currently implemented ten-workflow design system and source-of-truth documentation. |
| Notebooks, screenshots, archives, pasted notes | Evidence only | They do not establish a safe production feature or a maintained API contract by themselves. |

## Parity matrix

Legend: **Present** = current Windows GUI has an owned workflow; **Implemented in this branch** = included in this branch but awaits CI / installed-app acceptance; **Partial / verify** = overlapping functionality exists but parity is not yet demonstrated; **Gap** = no equivalent user-facing lane was confirmed on the current main branch.

| Source capability | Windows destination | Status | Decision |
|---|---|---|---|
| Dataset import, inspect/profile, validation, clean/standardize, descriptors/fingerprints, splits/leakage audit, visualization, export | Datasets | Present | Preserve existing stages and avoid duplication. |
| Dataset combine, merge, GroupBy, pivot, string cleaning, time-series resampling, rolling statistics, safe row filtering | Datasets → Inspect | Implemented in this branch | Expose existing reshape engines through a typed API and preview/register UI. |
| ML supervised / unsupervised / semi-supervised, model fitting, evaluation, feature analysis, AD, explainability | Machine Learning | Present / verify feature-by-feature | Keep current ML engines and current resource-aware scheduling; do not port old worker code. |
| DL workflows and efficiency options | Deep Learning | Present / verify feature-by-feature | Reuse current DL service contracts. |
| Generative model families | Generative AI | Present / verify feature-by-feature | Keep this workflow as the owner. |
| REINVENT score-transform configuration and preview | Generative AI | Partial / verify | Backend transform utilities and tests exist; an explicit Windows configuration/preview surface was not confirmed in this pass. |
| Docking and Vina jobs | Molecular Docking | Present | Do not copy fixed-path legacy wrappers or uploaded binaries. |
| PK/PD and DDI / exposure-response | PK/PD | Present | Keep current domain-specific engines. |
| Trajectory / MD analyses | Molecular Dynamics Analysis | Present | Do not duplicate `MD_analysis.py`; verify each requested metric against current API/tests. |
| Bacteriology and AMR | Bacteriology & AMR | Present | This is not automatically equivalent to the legacy Cell Lines / drug-response workbench. |
| Cell-line expression / drug-response workbench | Bacteriology & AMR or a domain-owned response lane | Partial / verify | Existing biology and drug-response modules are not proof of complete GUI parity. Map each input/output and scientific validation rule before adding UI. |
| ResponseAI family / multi-response workflow | ML or domain-owned response lane | Partial / verify | Separate generic response modelling from synthetic demo cards; require real data contracts, target semantics, and validation tests. |
| Calibration, uncertainty, preparation, declared manifest, reproducibility dialogs | Owning ML / Datasets stage | Partial / verify | Some concepts are already represented in current run/evaluation/provenance surfaces; compare exact API/UI behavior before adding another panel. |
| Legacy campaign wizard / active-learning extras | Machine Learning | Partial / verify | Port only if the current active-learning workflow does not already cover the same action and safety gates. |
| Web-only Chem Lab, ligand reconciliation, consensus re-score, MCTS, Vina folder scan, session report, studio diagnostics | Existing domain workflow only where supported | Gap / intentionally deferred | These require individual local-first contracts and should not be copied wholesale from the Web Console. |
| Utilities, settings, theme, system/resource information | Introduction / application shell | Present / verify | Preserve current application settings and system-monitor contracts; no duplicate legacy settings window. |

## Implemented in this branch: Datasets Table Tools

### Backend

New endpoint:

`POST /api/v1/datasets/{dataset_id}/reshape`

New module:

`src/pharmaml/api/routes/table_tools.py`

The route delegates to the existing, tested `pharmaml.utils.reshape` engines:

- `combine_frames`
- `merge_frames`
- `groupby_summary`
- `pivot_table`
- `clean_strings`
- `resample_timeseries`
- `rolling_window`
- `filter_frame`

Safety and lifecycle rules:

- Read-only preview is the default action; registration is a separate explicit request.
- Input rows, columns, and result cell counts are bounded.
- The filter action uses the existing safe expression parser; it does not use `eval` or `DataFrame.query`.
- A second registered dataset is required for Combine and Merge.
- The preview reports resulting columns and shape before registration.
- Target selection is explicit. The service never guesses a new target after GroupBy/Pivot/other shape-changing operations.
- A target containing missing values is rejected before registration instead of allowing an implicit row drop during dataset loading.
- Registration creates a new derived dataset with source IDs, complete operation parameters, report summary, and target/task provenance.
- The source dataset remains unchanged.
- The derived dataset appears in the normal registry and can be exported through the existing Export stage.

### Frontend

New panel:

`frontend/src/features/datasets/DatasetTableToolsPanel.tsx`

Integrated inside the existing **Inspect** stage of `DatasetsPage.tsx`. No new workflow or stage was added. The same typed `datasetsApi.reshape` client handles preview and registration. After registration, the new dataset is selected and refreshed in the registry.

### Tests and contracts

- API tests added for preview non-mutation, derived registration, target requirements, missing target rejection, merge, combine, GroupBy, pivot, invalid safe-filter expressions, missing dataset IDs, and session protection.
- Frontend/backend route coverage test extended.
- OpenAPI contract and generated TypeScript API definitions updated for the new typed endpoint.

**Verification status:** the source, tests, and contract changes are committed to the feature branch. They have not been executed in a local Windows installation in this environment. A green hosted CI run and an installed MSI/WebView2 acceptance run are still required before calling the feature release-verified.

## Follow-up priorities

1. **P0 — hosted verification:** run API tests, OpenAPI drift gate, frontend typecheck/build, component tests, full-stack Playwright, Windows Tauri compile, and the installed-studio acceptance runner. Resolve every failure before merge.
2. **P1 — Generative score transforms:** complete the parity check against `scoring_transforms.py` and expose only the supported transform families with a preview of the score distribution; preserve the engine as the single source of truth.
3. **P1 — cell-line / ResponseAI parity:** map the archived biology and ResponseAI workflows to current biology, drug-response, and multi-response APIs. Do not equate synthetic demos with an actual scientific implementation.
4. **P1 — nested validation:** compare the historical validation dialog and API against current Datasets validation. Add a dedicated result panel only for validation dimensions that are actually missing.
5. **P2 — reproducibility / diagnostics:** check the archived declared-manifest, run-report, environment snapshot, and resource-monitor behaviors against the current experiment/run records and Windows process monitor.
6. **P2 — Web Console extras:** assess Chem Lab, ligand reconciliation, consensus re-score, MCTS, Vina folder scan, and session reporting individually. Do not import browser-only or binary-management assumptions into the desktop.

## Acceptance criteria

- The Windows application remains one local-first Tauri product with the existing ten-workflow structure.
- No retired `studio.py` or archived Playground runtime is reintroduced as an installer entry point.
- New operations use the existing Python scientific engine, typed API/service client, session guard, bounded I/O, and derived-artifact lifecycle.
- Dataset source immutability and explicit target semantics are covered by tests.
- OpenAPI and generated TypeScript stay in sync.
- Hosted CI is green.
- The packaged Windows application is rebuilt and manually exercised through the installed WebView2/Tauri runtime.
