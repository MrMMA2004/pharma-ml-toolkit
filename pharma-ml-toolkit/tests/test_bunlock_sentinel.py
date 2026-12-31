"""The bun.lock sentinel's contract tests (r782 — brainstorm item 13).

Pins the two honest outcomes and both remedies:
  * a matching lockfile verifies clean;
  * a drifted lockfile fails with the restore/re-record remedies;
  * ``--record`` re-baselines the current lockfile.

The tests own their lockfile paths under tmp_path exclusively — the
repository's real frontend/bun.lock must never be written from a test
(the first draft of this suite made exactly that mistake and was
caught by the baseline hash; this shape makes it impossible).
"""
from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path

TOOLS = Path(__file__).resolve().parent.parent / "tools"


def load_sentinel():
    path = TOOLS / "bunlock_sentinel.py"
    spec = importlib.util.spec_from_file_location("bunlock_sentinel", path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules.setdefault("bunlock_sentinel", module)
    spec.loader.exec_module(module)
    return module


sentinel = load_sentinel()


def test_verify_passes_when_lockfile_matches_baseline(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(sentinel, "LOCKFILE", tmp_path / "bun.lock")
    monkeypatch.setattr(sentinel, "BASELINE", tmp_path / "baseline.json")
    (tmp_path / "bun.lock").write_text("locked-dependency-content\n", encoding="utf-8")
    assert sentinel.main(["--record"]) == 0
    # unchanged lockfile verifies clean
    assert sentinel.main(["--verify"]) == 0
    assert "matches the baseline" in capsys.readouterr().out


def test_verify_fails_loudly_when_lockfile_drifts(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(sentinel, "LOCKFILE", tmp_path / "bun.lock")
    monkeypatch.setattr(sentinel, "BASELINE", tmp_path / "baseline.json")
    (tmp_path / "bun.lock").write_text("locked-dependency-content\n", encoding="utf-8")
    assert sentinel.main(["--record"]) == 0
    (tmp_path / "bun.lock").write_text("silently-resolved-different-content\n", encoding="utf-8")
    assert sentinel.main(["--verify"]) == 1
    captured = capsys.readouterr()
    assert "drifted" in captured.out
    assert "git checkout -- frontend/bun.lock" in captured.out
    assert "--record" in captured.out


def test_record_rebaselines_the_current_lockfile(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(sentinel, "LOCKFILE", tmp_path / "bun.lock")
    monkeypatch.setattr(sentinel, "BASELINE", tmp_path / "baseline.json")
    (tmp_path / "bun.lock").write_text("a-new-deliberate-resolution\n", encoding="utf-8")
    assert sentinel.main(["--record"]) == 0
    payload = json.loads((tmp_path / "baseline.json").read_text(encoding="utf-8"))
    assert payload["schema"] == sentinel.SCHEMA
    assert payload["lines"] == 1
    assert "review" in payload["note"].lower()
    # and the new baseline now verifies clean
    assert sentinel.main(["--verify"]) == 0


def test_missing_baseline_demands_the_first_record(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(sentinel, "LOCKFILE", tmp_path / "bun.lock")
    monkeypatch.setattr(sentinel, "BASELINE", tmp_path / "absent-baseline.json")
    (tmp_path / "bun.lock").write_text("content\n", encoding="utf-8")
    assert sentinel.main(["--verify"]) == 1
    assert "missing" in capsys.readouterr().out
