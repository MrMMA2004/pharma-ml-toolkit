"""ECC import integrity (part23 Stage E, §8.1 acceptance).

Verifies, against the live tree:
- every manifest entry's file exists at its local path with the recorded
  sha256 and byte size (content hashes match the manifest);
- the manifest skill count equals the on-disk skill-directory count
  (no silently omitted or extra skills);
- the upstream LICENSE is present with the recorded hash (attribution);
- the provenance block is complete (repository, commit, import date);
- the existing project skills are untouched (the 19 named skills still
  present, each with a non-empty SKILL.md);
- the curated .agents/skills/ routing copies are hash-identical to their
  skills/ecc/ sources (the Windows-compatible real-file integration).
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[2]
ECC = REPO / "skills" / "ecc"
AGENTS_SKILLS = REPO / ".agents" / "skills"

# The project-specific skills that must remain untouched by the import.
PROJECT_SKILLS = [
    "ASR", "LLM", "TTS", "VLM", "agent-browser", "charts", "docx",
    "fullstack-dev", "image-edit", "image-generation", "image-search",
    "pdf", "pptx", "skill-creator", "skill-finder-cn", "task-review",
    "video-understand", "xlsx",
]

# The curated routing set (AGENTS.md table) copied verbatim to .agents/skills/.
# part28 Phase 2 adds the two design skills to the react lane's guidance set.
CURATED = [
    "tdd-workflow", "verification-loop", "python-patterns", "python-testing",
    "fastapi-patterns", "api-design", "mle-workflow", "pytorch-patterns",
    "ai-regression-testing", "benchmark-methodology", "react-patterns",
    "react-testing", "react-performance", "frontend-a11y", "rust-patterns",
    "rust-testing", "windows-desktop-e2e", "browser-qa", "e2e-testing",
    "security-review", "deployment-patterns", "generating-python-installer",
    "architecture-decision-records", "repo-scan", "living-docs-governance",
    "codebase-onboarding", "design-system", "frontend-design-direction",
]


def _sha256(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


@pytest.fixture(scope="module")
def manifest() -> dict:
    path = ECC / "MANIFEST.json"
    assert path.is_file(), "skills/ecc/MANIFEST.json missing"
    return json.loads(path.read_text(encoding="utf-8"))


def test_manifest_provenance_complete(manifest: dict) -> None:
    up = manifest["upstream"]
    assert up["repository"] == "https://github.com/affaan-m/ECC"
    assert up["commit"], "upstream commit not recorded"
    assert len(up["commit"]) == 40, "upstream commit is not a full SHA"
    assert up["import_date"], "import date not recorded"
    assert "MIT" in up["license"]
    assert up["license_sha256"], "license hash not recorded"


def test_license_present_and_hashed(manifest: dict) -> None:
    lic = ECC / "LICENSE"
    assert lic.is_file(), "skills/ecc/LICENSE (MIT attribution) missing"
    assert _sha256(lic) == manifest["upstream"]["license_sha256"]


def test_every_manifest_file_hash_matches(manifest: dict) -> None:
    checked = 0
    for skill in manifest["skills"]:
        for f in skill["files"]:
            p = REPO / skill["local_path"] / f["path"]
            assert p.is_file(), f"manifest file missing on disk: {p}"
            assert p.stat().st_size == f["bytes"], f"size drift: {p}"
            assert _sha256(p) == f["sha256"], f"HASH MISMATCH: {p}"
            checked += 1
    assert checked == manifest["file_count"], "file_count inconsistent"


def test_manifest_covers_every_skill_directory(manifest: dict) -> None:
    on_disk = {p.name for p in ECC.iterdir() if p.is_dir()}
    in_manifest = {s["name"] for s in manifest["skills"]}
    assert on_disk == in_manifest, (
        f"silent divergence -- on disk not in manifest: {sorted(on_disk - in_manifest)}; "
        f"in manifest not on disk: {sorted(in_manifest - on_disk)}"
    )
    assert manifest["skill_count"] == len(on_disk)


def test_every_skill_has_skill_md(manifest: dict) -> None:
    for skill in manifest["skills"]:
        md = REPO / skill["local_path"] / "SKILL.md"
        assert md.is_file(), f"{skill['name']} lacks SKILL.md"
        assert md.stat().st_size > 0


def test_upstream_paths_are_the_ecc_layout(manifest: dict) -> None:
    for skill in manifest["skills"]:
        assert skill["upstream_path"] == f"skills/{skill['name']}"
        assert skill["local_path"] == f"skills/ecc/{skill['name']}"


def test_project_skills_untouched() -> None:
    for name in PROJECT_SKILLS:
        md = REPO / "skills" / name / "SKILL.md"
        assert md.is_file(), f"project skill lost: skills/{name}/SKILL.md"
        assert md.stat().st_size > 0


def test_curated_agents_copies_hash_identical() -> None:
    for name in CURATED:
        src = ECC / name
        dst = AGENTS_SKILLS / name
        assert dst.is_dir(), f"curated copy missing: .agents/skills/{name}"
        src_files = sorted(p.relative_to(src).as_posix() for p in src.rglob("*") if p.is_file())
        dst_files = sorted(p.relative_to(dst).as_posix() for p in dst.rglob("*") if p.is_file())
        assert src_files == dst_files, (
            f".agents/skills/{name} file set diverged from skills/ecc/{name}"
        )
        for rel in src_files:
            assert _sha256(src / rel) == _sha256(dst / rel), (
                f".agents/skills/{name}/{rel} hash differs from skills/ecc source"
            )


def test_no_symlinks_in_agents_integration() -> None:
    # Windows compatibility: the .agents/skills/ integration must be real
    # files, never symlinks.
    for p in AGENTS_SKILLS.rglob("*"):
        assert not p.is_symlink(), f"symlink forbidden (Windows): {p}"
