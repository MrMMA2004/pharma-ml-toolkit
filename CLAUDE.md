# CLAUDE.md — PharmaML Claude Code Instructions

Read and follow the canonical repository instructions in `AGENTS.md` before
starting work. This file is a concise adapter; it does not replace
`AGENTS.md`.

## Skills Ecosystem

- Canonical Skills live in `.agents/skills/` (custom/router plus curated ECC)
  and `skills/superpowers/` (pinned core workflows).
- Claude Code reads Skills from `.claude/skills/`. Generate or refresh that
  local adapter with:

  ```bash
  python3 scripts/install_skills.py
  ```

  The adapter writes real files (no symlinks); `.claude/` is gitignored.
- Route every non-trivial task before editing:

  ```bash
  python3 .agents/skills/pharmaml-skill-router/scripts/route.py "<task>"
  ```

  Read each selected `SKILL.md` completely and record which Skills you used.

## Project Cheat Sheet

- Root Next.js 16 console: `src/`, `npm run lint`, `npm run build`.
- Desktop app: `pharma-ml-toolkit/` (Python `src/pharmaml/`, FastAPI routes
  under `api/routes/`, React/Vite `frontend/`, Tauri `src-tauri/`, packaging
  `packaging/windows/`).
- Verification: run the smallest relevant check, read exit code and output,
  report untested/blocked items honestly.
- Keep all application text and docs English-only. Do not reintroduce retired
  PySide6/`studio.py` entry points.

See `docs/skills/README.md` for the full Skills documentation.
