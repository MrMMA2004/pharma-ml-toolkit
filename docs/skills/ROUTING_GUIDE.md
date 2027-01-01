# Routing Guide

## Command

```bash
python3 .agents/skills/pharmaml-skill-router/scripts/route.py "<task>" [--files path ...] [--json]
python3 .agents/skills/pharmaml-skill-router/scripts/route.py --classify "<task>"
python3 .agents/skills/pharmaml-skill-router/scripts/route.py --list
```

The router is deterministic and uses only local registry files.

## How Classification Works

1. Keyword and phrase scores are computed for 20 task classes from
   `references/skill-registry.yaml`.
2. Skill names mentioned in the task are stripped before scoring so naming a
   skill does not create a false domain match.
3. File path signals add weight for matching files (for example `.tsx`,
   `src/pharmaml/ml/`, `.github/workflows/`).
4. A docs-only override applies when the task says "docs only" or
   "documentation only", or every changed file is under `docs/` /`*.md`.
   This prevents model/training words in a docs task from activating the
   scientific stack.
5. The matched classes are ordered by score then class order.

## How Skills Are Selected

- **Mandatory** skills come from the matched classes.
- **Conditional** skills activate only when their keyword, file, or trigger
  condition matches and no negative example matches.
- **Optional** skills activate on a clear extra match.
- **Explicit invocation** (`use <skill-name>` or `$<skill-name>`) adds a skill;
  `do not use <name>` and `without <name>` do not.
- A focused task normally gets 1-3 skills. A broad multidisciplinary task may
  get more.

## Ordering and Conflicts

Each class can define `workflow_order`. Verification is last. Conflicts are
resolved by lower priority; the suppressed skill and reason are printed.

| Conflict | Winner |
|---|---|
| `tdd-workflow` vs `test-driven-development` | `test-driven-development` |
| `verification-loop` vs `verification-before-completion` | `verification-before-completion` |
| `python-patterns` vs `python-engineering` | `python-engineering` |
| `security-review` vs `security-audit` | `security-audit` |
| `subagent-driven-development` vs `executing-plans` | `subagent-driven-development` |

## Example Workflows

| Task | Typical plan |
|---|---|
| Fix Python bug | `systematic-debugging` -> `python-engineering` -> `test-driven-development` -> `verification-before-completion` |
| New feature | `brainstorming` -> `writing-plans` -> domain skill -> `test-driven-development` -> `verification-before-completion` |
| Scientific ML | `scientific-ml-validation` -> `python-engineering` -> `test-driven-development` -> `regression-and-qa` -> `verification-before-completion` |
| Molecular descriptors | `cheminformatics-validation` -> `scientific-ml-validation` when modeling -> `regression-and-qa` |
| Full audit | `architecture-audit` -> `integration-audit` -> `security-audit` -> `regression-and-qa` -> `performance-profiling` |
| Windows release | `desktop-release-qa` -> `ci-cd-recovery` when CI involved -> `security-audit` when security-sensitive -> `verification-before-completion` |
| Docs only | `living-docs-governance` -> `writing-skills` when skills docs change |

See `.agents/skills/pharmaml-skill-router/references/workflow-matrix.md` for
the full matrix and negative rules.

## Agent Startup Behavior

At task start the agent must:

1. Load `AGENTS.md` and any agent-specific instruction file.
2. Run the router with the task and changed files.
3. Read the complete selected `SKILL.md` files, starting with the router and
   any mandatory process skill.
4. Follow the procedures, verify with fresh output, and record skills used.

If native automatic discovery is unavailable, the router text output is the
documented fallback: paste the plan into the prompt or read the printed files
directly. No unsupported agent API is assumed.

## Testing Routing Changes

After editing the registry or router:

```bash
python3 .agents/skills/pharmaml-skill-router/scripts/route.py "your task"
python3 scripts/validate-routing.py
python3 -m unittest discover -s tests -p 'test_skills_ecosystem.py' -v
```

Add positive, negative, conflict, and ordering cases to
`scripts/validate-routing.py` or the router tests before changing selection
rules.
