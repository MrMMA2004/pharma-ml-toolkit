# Agent Compatibility

Canonical Skills live in `.agents/skills/`. Agent-specific files contain
concise pointers and never duplicate the full Skill library, except the
generated local Claude adapter.

## Status Matrix

| Agent | Implemented config | Discovery | Runtime tested | Instruction file | Skill files |
|---|---|---|---|---|---|
| OpenAI Codex | Yes | Official `AGENTS.md` + `.agents/skills` discovery | Not available (CLI not installed) | `AGENTS.md` | `.agents/skills/**/SKILL.md` |
| Claude Code | Yes (documented adapter + sync) | `.claude/skills/` generated copies | Adapter sync tested; CLI not installed | `CLAUDE.md` | `.claude/skills/<name>/SKILL.md` generated locally |
| Cursor | Yes | Official `AGENTS.md`, `.cursor/rules`, `.agents/skills` | Not available (CLI not installed) | `AGENTS.md` + `.cursor/rules/pharmaml-skills.mdc` | `.agents/skills/**/SKILL.md` |
| Gemini CLI | Yes | `GEMINI.md` + `.agents/skills` workspace alias | Not available (CLI not installed) | `GEMINI.md` | `.agents/skills/**/SKILL.md` |
| Generic file-reading agent | Yes | Read instruction + router output | Not available (no generic runtime) | `AGENTS.md` + `docs/skills/ROUTING_GUIDE.md` | `.agents/skills/**/SKILL.md` |

Status terms: **Implemented** = configuration or adapter exists; **Discovered**
= official docs confirm the discovery path; **Runtime tested** = actually run
with that agent; **Not available** = CLI not present in this environment;
**Blocked** = could not configure safely.

The machine-readable matrix is `manifests/compatibility.json`.

## Official Documentation Checked (2026-12-21)

- Agent Skills spec: https://agentskills.io/specification — `SKILL.md` needs
  `name` (lowercase letters/numbers/hyphens, matching folder, max 64) and
  `description` (max 1024); optional `license`, `compatibility`, `metadata`,
  `allowed-tools`.
- Codex: https://developers.openai.com/codex/skills — `AGENTS.md` project
  guidance and `.agents/skills/` project Skills; `name` and `description`.
- Claude Code: https://code.claude.com/docs/en/claude-directory and
  https://code.claude.com/docs/en/skills — `CLAUDE.md` project instructions
  and `.claude/skills/<name>/SKILL.md`.
- Cursor: https://cursor.com/docs/customize-cursor and
  https://cursor.com/help/customization/skills.md — `AGENTS.md`,
  `.cursor/rules/`, native `.agents/skills/` and `.cursor/skills/`.
- Gemini CLI: https://geminicli.com/docs/cli/skills and
  https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/gemini-md.md
  — `GEMINI.md` context files and `.agents/skills/` workspace alias.

## Setup Per Agent

### Codex

No copy step. Codex reads `AGENTS.md` and `.agents/skills/` from the
repository. In Codex, invoke the router result or ask for the skill by name.

### Claude Code

Claude Code reads `CLAUDE.md` and `.claude/skills/`. Run the idempotent local
adapter sync from the repository root:

```bash
python3 scripts/install_skills.py
```

or Windows-first:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/install-skills.ps1
```

The sync copies active Skills into `.claude/skills/` as real files (no
symlinks, Windows-safe) and records a sync manifest. `.claude` is gitignored.
Run it again after changing Skills.

### Cursor

No copy step. Cursor reads root `AGENTS.md`, `.cursor/rules/pharmaml-skills.mdc`,
and `.agents/skills/`. The rule file is a small pointer; detailed procedures
stay in Skills.

### Gemini CLI

No copy step. Gemini reads `GEMINI.md` and discovers `.agents/skills/` as a
workspace alias. Workspace trust rules are controlled by Gemini CLI.

### Generic Agents

Any agent that can read files can use the router output:

```bash
python3 .agents/skills/pharmaml-skill-router/scripts/route.py "<task>"
```

Feed the selected paths and require the agent to read them completely. If
delegation/subagents exist, use independent review for high-risk changes and
ensure they do not assume a shared writable workspace.

## Honest Limits

- Configuration compatibility is not the same as verified runtime behavior.
  None of the four agent CLIs were installed in this environment, so
  runtime invocation was not tested.
- `.claude/skills` is a generated local adapter. The canonical source remains
  `.agents/skills` plus `skills/superpowers`.
- Plugins, MCP servers, hooks, and subagents are documented as separate
  mechanisms; this change does not add any.
