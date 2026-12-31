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

- Hosted Studio frontend test/typecheck/build gates must pass on the final PR
  head.
- The installed MSI must be rebuilt and exercised under WebView2, including
  Dataset Registry loading, dataset selection, aligned-column extraction,
  Standard InChI reconciliation, and dataset-source immutability.
- Reconciliation above 500 records per side is not included in this change.
  A future full-library operation should use a bounded managed job with
  checkpoint/cancellation and a complete provenance record, not raise the
  synchronous API cap without resource analysis.
- The legacy name-only table comparison / annotation utilities are still a
  separate potential UI task. If reintroduced, they must be explicitly
  labelled as metadata-key operations and must never overrule canonical
  molecular identity.
