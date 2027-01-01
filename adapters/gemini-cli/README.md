# Gemini CLI Adapter

- **Status**: Implemented config; `.agents/skills` workspace alias confirmed
  in official docs; CLI not installed here, runtime untested.
- **Persistent instructions**: root `GEMINI.md` points to canonical
  `AGENTS.md` rules.
- **Skills**: Gemini CLI discovers `.agents/skills` as a workspace alias for
  `.gemini/skills`. No copies are needed. Workspace must be trusted in Gemini
  CLI before workspace skills load.
- **Router fallback**: run
  `python3 .agents/skills/pharmaml-skill-router/scripts/route.py "<task>"`.
- **Official references**:
  - https://geminicli.com/docs/cli/skills
  - https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/gemini-md.md

## Mechanism Boundaries

- `GEMINI.md` stays short; procedures stay in Skills.
- No extension, MCP server, hook, or subagent package is installed.
