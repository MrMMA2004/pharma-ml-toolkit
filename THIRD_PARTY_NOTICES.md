# Third-Party Notices — Skills Ecosystem

This repository includes third-party skill collections and references them
from the project-local Skills Ecosystem. Original copyright and license files
are preserved with each vendored collection.

## Superpowers

- Repository: https://github.com/obra/superpowers
- Pinned commit: `22f0b463e7a5e579904dd6211a520321035526f7` (v7.0.2)
- Local path: `skills/superpowers/`
- License: MIT — Copyright (c) 2025 Jesse Vincent
- License file: `skills/superpowers/LICENSE`
- Manifest: `skills/superpowers/MANIFEST.json`
- Modifications: none. Imported verbatim (15 skills, 80 files). Upstream
  plugin installers, hooks, and runtime dependencies were not imported.

## ECC (Everything Claude Code) Skills

- Repository: https://github.com/affaan-m/ECC
- Pinned commit: `4adeee6732a12d1540f49a4d50a38ce8c97f9a53` (2026-11-19)
- Local path: `skills/ecc/`
- License: MIT — Copyright (c) 2026 Affaan Mustafa
- License file: `skills/ecc/LICENSE`
- Manifest: `skills/ecc/MANIFEST.json`
- Modifications: none. Imported verbatim (328 skills, 660 files). The curated
  routing subset in `.agents/skills/<name>/` is hash-identical to its ECC
  source. Upstream agent configuration and installers were not imported.

## PharmaML Custom Skills

The router and ten PharmaML-specific skills under `.agents/skills/` are
original work released under the repository MIT License. No third-party code
is embedded in them. See `manifests/skills.lock.json`.

## Reference-Only Upstream Sources (Not Vendored)

These repositories were inspected for compatibility and curation. No files
were copied from them into this repository.

| Repository | License (GitHub API) | Decision |
|---|---|---|
| https://github.com/agentskills/agentskills | Apache-2.0 | SKILL.md specification reference only |
| https://github.com/anthropics/skills | Not declared | Not vendored; license/redistribution unclear |
| https://github.com/openai/plugins | Not declared | Codex integration reference only; no plugin vendored |
| https://github.com/OthmanAdi/planning-with-files | MIT | Optional reference; overlaps `writing-plans` |
| https://github.com/nextlevelbuilder/ui-ux-pro-max-skill | MIT | Optional reference; overlaps existing design skills |
| https://github.com/dietrichgebert/ponytail | MIT | Optional reference; overlaps minimal-change policy |

See `manifests/upstream-sources.json` and `docs/skills/UPSTREAM_SOURCES.md`
for pinned commits, dates, overlap analysis, and retrieval details.
