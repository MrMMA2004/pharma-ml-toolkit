# Upstream Sources and Curation

Checked on 2026-12-21 with GitHub API metadata and latest-commit queries.
Vendored content was inspected locally against existing manifests.

## Source Review

| Repository | Exists / Active | License | Latest commit checked | Pinned use | Decision |
|---|---|---|---|---|---|
| https://github.com/obra/superpowers | Yes, not archived | MIT | `522986dabe61efd8bee711a6ffe30df679cf6195` (2026-12-12) | `22f0b463e7a5e579904dd6211a520321035526f7` v7.0.2 | Keep 15 vendored skills pinned; no auto-update; no duplicate planner |
| https://github.com/affaan-m/ECC | Yes, not archived | MIT | repository active | `4adeee6732a12d1540f49a4d50a38ce8c97f9a53` | Keep 328-skill import and 28 curated copies pinned |
| https://github.com/agentskills/agentskills | Yes, not archived | Apache-2.0 | `83021e2be457a9b6679148719c1f6074f0ad975e` | Not vendored | Specification reference for SKILL.md validation |
| https://github.com/anthropics/skills | Yes, not archived | Not declared by API | `c82f95bc9d46711013adb11f692bcd915f559ce0` | Not vendored | License/redistribution unclear; do not copy |
| https://github.com/openai/plugins | Yes, not archived | Not declared by API | `9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4` | Not vendored | Codex integration reference; no plugin installer |
| https://github.com/OthmanAdi/planning-with-files | Yes, not archived | MIT | `c4f7d19c38c5459c7e37c4ac66399a403963338a` | Not vendored | Overlaps Superpowers `writing-plans`; one planning system only |
| https://github.com/nextlevelbuilder/ui-ux-pro-max-skill | Yes, not archived | MIT | `80b938ed4c823726fc5bc43bd69fb4c2e7b5ef14` | Not vendored | Overlaps existing design-system and frontend design skills |
| https://github.com/dietrichgebert/ponytail | Yes, not archived | MIT | `c01848810e995f356b91dfcf5d1d24fa8c5dda67` | Not vendored | Minimal-change guidance already covered by workflow rules |

## Core Process Skills

The eight required core skills come from the pinned Superpowers import at
`skills/superpowers/` (v7.0.2, MIT, commit `22f0b46...`):

- `brainstorming`
- `writing-plans`
- `test-driven-development`
- `systematic-debugging`
- `verification-before-completion`
- `requesting-code-review`
- `receiving-code-review`
- `subagent-driven-development` (graceful sequential fallback when subagents
  are unavailable)

Additional Superpowers skills (`executing-plans`, `dispatching-parallel-agents`,
`using-superpowers`, `writing-skills`, `diagnosing-superpowers`,
`finishing-a-development-branch`, `using-git-worktrees`) remain available as
core supporting skills.

## Optional Capability Decisions

| Candidate | Decision | Reason |
|---|---|---|
| Frontend design | Existing `design-system` + `frontend-design-direction` curated ECC skills | Already present; no duplicate vendor |
| Webapp testing | Existing `browser-qa`, `e2e-testing`, project `agent-browser`, `qa-smoke.mjs` | Distinct browser tools exist; do not add another framework |
| MCP builder | Not added | PharmaML has no MCP server requirement; avoid unused surface |
| UI/UX Pro Max | Not vendored | Overlaps design skills; adds large catalog |
| planning-with-files | Not vendored | Competing planner conflicts with `writing-plans` |
| Ponytail | Not vendored | Overlaps repository minimal-change rules |

## Provenance Metadata

Every active Skill record in `manifests/skills.lock.json` contains:
source, pinned commit/version, license, retrieval date, local modifications,
dependencies, SKILL.md SHA-256, and security review status. The full review
of non-vendored sources is in `manifests/upstream-sources.json`.

## Controlled Update Procedure

1. Review the new upstream diff, license, scripts, hooks, and network calls.
2. Run `scripts/update-skills.ps1` / `scripts/update-skills.sh` in check mode.
3. Apply the reviewed checkout with `-Apply`/`--apply`, `--upstream-dir`, and
   the reviewed full commit SHA in `--ref` (plus `--version` when needed and
   `--commit-date` for a non-git checkout). Apply replaces the existing pinned
   tree, refreshes the source manifest, registry, lock hashes/pins, notices,
   and this document, and validates before and after; failed post-validation
   rolls the files back.
4. Run `python3 scripts/validate-skills.py`, the existing toolkit manifest
   tests, and `python3 scripts/install_skills.py`.
5. Record the update in the changelog/worklog.

See [MAINTENANCE.md](MAINTENANCE.md#update-pinned-upstream-sources) for exact
commands. Never update pinned sources silently.

## Upstream Fetch Review — 2026-12-21

Controlled fetch verification (`scripts/update-skills.sh superpowers --fetch`
and `scripts/update-skills.sh ecc --fetch`) passed for both pinned checkouts:

- **Superpowers**: pinned `22f0b463e7a5e579904dd6211a520321035526f7` verified.
  Upstream HEAD is `522986dabe61efd8bee711a6ffe30df679cf6195` (v7.1.0,
  2026-12-12). Diff review of `22f0b46..522986d`: 42 changed files under
  `skills/` (helper scripts, worktree/task-brief scripts and related skill
  docs); license remains MIT. Decision: keep the v7.0.2 pin this round; the
  update needs a reviewed apply round (diff/security check of the changed
  scripts) before pinning. No vendored file was modified.
- **ECC**: pinned `4adeee6732a12d1540f49a4d50a38ce8c97f9a53` verified.
  Upstream HEAD is `2cf567c031dc11b42375b90924b6bbeed6bed43e`; no pin change
  this round.

Evidence and the remediation context are in
`pharma-ml-toolkit/docs/QA/PROJECT_REMEDIATION_REPORT.md` and
`docs/skills/TESTING_GUIDE.md`.
