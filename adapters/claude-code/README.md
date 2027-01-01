# Claude Code Adapter

- **Status**: Implemented config and local sync adapter; official discovery
  uses `.claude/skills`; CLI not installed here, runtime untested.
- **Persistent instructions**: root `CLAUDE.md` points to canonical
  `AGENTS.md` rules.
- **Skills**: Claude Code reads `.claude/skills/<name>/SKILL.md`. Because it
  does not read `.agents/skills`, run the idempotent local sync:

  ```bash
  python3 scripts/install_skills.py
  ```

  or `powershell -ExecutionPolicy Bypass -File scripts/install-skills.ps1`.
  The script copies active Skills as real files (no symlinks), records a sync
  manifest, and preserves the canonical source in `.agents/skills` and
  `skills/superpowers`. `.claude/` is gitignored and never committed.
- **Router fallback**: run the router CLI and read selected SKILL.md paths.
- **Official reference**: https://code.claude.com/docs/en/claude-directory

## Mechanism Boundaries

- `CLAUDE.md` is concise; reusable procedures stay in Skills.
- No hooks, plugins, MCP servers, or subagents are added by this adapter.
- Do not edit generated `.claude/skills` copies directly; change the
  canonical Skill and re-run sync.
