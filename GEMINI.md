# GEMINI.md — PharmaML Gemini CLI Instructions

Read and follow the canonical repository instructions in `AGENTS.md` before
starting work. This file is a short adapter.

## Skills

- Canonical Skills: `.agents/skills/` and `skills/superpowers/`.
- Gemini CLI discovers `.agents/skills` as a workspace alias for
  `.gemini/skills`; trust the workspace if prompted. No copy step is needed.
- Route a task with:

  ```bash
  python3 .agents/skills/pharmaml-skill-router/scripts/route.py "<task>"
  ```

- Read each selected `SKILL.md` completely, follow its verification steps, and
  record the Skills used.
- Keep application text and project docs English-only. Do not reintroduce
  retired PySide6/`studio.py` entry points.

Full documentation: `docs/skills/README.md`.
