"""The release lane must build the archive the landing page requires.

The page checker requires `download/pharma-ml-toolkit-v<version>.zip`, and
the release workflow published only the sdist and the wheel, so that archive
was made by hand. These tests pin the builder the release lane now calls.
"""
from __future__ import annotations

import shutil
import sys
import zipfile
from pathlib import Path

import pytest

TOOLKIT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOLKIT / "tools"))

import build_source_archive  # noqa: E402

needs_git = pytest.mark.skipif(
    shutil.which("git") is None,
    reason="git is not installed, so the tracked file list cannot be read",
)


@pytest.fixture(scope="module")
def archive(tmp_path_factory):
    return build_source_archive.build(tmp_path_factory.mktemp("archive"))


@needs_git
def test_the_archive_is_named_for_the_checkout_version(archive: Path):
    version = (TOOLKIT / "VERSION").read_text(encoding="utf-8").strip()
    assert archive.name == f"pharma-ml-toolkit-v{version}.zip"
    assert archive.stat().st_size > 0


@needs_git
def test_the_archive_holds_tracked_sources_under_the_toolkit_root(archive: Path):
    with zipfile.ZipFile(archive) as bundle:
        names = set(bundle.namelist())
        assert {"VERSION", "pyproject.toml", "src/pharmaml/__init__.py"} <= names
        assert bundle.testzip() is None


@needs_git
def test_the_archive_does_not_contain_itself(archive: Path):
    with zipfile.ZipFile(archive) as bundle:
        names = bundle.namelist()
    assert not [name for name in names if name.startswith(("download/", "dist-archive/", "dist/"))]


@needs_git
def test_a_missing_tracked_file_is_refused(tmp_path, monkeypatch):
    tracked = build_source_archive.tracked_files()
    monkeypatch.setattr(
        build_source_archive, "tracked_files", lambda: tracked + ["does/not/exist.py"]
    )
    with pytest.raises(ValueError, match="tracked file is missing"):
        build_source_archive.build(tmp_path / "out")
