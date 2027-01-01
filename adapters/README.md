# Agent Adapters

`.agents/skills/` is the single canonical source of truth. This directory
explains how supported agents consume the same Skills and instructions.

| Adapter | Mechanism | Copy needed? |
|---|---|---|
| `codex/` | `AGENTS.md` + native `.agents/skills` discovery | No |
| `claude-code/` | `CLAUDE.md` + generated `.claude/skills` real-file copies | Yes: `python3 scripts/install_skills.py` |
| `cursor/` | `AGENTS.md` + `.cursor/rules/pharmaml-skills.mdc` + native `.agents/skills` | No |
| `gemini-cli/` | `GEMINI.md` + `.agents/skills` workspace alias | No |
| `generic/` | `AGENTS.md` + router CLI output as prompt context | No |

Do not maintain hand-edited copies. Run the sync script after changing Skills
for Claude Code. All docs and messages are English-only.
