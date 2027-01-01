# Workflow Matrix

These are conditional workflows, not rigid universal sequences. The registry
defines the exact mandatory, conditional, and optional lists.

## Primary Workflows

| Task | Ordered skills |
|---|---|
| Bug fix | `systematic-debugging` -> `test-driven-development` -> `verification-before-completion` (domain skill when the file context needs it) |
| New feature | `brainstorming` -> `architecture-audit` when architecture impact exists -> `writing-plans` -> domain skill -> `test-driven-development` -> `verification-before-completion` |
| Scientific ML | `scientific-ml-validation` -> `python-engineering` when code changes -> `test-driven-development` -> `regression-and-qa` when tests/benchmarks are involved -> `verification-before-completion` |
| Cheminformatics | `cheminformatics-validation` -> `scientific-ml-validation` when modeling is involved -> `regression-and-qa` -> `verification-before-completion` |
| Security-sensitive change | `security-audit` -> implementation -> `regression-and-qa` -> `verification-before-completion` |
| Integration problem | `integration-audit` -> `systematic-debugging` -> domain skill -> `verification-before-completion` |
| Full project audit | `architecture-audit` -> `integration-audit` -> `security-audit` -> `regression-and-qa` -> `performance-profiling` |
| Release | `desktop-release-qa` -> `ci-cd-recovery` when CI is involved -> `security-audit` when security-sensitive components change -> `verification-before-completion` |
| Documentation only | `living-docs-governance` -> `writing-skills` when skills are changed; no Python/scientific stack |
| CI/CD failure | `ci-cd-recovery` -> `regression-and-qa` when tests are relevant -> `verification-before-completion` |

## Role Meaning

- **Mandatory**: required for the class. Skipping it requires an explicit,
  stated reason accepted by the user.
- **Recommended**: strongly useful evidence or domain guidance; activate only
  when the task context matches.
- **Optional**: activate on explicit request or clear extra need.
- **Irrelevant**: do not read or mention unnecessarily.

## Negative Rules

- "Documentation only" or docs-only file paths never activate
  `scientific-ml-validation`, `python-engineering`, or packaging skills just
  because the text mentions a model, training, or a release.
- A generic UI color change does not activate `security-audit` or
  `scientific-ml-validation`.
- "Training workflow" or "descriptor workflow" does not activate
  `ci-cd-recovery`; CI requires a CI/workflow/pipeline context.
- A skill name mentioned after "do not use" or "without" is not activated.
- Conflicting alternatives select only the priority winner.

## Fallbacks

- No subagent tool: `subagent-driven-development` runs sequentially with the
  same plan checkpoints and reports that delegation was not available.
- No browser/Windows host: mark browser or Windows-only checks not runtime
  tested; run static/contract checks and report the gap.
- No optional dependency (RDKit, PyTorch, pytest, PowerShell): use the
  project's honest dependency error or skip with the exact reason; never
  install heavy extras without need.
