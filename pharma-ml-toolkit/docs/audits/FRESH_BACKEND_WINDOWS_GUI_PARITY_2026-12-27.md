# Fresh Backend-to-Installed-Windows-Studio Audit

**Audit date:** 2026-12-27  
**Baseline:** repository `main` source tree, inspected independently for this audit  
**Implementation branch:** `audit/backend-windows-gui-parity-2026-12-27`  
**Pull request:** #93 — https://github.com/MrMMA2004/pharma-ml-toolkit/pull/93

## Audit objective

Determine, from the current source rather than prior status reports, whether the Python backend is:

1. syntactically valid and fully inventoried;
2. reachable from the supported FastAPI/Tauri runtime where it is intended to be used;
3. included in the frozen PyInstaller sidecar with its package resources;
4. exposed through the installed Studio API and React workspace where the capability is marked integrated; and
5. present and launchable in the actual Windows MSI installation.

This audit treats the installable product as the React + TypeScript frontend, Tauri host, and local frozen Python sidecar. A source-tree test or a successful PyInstaller build alone is not considered proof of installed-GUI parity.

## Fresh source inventory

The new `tools/backend_gui_installability_audit.py` starts from `src/pharmaml` and independently:

- enumerates every Python file and module;
- parses each Python file with the Python AST parser and records syntax errors;
- records each file's SHA-256, byte size, physical/non-empty/comment line counts, class/function counts, and import-statement counts;
- builds a static internal-import graph and reports modules outside the graph reachable from the API package;
- inventories non-Python package resources;
- reads the committed OpenAPI contract and cross-references operations with statically detected frontend API call sites;
- traces frontend imports from Studio pages and records which pages reach each detected API caller.

The current implementation-branch Git tree contains **408 Python files** under `src/pharmaml`, **42 Python files** in the API route directory (including helper modules), and **522 TypeScript/TSX/JavaScript source files** under the Studio frontend. The runtime report recalculates its counts from the checked-out tree, so these numbers are a snapshot, not hard-coded acceptance values.

The JSON output is intended to be retained as CI evidence, not treated as a hand-edited summary.

## Runtime and installability checks

| Layer | Required check | Evidence mechanism |
|---|---|---|
| Source | Every `src/pharmaml/**/*.py` file is inventoried and AST-parsed | `tests/test_backend_gui_installability.py` |
| API assembly | Every module declaring an `APIRouter` is imported and mounted by the production API router | AST regression test |
| Capability metadata | Every integrated capability points to real backend/frontend sources; frontend sources are reachable from Studio pages | `tests/test_backend_gui_installability.py`, `tests/test_capability_registry.py` |
| Frozen module inventory | Every source module is explicitly included in PyInstaller hidden imports | `backend_inventory.py`, `pharmaml_backend.spec` |
| Frozen runtime imports | The installed sidecar imports every inventoried backend module using `importlib.import_module` | `backend_entry.py --module-inventory-probe` |
| Package resources | Every discovered package resource resolves through `importlib.resources` in the frozen sidecar | Frozen module-inventory probe |
| Required feature probes | Required feature-matrix imports and declared assets execute/check inside the frozen runtime | `frozen_feature_probe.py --dist` |
| Sidecar protocol | Handshake, health, security, and shutdown behavior | `packaging/windows/verify_sidecar.py` |
| Windows installer | Build the MSI, install it silently, locate the installed host and sidecar, run the installed-sidecar checks | Windows CI MSI lane |
| GUI lifecycle | Launch the installed Tauri host, observe backend sidecar startup, close the host, and verify no orphan backend remains | Windows CI MSI lane |
| Evidence retention | Preserve the generated source/installability JSON and installer metadata | `backend-gui-installability-windows` CI artifact |

## Capability registry correction

The fresh source-to-UI comparison exposed capability metadata that still described retired Qt/WinUI surfaces or legacy-only modules as if they were the supported desktop implementation. The registry now distinguishes backend and frontend implementation references, including explicitly frontend-only capabilities. The FastAPI capability response and TypeScript client were updated to carry nullable backend/frontend source references and a typed list of public API symbols.

The current Studio host is Tauri. References in the affected backend runtime documentation were aligned with that architecture. This does not claim that every Python-library capability has a Studio screen: non-integrated capabilities retain an explicit status and limitation.

## CI findings and current verification boundary

The first real Windows MSI installation attempt reached the installer step but failed with Windows Installer exit code **1619** because the workflow passed a repository-relative MSI path to `msiexec`. The workflow was corrected to resolve the MSI to an absolute path before installation. The same run exposed a brittle test expecting the old `windows-latest` runner label after the job was pinned to `windows-2022`; the test was updated to match the pinned runner and Tauri MSI build command.

Those corrections require a fresh CI execution before they can be marked passed. A prior CI run also showed the source/frontend contract suite's single runner-label assertion failure; the remaining jobs in that run, including Python 3.10/3.11/3.12, API surface, Studio Playwright, Windows bundled-engine smoke, and docking integration, passed at that earlier commit. These results are historical and are not represented as a pass for the latest branch head.

## What this audit does not claim

- Importing a module executes module-level initialization; it does **not** execute every function or every branch in that module.
- Static API-call matching is a source-level cross-reference, not proof that every UI interaction succeeds end-to-end.
- A successful MSI install and host/sidecar launch do not replace manual click-through of every workflow, scientific validation against representative datasets, hardware-specific checks, or a long-duration soak test.
- The final pass status remains pending until the corrected workflow completes on the latest branch head and produces the installed-MSI evidence artifact.

## Acceptance rule

Do not mark backend-to-installed-GUI parity complete, merge this PR, or publish a release solely because the source inventory passes. Completion requires a green latest-head Windows MSI job, a zero-failure installed module/resource inventory, a passing frozen feature probe, successful sidecar protocol checks, and successful GUI/sidecar lifecycle verification.

## Follow-up acceptance work (2026-12-27)

### Installed WebView2 GUI path

The Windows MSI job now launches the installed Tauri host with an isolated WebView2 user-data directory and a temporary loopback-only CDP port. The acceptance runner uses Playwright connectOverCDP to attach to that installed WebView2 instance; it does not start Vite or substitute the source-tree frontend.

The installed-GUI runner now performs these real UI and scientific checks:

- navigates all ten installed Studio workspaces;
- loads a repository-provided Datasets sample through the visible confirmation step, then opens Inspect and verifies its preview, visualization panel, and CSV download surface;
- selects the repository's `qsar-regression` sample through Demo Data and drives the Imported dataset StatPlots lane in the installed Visualization workspace;
- executes all six imported-dataset StatPlots kinds — Box, Histogram, ECDF, Regression, Pair Grid, and Clustermap — through the visible selectors, the aligned `/datasets/{id}/columns` data path, the Generate action, and the Inspect result; it asserts a positive result point/cell count for every kind;
- computes RDKit descriptors for valid and invalid SMILES, checks the ethanol MolWt reference (46.0700 g/mol), and verifies invalid-row reporting;
- generates a 2 × 2048 Morgan fingerprint matrix and checks the rejected-SMILES count;
- exports the computed fingerprint frame through the native Windows Save As dialog, then reads the saved CSV back and compares its size and SHA-256 with both the automation evidence and Studio's displayed digest;
- runs the installed PK/PD two-compartment ODE workflow through its visible model/event controls, verifies the declared C2 concentration output and NCA summary, and repeats this ODE calculation every ten minutes during the soak;
- runs a 45-minute soak with navigation every 30 seconds, descriptor/fingerprint work every five minutes, and ODE work every ten minutes, sampling every 10 seconds;
- records host, backend and WebView2 private bytes, working set, CPU time, handles, threads, JavaScript heap, system CPU percentage, total RAM, and free RAM;
- fails on missing host/sidecar/WebView2 processes, page errors, API 422/5xx responses, configured memory limits, or excessive private-memory growth;
- uploads the machine-readable acceptance report with the MSI installation log and frozen backend inventory.

The native save-dialog automation, six-kind imported-dataset StatPlots path, and PK/PD ODE acceptance path are implemented, but are not accepted as passed until the corrected latest-head Windows job completes and the evidence artifact is inspected. Remaining specialized GUI execution gaps include Machine Learning, Deep Learning, Generative AI, Molecular Docking, Molecular Dynamics, and Bacteriology & AMR, plus Visualization's interactive, table-export, and HTML-report families.

### Semantic line-by-line review ledger

The file backend-semantic-review-ledger.json now pins all 408 Python backend source files by Git blob SHA. Every entry starts as not_reviewed. The protocol file BACKEND_SEMANTIC_REVIEW_PROTOCOL.md defines line-range coverage, semantic dimensions, finding evidence, review invalidation on source changes, and the completion gate. This is a tracking mechanism only; it is not evidence that the 408 files have been semantically reviewed.

The current main-based review branch records 4/408 files with complete line coverage (3 reviewed without findings; 1 reviewed with a finding). The 329-line `api/__init__.py` review found that unhandled 500 responses bypassed the user middleware stack and lost correlation, nosniff, and trusted-origin CORS headers. The remediation and regression test are in draft PR #102; execution is pending CI.

### Current acceptance status

The follow-up CI changes are committed, and the audit branch has a push trigger so that a new Windows run can be created from the current revision. Do not mark the MSI, installed WebView2, or 45-minute soak acceptance as passed until the Windows workflow finishes successfully on the exact current commit and its JSON evidence artifact is inspected.

Remaining work includes semantic review of every ledger entry, full API/request/response-to-Studio contract mapping, independent scientific input/output tests in each remaining specialized workflow, inspection of a successful native save-dialog evidence artifact, GPU-capable hardware behavior, and soak testing on representative end-user hardware.
