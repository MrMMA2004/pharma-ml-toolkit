# Routing Policy

## 1. Understand and inspect

Read the user's objective, the relevant `AGENTS.md` scopes, and the actual
files to change. Use `--files` when file context is available. A word match
alone is not a reason to activate a skill.

## 2. Classify

Task classes are defined in `skill-registry.yaml` with keywords, phrases,
weights, and file signals. The router scores every class, applies a strong
docs-only override (explicit "docs only"/"documentation only" or all changed
files under docs or `*.md`), and orders classes by score then class order.

Supported classes: repository exploration, new feature, bug fix, integration
debugging, refactoring, architecture change, security review,
security-sensitive change, testing, ML development, cheminformatics, frontend
development, backend development, database changes, desktop integration,
performance optimization, documentation, CI/CD, release preparation, and
full project audit.

## 3. Select

For each matched class:

- **Mandatory** skills are always selected. They carry the class workflow.
- **Conditional** skills are selected only when the skill's positive trigger
  or keyword/file condition matches and no negative example matches.
- **Optional** skills are selected only on an explicit matching request.
- **Explicit** invocation (`use <skill-name>` or `$<skill-name>`) selects that
  skill; `do not use <name>` and `without <name>` do not.

Normal focused tasks use 1-3 skills. Large or multidisciplinary tasks may use
more. Do not load the whole registry.

## 4. Conflict resolution and order

When two selected skills conflict, the lower numeric priority wins (and a
suppressed entry is reported). Known conflicts:

| Suppressed | Preferred | Reason |
|---|---|---|
| `tdd-workflow` | `test-driven-development` | One TDD workflow only |
| `verification-loop` | `verification-before-completion` | One verification gate |
| `python-patterns` | `python-engineering` | One Python guideline set |
| `security-review` | `security-audit` | One project security procedure |
| `subagent-driven-development` | `executing-plans` | Choose delegation or local plan execution, not both |

Execution order uses each class's `workflow_order`; ties fall back to priority,
role, and name. Verification comes last.

## 5. Execute and verify

Read each selected `SKILL.md` completely. Run its verification commands,
record observed output, and state any skipped or blocked check. If a selected
skill does not fit after reading it, say why and select a replacement from the
registry instead of silently ignoring it.

## 6. Memory and lessons

Record a lesson only when it should become a repeatable project rule:
- stable architecture or workflow rule -> `AGENTS.md` or relevant SKILL.md
- durable decision -> ADR under `pharma-ml-toolkit/docs/ARCHITECTURE/`
- recurring defect -> existing QA register/issue
- temporary task context -> keep in the task conversation, not permanent memory
