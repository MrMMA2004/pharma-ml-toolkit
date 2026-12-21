# OpenAI Codex Adapter

- **Status**: Implemented config; discovery confirmed in official docs; CLI
  not installed here, so runtime untested.
- **Persistent instructions**: root `AGENTS.md` (Codex reads project guidance
  from the repository root down to the working directory).
- **Skills**: Codex discovers `.agents/skills` as the project Skill directory.
  No copies are required. Categorized folders are supported by its recursive
  host-root discovery.
- **Router fallback**: run
  `python3 .agents/skills/pharmaml-skill-router/scripts/route.py "<task>"`
  when automatic selection is ambiguous.
- **Official reference**: https://developers.openai.com/codex/skills

## Mechanism Boundaries

- `AGENTS.md` holds standing rules only; detailed procedures stay in Skills.
- Plugins are not used and no plugin installer was vendored.
- MCP servers, hooks, and subagents are separate mechanisms, not required by
  this adapter.
- Do not copy Skills into `~/.codex/skills` or global paths.

## Verify Locally

```bash
python3 scripts/check-agent-compatibility.py
python3 scripts/validate-skills.py
```
