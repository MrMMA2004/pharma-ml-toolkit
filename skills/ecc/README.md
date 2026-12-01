# ECC Skill Collection (imported)

The [ECC](https://github.com/affaan-m/ECC) skill collection, imported into
this repository per the part23 Stage E directive (§8.1) and the standing
owner directive (`upload/skill.txt`): the collection must stay installed,
its installation is verified before every round, and its skills are used
during rounds via the routing system in `AGENTS.md`.

## Provenance

| Field | Value |
|---|---|
| Upstream repository | https://github.com/affaan-m/ECC |
| Upstream commit | `4adeee6732a12d1540f49a4d50a38ce8c97f9a53` (2026-11-19T20:13:45-05:00, "Merge pull request #4052 from affaan-m/repair/combined-postmerge-20261119") |
| Import date | 2026-12-01 |
| Imported by | part23 Stage E (§8.1) |
| Skills imported | 328 (directory names and SKILL.md content preserved verbatim) |
| Files imported | 660 (incl. per-skill support files; nothing omitted) |
| License | MIT — preserved verbatim at `skills/ecc/LICENSE` (Copyright (c) 2026 Affaan Mustafa) |
| Manifest | `skills/ecc/MANIFEST.json` (per-skill: name, upstream path, local path, per-file sha256, per-skill digest) |

Only the upstream `skills/` tree and its `LICENSE` were imported. Upstream
agents, plugins, scripts, commands, hooks, and configuration were NOT
imported (the directive forbids importing unrelated components that would
change this application's architecture).

## Layout

- `skills/ecc/<name>/` — one directory per upstream skill, content verbatim.
- `skills/ecc/LICENSE` — the upstream MIT license (attribution).
- `skills/ecc/MANIFEST.json` — the import manifest (regenerable).
- `.agents/skills/<name>/` (at repository root) — the curated routing set:
  26 real-file copies of the engineering-lane skills, Windows-compatible
  (no symlinks). Hash-parity with these sources is verified by
  `pharma-ml-toolkit/tests/test_ecc_manifest.py`.

The 19 project-specific skills at `skills/` top level (ASR, LLM, TTS, VLM,
agent-browser, charts, docx, …) are UNTOUCHED by this import.

## Synchronization procedure (future ECC updates)

To synchronize with a newer upstream commit:

1. `git clone https://github.com/affaan-m/ECC /tmp/ecc-upstream`
2. Record the new commit: `git -C /tmp/ecc-upstream rev-parse HEAD` and its
   date (`git -C /tmp/ecc-upstream log -1 --format=%cI`).
3. Update the `UPSTREAM_COMMIT` / `UPSTREAM_COMMIT_DATE` constants in
   `scripts/build_ecc_manifest.py`.
4. Re-import verbatim (never edit in place):
   `cp -a /tmp/ecc-upstream/skills/. skills/ecc/` and
   `cp /tmp/ecc-upstream/LICENSE skills/ecc/LICENSE`, then normalize modes
   (`find skills/ecc -type d -exec chmod 755 {} +; find skills/ecc -type f -exec chmod 644 {} +`).
   Removed-upstream skills must be explicitly deleted here and the change
   recorded — never silently omitted.
5. Regenerate the manifest:
   `python3 scripts/build_ecc_manifest.py`
6. Refresh the curated routing copies:
   re-copy each skill named in the routing table (AGENTS.md) from
   `skills/ecc/` to `.agents/skills/` as real files.
7. Verify: `pytest pharma-ml-toolkit/tests/test_ecc_manifest.py
   pharma-ml-toolkit/tests/test_skill_routing.py` — every manifest hash
   must match, the count must equal the skill-directory count, and the
   curated copies must be hash-identical to their sources.
8. Record the sync (upstream commit, date, skill/file counts, any added or
   removed skills) in the round's CHANGELOG and worklog entry.

## Use

Skill selection is routed per `AGENTS.md`:
`python3 scripts/skill_router.py "<task description>"`. The full collection
is browsable under this directory for tasks outside the curated lanes.
