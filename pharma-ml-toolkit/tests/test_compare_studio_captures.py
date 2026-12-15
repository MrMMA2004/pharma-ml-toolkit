"""Tests for the capture comparison tool.

The tool needs Pillow. It is an optional pin in `requirements.txt` and the
nightly lane installs it, so the test skips with a named reason elsewhere
instead of failing for a missing wheel.
"""
from __future__ import annotations

import contextlib
import importlib.util
import io
import sys
from pathlib import Path

import pytest

PIL = pytest.importorskip("PIL", reason="Pillow is not installed, so the capture comparison cannot run")
from PIL import Image  # noqa: E402

MODULE_PATH = Path(__file__).resolve().parents[2] / "scripts/compare_studio_captures.py"
spec = importlib.util.spec_from_file_location("compare_captures", MODULE_PATH)
assert spec and spec.loader
compare = importlib.util.module_from_spec(spec)
spec.loader.exec_module(compare)


def write_png(path: Path, colour, size=(64, 32)) -> Path:
    Image.new("RGB", size, colour).save(path)
    return path


def run(*args):
    stdout, stderr = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
        code = compare.main(list(args))
    return code, stdout.getvalue(), stderr.getvalue()


def test_identical_captures_change_nothing(tmp_path):
    before = write_png(tmp_path / "before.png", (10, 20, 30))
    after = write_png(tmp_path / "after.png", (10, 20, 30))
    code, out, err = run(str(before), str(after), "--max-change", "0")
    assert code == 0, err
    assert "0 of 2048 pixels changed" in out


def test_a_whole_page_change_is_reported_and_marked(tmp_path):
    before = write_png(tmp_path / "before.png", (0, 0, 0))
    after = write_png(tmp_path / "after.png", (255, 255, 255))
    diff = tmp_path / "diff.png"
    code, out, err = run(str(before), str(after), "--max-change", "0.5", "--diff-out", str(diff))
    assert code == 1
    assert "2048 of 2048 pixels changed" in out
    assert diff.is_file()
    with Image.open(diff) as image:
        assert image.getpixel((0, 0))[0] == 255


def test_a_small_change_stays_under_the_limit(tmp_path):
    before = write_png(tmp_path / "before.png", (0, 0, 0))
    after = write_png(tmp_path / "after.png", (0, 0, 0))
    with Image.open(after) as image:
        pixels = image.load()
        for x in range(8):
            pixels[x, 0] = (255, 0, 0)
        image.save(after)
    code, out, err = run(str(before), str(after), "--max-change", "0.01")
    assert code == 0, err
    assert "8 of 2048 pixels changed" in out


def test_a_size_change_is_reported_as_a_layout_change(tmp_path):
    before = write_png(tmp_path / "before.png", (0, 0, 0), (64, 32))
    after = write_png(tmp_path / "after.png", (0, 0, 0), (80, 32))
    code, _, err = run(str(before), str(after))
    assert code == 1
    assert "different sizes" in err


def test_a_missing_capture_stops_the_run(tmp_path):
    before = write_png(tmp_path / "before.png", (0, 0, 0))
    code, _, err = run(str(before), str(tmp_path / "absent.png"))
    assert code == 1
    assert "does not exist" in err
