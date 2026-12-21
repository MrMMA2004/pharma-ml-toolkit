# Project Remediation Report — Part 31 Remaining Scope

Date: 2026-12-21. This report records the concrete remediation executed in this
round for the remaining parts of MASTER_PROMPT part31: Demo Data scientific
audit, stage-coverage evidence, and Skills upstream review. Earlier commits on
the branch already delivered the shared stage Visualization + Download block
(`3f47aa91`, `8d9f2ce2`, `84086a0d`), QA smoke and dependency follow-ups
(`e7482de2`, `868b1206`), and the cross-agent Skills ecosystem
(`ad7c5549`, `a2645aac`); their claims are not re-asserted here without fresh
verification.

## Defects Fixed This Round

| ID | Affected component | Original behavior | Root cause | Fix | Verification |
|---|---|---|---|---|---|
| D-31-01 | `examples/data/qsar_classification.csv` + generator | 420 rows shared 3 SMILES; descriptors unrelated to structures; catalog said binary while labels were 3 classes | Notebook-era synthetic table never computed chemistry from structures | New deterministic RDKit molecule library + real descriptors + explicit synthetic label rule; catalog text corrected | `tools/build_example_data.py --check`; `tests/test_database_audit.py`; `tests/test_data_provenance.py` |
| D-31-02 | `examples/data/walkthrough_compounds.csv` | 180 rows shared 12 SMILES with contradictory labels | Same legacy resampling design | 180 unique RDKit molecules, 6 structure-derived descriptors, one consistent synthetic label per structure | Same checks; unique-molecule assertions |
| D-31-03 | `examples/data/cellline_screen.csv` + expression | 185 rows / 23 lines / 11 tissues, no AUC, planted issues in default file; generator describes 24 lines + AUC | Shipped notebook extract diverged from shared generator | Clean 192-row 24-line generator output with LN_IC50 + AUC; expression regenerated for 24 lines; planted issues moved to `tests/data/audit_cellline_screen_issues.csv` | `test_database_audit.py`, `test_cellline_examples.py`, builder `--check` |
| D-31-04 | `examples/data/ligand_library.csv` | Default docking library contained `not_a_smiles` and an empty SMILES | Audit negatives lived in workflow-ready file | Clean 8-valid-ligand file; malformed rows moved to `tests/data/audit_ligand_library_invalid.csv` | Builder checks, database audit, samples catalog/manifest |
| D-31-05 | `examples/data/selection_metadata.json` | `method` was empty | Builder did not pass the ranking method label | `select_top_features(..., method="variance")`; regenerated file | Builder verify pin `method == variance` |
| D-31-06 | Sample catalog + Bacteriology/AMR demo data | No AMR sample entry or workflow tag; no demo data entry point in the Bacteriology overview | Samples lane predated the tenth workspace | Added synthetic `amr_demo_cohort.csv` (16 rows, `SYNTHETIC_DEMO`), catalog entry, workflow tag, and `DemoDataSection` in the overview | Samples packaging load test; backend catalog tests; `npm ci`, `npm run typecheck`, `npm run build`, Bacteriology + DemoDataSection Vitest suites, and browser check of the overview Demo data card with Preview (`16 rows × 13 columns`) |
| D-31-07 | Stage coverage evidence | No machine-readable producer/stage matrix or drift guard | Documentation only in round reports | Added `tools/build_stage_coverage.py`, generated `STAGE_COVERAGE_STATUS.json` + `STAGE_LEVEL_VISUALIZATION_DOWNLOAD_MATRIX.md`, and `tests/test_stage_coverage.py` | Generator `--check`; coverage test |
| D-31-08 | Skills gaps | No PharmaML skill covered stage visualization, export pipeline, or demo-data validation specifically | Existing 54-skill registry had generic lanes only | Added `stage-visualization`, `export-pipeline`, `demo-data-validation` SKILL.md files, `CUSTOM_META`, conditionals, related links; regenerated registry/lock/adapters | `scripts/validate-skills.py` exit 0 (57 active skills, 57 registry entries, 24 ecosystem tests OK) |
| D-31-09 | Stage operation inventory and serializer evidence | Stage coverage matrix was stage-level (110 rows) with all 106 computational stages `PARTIAL`; no producer-operation enumeration or serializer/format tests | Navigation stages can own multiple operations, and the shared block's serializer/lifecycle contract lacked dedicated frontend tests | Enumerated 147 producer operations with workflow, stage, operation, input form, backend routes, artifact owner, and supported formats in `tools/build_stage_coverage.py`; added `StageVisualizationDownload.serializers.test.tsx` covering six table formats, HTML report, artifact download/cancel/retry/error, fallback, and DOM order; guarded with `tests/test_stage_coverage.py` | `build_stage_coverage.py --check` exit 0 (106 `PASS`, 0 `PARTIAL`, 4 `NOT_APPLICABLE`); `pytest tests/test_stage_coverage.py` 5 passed; focused Vitest 2 files/35 tests passed; full frontend Vitest suite passed 296 files/2051 tests; `npm run typecheck` exit 0 |

## Upstream Skills Review

- Ran the controlled fetch check for both pinned collections:
  - Superpowers pinned `22f0b463e7a5e579904dd6211a520321035526f7` verified in a
    temporary clone; upstream HEAD/v7.1.0 is
    `522986dabe61efd8bee711a6ffe30df679cf6195`.
  - ECC pinned `4adeee6732a12d1540f49a4d50a38ce8c97f9a53` verified; upstream
    HEAD is `2cf567c031dc11b42375b90924b6bbeed6bed43e`.
- Reviewed the Superpowers `v7.0.2..v7.1.0` diff: 42 changed files under
  `skills/` (including new/updated helper scripts and worktree/task-brief
  scripts), no license change (MIT unchanged). Decision: keep the v7.0.2 pin
  for now; the update is not applied blindly and is left for a reviewed apply
  round with the existing manual diff/security review. No pinned content was
  modified.
- Full analysis and provenance remain in `docs/skills/UPSTREAM_SOURCES.md`.

## Unresolved Items

See `REMAINING_GAPS.md`. Key items: full cross-workspace browser/Playwright
QA execution (local Chromium system libraries are missing; the full frontend
Vitest suite, focused Bacteriology DemoDataSection tests, and overview browser
check passed), live WebSocket stream over the local dev proxy, native Windows
save/Tauri tests, Meeko-dependent docking test, notebook output refresh, and a
reviewed upstream Superpowers update.
