---
name: ci-cd-recovery
description: "Use when diagnosing or fixing GitHub Actions failures in PharmaML: Python/pytest installs, Node/Vitest/build lanes, Windows packaging/NSIS, release workflows, artifacts, workflow contracts, or supply-chain scans. Do not claim a CI failure is fixed without checking the actual run result or local equivalent. Do not use for local-only code changes that do not involve CI."
license: MIT
compatibility: "PharmaML repository; Python 3.10+; uses repository tools and optional science dependencies"
metadata:
  source: pharma-ml-custom
  category: devops
  version: "1.0.0"
  owner: pharma-ml-engineering
---

# CI/CD Recovery

Workflow files are contracts. Read the failing job log and reproduce the
smallest failing step locally.

## Workflows

- `.github/workflows/ci.yml`: NSIS hook syntax, GitHub page, Studio frontend
  (Node 22, type generation, build, Vitest), Studio E2E, Python lanes
  (3.10/3.11/3.12), Windows engine smoke/integration, generative SA,
  scikit-learn compatibility, chemistry/docking, MD, API, web, Docker, wheel,
  doctest.
- `.github/workflows/security-scan.yml`: weekly pip-audit, npm audit, supply
  chain guard.
- `.github/workflows/windows-release.yml`, `release.yml`,
  `windows-install-smoke.yml`, `uninstaller-matrix.yml`: packaging/release.
- `.github/workflows/skills-validate.yml`: Skills structure, licenses, router
  tests, security audit.

## Procedure

1. Record workflow, run ID, job name, failing step, and exact error lines.
2. Reproduce locally with the same working directory, Python/Node version,
   and locked dependency install. Do not upgrade pinned dependencies to hide
   the problem.
3. Classify the failure: workflow YAML, dependency resolution, lock drift,
   test environment, platform-specific path/shell, missing artifact, or real
   code defect.
4. Apply the smallest fix. Keep existing trigger scopes and permissions unless
   the task explicitly changes them.
5. Re-run the same local command. If CI-only (Windows runner, hosted hardware),
   state that the fix is validated locally/documented but not CI-confirmed.
6. Check artifact names, upload/download paths, and release checksum steps.

## Required Output

- Failing run/job evidence and root cause.
- Local reproduction command and result.
- Fix description, files changed, and remaining CI-only risk.
- Status: confirmed fixed / locally verified / blocked.

## Verification

- Local equivalent command exits as expected.
- Never report a blocked GitHub Actions run as resolved without a new run.
