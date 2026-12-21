# Skills Ecosystem Architecture

## Repository Context Discovered

| Scope | Path | Architecture |
|---|---|---|
| Root web console | `src/` | Next.js 16 App Router, TypeScript, Tailwind 4, Prisma; route `/` |
| Desktop backend | `pharma-ml-toolkit/src/pharmaml/` | Python 3.10+ (pinned core 3.12), FastAPI with ~242 route handlers under `/api/v1`, domain packages `ml`, `chem`, `docking`, `pkpd`, `md`, `amr`, `biology`, `viz`, `generative`, `workflow`, `application`, `runtime`, `studio` |
| Studio frontend | `pharma-ml-toolkit/frontend/` | React + Vite + TypeScript, Vitest tests, Playwright QA smoke |
| Desktop host | `pharma-ml-toolkit/src-tauri/` | Tauri 2 + Rust host managing a loopback FastAPI sidecar |
| Windows packaging | `pharma-ml-toolkit/packaging/windows/` | PyInstaller specs, Inno Setup, NSIS hooks, validation scripts |
| Existing Skills | `skills/`, `.agents/skills/` | 328 ECC skills + 15 Superpowers skills + 28 curated ECC copies |
| CI | `.github/workflows/` | CI, security scan, Windows release, release, nightly, uninstaller matrix |

## Layers

1. **Canonical Skills**: `.agents/skills/**/SKILL.md` (custom + curated ECC)
   and `skills/superpowers/*/SKILL.md` (pinned core workflows).
2. **Router**: `.agents/skills/pharmaml-skill-router/scripts/route.py`
   classifies the task, selects the smallest useful skill set, orders it,
   resolves conflicts, and emits text or JSON.
3. **Registry**: `.agents/skills/pharmaml-skill-router/references/skill-registry.yaml`
   with a byte-identical mirror at `manifests/skill-registry.yaml`. The file
   uses JSON syntax, which is valid YAML 1.2, so both stdlib Python and YAML
   tools can read it without adding a dependency.
4. **Validation**: `scripts/validate-skills.py` orchestrates frontmatter,
   routing, license, compatibility, and security checks.
5. **Adapters**: `adapters/` plus root instruction files (`AGENTS.md`,
   `CLAUDE.md`, `GEMINI.md`, `.cursor/rules/pharmaml-skills.mdc`).
6. **Lock and provenance**: `manifests/skills.lock.json`,
   `manifests/upstream-sources.json`, `manifests/compatibility.json`,
   `THIRD_PARTY_NOTICES.md`, `SECURITY.md`.

## Compatibility With Existing Skills

The repository already had a tested legacy system (`scripts/skill_router.py`,
`skills/ecc/`, `skills/superpowers/`, 28 curated copies). The new system:

- preserves every existing file and hash-parity test;
- keeps the 28 curated ECC copies flat under `.agents/skills/`;
- reads the 15 Superpowers skills from their pinned tree instead of copying
  them, while the new router reads `skills/superpowers/` as a source of truth;
- keeps `scripts/skill_router.py` working for legacy tests and commands;
- adds categories only for new PharmaML-specific skills and the router.

## Agent Integration Mechanisms

These mechanisms are complementary, not interchangeable:

| Mechanism | Project implementation |
|---|---|
| Persistent instructions | `AGENTS.md` (Codex/Cursor), `CLAUDE.md`, `GEMINI.md`, `.cursor/rules/pharmaml-skills.mdc` |
| Reusable Skills | `.agents/skills/**/SKILL.md` and `skills/superpowers/*/SKILL.md` |
| Plugins | Not vendored or required |
| MCP tools | Out of scope; no server added |
| Subagents | Optional; router documents sequential fallback |
| Hooks | No OS hook claimed; validation is explicit |
| Scripts | Stdlib Python route/validate/audit/install/update tools |

## Advanced Capability Decisions

- **Agent memory**: Not added as a writable memory service. Stable facts stay
  in `AGENTS.md`/docs, decisions in ADRs, recurring defects in QA registers,
  and temporary context in the task conversation. This avoids stale memory.
- **Skill evaluation**: Implemented as deterministic routing tests plus
  simulated tasks in `scripts/validate-routing.py` and `EVALUATION.md`.
- **Specialized subagents**: Roles are documented in `adapters/generic/README.md`;
  delegation is optional and never assumed to share a writable workspace.
- **Workflow automation**: `.github/workflows/skills-validate.yml` runs the
  stdlib validation suite and tests on Linux without heavy dependencies.

## Security Posture

Skills are treated as untrusted supply-chain input until inspected. The
security audit scans authored Skills/scripts for secrets, shell piping,
unsafe process execution, and dynamic eval. Upstream installers, hooks, and
agent configs were not imported. No paid service or network call is needed at
runtime.
