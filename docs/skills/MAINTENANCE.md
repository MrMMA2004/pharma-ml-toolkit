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

Always review the upstream diff, license, scripts, hooks, and network calls
before applying an update. Never change pins automatically.

Windows PowerShell:

```powershell
# 1. Local validation only (no network, no file changes)
powershell -ExecutionPolicy Bypass -File scripts/update-skills.ps1 -Target superpowers

# 2. Verify the currently pinned commit in a temporary clone (network)
powershell -ExecutionPolicy Bypass -File scripts/update-skills.ps1 -Target superpowers -Fetch

# 3. Replace the pinned tree from a reviewed checkout
powershell -ExecutionPolicy Bypass -File scripts/update-skills.ps1 -Target superpowers `
  -Apply -UpstreamDir C:\review\superpowers `
  -Ref <40-character-new-commit-sha> -Version vX.Y.Z `
  -CommitDate 2026-12-20T12:00:00Z

powershell -ExecutionPolicy Bypass -File scripts/update-skills.ps1 -Target ecc `
  -Apply -UpstreamDir C:\review\ECC `
  -Ref <40-character-new-commit-sha> -CommitDate 2026-12-20T12:00:00Z
```

Bash:

```bash
bash scripts/update-skills.sh superpowers
bash scripts/update-skills.sh superpowers --fetch
bash scripts/update-skills.sh superpowers --apply \
  --upstream-dir /path/to/reviewed/superpowers \
  --ref <40-character-new-commit-sha> --version vX.Y.Z \
  --commit-date 2026-12-20T12:00:00Z
bash scripts/update-skills.sh ecc --apply \
  --upstream-dir /path/to/reviewed/ECC \
  --ref <40-character-new-commit-sha> --commit-date 2026-12-20T12:00:00Z
```

The default mode validates locally without network access. Fetch mode clones
the pinned commit to a temporary directory, verifies the commit SHA, and
reports upstream HEAD for information only.

Apply mode (`--apply`) requires a reviewed `--upstream-dir` and the reviewed
new full commit SHA in `--ref`. A clean git checkout must have `HEAD` equal to
`--ref`; for a plain extracted directory, pass `--commit-date` explicitly.
`--version` is optional for ECC and is taken from an exact git tag for
Superpowers when available. Symlinks, a missing `LICENSE`, missing `SKILL.md`
files, or removal of an active curated ECC skill stop the apply before any
file changes.

When pre-validation passes, apply mode:

1. Replaces the entire pinned tree (`skills/superpowers` or `skills/ecc`)
   explicitly: skill directories, `LICENSE`, `README.md`, and `MANIFEST.json`.
   Modified files are overwritten and removed upstream skills disappear.
2. For ECC, refreshes the 28 curated copies under `.agents/skills/<name>` from
   the new pinned tree so they stay hash-identical.
3. Rebuilds the source manifest and refreshes the skill registry, mirrored
   registry, lock pins/hashes/dates, upstream provenance, notices, and the
   pinned-use cells in `docs/skills/UPSTREAM_SOURCES.md`.
4. Runs the validation suite again. If post-validation fails, it restores the
   previous tree, curated copies, manifests, registry, notices, and doc from a
   backup and returns a non-zero status.

After a successful apply, run the complete suite and the existing toolkit
manifest tests; update test expectations if a real upstream change alters the
pinned set or provenance:

```bash
python3 scripts/validate-skills.py
python3 -m pytest pharma-ml-toolkit/tests/test_ecc_manifest.py \
  pharma-ml-toolkit/tests/test_superpowers_import.py -q
python3 scripts/install_skills.py   # refresh the local Claude adapter
```

Existing provenance references are in `skills/ecc/README.md`,
`skills/superpowers/README.md`, `manifests/upstream-sources.json`, and
`THIRD_PARTY_NOTICES.md`.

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
