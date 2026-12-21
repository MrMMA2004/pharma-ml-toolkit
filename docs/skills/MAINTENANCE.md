# Skills Maintenance Guide

All commands run from the repository root.

## Validate Everything

```bash
python3 scripts/validate-skills.py
```

Individual gates:

```bash
python3 scripts/validate-frontmatter.py
python3 scripts/validate-routing.py
python3 scripts/validate-licenses.py
python3 scripts/audit-skills.py
python3 scripts/check-agent-compatibility.py
python3 -m unittest discover -s tests -p 'test_skills_ecosystem.py' -v
```

Existing legacy checks (when pytest and core deps are installed):

```bash
python3 -m pytest pharma-ml-toolkit/tests/test_skill_routing.py pharma-ml-toolkit/tests/test_ecc_manifest.py pharma-ml-toolkit/tests/test_superpowers_import.py -q
```

## List Skills

```bash
python3 .agents/skills/pharmaml-skill-router/scripts/route.py --list
```

## Add a New Skill

1. Choose a category under `.agents/skills/<category>/<skill-name>/` or use a
   flat directory only for router/legacy compatibility. Use lowercase
   letters, numbers, and hyphens; folder name must equal `name`.
2. Write `SKILL.md` with YAML frontmatter (`name`, `description`, `license:
   MIT`, `compatibility`, `metadata` with source/category/version/owner).
   Description must say `Use when...` and when not to use it, under 1024 chars.
3. Put detailed references under `references/`, deterministic tools under
   `scripts/`, and tests where needed. Keep SKILL.md focused.
4. Add the Skill metadata to `scripts/build_skill_registry.py` (task classes,
   triggers, positive and negative examples, priority, conflict links,
   verification) and run:
   ```bash
   python3 scripts/build_skill_registry.py
   ```
5. Add routing cases to `.agents/skills/pharmaml-skill-router/scripts/validate-routing.py`
   and tests to `tests/test_skills_ecosystem.py`.
6. Run `python3 scripts/validate-skills.py`.
7. For Claude Code, refresh the local adapter with `python3 scripts/install_skills.py`.

## Modify an Existing Skill

1. Read the whole `SKILL.md` and any referenced files.
2. Do not edit pinned upstream copies (`.agents/skills/<curated-ecc>` or
   `skills/superpowers` / `skills/ecc`). Edit the upstream source only via a
   controlled pinned update, or create a distinct PharmaML Skill.
3. Re-run `python3 scripts/build_skill_registry.py` if metadata/triggers changed.
4. Run validations and refresh the Claude adapter if present.

## Test Routing

```bash
python3 .agents/skills/pharmaml-skill-router/scripts/route.py "Fix a simple Python bug in the backend route"
python3 .agents/skills/pharmaml-skill-router/scripts/validate-routing.py --json
```

The validator checks positive/negative examples for every registry Skill,
conflict resolution, ordering, docs-only suppression, and 8 simulated tasks.

## Update Pinned Upstream Sources

Windows PowerShell (local check first; `-Fetch` verifies the pinned upstream
commit in a temporary directory; `-Apply` needs a reviewed checkout):

```powershell
powershell -ExecutionPolicy Bypass -File scripts/update-skills.ps1 -Target superpowers
powershell -ExecutionPolicy Bypass -File scripts/update-skills.ps1 -Target superpowers -Fetch
powershell -ExecutionPolicy Bypass -File scripts/update-skills.ps1 -Target superpowers -Apply -UpstreamDir C:\review\superpowers
```

Bash:

```bash
bash scripts/update-skills.sh superpowers
bash scripts/update-skills.sh superpowers --fetch
bash scripts/update-skills.sh superpowers --apply --upstream-dir /path/to/reviewed/superpowers
```

The default mode validates locally without network access. Fetch mode clones
the pinned commit to a temporary directory, verifies the commit SHA, and
reports upstream HEAD for information only. Apply mode copies only NEW
directories from a reviewed checkout and refuses to overwrite existing pinned
trees; after any upstream change, update the manifest, lock pin, hashes, and
provenance in a reviewed commit and re-run validation. Never change pins
automatically. Existing ECC and Superpowers provenance is in
`skills/ecc/README.md`, `skills/superpowers/README.md`, and
`manifests/upstream-sources.json`.

## Check Agent Integration

```bash
python3 scripts/check-agent-compatibility.py
```

It verifies root instruction files, adapters, registry paths, and the
compatibility matrix, and reports which agent CLIs are actually installed.

## Initialize Local Adapters

```bash
python3 scripts/install_skills.py            # idempotent local sync to .claude/skills
python3 scripts/install_skills.py --check    # verify without writing
bash scripts/install-skills.sh               # wrapper + validation
powershell -ExecutionPolicy Bypass -File scripts/install-skills.ps1
```

The sync never changes global agent installations and writes real copies (no
symlinks). `.claude/` is gitignored; canonical content stays in `.agents/skills`.

## Dependencies

Router, validators, install, and audit scripts use Python 3.10+ stdlib only.
No new runtime dependency is added. `pytest` and scientific extras are needed
only for the existing application test lanes.
