# QA and audit documents — where to start

This folder holds the test, audit and release records. It is large on
purpose: every round keeps its evidence. This page is the way in.

## Start here (current state)

| Document | What it gives you |
| --- | --- |
| [COMPREHENSIVE_CURRENT_STATE_AUDIT.md](COMPREHENSIVE_CURRENT_STATE_AUDIT.md) | The current-state audit and its open findings |
| [DEFECT_REGISTER.md](DEFECT_REGISTER.md) | The defect ledger with status per row |
| [MASTER_TEST_PLAN.md](MASTER_TEST_PLAN.md) | The test plan and the gates it maps |
| [AUTOMATED_TEST_MATRIX.md](AUTOMATED_TEST_MATRIX.md) | Which automated lane covers what |
| [BLOCKED_TESTS_AND_SOLUTIONS.md](BLOCKED_TESTS_AND_SOLUTIONS.md) | Tests that cannot run here, and why |
| [PERFORMANCE_BASELINES.md](PERFORMANCE_BASELINES.md) | Measured performance baselines |
| [CI_AND_ALERT_TRIAGE_R478.md](CI_AND_ALERT_TRIAGE_R478.md) | CI failures, code-scanning alerts, the path guards |
| [STAGE_LEVEL_VISUALIZATION_DOWNLOAD_MATRIX.md](STAGE_LEVEL_VISUALIZATION_DOWNLOAD_MATRIX.md) | Stage-level Visualization + Download matrix (generated; check with `tools/build_stage_coverage.py --check`) |
| [STAGE_COVERAGE_STATUS.json](STAGE_COVERAGE_STATUS.json) | Machine-readable stage/producer coverage status |
| [ARTIFACT_FORMAT_SUPPORT_MATRIX.md](ARTIFACT_FORMAT_SUPPORT_MATRIX.md) | Actual backend figure/table/report formats and integrity rules |
| [DEMO_DATA_SCIENTIFIC_QA.md](DEMO_DATA_SCIENTIFIC_QA.md) | Demo-data scientific audit, remediation, and evidence |
| [STAGE_LEVEL_VISUALIZATION_TEST_REPORT.md](STAGE_LEVEL_VISUALIZATION_TEST_REPORT.md) | What was and was not verified this round |
| [PROJECT_REMEDIATION_REPORT.md](PROJECT_REMEDIATION_REPORT.md) | Defects fixed this round with root cause and evidence |
| [REMAINING_GAPS.md](REMAINING_GAPS.md) | Honest open items after this round |
| [WINDOWS_GUI_PARITY_REVIEW_2026-12-29.md](WINDOWS_GUI_PARITY_REVIEW_2026-12-29.md) | Source-based parity review of the legacy Playground, PySide Studio, Web GUI and uploaded code against the installable Windows GUI |

## Security

| Document | What it gives you |
| --- | --- |
| [THREAT_MODEL.md](THREAT_MODEL.md) | Assets, actors and trust boundaries |
| [SECURITY_AUDIT.md](SECURITY_AUDIT.md) | The security review |
| [SECURITY_REMEDIATION_REGISTER.md](SECURITY_REMEDIATION_REGISTER.md) | Remediation rows and their status |
| [PENETRATION_TEST_PLAN.md](PENETRATION_TEST_PLAN.md) | The penetration-test plan |
| [PENETRATION_TEST_REPORT.md](PENETRATION_TEST_REPORT.md) | The penetration-test results |

## Windows, installer and release

| Document | What it gives you |
| --- | --- |
| [WINDOWS_TEST_MATRIX.md](WINDOWS_TEST_MATRIX.md) | The Windows test matrix |
| [WINDOWS_VALIDATION_GUIDE.md](WINDOWS_VALIDATION_GUIDE.md) | How to run the Windows checks |
| [CLEAN_MACHINE_INSTALL_CHECKLIST.md](CLEAN_MACHINE_INSTALL_CHECKLIST.md) | The clean-machine install steps |
| [RELEASE_ACCEPTANCE_REPORT.md](RELEASE_ACCEPTANCE_REPORT.md) | Release acceptance evidence |
| [RELEASE_BLOCKERS.md](RELEASE_BLOCKERS.md) | What still blocks a release |

## History (read only when you need the trail)

Files named `ROUND_*`, `*_R4xx.md`, `BACKEND_AUDIT.md`, `FRONTEND_AUDIT.md`,
`FINAL_AUDIT_SUMMARY.md`, `COMPREHENSIVE_REPOSITORY_AUDIT.md` and
`FULL_REPOSITORY_AUDIT.md` are round records. They describe the tree as it
was at that round. Do not treat them as the current state. The current
state is the section above, plus `pharma-ml-toolkit/docs/INDEX.md` for the
module surface.

## Adding a document

1. Put the round number in the file name or the title.
2. Add one line to the right table above.
3. If the document replaces an older one, say so at the top of both files.
