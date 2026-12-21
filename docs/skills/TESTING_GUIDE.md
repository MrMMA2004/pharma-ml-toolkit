# Skills Testing Guide

## Complete Local Validation Suite

```bash
python3 scripts/validate-skills.py
```

This runs:
1. `validate-frontmatter.py` — structure, YAML frontmatter, unique names,
   directory name match, descriptions, local references, Python syntax,
   registry coverage, tier overlap, task class coverage.
2. `validate-routing.py` — 14 task cases, positive/negative trigger examples
   for all 54 registry skills, conflicts, ordering, explicit/negative
   invocation, docs-only suppression, and 8 simulated tasks.
3. `validate-licenses.py` — lock coverage/hashes, upstream pins, license and
   attribution files, registry pin lengths.
4. `audit-skills.py` — secret and unsafe script-pattern scanning.
5. `check-agent-compatibility.py` — instruction files, adapters, skill paths,
   compatibility matrix, installed agent CLIs.
6. `tests/test_skills_ecosystem.py` — stdlib unittest suite (frontmatter,
   references, registry, routing, conflicts, licenses, adapters, install
   idempotency, unsafe pattern detector, curated-copy hash parity, and
   reviewed-update apply/rollback tests against a temporary repository copy).

## Focused Commands

```bash
python3 scripts/validate-frontmatter.py
python3 scripts/validate-routing.py --json
python3 -m unittest discover -s tests -p 'test_skills_ecosystem.py' -v
cd pharma-ml-toolkit/frontend && npm run qa:smoke -- --url <url>
```

## Existing Legacy Skill Tests

These pin the pre-existing ECC/Superpowers imports and lane router:

```bash
python3 -m pytest \
  pharma-ml-toolkit/tests/test_skill_routing.py \
  pharma-ml-toolkit/tests/test_ecc_manifest.py \
  pharma-ml-toolkit/tests/test_superpowers_import.py -q
```

They require pytest and the toolkit core dependencies. The new ecosystem
tests do not modify those files or expected skill sets.

## Test Coverage Matrix

| Area | Check |
|---|---|
| Required SKILL.md files | Every active skill discovered under `.agents/skills` and `skills/superpowers` |
| Valid YAML frontmatter | Required fields, types, description limit, metadata map |
| Unique names / directory names | Regex, folder equality, duplicate detection |
| Distinct descriptions | Normalized duplicate detection; custom requires Use when/Do not use |
| Missing references | Authored local markdown targets must exist |
| Missing script dependencies | All skill `.py` files compile; bundled scripts are stdlib only |
| License metadata | Lock fields, hashes, upstream LICENSE files, notices |
| Routing | Positive/negative examples for every registry skill |
| Conflicting skills | `tdd-workflow` vs `test-driven-development`, `security-review` vs `security-audit` |
| Cross-agent config | `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.cursor/rules`, adapters, compatibility JSON |
| Unsafe script patterns | Secret regexes, `shell=True`, `os.system`, pipe-to-shell, eval/exec |
| Trigger overlap | Jaccard threshold > 0.6 on trigger keyword sets fails |

## Agent Integration Tests

- Codex, Claude Code, Cursor, Gemini CLI: configuration/discovery paths
  verified against official documentation and local files. CLIs are not
  installed here, so runtime invocation is **not tested**. Claude local
  adapter sync is tested with the Python script.
- Generic file-reading agent: router text output is the fallback.

## CI

`.github/workflows/skills-validate.yml` runs the stdlib validation suite on
Ubuntu Python 3.12 for pushes/PRs to main and manual dispatch. It has no
heavy science dependencies and no paid services.
