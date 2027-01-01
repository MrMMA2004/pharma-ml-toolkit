"""Superpowers skills-framework import integrity (part27 Phase 3).

Verifies, against the live tree:
- the imported inventory is EXACTLY the 15 expected upstream skill
  directories (each with a non-empty SKILL.md) — nothing added, nothing
  silently omitted;
- every manifest entry's file exists at its local path with the recorded
  sha256 and byte size (checksum parity: recomputed content hashes match
  the manifest);
- the manifest is DETERMINISTIC: regenerating it from the tree with the
  canonical algorithm (skills sorted by name, files sorted by posix
  path, skill_sha256 = sha256 over the newline-joined "relpath:filehash"
  lines, json indent=1 — the skills/ecc/MANIFEST.json convention)
  reproduces the committed MANIFEST.json byte for byte;
- the upstream MIT LICENSE and README are present verbatim with the
  recorded hashes (attribution);
- the provenance block is complete (repository URL, pinned full-SHA
  upstream commit, import date);
- no accidental duplication: none of the 15 skill names exists under
  skills/ecc/, .agents/skills/, or the skills/ top level — the import
  added nothing outside skills/superpowers/;
- no symlinks anywhere under skills/superpowers/ (the Windows
  compatibility rule; plain files only);
- the developer-time exclusion from packaging: skills/ lives OUTSIDE
  pharma-ml-toolkit/ (the release-zip walk root AND every EXE/MSI
  packaging input), and the release-zip file walk yields no "skills"
  path at all — skills/superpowers/ can never ride the installer.
"""
from __future__ import annotations

import hashlib
import importlib.util
import json
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[2]
SP = REPO / "skills" / "superpowers"
ECC = REPO / "skills" / "ecc"
AGENTS_SKILLS = REPO / ".agents" / "skills"
TOOLKIT = REPO / "pharma-ml-toolkit"

# The 15 upstream skill directories at the pinned commit (verified against
# the actual upstream repository — the spec's expected set matched exactly).
EXPECTED_SKILLS = [
    "brainstorming",
    "diagnosing-superpowers",
    "dispatching-parallel-agents",
    "executing-plans",
    "finishing-a-development-branch",
    "receiving-code-review",
    "requesting-code-review",
    "subagent-driven-development",
    "systematic-debugging",
    "test-driven-development",
    "using-git-worktrees",
    "using-superpowers",
    "verification-before-completion",
    "writing-plans",
    "writing-skills",
]

# The pinned provenance (part27 Phase 3). The import date is the round's
# directive date, NOT the regeneration date — these constants are part of
# the canonical manifest algorithm and must match the committed manifest.
UPSTREAM_REPO = "https://github.com/obra/superpowers"
UPSTREAM_COMMIT = "22f0b463e7a5e579904dd6211a520321035526f7"
UPSTREAM_COMMIT_DATE = "2026-11-03T14:17:07-08:00"
UPSTREAM_VERSION = "v7.0.2"
IMPORT_DATE = "2026-12-07"
IMPORTED_BY = "part27 Phase 3 — the Superpowers skills framework import"


def _sha256(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _build_manifest(sp_root: Path) -> dict:
    """The canonical deterministic manifest algorithm (the
    scripts/build_ecc_manifest.py convention, applied to
    skills/superpowers/ with this import's pinned provenance)."""
    skills: list[dict] = []
    # r706 (the Windows Release #72 catch): the canonical walk sorts by the
    # POSIX STRING of the relative path -- never by Path objects, whose
    # comparison is flavour-dependent (posix = case-sensitive, windows =
    # casefolded), which reordered SKILL.md against the committed manifest
    # on the windows-2022 runner (the test_ecc_manifest.py as_posix()
    # convention -- now identical here).
    for d in sorted((p for p in sp_root.iterdir() if p.is_dir()),
                    key=lambda p: p.name):
        files = []
        for f in sorted((p for p in d.rglob("*") if p.is_file()),
                        key=lambda p: p.relative_to(d).as_posix()):
            rel = f.relative_to(d).as_posix()
            files.append({"path": rel, "sha256": _sha256(f),
                          "bytes": f.stat().st_size})
        lines = "\n".join(f"{x['path']}:{x['sha256']}" for x in files)
        skills.append({
            "name": d.name,
            "upstream_path": f"skills/{d.name}",
            "local_path": f"skills/superpowers/{d.name}",
            "skill_sha256": hashlib.sha256(lines.encode()).hexdigest(),
            "files": files,
        })
    license_path = sp_root / "LICENSE"
    readme_path = sp_root / "README.md"
    return {
        "upstream": {
            "repository": UPSTREAM_REPO,
            "commit": UPSTREAM_COMMIT,
            "commit_date": UPSTREAM_COMMIT_DATE,
            "upstream_version": UPSTREAM_VERSION,
            "import_date": IMPORT_DATE,
            "imported_by": IMPORTED_BY,
            "license": "MIT — preserved verbatim at skills/superpowers/LICENSE "
                       "(Copyright (c) 2025 Jesse Vincent)",
            "license_sha256": _sha256(license_path) if license_path.is_file() else None,
            "readme_sha256": _sha256(readme_path) if readme_path.is_file() else None,
        },
        "skill_count": len(skills),
        "file_count": sum(len(s["files"]) for s in skills),
        "skills": skills,
    }


def _dump(manifest: dict) -> str:
    return json.dumps(manifest, indent=1) + "\n"


@pytest.fixture(scope="module")
def manifest() -> dict:
    path = SP / "MANIFEST.json"
    assert path.is_file(), "skills/superpowers/MANIFEST.json missing"
    return json.loads(path.read_text(encoding="utf-8"))


def test_manifest_provenance_complete(manifest: dict) -> None:
    up = manifest["upstream"]
    assert up["repository"] == "https://github.com/obra/superpowers"
    assert up["commit"] == UPSTREAM_COMMIT, "upstream commit not pinned"
    assert len(up["commit"]) == 40, "upstream commit is not a full SHA"
    assert up["commit_date"] == UPSTREAM_COMMIT_DATE
    assert up["upstream_version"] == "v7.0.2"
    assert up["import_date"] == "2026-12-07", "import date not recorded"
    assert up["imported_by"] == IMPORTED_BY
    assert "MIT" in up["license"]
    assert "Jesse Vincent" in up["license"], "copyright holder not recorded"
    assert up["license_sha256"], "license hash not recorded"
    assert up["readme_sha256"], "readme hash not recorded"


def test_imported_inventory_is_exactly_the_fifteen_skills(manifest: dict) -> None:
    on_disk = sorted(p.name for p in SP.iterdir() if p.is_dir())
    in_manifest = sorted(s["name"] for s in manifest["skills"])
    assert on_disk == EXPECTED_SKILLS, (
        f"on-disk superpowers skills diverged from the 15 expected: "
        f"extra={sorted(set(on_disk) - set(EXPECTED_SKILLS))}, "
        f"missing={sorted(set(EXPECTED_SKILLS) - set(on_disk))}"
    )
    assert in_manifest == EXPECTED_SKILLS, "manifest skill set diverged"
    assert manifest["skill_count"] == 15
    # nothing but the 15 skill dirs + LICENSE + README + MANIFEST at top level
    top_level = sorted(p.name for p in SP.iterdir())
    assert top_level == sorted(EXPECTED_SKILLS + [
        "LICENSE", "MANIFEST.json", "README.md",
    ]), f"unexpected files at skills/superpowers/ top level: {top_level}"


def test_every_skill_has_skill_md(manifest: dict) -> None:
    for skill in manifest["skills"]:
        md = SP / skill["name"] / "SKILL.md"
        assert md.is_file(), f"{skill['name']} lacks SKILL.md"
        assert md.stat().st_size > 0


def test_every_manifest_file_hash_matches(manifest: dict) -> None:
    """Checksum parity: recomputed SHA-256s equal the manifest's."""
    checked = 0
    for skill in manifest["skills"]:
        for f in skill["files"]:
            p = SP / skill["name"] / f["path"]
            assert p.is_file(), f"manifest file missing on disk: {p}"
            assert p.stat().st_size == f["bytes"], f"size drift: {p}"
            assert _sha256(p) == f["sha256"], f"HASH MISMATCH: {p}"
            checked += 1
    assert checked == manifest["file_count"], "file_count inconsistent"
    assert checked == 80, f"expected the 80 upstream skill files, got {checked}"


def test_manifest_covers_every_file_in_every_skill_dir(manifest: dict) -> None:
    """No unmanifested files smuggled into the skill directories."""
    for skill in manifest["skills"]:
        d = SP / skill["name"]
        on_disk = sorted(p.relative_to(d).as_posix()
                         for p in d.rglob("*") if p.is_file())
        in_manifest = sorted(f["path"] for f in skill["files"])
        assert on_disk == in_manifest, (
            f"{skill['name']}: on-disk files diverged from the manifest "
            f"(extra={set(on_disk) - set(in_manifest)}, "
            f"missing={set(in_manifest) - set(on_disk)})"
        )


def test_manifest_regeneration_is_deterministic(manifest: dict) -> None:
    """Regenerating the manifest from the tree with the canonical
    algorithm reproduces the committed file byte for byte — and the
    algorithm itself is idempotent (two runs are identical)."""
    committed = (SP / "MANIFEST.json").read_text(encoding="utf-8")
    first = _dump(_build_manifest(SP))
    second = _dump(_build_manifest(SP))
    assert first == second, "regeneration is not idempotent"
    assert committed == first, (
        "committed MANIFEST.json is not the deterministic regeneration of "
        "the tree (content or provenance drift)"
    )
    # the per-skill digest field must also be the documented digest
    rebuilt = json.loads(first)
    for got, want in zip(rebuilt["skills"], manifest["skills"]):
        assert got["skill_sha256"] == want["skill_sha256"]


def test_upstream_paths_are_the_superpowers_layout(manifest: dict) -> None:
    for skill in manifest["skills"]:
        assert skill["upstream_path"] == f"skills/{skill['name']}"
        assert skill["local_path"] == f"skills/superpowers/{skill['name']}"
    assert [s["name"] for s in manifest["skills"]] == sorted(
        s["name"] for s in manifest["skills"]
    ), "skills are not sorted by name (determinism broken)"
    for skill in manifest["skills"]:
        paths = [f["path"] for f in skill["files"]]
        assert paths == sorted(paths), (
            f"{skill['name']}: files not sorted by path (determinism broken)"
        )


def test_license_and_readme_attribution_present(manifest: dict) -> None:
    """The upstream MIT LICENSE and README ride the import verbatim."""
    lic = SP / "LICENSE"
    readme = SP / "README.md"
    assert lic.is_file(), "skills/superpowers/LICENSE (MIT attribution) missing"
    assert readme.is_file(), "skills/superpowers/README.md (attribution) missing"
    assert _sha256(lic) == manifest["upstream"]["license_sha256"]
    assert _sha256(readme) == manifest["upstream"]["readme_sha256"]
    assert lic.read_text(encoding="utf-8").lstrip().startswith("MIT License")
    assert "Jesse Vincent" in lic.read_text(encoding="utf-8")
    assert readme.stat().st_size > 0


def test_no_duplication_with_ecc_agents_or_project_skills(manifest: dict) -> None:
    """The 15 names must not exist anywhere else in the skill layers:
    no superpowers skill was accidentally copied into skills/ecc/,
    .agents/skills/, or the skills/ top level."""
    sp_names = {s["name"] for s in manifest["skills"]}
    ecc_names = {p.name for p in ECC.iterdir() if p.is_dir()}
    agents_names = {p.name for p in AGENTS_SKILLS.iterdir() if p.is_dir()}
    project_names = {p.name for p in (REPO / "skills").iterdir()
                     if p.is_dir()} - {"ecc", "superpowers"}
    assert not sp_names & ecc_names, (
        f"superpowers skill names duplicated under skills/ecc/: "
        f"{sorted(sp_names & ecc_names)}"
    )
    assert not sp_names & agents_names, (
        f"superpowers skill names duplicated under .agents/skills/: "
        f"{sorted(sp_names & agents_names)}"
    )
    assert not sp_names & project_names, (
        f"superpowers skill names duplicated at skills/ top level: "
        f"{sorted(sp_names & project_names)}"
    )


def test_no_symlinks_in_superpowers_tree() -> None:
    # Windows compatibility: plain files only, no symlinks anywhere.
    for p in SP.rglob("*"):
        assert not p.is_symlink(), f"symlink forbidden (Windows): {p}"
    assert not SP.is_symlink()


def test_router_referenced_superpowers_skills_exist() -> None:
    """Every superpowers skill the router can name must exist as a
    complete SKILL.md inside the import tree (the "read completely"
    step must be possible)."""
    router_path = REPO / "scripts" / "skill_router.py"
    spec = importlib.util.spec_from_file_location(
        "skill_router_for_superpowers", router_path)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    routed = set()
    for lane_spec in module.LANES.values():
        for name in lane_spec.get("superpowers", []):
            routed.add(name)
            p = SP / name / "SKILL.md"
            assert p.is_file(), f"routed superpowers skill missing: {p}"
            assert p.stat().st_size > 0
    # all 15 imported skills must be reachable through some lane, and the
    # recommendations must stay within the imported set
    assert routed == set(EXPECTED_SKILLS), (
        f"router superpowers coverage diverged from the 15 imported: "
        f"unrouted={set(EXPECTED_SKILLS) - routed}, "
        f"unknown={routed - set(EXPECTED_SKILLS)}"
    )
    # the content lane is document/media production, not engineering
    # methodology — no superpowers process skill belongs there
    assert module.LANES["content"].get("superpowers", []) == []


def test_superpowers_stay_out_of_release_packaging() -> None:
    """Developer-time assets never enter the EXE/MSI or release zips.

    The structural exclusion (the same one that keeps skills/ecc/ out):
    every packaging input lives UNDER pharma-ml-toolkit/ — the release
    zip walks that root (tools/build_zip.py iter_files), and the
    PyInstaller/Inno packaging resolves everything relative to
    packaging/windows inside it. skills/ sits at the REPOSITORY root,
    outside all of it. Pinned here so a future re-layout cannot
    silently ship the skill trees."""
    # (1) the skill trees are outside the toolkit walk/packaging root
    assert not SP.is_relative_to(TOOLKIT), (
        "skills/superpowers must live outside pharma-ml-toolkit/ "
        "(the packaging root) to stay out of the installer"
    )
    assert not ECC.is_relative_to(TOOLKIT), "skills/ecc drifted into the toolkit"
    # (2) the release-zip walk yields no skills path at all (also guards
    # an accidental pharma-ml-toolkit/skills/ creation)
    source = TOOLKIT / "tools" / "build_zip.py"
    assert source.is_file(), "tools/build_zip.py missing"
    spec = importlib.util.spec_from_file_location(
        "zip_builder_for_superpowers_check", source)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    assert module.ROOT == TOOLKIT, "build_zip walk root drifted"
    for p in module.iter_files():
        rel = p.relative_to(TOOLKIT)
        assert "skills" not in rel.parts, (
            f"a skills path would ship in the release zip: {rel}"
        )
    # (3) the packaging specs reference no skills tree (EXE/MSI inputs)
    for pkg in (TOOLKIT / "packaging" / "windows").glob("*"):
        if pkg.suffix in {".spec", ".iss", ".py", ".ps1", ".bat"}:
            text = pkg.read_text(encoding="utf-8", errors="replace")
            assert "skills/" not in text.replace("\\", "/") and (
                "skills\\" not in text), (
                f"{pkg.name} references a skills tree — developer-time "
                "skills must never be a packaging input"
            )
