# Cursor Adapter

- **Status**: Implemented config; `.agents/skills` and `AGENTS.md` discovery
  confirmed in official docs; CLI not installed here, runtime untested.
- **Persistent instructions**: root `AGENTS.md` plus a small pointer rule at
  `.cursor/rules/pharmaml-skills.mdc` (Cursor rule format with `alwaysApply`).
- **Skills**: Cursor loads `.agents/skills` natively and also reads Claude /
  Codex directories for compatibility. No copy step is needed.
- **Router fallback**: run
  `python3 .agents/skills/pharmaml-skill-router/scripts/route.py "<task>"`.
- **Official references**:
  - https://cursor.com/docs/customize-cursor
  - https://cursor.com/help/customization/skills.md

## Mechanism Boundaries

- `.cursor/rules` carries a pointer only; do not duplicate Skill bodies there.
- No plugin, MCP, hook, or subagent config is added.
