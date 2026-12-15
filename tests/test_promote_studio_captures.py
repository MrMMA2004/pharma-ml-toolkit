"""Tests for promoting a CI capture pair onto the landing page."""
from __future__ import annotations

import contextlib
import importlib.util
import io
import tempfile
import unittest
from pathlib import Path

MODULE_PATH = Path(__file__).resolve().parents[1] / "scripts/promote_studio_captures.py"
spec = importlib.util.spec_from_file_location("promote_captures", MODULE_PATH)
assert spec and spec.loader
promote = importlib.util.module_from_spec(spec)
spec.loader.exec_module(promote)

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32


class PromoteCaptureTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name) / "root"
        self.source = Path(self.temp.name) / "captures"
        self.source.mkdir()
        self.write("scripts/check_github_page.py", "CAPTURE_ROUND = 460\n")
        self.write(
            "README.md",
            "<img src=\"pharma-ml-toolkit/docs/gui/screenshots/r460-introduction-desktop.png\">\n"
            "<img src=\"pharma-ml-toolkit/docs/gui/screenshots/r460-machine-learning-desktop.png\">\n"
            "This is a round 460 browser capture.\n",
        )
        self.write("pharma-ml-toolkit/docs/gui/screenshots/r460-introduction-desktop.png", PNG)
        self.write("pharma-ml-toolkit/docs/gui/screenshots/r460-machine-learning-desktop.png", PNG)

    def write(self, name, content):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        if isinstance(content, bytes):
            path.write_bytes(content)
        else:
            path.write_text(content, encoding="utf-8")

    def capture(self, name, data=PNG):
        (self.source / name).write_bytes(data)

    def capture_pair(self, prefix="ci-r512"):
        self.capture(f"{prefix}-introduction-desktop.png")
        self.capture(f"{prefix}-machine-learning-desktop.png")

    def run_promote(self, *args):
        stdout, stderr = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            code = promote.main(list(args))
        return code, stdout.getvalue(), stderr.getvalue()

    def base(self):
        return ["--from", str(self.source), "--root", str(self.root)]

    def test_a_capture_pair_becomes_the_page_round(self):
        self.capture_pair()
        code, out, err = self.run_promote("--round", "512", *self.base())
        self.assertEqual(code, 0, err)
        shots = self.root / "pharma-ml-toolkit/docs/gui/screenshots"
        self.assertTrue((shots / "r512-introduction-desktop.png").is_file())
        self.assertTrue((shots / "r512-machine-learning-desktop.png").is_file())
        checker = (self.root / "scripts/check_github_page.py").read_text(encoding="utf-8")
        self.assertIn("CAPTURE_ROUND = 512", checker)
        readme = (self.root / "README.md").read_text(encoding="utf-8")
        self.assertIn("r512-introduction-desktop.png", readme)
        self.assertIn("round 512 browser capture", readme)
        self.assertNotIn("r460-", readme)
        self.assertIn("check_github_page.py", out)

    def test_an_older_round_is_refused(self):
        self.capture_pair()
        code, _, err = self.run_promote("--round", "459", *self.base())
        self.assertEqual(code, 1)
        self.assertIn("older than the page's round 460", err)

    def test_an_existing_target_is_refused_without_force(self):
        self.capture_pair()
        self.write("pharma-ml-toolkit/docs/gui/screenshots/r512-introduction-desktop.png", PNG)
        code, _, err = self.run_promote("--round", "512", *self.base())
        self.assertEqual(code, 1)
        self.assertIn("already exists", err)
        code, _, err = self.run_promote("--round", "512", "--force", *self.base())
        self.assertEqual(code, 0, err)

    def test_a_missing_capture_stops_the_run(self):
        self.capture("ci-r512-introduction-desktop.png")
        code, _, err = self.run_promote("--round", "512", *self.base())
        self.assertEqual(code, 1)
        self.assertIn("no *-machine-learning-desktop.png", err)

    def test_two_files_for_one_page_stop_the_run(self):
        self.capture_pair()
        self.capture("ci-r513-introduction-desktop.png")
        code, _, err = self.run_promote("--round", "512", *self.base())
        self.assertEqual(code, 1)
        self.assertIn("more than one capture for introduction", err)

    def test_a_file_that_is_not_a_png_stops_the_run(self):
        self.capture_pair()
        self.capture("ci-r512-introduction-desktop.png", b"not a png at all")
        code, _, err = self.run_promote("--round", "512", *self.base())
        self.assertEqual(code, 1)
        self.assertIn("not a PNG", err)

    def test_a_readme_that_does_not_show_the_current_round_stops_the_run(self):
        self.capture_pair()
        self.write("README.md", "This is a round 460 browser capture.\n")
        code, _, err = self.run_promote("--round", "512", *self.base())
        self.assertEqual(code, 1)
        self.assertIn("does not point at the current captures", err)


if __name__ == "__main__":
    unittest.main()
