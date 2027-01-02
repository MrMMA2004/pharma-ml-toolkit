# Windows Studio GUI parity closeout — 2027-01-02

**Target:** installable React + TypeScript + Tauri 2 + WebView2 + local FastAPI sidecar  
**Scope:** historical `playground.py`, archived PySide6 `legacy/studio.py`, the separate Next.js Web Console Playground, tracked `upload/` materials, and the Design System part 3 review.

## Executive result

The recovered 82-row Playground / Studio capability matrix has **78 present**, **3 superseded by safer methods**, **1 Tk-only item not applicable**, and **0 missing-but-valid capability rows**. This is a capability/lane result, not proof of pixel-level parity or every historical parameter/default.

The independent stage-coverage contract currently records **10 workflows, 110 producers, 147 operations, 106 PASS and 4 NOT_APPLICABLE**. The shared workflow result contract uses the producing workflow's result/download surface; the generic Visualization gallery remains for unowned assets and cross-workflow comparison, not a second home for workflow-owned figures.

This closeout adds release-verifiable coverage and the Design System part 3 desktop improvements. It does not reintroduce either retired GUI runtime.

## Source inventory and disposition
## Tracked Upload inventory

At the reviewed base tree, `upload/` contains 61 tracked paths:
18 standalone Python scripts, three Jupyter notebooks, three ZIP archives,
one RAR archive, five PDFs, nine text files, one DOCX, three PNGs, eight
Windows executables, one CONF, two RTFs and two extracted subdirectories.
The two in-tree extracted subdirectories contain 8 and 19 files respectively.
The three ZIPs are the Design System part 2 archive and toolkit snapshots
v1.2.314/v1.2.315. The tracked Upload tree does not contain
`Design System part3.zip`.

ZIP central-directory inventories, the tracked extracted source trees, the
legacy notebooks, the individual Python helper scripts and the report/prompt
materials were treated as source evidence. The archive inventory is not an
execution approval: uploaded scripts, notebooks and Pickle artifacts were not
run or copied into the installable application wholesale. Where the raw RAR
and historical ZIP snapshots overlap current modules, the maintained package
implementations and their tests are the migration target; the extracted
legacy files remain provenance/reference material.


| Source | Reviewed scope | Decision |
| --- | --- | --- |
| Historical Tk `playground.py` | Final historical source recovered from Git history at `3d64ad86^`; 30,047 lines and 13 tabs. | Use as a feature reference only. No root launcher or duplicate Tk runtime is restored. |
| PySide6 `legacy/studio.py` | Retired launcher, 29 archived page/dialog modules, 18 sections and 74 archival UI test files. | Keep quarantined. The supported MSI continues to use Tauri + WebView2 + FastAPI, not PySide6. |
| Next.js Web Console Playground | 31 components compared individually in the Web Console gap review. | Keep it as a separate product surface. Port only operations with local-first desktop contracts; do not transplant browser-only filesystem assumptions or seeded demo data as production analyses. |
| `upload/` Python, Notebook and RAR material | Legacy ML/QSAR, descriptor/fingerprint, docking/Vina, MD, applicability-domain, and report/export scripts plus old notebooks and model artifacts. | Reuse only domain logic with maintained implementations and tests. Do not execute or ship arbitrary uploaded scripts, hard-coded paths, leakage-prone selection flows, high fixed `n_jobs`, or unverified Pickle models. |
| `upload/Design System part1 prompt.pdf`, part2 prompt/SVG archive | Earlier theme and component references. | Reference material only; do not infer missing token values from incomplete mockups. |
| Design System part 3 (three SVG boards) | The three source boards were visually reviewed; their text is outlined, not ordinary SVG text. | The review is recorded in `docs/audits/DESIGN_SYSTEM_PART3_REVIEW.md`. Token values were not guessed from ambiguous outlined geometry. The original ZIP itself is not currently tracked at `upload/Design System part3.zip` on the base branch. |

## Existing feature parity retained

The current React/Tauri surface already owns the main scientific areas: Datasets and chemistry/feature generation; ML and advanced validation; DL and model reuse; Generative AI; Docking; PK/PD; MD; Bacteriology & AMR; Visualization; plus Introduction/system controls.

Specific Web Console and legacy tasks already represented on the desktop include: offline PubChem/ChEMBL import; dataset table compare, SMILES annotation and approved-drug filtering; ranked Vina results-folder inspection and safe CSV export; GROMACS multi-ligand folder import; registered-dataset Image Lab matrix/ROI; dataset-backed cell-line biology; canonical InChI-based ligand reconciliation; REINVENT score-transform configuration/preview; saved run/manifest and artifact provenance surfaces; and workflow-owned visualization/download cards.

The imported-dataset StatPlots regression covers all six supported kinds: Histogram, Box, ECDF, Regression, Pair Grid and Clustermap. The installed WebView2 acceptance runner exercises those six against a registered sample dataset. No second plot engine or browser-only folder traversal was added.

## Design System part 3 — changes integrated

The three SVG canvases show the shell, workflow layouts and scientific chart/result states. The source-backed improvements integrated here are:

1. **Desktop navigation:** a 15rem vertical left rail on desktop with icons, labels, selected-row state and the current workflow's stage menu adjacent to the active row. At compact widths the established wrapped horizontal navigation remains. The ten workspace IDs, order, routing, translations, focus and keyboard behavior are preserved.
2. **Live scientific chart palette:** the shared Plotly component now observes the seven resolved `--chart-1` … `--chart-7` tokens. A palette-only class change redraws already-mounted charts; it no longer waits for data or layout changes.
3. **Regression coverage:** app-shell order/layout, the ten-row navigation and compact wrapping, and palette-only MutationObserver redraws are pinned by component tests.

No unreviewed theme family, chart semantic/status color or unsupported token value was invented. Mineral remains the selectable family with a complete semantic token set.

## Closeout changes in this PR

- The ChEMBL offline connector E2E test targets the exact `chembl_id` table header rather than ambiguous summary text.
- Ruff import ordering and unused broad-exception `noqa` findings are repaired without disabling lint rules.
- `setuptools<81` is pinned in source and Windows installer dependencies for Mordred 1.2.0 on Python 3.12; the Mordred feature lane activates the compatibility shim before importing the descriptor registry.
- The optional CUDA resource probe logs provider failures through the shared project logger instead of hiding telemetry diagnostics or presenting fabricated values.
- Raw DataFrame artifact serialization relies on required Pandas rather than swallowing unexpected exceptions.
- Installed Windows acceptance now trains a real tabular autoencoder, exports through the native Save dialog, checks size and SHA-256, imports the model into the DL registry, and applies it to a newly registered dataset with reversed feature-column order. The inference assertion checks that the backend aligns by feature name and encodes all 24 rows.
- PR Windows acceptance includes a bounded five-minute workload soak. The separate 45-minute tagged-release soak and physical owner-hardware acceptance remain distinct.
- Windows AutoDock4 integration now uses a synthetic receptor with valid `C`/`OA` atom types and nonzero partial charges, checks AutoGrid maps and a completed DLG, and separately proves that raw atom type `O` is refused before AutoGrid4 starts. No automatic `O` → `OA` conversion is made.
- The derived-evidence workflow regenerates OpenAPI, TypeScript, architecture and connection reports from the same-repository PR head and commits the generated carriers back to that PR branch.

## Explicit non-port / remaining gaps

These are deliberate boundaries, not missing features to copy blindly:

- The old flat Top-K ranking is superseded by fold-aware selection fitted inside training folds; the old automatic removal of bad docking residues is superseded by an explicit opt-in and typed confirmation; Qt-specific shell chrome is not applicable.
- The Studio Docking Campaign UI is Vina-based. AutoDock4 single-folder execution and backend batch APIs exist, but the old AutoDock4 campaign engine picker is not wired into the Campaign card. This PR improves the Windows engine integration test; it does **not** claim the AutoDock4 campaign wizard has been ported.
- A complete parameter-by-parameter equivalence audit across all 62 Studio capabilities has not been established. The matrix proves capability ownership and lane/test links, not that every retired widget default or historical report layout is identical.
- Exact legacy ResponseAI report formats and all cell-line-specific input assumptions still need per-format comparison against supported registered-dataset contracts.
- Advanced nested validation is present, but its synchronous nested endpoint still has no fold-level cancellation/resume lane; long validation runs are not yet resumable managed jobs.
- The declared-manifest/reproducibility surface exists, but equality of unsigned metadata is not proof of reproducibility, independence, exchangeability or scientific validity. No claim of tamper-proof provenance is made.
- Plate normalization and edge-effect correction must keep explicit well/plate/cell-line/treatment/replicate/readout/control mapping; generic numeric matrices must not infer plate semantics.
- The owner-provided `Design System part3.zip` binary is not currently present in the tracked `upload/` directory on the base branch. The three-board visual review and derived implementation are recorded; this report does not claim the archive itself was re-added.

## Automated evidence snapshot

The derived API/QA workflow for PR #171 completed successfully on 2027-01-02 (run
[53219400266](https://github.com/MrMMA2004/pharma-ml-toolkit/actions/runs/53219400266)).
Its regenerated connection audit reported:

- 314 API paths, 323 operations, 261 schemas and 367 frontend call sites.
- 321 connected operations and two explicitly backend-only operations.
- Zero unclassified operations, zero contract gaps, zero orphan call sites.
- `parity=True`; the committed connection report was current.
- OpenAPI, generated TypeScript declarations, architecture measurements and
  the connection report were all verified and uploaded as workflow evidence.

This snapshot is from the derived-evidence lane only. It does **not** imply that
the Python matrix, full Playwright suite, Windows installer build, installed
MSI acceptance or Windows engine integration has passed.

## Acceptance boundary

A completed source change is not the same as a verified MSI. Final acceptance requires the current-head CI run to pass Python lint/tests, API and full-stack Playwright, Windows Tauri compilation, PyInstaller frozen-sidecar feature probes, MSI build, clean install/uninstall, installed WebView2 model/visualization/export checks, and Windows AutoGrid4/AutoDock4 integration.

The synthetic docking fixture validates process/API integration only. It is not a chemical or biological benchmark. The five-minute PR soak is not a substitute for the separate 45-minute release soak, owner-machine CPU-temperature sensor verification, NVIDIA telemetry validation or manual clean-machine upgrade acceptance.
