# Windows GUI Parity Follow-up — 2026-12-31

## Scope

This follow-up continues the source-to-installable-Studio review recorded in
`WINDOWS_GUI_PARITY_REVIEW_2026-12-30.md`. It targets the concrete gap between
the old Utilities / Web Console ligand-list reconciliation interactions and
the current installable Docking workflow.

The supported Windows product remains the React + TypeScript frontend hosted by
Tauri 2 with the local FastAPI/Python service. The archived Tkinter Playground
and PySide6 Studio remain evidence sources, not installer entry points.

## Evidence and gap

- The retired Qt Utilities workbench exposed name-column comparison
  (`compare_tables`) and SMILES annotation (`annotate_with_smiles`) for
  spreadsheet inputs.
- The separate Web Console `ligand-reconciler.tsx` also performs normalized
  name-list comparison and optional name-to-SMILES annotation in browser state.
- The installed Studio already has a stronger Docking panel,
  `LigandReconciliationPanel`, that submits SMILES to
  `POST /api/v1/docking/ligands/reconcile` and groups structures using exact
  RDKit Standard InChI 1S identity. However, before this follow-up it accepted
  only manually pasted SMILES; users could not select the two tables already
  registered in the Datasets workflow.
- Name, file-name, and formula matching are not molecular identity. This
  follow-up therefore does not silently replace the Standard InChI rule with
  the Web Console's name-only matching. Names remain display metadata.

## Windows Studio change

The existing Docking panel now provides two input modes:

1. **Paste SMILES** — retains the existing text entry and sample workflow.
2. **Use registered datasets** — select a reference and incoming dataset from
   the session Dataset Registry, select the SMILES column independently on
   each side, and optionally select a display-name column.

The dataset mode reuses `datasetsApi.list()` and
`datasetsApi.columns()`; it does not introduce a parallel upload store or
new backend endpoint. Column values are fetched together per dataset using
the existing aligned-column contract and `sampling: "head"`, preserving row
identity and order.

### Bounds and provenance disclosure

- Each side is capped at 500 submitted molecular records, matching the
  canonical reconciliation request contract.
- The user can choose a row window from 1 to 500.
- If a dataset is larger than the selected window, the UI explicitly reports
  the number of omitted rows; it does not claim to have compared the full
  dataset.
- Blank or null SMILES cells are skipped and counted separately.
- Display names come from the chosen name column; otherwise the original
  dataset row index is shown.
- Both source datasets remain unchanged. The result continues through the
  existing exact Standard InChI identity implementation.
- The sample/paste path remains available even if the Dataset Registry request
  fails.

## Tests added

`frontend/src/components/docking/__tests__/LigandReconciliationPanel.test.tsx`
covers:

- selecting two registered datasets and auto-detecting common SMILES/name
  column labels;
- aligned extraction, blank-SMILES skipping, and exact request payloads;
- disclosure when the source dataset contains rows beyond the selected window;
- refusal of row limits outside the 1–500 request bound before any data pull;
- retaining pasted input when the registry request fails.

The test-only commit precedes the implementation commit in the branch history.
The repository's push workflow is restricted to `main`, so the feature-branch
push run created no jobs and is not a RED test result. The separate Skills
workflow passed on the initial PR commit, but it does not execute Studio
frontend tests. The PR must be placed in the ready-for-review state and the
actual Studio frontend test/typecheck/build jobs must be inspected before any
green verification claim.

## Additional utility parity: Datasets

The old Qt Utilities page exposed a direct table comparison, SMILES annotation,
and an approved-drug report path. These operations are now available in the
installable Datasets workflow through a separate **Compare, annotate and
approved-drug reports** panel.

- **Compare tables** selects two registered datasets and independent name
  columns, with explicit normalization, filename-extension, and case options.
  The complete three-way set difference is retained in a registered CSV
  artifact; the UI preview is capped at 50 rows per category.
- **Annotate with SMILES** maps one or more columns in a source dataset against
  a reference dataset's name and SMILES columns. The result is a new CSV
  artifact; the source dataset is not edited. Unmatched values remain blank
  and are counted.
- **Approved drugs** lets the user choose the drug column, regulatory status
  column, and exact approval value, then emits both CSV and DOCX artifacts.

The APIs reuse `compare_tables`, `annotate_with_smiles`,
`filter_approved_drugs`, and the maintained DOCX exporter. Artifact metadata
and provenance record the input dataset IDs and operation parameters.
Normalized name matching is explicitly metadata matching, never chemical
identity. Exact structure grouping remains in the separate RDKit
Standard InChI 1S reconciliation workflow.

## Additional utility parity: Campaign File Tools

The legacy campaign collect/list/distribute/delete/cleanup/reindex actions are
now available in the Docking workflow against a user-selected ZIP archive.
No host filesystem path is accepted by the API. ZIP entries are validated
before extraction; traversal, absolute or drive-qualified paths, symlinks,
encrypted entries, special files, duplicate/case-colliding names, Windows
device names, oversized content, and suspicious compression ratios are
rejected.

Preview is the default action. Delete and cleanup require explicit
confirmation; overwrite distribution also requires confirmation. Execution
operates only on a temporary extracted copy and returns a separately registered
ZIP artifact. The uploaded source archive is never overwritten. Campaign
reports use archive-relative paths so temporary runner/host paths are not
leaked into downloadable output.

API regression coverage exercises preview and execute, artifact downloads,
source-dataset immutability, session-token enforcement, archive traversal
rejection, inventory, and reindex. Frontend component tests cover the preview
path, destructive-action confirmation, and generated artifact flow.

## Windows installer candidate acceptance

The existing Windows release workflow also runs for relevant pull requests.
After producing and validating the candidate MSI, the PR lane installs it on a
fresh Windows Server 2022 hosted runner, verifies the installed host and
sidecar, runs the frozen-sidecar health/auth/shutdown and feature probes, and
then attaches Playwright to the **installed WebView2 process** over a local CDP
endpoint. It navigates all ten shipped workspaces, loads a curated Demo
Dataset, checks Inspect/preview/visualization/download surfaces, exercises
statistics and plots, validates Top-K feature selection, computes RDKit
descriptors and Morgan fingerprints (including invalid-SMILES accounting),
checks ethanol molecular weight against an independent reference, exercises
the native Save As dialog and verifies the saved file's SHA-256 read-back, and
runs the PK/PD ODE path. The runner records API errors, page errors and
resource samples. The PR lane intentionally uses a zero-minute soak: the
interactive functional smoke is required, while extended repeated workload
soak remains a separate longer acceptance lane.

The wrapper now treats an early host exit as a lifecycle failure, always
attempts graceful close in a `finally` block (even when the acceptance script
throws), requires the host to have been alive before the close request, checks
for orphan sidecars, uninstalls the MSI, and uploads the JSON acceptance report
and native-export evidence.

This is stronger than checking the build tree or merely launching the process.
It still does not emulate consumer Windows 10/11 devices, validate offline
WebView2 bootstrap on hardware without WebView2, or test upgrade/data-retention
policy across existing user profiles. Windows Server 2022 hosted CI is not
represented as those separate acceptance criteria.

## Deliberate non-port decisions

- Name-only comparison remains distinct from molecular identity and is not
  represented as an exact structure match.
- Uploaded legacy Vina / AutoDock executables and hard-coded wrapper scripts
  remain excluded from the installer. Binary provenance, licensing, checksum,
  architecture, signature, and lifecycle must be established before any
  executable is bundled.
- The old Tk / Qt window chrome, worker implementation, and persistence model
  are not copied into the Tauri app.
- The source notebook's pre-split feature selection/scaling remains rejected
  because it can leak information across validation partitions.

## Remaining acceptance

- The final PR head must pass the hosted Studio frontend component,
  typecheck, and production-build gates, plus the backend API/OpenAPI and
  generated TypeScript contract checks.
- The pull-request Windows candidate MSI lane must pass its install, installed
  sidecar, launch/close, uninstall, and evidence-upload stages.
- Real Windows 10/11 device acceptance and interactive verification of all
  workflows remain additional sign-off items; Windows Server 2022 CI is not
  represented as that wider acceptance.
- Reconciliation above 500 records per side is not included in this change.
  A future full-library operation should use a bounded managed job with
  checkpoint/cancellation and a complete provenance record, not raise the
  synchronous API cap without resource analysis.


## Image Lab ownership correction: registered datasets stay in Datasets

The source-to-GUI review found that the installable Studio had a working
registered-dataset Image Lab panel, but it was mounted under the generic
Visualization workspace. That separated a dataset-owned analysis from the
dataset selection and its other figures.

The panel is now mounted in **Datasets → Visualize**, using the selected
registered dataset directly. It retains the existing bounded
`/api/v1/visualization/matrix` request, stable row/column identity, missing
cells, optional per-column z-score, click-to-inspect heatmap, and half-open ROI
statistics. The nested plate-assay panel remains with it; plate/cell-line/
treatment/control columns and normalization conventions remain explicit user
selections, never inferred scientific metadata.

The matrix and assay callbacks feed the existing Datasets
`StageVisualizationDownload` pipeline. Their result rows and figures become
available immediately in the producing stage for the standard table/figure
export controls. Changing the selected dataset clears the previous Image Lab
result. No new endpoint, storage format, scientific calculation or parallel
artifact registry was introduced.

The general-purpose pasted/uploaded matrix explorers remain in
**Visualization**. This is an ownership correction, not retirement of generic
matrix exploration. Frontend integration coverage exercises dataset selection,
the exact bounded matrix request, rendered heatmap and stage-result handoff;
the Python workspace guard pins the owner boundary.

**Verification boundary:** this change is source-level until the current
branch's Studio frontend tests, typecheck, production build and Windows
installed-MSI acceptance complete.


## Dataset similarity scan — producer-owned visualization and export

The Datasets similarity scan previously rendered its summary and first 25
matches inside the card and offered a standalone JSON download, but did not
publish its computed result to the Datasets stage-owned result block. It now
also emits the bounded pair table and a Plotly horizontal bar figure for the
top 25 matches through the existing `StageVisualizationDownload` callback.

- The chart is built only from the backend's sorted Tanimoto result; the
  frontend does not fingerprint molecules or recompute similarity.
- The stage table includes up to 2,000 returned pairs plus settings, counts,
  and an explicit row-cap disclosure. The existing JSON action still downloads
  the full API answer, so the display cap does not silently truncate the
  original response.
- A failed or replaced scan clears the prior stage result; changing the
  selected dataset also clears it.
- The scan's fingerprint, bit length, radius, threshold, target dataset, and
  source SMILES column remain in the summary row.

The frontend component test pins the callback payload, pair-row fields, chart
orientation and backend-provided similarity values. The workspace guard pins
the producer-to-stage wiring.

**Verification boundary:** this remains source-level until the current PR's
Studio frontend tests, typecheck, production build and Windows MSI acceptance
complete.


## 3D feature-factory parity — expose the existing conformer control

The upload notebook's ETKDGv3/MMFF94s 3D-shape path is already implemented by
the 20-family FeatureConfig engine as `shape_3d` (nine RDKit shape descriptors).
The installable Datasets Feature Factory already exposes that family, its
estimated width and its expensive-per-molecule cost class. However, the UI
previously hard-coded `n_conformers=3` even though the session-guarded backend
contract accepts 1–10 and the notebook helper exposed the count as a parameter.

The Datasets Feature Factory now shows **3D conformers per molecule (1–10)**
only when `shape_3d` is selected. The selected count feeds both the pre-run
family/memory estimate and the managed registration job. Invalid, fractional,
empty or out-of-range input blocks the request. `rism` is not coupled to this
setting because its engine does not consume the ETKDG conformer count.

The 3D shape pipeline remains deterministic under the engine's existing
ETKDGv3 seed and MMFF94s → UFF fallback. The registration response continues
to preserve failed 3D rows as NaN with per-family failure accounting; no
failed molecule is silently dropped by this 3D family.

**Mordred 3D parity close-out:** the uploaded notebook's WHIM/RDF branch is
now represented as a separate opt-in `mordred_3d` family, not conflated with
RDKit `shape_3d`. The inventory is discovered from the installed package
(213 names on the installer-pinned Mordred 1.2.0 stack); ETKDGv3 seed 42,
MMFF94s with UFF fallback, finite-energy lowest-conformer selection and the
actual RDKit conformer id are shared with the RDKit shape pipeline. A failed
3D calculation keeps the row with an all-NaN family block and is counted in
`family_failures`. The family is available in **Datasets → Feature Factory**,
uses the existing 1–10 conformer control and is included in the pre-run memory
estimate and derived-dataset provenance. The legacy Mordred 2D path remains
`ignore_3D=True`; Mordred 3D stays opt-in so earlier default matrices do not
change. The frozen Windows probe checks the 213-column inventory, while actual
MSI installation and installed-GUI run remain separate release acceptance.


## Image Lab performance benchmark — managed Tanimoto throughput probe

The legacy Image Lab performance tab used seeded binary fingerprint matrices with 2048 bits, density 0.15 and 64–4096 molecules (step 64), then measured all-vs-all Tanimoto matrix time and throughput. The installable GUI now restores this in **Datasets → Visualize** using the production `pharmaml.chem.similarity.tanimoto_matrix` function, not a JavaScript reimplementation.

The backend queues the work through JobManager/ComputeScheduler and reserves five output-matrix equivalents plus the bit matrix and bounded random-generation scratch space. At 4096 molecules the matrix alone is 128 MiB (float64); the response never serializes it. The result carries molecule count, bit length, density, seed, pair count, elapsed seconds, pairs/sec, million pairs/sec, matrix shape/dtype, diagonal check, off-diagonal mean and engine id. The results are passed to the Datasets Visualize StageVisualizationDownload table.

Cancellation is cooperative: it is checked during seeded matrix generation and at the boundary after the NumPy matrix product; a running native matrix product is not forcibly interrupted. The benchmark uses synthetic seeded fingerprints and is not a throughput claim about a user's chemical library. API tests verify the managed job, real matrix-engine call boundary, result metrics, auth and input bounds; the frontend test verifies result relay and cancellation.


## Additional Generative AI parity — standalone SELFIES codec audit

The old Web Console Chemistry Lab includes a standalone **SELFIES codec &
round-trip audit** card. It encodes a batch of SMILES, decodes each successful
SELFIES result, compares RDKit canonical SMILES, retains row-level failures,
and reports the input/parse/encode/decode/canonical-match funnel.

The installable Studio already supported SELFIES as a molecular representation
for the RNN prior and genetic optimizer, including the sample decoder accounting
and a separate SELFIES-versus-SMILES corruption robustness experiment. Those
features are related but are not a replacement for a user-invoked codec audit
over an arbitrary pasted SMILES batch. This was a concrete Web-to-Windows GUI
gap; no extra workflow or duplicate Visualization page was warranted.

### Windows Studio implementation

The standalone audit is now available in **Generative AI → SELFIES robustness**,
alongside (and separate from) the existing corruption experiment:

- The user pastes up to 50 SMILES, one per line; blank lines and comment lines
  are ignored. Each submitted value is bounded to 4,096 characters.
- The local FastAPI endpoint
  `POST /api/v1/generative/selfies/roundtrip` calls the existing
  `batch_smiles_to_selfies`, `selfies_to_smiles`, and
  `selfies_roundtrip_report` functions. No JavaScript chemistry reimplementation
  or parallel codec was introduced.
- The table retains one output row per submitted molecule, with its input
  SMILES, SELFIES, decoded SMILES, canonical-match status and row-local error.
  The summary exposes parsed, encoded, decoded and canonical-equal counts,
  round-trip fidelity, alphabet size, and SELFIES length statistics.
- The CSV is registered as a Generative AI artifact with operation provenance.
  Download reuses the Studio artifact broker: registry/download digest
  comparison, format validation, native Save As in Tauri, and the existing
  read-back verification where the native channel supports it.
- Missing RDKit or SELFIES dependencies are reported as typed HTTP 422 errors;
  malformed molecules remain visible rather than aborting the entire batch.

The route, generated OpenAPI contract, generated TypeScript schema, runtime-
narrowed service client, workflow panel and regression tests were added together.
The endpoint is bounded and synchronous; it does not enqueue a JobManager task
for a maximum of 50 short molecule strings.

### Regression and release evidence

Added API tests cover valid and invalid molecules, row retention, canonical
fidelity, CSV artifact download and SHA-256, input bounds, and typed missing-
dependency errors. Frontend tests cover the request payload, result display,
the 50-row guard, and verified artifact-save interaction.

**Verification boundary:** source changes are committed on
`feat/windows-selfies-codec-parity-2027-01-01`. Passing status is not claimed
until the PR's API/OpenAPI, frontend component, typecheck, production-build,
and Windows candidate MSI jobs have completed. A hosted Windows Server runner
still does not replace separate Windows 10/11 consumer-device acceptance.


## PK/PD quick-calculator parity — restore four missing arithmetic tools

The legacy Web Playground `PharmaCalcs` module exposes eleven quick calculators.
The installable Studio's `PKPDQuickCalculators` initially exposed four: renal
dose scaling, IV infusion/distribution, TDM trough adjustment, and a
dimension-aware unit converter. A source-level comparison identified four
additional tools that did not have an equivalent quick-calculator surface.

The existing PK/PD workflow already covers the Web quick-calculator AUC and
Emax/Hill topics through its stronger model/data path: NCA runs against the
user's actual concentration-time series and returns linear/log trapezoid AUC
plus terminal-phase diagnostics; the PD model calls the backend `/pkpd/pd`
route with the concentration grid, E0, Emax, EC50 and Hill coefficient.
Those capabilities were not duplicated as a second browser-side calculation.

### Restored in the installable Studio

- **Creatinine clearance (Cockcroft–Gault):** adult-only age input (18–120,
  integer), user-selected calculation weight, serum creatinine in mg/dL, and
  the standard or 0.85 correction factor. The card explicitly says this is
  not eGFR, does not select ideal/adjusted body weight, and is not a
  drug-specific dosing instruction.
- **Body surface area (Mosteller):** positive finite height in cm and weight
  in kg; output is m².
- **Loading and maintenance dose:** the loading-dose result explicitly
  assumes IV administration (F = 1); maintenance dose uses the selected
  bioavailability constrained to (0, 1]. The card states the one-compartment,
  linear-PK and unit-consistency assumptions.
- **Half-life ↔ elimination rate:** independent two-way conversion between
  t½ and ke using ln(2), with positive finite input validation.

The calculations remain in the existing PK/PD quick-calculator component and
publish their result rows through its existing `onResultsChange` contract,
so the workflow's current result/export path remains the owner. No duplicate
backend engine or separate persistence path was added.

### Deliberate clinical boundary

The legacy **Pediatric dose** calculator was not copied. A generic mg/kg
formula with a selectable adult cap and frequency is not a validated,
drug-specific pediatric dosing system: safe use requires the intended drug,
indication, age/weight context, maximum single/daily limits, frequency and a
traceable dosing reference. It remains deferred until those inputs and
source-of-truth safeguards can be designed and reviewed. The arithmetic-only
cards added here are not patient-specific treatment recommendations.

### Regression coverage

The PKPDQuickCalculators component suite now exercises Cockcroft–Gault
(including the 0.85 factor and refusal of under-18 input), Mosteller BSA,
loading/maintenance arithmetic with explicit IV/F assumptions, and both
half-life conversion directions, alongside the existing four calculator
tests. CI typecheck, Vitest, workflow result relay, and Windows installer
verification remain required before release acceptance.


## Datasets chemistry parity — bounded structure converter and 3D SDF writer

The legacy Web Chemistry Lab Structure Converter exposes three outputs:
canonical SMILES, canonical tautomer SMILES, and ETKDGv3 multi-conformer
SDF. The installed Datasets workflow already had REINVENT standardization,
canonical-tautomer passes and ligand preparation, but no dedicated user-facing
batch structure-output card with selectable conformer count and a reusable
registered SDF artifact.

### Windows Studio implementation

The new **Datasets → Clean → Molecular structure converter** card now offers:

- Canonical SMILES (.smi).
- Canonical tautomer SMILES (.smi).
- Deterministic ETKDGv3 3D multi-conformer SDF (.sdf) with a selectable
  conformer count (1–20), seed and canonical-tautomer toggle.
- One SMILES per line with an optional name; invalid input rows remain in the
  result table with row-specific errors.
- Explicit bounds: at most 30 molecules, 4,096 characters per SMILES,
  128 characters per name, 500 heavy atoms per generated molecule, 30 SDF
  models total and an 8 MiB registered artifact.
- MMFF optimization is preferred; UFF is attempted when MMFF does not converge.
  The response records non-convergence rather than presenting an unoptimized
  embedded conformer as an optimized structure.
- The output is registered with dataset-workflow provenance and SHA-256, then
  downloaded using the common artifact broker/native Tauri Save As path. No
  arbitrary output path or temporary Web bridge file is used.

The engine is implemented in pharmaml.chem.structures, with a bounded
FastAPI route, generated OpenAPI request DTO, runtime-narrowed chemistry
client, workflow panel and tests. Canonicalization is RDKit-based; the browser
does not duplicate any chemistry calculations.

### Parity boundary

The converter currently accepts a pasted SMILES list (with optional names).
The legacy Web Lab also parsed table/CSV and SDF text directly. The installed
Datasets workflow already imports CSV/SDF/MOL files through its general dataset
ingestion path, but direct drag/drop of a CSV/SDF file into this conversion
card is not claimed as complete parity in this pass. The conversion card is
not a replacement for REINVENT standardization, docking ligand preparation,
or a force-field/solvent-aware conformational sampling workflow.

### Regression coverage

Added API coverage for canonical SMILES, keto/enol tautomer normalization,
multi-conformer SDF record count, registered artifact digest, row errors,
input limits, session authentication and typed missing-RDKit errors. Frontend
coverage pins the Clean-stage mount, request options, maximum-row guard and
verified native save path. The chemistry route-inventory test and generated
OpenAPI contract were updated. CI and the Windows candidate MSI still provide
the required final evidence; no consumer-device acceptance is inferred from
source-level tests alone.


## Generative AI RL parity — restore editable corpus and optimizer controls

A further parameter-level comparison of the legacy Web `RLCard` and Windows
`GenerativePage` found that the Windows route client and Python API already
supported the full REINVENT-style request schema, but the UI exposed only
iterations, batch size, seed, Top-N and the prior selector. The UI sent
`smiles: null` and hard-coded the other optimizer parameters.

The Windows Generate → RL lane now:

- Reuses the existing **Define Starting Molecules** inline SMILES corpus when
  no session prior is selected and the corpus meets the workflow's five-row
  arming rule. It sends no inline corpus when a session prior is selected.
- Displays the active corpus source (selected session prior, inline corpus,
  built-in default corpus, or a dataset requiring prior training first).
- Adds a collapsed **Advanced RL parameters** section for prior epochs,
  sampling temperature, policy learning rate, prior-anchor weight, entropy
  bonus, replay buffer size, early-stopping patience, and maximum SMILES
  length.
- Uses schema-aligned bounds: 1–200 prior epochs, temperature >0.05–3,
  learning rate >0–1, anchor weight 0–10, entropy bonus 0–1, replay size
  1–1,024, patience 1–100, and maximum sequence length 10–256.
- Preserves the existing objective catalog, JobManager execution, progress
  reporting, leaderboard, and per-iteration curve. No new RL algorithm or
  backend request schema was introduced.

Defaults for the legacy Web optimizer knobs are retained where applicable:
2 prior epochs, temperature 0.9, learning rate 0.003, anchor weight 0.1,
entropy bonus 0.02, replay size 64, patience 5 and maximum SMILES length 120.
A selected registered prior takes precedence over the inline corpus; the UI
explicitly communicates that precedence.

Regression coverage extends the real-page RL lane test to assert the default
inline corpus is passed to the engine, selecting a session prior suppresses
the inline corpus, and all eight advanced controls render with the lane.


## Artifact integrity parity — validate molecular formats before native Save As

The new structure converter produces `.smi` and `.sdf` files, so the common
artifact broker now validates these formats before opening the native save
dialog:

- `.smi` / `.smiles`: fatal UTF-8 decoding and non-empty text.
- `.sdf`: fatal UTF-8 decoding, at least one completed record, an MDL
  `M  END` terminator for each record, and the four-character `$$$$` record
  separator.
- `.mol`: fatal UTF-8 decoding and the MDL `M  END` terminator.

The checks are lightweight format-integrity guards, not a second chemistry
parser. Actual structures are generated by RDKit in the Python backend.
Regression tests cover accepted valid SMI/SDF payloads and reject binary data,
missing SDF separators and missing MDL terminators before invoking Tauri.
