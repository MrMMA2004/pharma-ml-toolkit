# Skill Evaluation

Evaluation is deterministic: no LLM judge is required. The router validator
computes selection accuracy over explicit cases and registry examples.

## Method

- 14 task cases cover bug fix, backend feature, architecture change, security
  review, testing, scientific ML, cheminformatics, integration debugging,
  Windows release, docs only (text and files), full audit, unrelated UI-only,
  and no-match.
- 54 registry skills each have at least one positive and one negative example;
  positive examples must select the skill, negative examples must not.
- 2 conflict cases verify lower-priority alternatives are suppressed.
- 1 explicit negative invocation checks "do not use ..." suppression.
- 8 simulated professional tasks check useful plans and docs-only minimalism
  (table below is the exact observed output).

## Run

```bash
python3 .agents/skills/pharmaml-skill-router/scripts/validate-routing.py --json
```

## Observed Result (2026-12-21)

- Task cases: 14, failures: 0.
- Registry example pairs: 54, failures: 0.
- Conflict checks: 2, failures: 0.
- Negative invocation check: 1, failures: 0.
- Simulated tasks: 8, failures: 0.
- Routing accuracy: 100% for this deterministic case set.

This measures routing rules, not agent compliance after reading a skill.
Skill procedure compliance still needs real task verification in each agent.

## Simulated Tasks Observed

| Simulated task | Task classes | Selected skills (in order) |
|---|---|---|
| Fix simple Python bug | bug-fix, backend-development | systematic-debugging, python-engineering, test-driven-development, verification-before-completion |
| Add backend feature | new-feature, backend-development | brainstorming, writing-plans, python-engineering, fastapi-patterns, test-driven-development, verification-before-completion, python-testing |
| Modify scientific ML workflow | ml-development | scientific-ml-validation, python-engineering, test-driven-development, verification-before-completion |
| Validate descriptor workflow | cheminformatics | cheminformatics-validation, regression-and-qa, verification-before-completion |
| Investigate integration problem | integration-debugging, frontend-development, backend-development | integration-audit, systematic-debugging, python-engineering, react-patterns, verification-before-completion, fastapi-patterns |
| Security review | security-review, backend-development | security-audit, regression-and-qa, verification-before-completion, python-engineering |
| Prepare Windows release | desktop-integration, release-preparation | desktop-release-qa, rust-patterns, windows-desktop-e2e, regression-and-qa, verification-before-completion |
| Docs only | documentation | living-docs-governance, writing-skills |

Available detailed case output: `python3 scripts/validate-routing.py --json`.

## Completion Verification

Routing is only step 1. Completion requires:
1. every selected SKILL.md read completely;
2. required procedure performed;
3. fresh verification command output;
4. skills used recorded in commit/worklog;
5. gaps/blockers reported honestly.

## Improvement Signals

Track in future reviews:
- missed mandatory skill (task class covered but mandatory missing);
- unnecessary activation (skill selected with low evidence);
- conflict suppression mismatch;
- negative-example regression;
- verification missing from completion report.
