# Remaining Gaps — Part 31

Date: 2026-12-21. This file lists what is still open after this round. It does
not mark unverified work as PASS.

## High Priority

1. **Producer-operation-level stage inventory** — the stage coverage matrix is
   stage-level (110 stages across 10 workspaces). A navigation stage can hold
   multiple independent operations, input forms, or async jobs; those are not
   yet enumerated per producer. All computational stages therefore remain
   `PARTIAL` in `STAGE_COVERAGE_STATUS.json`.
2. **Frontend verification not run here** — frontend dependencies were not
   installed, so Vitest component/DOM-order tests and
   `frontend/scripts/qa-smoke.mjs` were not executed. The new
   `DemoDataSection` in `BacteriologyPage.tsx` has not been typechecked or
   viewed in a browser in this environment.
3. **Reviewed upstream Skills update** — Superpowers upstream moved from the
   pinned v7.0.2 (`22f0b46`) to v7.1.0 (`522986d`), 42 changed files under
   `skills/`, MIT unchanged. ECC upstream moved from pinned `4adeee67` to
   `2cf567c0`. Neither pin was updated; a reviewed apply round is needed.
4. **Meeko-dependent test not verified** — `tests/api/test_samples.py::
   test_docking_ligand_preparation_over_the_demo_library` fails here because
   Meeko is not installed (422 dependency error). Install the docking extras
   and rerun.

## Medium Priority

5. **Notebook outputs and prose** — `examples/*.ipynb` executed outputs and
   some markdown count text still describe the pre-remediation data (for
   example 185 cell-line rows, 10 ligand rows). Code cells load the shipped
   files; the notebooks were not re-executed here.
6. **AMR demo sample frontend check** — the AMR demo CSV/catalog entry is
   backend-verified; the Bacteriology overview `DemoDataSection` rendering
   needs Vitest/browser confirmation.
7. **Stage-level serializer tests** — shared `StageVisualizationDownload`
   format/artifact/cancellation behavior needs explicit tests per workflow
   producer (only backend format routes and existing artifact layers were
   inspected here).
8. **Not-applicable justifications** — `Introduction` stages carry a general
   NOT_APPLICABLE justification; individual informational cards were not
   reviewed one by one.

## Environment / Platform Blockers

9. **Native Windows / Tauri** — EXE/MSI install, save dialogs, WebView2, and
   Tauri compile/runtime checks require a Windows runner or self-hosted runner;
   not run here.
10. **GitHub Actions** — workflow results for this branch were not inspected
    from this sandbox.
11. **Agent CLI runtime** — Codex, Claude Code, Cursor, and Gemini CLIs are
    not installed; Skills adapter configuration is tested, runtime invocation
    is not.
12. **External security tools** — semgrep, gitleaks, osv-scanner, and bandit
    are not installed; the Skills audit used its stdlib checks.
