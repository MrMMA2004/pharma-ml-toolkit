# CI Recovery Runbook

1. Capture workflow, run ID, job, step, error text.
2. Check trigger branch and permissions before editing workflow files.
3. Reproduce locally from the job's working directory and runtime version.
4. Inspect lock/requirements drift before code changes.
5. Windows-only steps: mark local validation vs CI-confirmed.
6. Re-run the smallest failing command and record exit code.
7. Re-check workflow contract tests:
   `test_ci_trigger_contract.py`, `test_security_supply_chain.py`,
   `test_ci_local_mirrors_workflow.py`.
