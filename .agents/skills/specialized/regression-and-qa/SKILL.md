---
name: regression-and-qa
description: "Use when planning or running PharmaML unit, integration, API, frontend, browser, scientific workflow, or cross-platform regression tests, including targeted Vitest, pytest, unittest, Playwright QA smoke, and Windows packaging checks. Do not use to waive failing tests or to claim coverage from code inspection alone."
license: MIT
compatibility: "PharmaML repository; Python 3.10+; uses repository tools and optional science dependencies"
metadata:
  source: pharma-ml-custom
  category: specialized
  version: "1.0.0"
  owner: pharma-ml-engineering
---

# Regression and QA

A test claim needs fresh output. Focus on the smallest check covering the
change, then widen only where risk demands it.

## Test Lanes

| Lane | Command (from repo root) | Notes |
|---|---|---|
| Python toolkit | `python3 -m pytest pharma-ml-toolkit/tests/<file>.py -q` | Needs core deps; frontend untouched by root Next app |
| API | `python3 -m pytest pharma-ml-toolkit/tests/api/<file>.py -q` | Check `tests/api/` fixtures |
| Frontend unit | `cd pharma-ml-toolkit/frontend && npx vitest run <file>` | Vitest; full suite can be slow |
| Frontend build | `cd pharma-ml-toolkit/frontend && npm run build` | Required for frontend changes |
| QA smoke | `cd pharma-ml-toolkit/frontend && npm run qa:smoke -- --url <url>` | Needs backend + Vite |
| Root web | `npm run lint`, `npm run build` in root | Next.js 16 rules in `AGENTS.md` |
| Root Python | `python3 -m unittest discover -s tests -p 'test_*.py'` | Stdlib landing-page checks |
| Windows release | `pharma-ml-toolkit/packaging/windows/build_windows.ps1` / workflows | Report untested when no Windows host |

## Procedure

1. Identify changed behavior and the production line that would fail if the
   change were reverted.
2. Build a test matrix: unit, integration/API, frontend, scientific, browser,
   desktop/cross-platform. Mark each row run, passed, failed, or skipped.
3. Run the focused test first. Read full output and exit code.
4. When a test fails, reproduce, fix the cause, and re-run that check. Do not
   weaken assertions or hide errors.
5. For full-suite timeouts or missing optional libraries, record the limitation
   and run the largest relevant subset.
6. Report only observed results; distinguish skipped, blocked, and untested.

## Required Output

- Test matrix with commands and observed result.
- Regression results and failed test names.
- Coverage gaps and verified fixes.
- Exact unrun checks with reason.

## Verification

- Exit codes and pass/fail counts copied from fresh output.
- No success claim without a matching command run.
