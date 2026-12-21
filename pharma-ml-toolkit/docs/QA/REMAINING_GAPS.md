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

## High Priority

1. **Producer-operation-level stage inventory** — the stage coverage matrix is
   stage-level (110 stages across 10 workspaces). A navigation stage can hold
   multiple independent operations, input forms, or async jobs; those are not
   yet enumerated per producer. All computational stages therefore remain
   `PARTIAL` in `STAGE_COVERAGE_STATUS.json`.
2. **Reviewed upstream Skills update** — Superpowers upstream moved from the
   pinned v7.0.2 (`22f0b46`) to v7.1.0 (`522986d`), 42 changed files under
   `skills/`, MIT unchanged. ECC upstream moved from pinned `4adeee67` to
   `2cf567c0`. Neither pin was updated; a reviewed apply round is needed.
3. **Meeko-dependent test not verified** — `tests/api/test_samples.py::
   test_docking_ligand_preparation_over_the_demo_library` fails here because
   Meeko is not installed (422 dependency error). Install the docking extras
   and rerun.

## Medium Priority

4. **Notebook outputs and prose** — `examples/*.ipynb` executed outputs and
   some markdown count text still describe the pre-remediated data (for
   example 185 cell-line rows, 10 ligand rows). Code cells load the shipped
   files; the notebooks were not re-executed here.
5. **Stage-level serializer tests** — shared `StageVisualizationDownload`
   format/artifact/cancellation behavior needs explicit tests per workflow
   producer (only backend format routes and existing artifact layers were
   inspected here).
6. **Not-applicable justifications** — `Introduction` stages carry a general
   NOT_APPLICABLE justification; individual informational cards were not
   reviewed one by one.
7. **Full frontend test and browser QA sweep** — the full frontend Vitest
   suite, `frontend/scripts/qa-smoke.mjs` across all ten workspaces and widths
   375/768/1440, and axe checks remain unrun in this sandbox. Local Playwright
   Chromium cannot launch because `libglib-2.0.so.0` is missing; the completed
   browser check used the cloud preview browser and covered only the
   Bacteriology overview.

## Environment / Platform Blockers

8. **Native Windows / Tauri** — EXE/MSI install, save dialogs, WebView2, and
   Tauri compile/runtime checks require a Windows runner or self-hosted runner;
   not run here.
9. **Live WebSocket stream in local dev browser** — the cloud preview proxy
   returned 404 on the WebSocket `/api/v1/events` handshake, so the page showed
   `reconnecting the live event stream`. REST lanes worked. Verify the live
   stream in a local Chromium session once the system libraries are available.
10. **GitHub Actions** — workflow results for this branch were not inspected
    from this sandbox.
11. **Agent CLI runtime** — Codex, Claude Code, Cursor, and Gemini CLIs are
    not installed; Skills adapter configuration is tested, runtime invocation
    is not.
12. **External security tools** — semgrep, gitleaks, osv-scanner, and bandit
    are not installed; the Skills audit used its stdlib checks.
