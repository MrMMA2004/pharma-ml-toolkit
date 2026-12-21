# PharmaML Skills Ecosystem

This directory documents the repository-local Skills Ecosystem for PharmaML.
A Skill is a directory with a `SKILL.md` file: metadata plus a focused
procedure. Skills are reusable workflows; they are not a runtime framework.

## Canonical Source

- `.agents/skills/` is the canonical project-local Skills directory.
- Categorized PharmaML skills and the router live under `.agents/skills/`:
  `pharmaceutical/` (reserved), `python/`, `scientific/`, `desktop/`,
  `devops/`, `specialized/`, plus the flat `pharmaml-skill-router/`.
- The existing 28 curated ECC copies remain flat in `.agents/skills/<name>/`
  to preserve hash parity with `skills/ecc/` and the legacy lane router.
- The 15 Superpowers core skills remain pinned at `skills/superpowers/`.
- `manifests/` holds the registry mirror, lock file, compatibility matrix, and
  upstream source review.

## Quick Start

Run from the repository root:

```bash
# 1. Route a task
python3 .agents/skills/pharmaml-skill-router/scripts/route.py "Fix a Python bug in the backend route"

# 2. Read each printed SKILL.md completely, then follow its procedure.

# 3. Validate the full Skills ecosystem
python3 scripts/validate-skills.py

# 4. List registered skills
python3 .agents/skills/pharmaml-skill-router/scripts/route.py --list

# 5. Initialize local agent adapters (creates .claude/skills real-file copies)
python3 scripts/install_skills.py
```

Windows PowerShell wrappers are in `scripts/install-skills.ps1` and
`scripts/update-skills.ps1`. Bash wrappers are also provided. The update
wrapper supports a reviewed, validated replacement of pinned Superpowers/ECC
trees with automatic rollback on failed post-validation.

## What Is Here

| Path | Purpose |
|---|---|
| `.agents/skills/pharmaml-skill-router/` | Router CLI, policy, workflow matrix, registry, validation, tests |
| `.agents/skills/{specialized,python,scientific,desktop,devops}/` | Ten PharmaML-specific Skills |
| `.agents/skills/<name>/` | 28 pinned curated ECC skills (unchanged) |
| `skills/superpowers/` | 15 pinned core engineering workflow skills |
| `skills/ecc/` | Full 328-skill ECC reference collection |
| `manifests/` | Version pins, registry, compatibility, upstream decisions |
| `adapters/` | Agent integration notes and configuration pointers |
| `scripts/` | Validation, audit, routing, install, and update commands |
| `docs/skills/` | English documentation and evaluation reports |
| `THIRD_PARTY_NOTICES.md` | License attribution and reference-only sources |

## Docs Index

- [ARCHITECTURE.md](ARCHITECTURE.md) — structure, data flow, design decisions.
- [SKILL_CATALOG.md](SKILL_CATALOG.md) — every active Skill and trigger.
- [ROUTING_GUIDE.md](ROUTING_GUIDE.md) — classification, selection, conflicts.
- [AGENT_COMPATIBILITY.md](AGENT_COMPATIBILITY.md) — Codex, Claude Code, Cursor, Gemini CLI, generic.
- [SECURITY_GUIDE.md](SECURITY_GUIDE.md) — supply-chain review and findings.
- [UPSTREAM_SOURCES.md](UPSTREAM_SOURCES.md) — curated sources, pins, decisions.
- [MAINTENANCE.md](MAINTENANCE.md) — add, edit, update, and verify Skills.
- [TESTING_GUIDE.md](TESTING_GUIDE.md) — test suite and how to run it.
- [EVALUATION.md](EVALUATION.md) — routing evaluation metrics and simulated tasks.

## Scope and Limits

- Skills are developer-time assets. They are not packaged into the Windows
  EXE/MSI or the FastAPI runtime.
- Instructions in Skills are followed by the agent; the router CLI and
  validation scripts are the executable checks. No OS hook intercepts every
  command.
- All project-facing docs and UI text remain English-only.
- Agents without native Skill discovery can use the router output plus direct
  file reads; no external service or paid tool is required.
