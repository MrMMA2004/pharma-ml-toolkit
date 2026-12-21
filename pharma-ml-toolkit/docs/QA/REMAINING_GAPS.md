# Remaining Gaps — Part 31

Date: 2026-12-21. This file lists what is still open after this round. It does
not mark unverified work as PASS.

## Resolved Since the First Part-31 Pass

- **Frontend dependencies installed** with `npm ci` (217 packages) from the
  lockfile.
- **Frontend typecheck and production build pass** (`npm run typecheck`,
  `npm run build`).
- **Bacteriology DemoDataSection tests pass**: the shared `DemoDataSection`
  unit/i18n tests and the Bacteriology page tests pass, including a new page
  test pinning the `bacteriology-amr` workflow tag and catalog row.
- **Bacteriology overview checked in a browser**: the Demo data card listed
  `Bacteriology & AMR demo cohort (synthetic)`, Preview showed the raw head
  (`16 rows × 13 columns`), there was no horizontal overflow at the 500 px
  preview viewport, and no application page errors occurred.
- **Full frontend Vitest suite passed**: 296 test files, 2051 tests, after
  fixing 4 failures (missing artifact content-type guard in the shared stage
  visualization block, artifact preview mock in the Datasets i18n lane, and
  duplicate shared/RSM figure and artifact assertions).
- **Producer-operation-level stage inventory added**: the generator now
  enumerates 147 producer operations across the 110 stages, each with workflow,
  stage, operation, input form, backend routes, artifact owner, and supported
  formats. All 106 computational producers are `PASS`; 4 introduction stages
  are `NOT_APPLICABLE`; `PARTIAL` is 0.
- **Shared serializer and DOM-order tests added**:
  `StageVisualizationDownload.serializers.test.tsx` covers all six table
  formats, HTML report, artifact download/cancel/retry/error, workflow-artifact
  fallback, and producer → Visualization → Download DOM order. Focused run:
  2 files, 35 tests passed with the WorkflowShell suite.

## High Priority

1. **Reviewed upstream Skills update** — Superpowers upstream moved from the
   pinned v7.0.2 (`22f0b46`) to v7.1.0 (`522986d`), 42 changed files under
   `skills/`, MIT unchanged. ECC upstream moved from pinned `4adeee67` to
   `2cf567c0`. Neither pin was updated; a reviewed apply round is needed.
2. **Meeko-dependent test not verified** — `tests/api/test_samples.py::
   test_docking_ligand_preparation_over_the_demo_library` fails here because
   Meeko is not installed (422 dependency error). Install the docking extras
   and rerun.
3. **Backend stage format test not re-executed** — `tests/test_viz.py` failed
   collection in the current temporary pytest venv because `matplotlib` is not
   installed. The source test remains referenced as backend format evidence;
   rerun it in an environment with the visualization extras installed.

## Medium Priority

4. **Notebook outputs and prose** — `examples/*.ipynb` executed outputs and
   some markdown count text still describe the pre-remediated data (for
   example 185 cell-line rows, 10 ligand rows). Code cells load the shipped
   files; the notebooks were not re-executed here.
5. **Not-applicable justifications** — `Introduction` stages carry a general
   NOT_APPLICABLE justification; individual informational cards were not
   reviewed one by one.
6. **Full browser/Playwright QA sweep** — `frontend/scripts/qa-smoke.mjs`
   across all ten workspaces and widths 375/768/1440, with axe checks, remains
   unrun in this sandbox. Local Playwright Chromium cannot launch because
   `libglib-2.0.so.0` is missing; the completed browser check used the cloud
   preview browser and covered only the Bacteriology overview.

## Environment / Platform Blockers

7. **Native Windows / Tauri** — EXE/MSI install, save dialogs, WebView2, and
   Tauri compile/runtime checks require a Windows runner or self-hosted runner;
   not run here.
8. **Live WebSocket stream in local dev browser** — the cloud preview proxy
   returned 404 on the WebSocket `/api/v1/events` handshake, so the page showed
   `reconnecting the live event stream`. REST lanes worked. Verify the live
   stream in a local Chromium session once the system libraries are available.
9. **GitHub Actions** — workflow results for this branch were not inspected
   from this sandbox.
10. **Agent CLI runtime** — Codex, Claude Code, Cursor, and Gemini CLIs are
    not installed; Skills adapter configuration is tested, runtime invocation
    is not.
11. **External security tools** — semgrep, gitleaks, osv-scanner, and bandit
    are not installed; the Skills audit used its stdlib checks.
