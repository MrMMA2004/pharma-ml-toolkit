"""Tests for the r782 release-automation tools (manifest + notes)."""
from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path

import pytest

TOOLS = Path(__file__).resolve().parent.parent / "tools"


def load(name: str):
    path = TOOLS / name
    spec = importlib.util.spec_from_file_location(name[:-3], path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules.setdefault(name[:-3], module)
    spec.loader.exec_module(module)
    return module


update_manifest = load("update_manifest.py")
release_notes = load("release_notes.py")

SUMS = """\
e210f251927b636f26a78d953cef246166c60dd3e602543b29b86bf3b6159945  PharmaML_Studio_Setup_v1.2.314.exe  653772925
5ce0f59dcbe847ffb0317b97154d1374430c06fb891015660375f433c1a1a345  PharmaML_Studio_v1.2.314.msi  860570457
4ead56eed68b86d0342da9145f6fa1e68fa7233b48fea2877ef6b28002d0e7d5  pharma-ml-toolkit-v1.2.314.zip  44361861
e1f1e1dee647385a9a533306e7db3b190826c3cb13d24f481e4e947868cf8d4a  pharmaml-1.2.314-py3-none-any.whl
"""


@pytest.fixture()
def sums_file(tmp_path: Path) -> Path:
    path = tmp_path / "SHA256SUMS.txt"
    path.write_text(SUMS, encoding="utf-8")
    return path


class TestParseSums:
    def test_parses_digests_names_and_optional_sizes(self, sums_file: Path) -> None:
        entries = update_manifest.parse_sums(sums_file)
        assert len(entries) == 4
        assert entries[0]["name"] == "PharmaML_Studio_Setup_v1.2.314.exe"
        assert entries[0]["sha256"] == "e210f251927b636f26a78d953cef246166c60dd3e602543b29b86bf3b6159945"
        assert entries[0]["size"] == 653772925
        assert entries[3]["size"] == 0  # the wheel line carries no size column

    def test_rejects_malformed_lines(self, tmp_path: Path) -> None:
        bad = tmp_path / "bad.txt"
        bad.write_text("not-a-digest  name\n", encoding="utf-8")
        with pytest.raises(ValueError, match="malformed sums line"):
            update_manifest.parse_sums(bad)

    def test_skips_comments_and_blanks(self, tmp_path: Path) -> None:
        f = tmp_path / "c.txt"
        f.write_text("# comment\n\n" + SUMS.splitlines()[0] + "\n", encoding="utf-8")
        assert len(update_manifest.parse_sums(f)) == 1


class TestBuildManifest:
    def test_builds_the_full_manifest(self, sums_file: Path) -> None:
        entries = update_manifest.parse_sums(sums_file)
        manifest = update_manifest.build_manifest("1.2.314", entries, "2026-12-30", "stable")
        assert manifest["schema"] == "pharmaml-update-manifest/1"
        assert manifest["version"] == "1.2.314"
        assert manifest["released"] == "2026-12-30"
        downloads = manifest["downloads"]
        assert set(downloads) == {"windows_exe", "windows_msi", "source_zip"}
        assert downloads["windows_exe"]["size_bytes"] == 653772925
        assert downloads["windows_msi"]["url"].endswith("v1.2.314.msi")
        assert downloads["source_zip"]["sha256"].startswith("4ead56ee")

    def test_requires_both_installers(self, sums_file: Path) -> None:
        entries = [e for e in update_manifest.parse_sums(sums_file)
                   if "Setup_v" not in str(e["name"])]
        with pytest.raises(ValueError, match="windows_exe"):
            update_manifest.build_manifest("1.2.314", entries, None, "stable")

    def test_rejects_non_dotted_versions(self, sums_file: Path) -> None:
        entries = update_manifest.parse_sums(sums_file)
        with pytest.raises(ValueError, match="dotted-number"):
            update_manifest.build_manifest("next", entries, None, "stable")


class TestManifestCli:
    def test_cli_writes_valid_json(self, tmp_path: Path, sums_file: Path, capsys) -> None:
        out = tmp_path / "latest.json"
        version_file = tmp_path / "VERSION"
        version_file.write_text("1.2.314\n", encoding="utf-8")
        rc = update_manifest.main([
            "--sums", str(sums_file), "--out", str(out),
            "--version-file", str(version_file), "--released", "2026-12-30",
        ])
        assert rc == 0
        manifest = json.loads(out.read_text(encoding="utf-8"))
        assert manifest["version"] == "1.2.314"
        assert "windows_exe" in manifest["downloads"]
        assert "wrote" in capsys.readouterr().out

    def test_cli_fails_loudly_without_the_sums_file(self, tmp_path: Path) -> None:
        rc = update_manifest.main([
            "--sums", str(tmp_path / "missing.txt"),
            "--version", "1.2.314",
        ])
        assert rc == 1


CHANGELOG = """\
## [1.2.315] — 2026-12-31 — round 782, the follow-up program

- The auto-update channel: the opt-in Settings check, the manifest
  generator, and the release-notes automation.
- The cross-run deltas on the uncertainty comparison.

## [1.2.314] — 2026-12-30 — round 781, the v1.2.314 RELEASE

- The release pump and the eleven-dispatch saga.

## [1.2.313] — 2026-12-29 — round 776
"""


class TestReleaseNotes:
    def test_extracts_the_exact_version_section(self) -> None:
        date, body = release_notes.extract_section(CHANGELOG, "1.2.315")
        assert date == "2026-12-31"
        assert "auto-update channel" in body
        assert "release pump" not in body

    def test_missing_version_is_an_error(self) -> None:
        with pytest.raises(ValueError, match="no section"):
            release_notes.extract_section(CHANGELOG, "9.9.9")

    def test_body_renders_header_content_compare_and_digests(self, sums_file) -> None:
        entries = update_manifest.parse_sums(sums_file)
        body = release_notes.render_body("1.2.315", CHANGELOG, entries)
        assert body.startswith("# PharmaML toolkit v1.2.315 — 2026-12-31")
        assert "auto-update channel" in body
        assert "compare/...v1.2.315" in body
        assert "| Artifact | SHA-256 |" in body
        assert "PharmaML_Studio_Setup_v1.2.314.exe" in body
        assert "unsigned by default" in body

    def test_body_without_sums_omits_the_digest_table(self) -> None:
        body = release_notes.render_body("1.2.314", CHANGELOG, None)
        assert "Artifact digests" not in body
        assert "release pump" in body

    def test_cli_stdout_round_trip(self, tmp_path: Path, capsys) -> None:
        changelog = tmp_path / "CHANGELOG.md"
        changelog.write_text(CHANGELOG, encoding="utf-8")
        rc = release_notes.main([
            "--version", "1.2.315", "--changelog", str(changelog), "--stdout",
        ])
        assert rc == 0
        out = capsys.readouterr().out
        assert out.startswith("# PharmaML toolkit v1.2.315")

    def test_cli_errors_are_loud_not_empty(self, tmp_path: Path, capsys) -> None:
        changelog = tmp_path / "CHANGELOG.md"
        changelog.write_text(CHANGELOG, encoding="utf-8")
        rc = release_notes.main([
            "--version", "1.2.99", "--changelog", str(changelog), "--stdout",
        ])
        assert rc == 1
        assert "error" in capsys.readouterr().err.lower()
