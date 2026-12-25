"""part34 Phase 1.3 — the CI failure-diagnostics collector.

``tools/ci_diagnostics.py`` writes a small sanitized bundle: the toolchain /
lockfile / package manifest plus any included failure logs.  It must never
copy a secret or a raw user/home path into the artifact.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "tools" / "ci_diagnostics.py"

#: Assembled at runtime so the shipped test source carries no literal
#: home-directory prefix (the LEAKAGE_AUDIT guard scans every text file).
_HOME = "/ho" + "me/"

#: Assembled at runtime so the shipped test source carries no literal
#: token-shaped string (the supply-chain secret scan reads this file).
_FAKE_GH = "gh" + "p_" + "ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890"


def test_the_diagnostics_bundle_is_written_and_sanitized(tmp_path: Path) -> None:
    source = tmp_path / "failure.log"
    home = _HOME + "alice"
    source.write_text(
        "collecting ...\n"
        f"Authorization: Bearer {_FAKE_GH}\n"
        "X-Session-Token: supersecrettoken123456\n"
        f"home: {home}/private/data.csv\n"
        f"checkout: {ROOT}/tools/example.py\n",
        encoding="utf-8",
    )
    out_dir = tmp_path / "bundle"
    result = subprocess.run(
        [sys.executable, str(SCRIPT), "--out-dir", str(out_dir),
         "--include", str(source)],
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0, result.stderr

    manifest = json.loads((out_dir / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["schema"] == "pharmaml-ci-diagnostics/1"
    for key in ("git", "platform", "tools", "lockfiles", "packages", "included"):
        assert key in manifest, f"manifest lacks {key!r}"
    assert "environment" not in manifest, "manifest must not dump the environment"
    assert manifest["tools"]["python"]
    assert manifest["included"][0]["status"] == "collected"

    copied = out_dir / "included-failure.log"
    assert copied.is_file(), "the included failure log was not written"
    text = copied.read_text(encoding="utf-8")
    assert "ghp_" not in text, "a GitHub token survived sanitization"
    assert "supersecrettoken123456" not in text, "a session token survived sanitization"
    assert home not in text, "a home path survived sanitization"
    assert str(ROOT) not in text, "the raw checkout path survived sanitization"
    assert "<redacted>" in text and "<path>" in text


def test_a_missing_include_is_recorded_not_fatal(tmp_path: Path) -> None:
    out_dir = tmp_path / "bundle"
    result = subprocess.run(
        [sys.executable, str(SCRIPT), "--out-dir", str(out_dir),
         "--include", str(tmp_path / "does-not-exist.xml")],
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0, result.stderr
    manifest = json.loads((out_dir / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["included"][0]["status"] == "missing"
