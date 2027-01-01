"""Unit tests for the workflow conflict-marker healer (r782 sentry).

The CI lane discovers this module with unittest, matching the other
root-level contract tests:

    python -m unittest discover -s tests -p "test_workflow_self_heal.py"
"""
from __future__ import annotations

import importlib.util
import textwrap
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent


def _load_healer():
    path = REPO_ROOT / "scripts" / "heal_workflow_markers.py"
    spec = importlib.util.spec_from_file_location("heal_workflow_markers", path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


healer = _load_healer()


class HealTextTests(unittest.TestCase):
    def test_intact_file_is_untouched(self) -> None:
        intact = textwrap.dedent(
            """
            name: CI
            on:
              push:
                branches: [main]
            jobs:
              build:
                runs-on: ubuntu-latest
                steps:
                  - run: echo "fine"
            """
        ).lstrip()
        healed, removed = healer.heal_text(intact)
        self.assertEqual(healed, intact)
        self.assertEqual(removed, 0)

    def test_legal_equals_content_is_preserved_in_intact_files(self) -> None:
        # A file with no `<<<<<<<` must never have `=======` stripped,
        # even inside a run block where an equals rule is legal content.
        intact = textwrap.dedent(
            """
            name: CI
            on:
              push:
                branches: [main]
            jobs:
              docs:
                runs-on: ubuntu-latest
                steps:
                  - run: |
                      printf 'header\\n'
                      printf '=======\\n'
                      printf 'row\\n'
            """
        ).lstrip()
        healed, removed = healer.heal_text(intact)
        self.assertEqual(healed, intact)
        self.assertEqual(removed, 0)

    def test_conflicted_file_loses_markers_and_keeps_content(self) -> None:
        conflicted = (
            "name: CI\n"
            "on:\n"
            "  push:\n"
            "    branches: [main]\n"
            "jobs:\n"
            "  build:\n"
            "    steps:\n"
            "      - run: echo first\n"
            "<<<<<<< HEAD\n"
            "\n"
            "<<<<<<< HEAD\n"
            "=======\n"
            ">>>>>>> origin/seat-a\n"
            "=======\n"
            "      - name: Added by the seat\n"
            "        run: echo second\n"
            ">>>>>>> origin/seat-b\n"
            "      - run: echo third\n"
        )
        healed, removed = healer.heal_text(conflicted)
        self.assertEqual(removed, 6)
        self.assertNotIn("<<<<<<<", healed)
        self.assertNotIn(">>>>>>>", healed)
        self.assertIn("- run: echo first", healed)
        self.assertIn("- name: Added by the seat", healed)
        self.assertIn("- run: echo third", healed)
        import yaml

        parsed = yaml.safe_load(healed)
        self.assertEqual(len(parsed["jobs"]["build"]["steps"]), 3)

    def test_marker_without_start_is_untouched(self) -> None:
        # A stray bare `=======` with no `<<<<<<<` anywhere in the file
        # is content, not a conflict.
        intact = (
            "name: CI\non: [push]\njobs:\n  a:\n    steps:\n"
            "      - run: |\n          echo =======\n"
        )
        healed, removed = healer.heal_text(intact)
        self.assertEqual(healed, intact)
        self.assertEqual(removed, 0)


class MarkerLineTests(unittest.TestCase):
    def test_marker_line_shapes(self) -> None:
        self.assertTrue(healer.is_marker_line("<<<<<<< HEAD"))
        self.assertTrue(healer.is_marker_line(">>>>>>> origin/seat-b"))
        self.assertTrue(healer.is_marker_line("======="))
        self.assertFalse(healer.is_marker_line("  - run: echo ok"))
        self.assertFalse(healer.is_marker_line("echo <<<< not a marker"))


if __name__ == "__main__":
    unittest.main()
