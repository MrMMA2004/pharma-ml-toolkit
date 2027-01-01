"""Tests for the scheduled-workflow watchdog."""
from __future__ import annotations

import contextlib
import importlib.util
import io
import json
import tempfile
import unittest
from pathlib import Path

MODULE_PATH = Path(__file__).resolve().parents[1] / "scripts/check_schedule_health.py"
spec = importlib.util.spec_from_file_location("schedule_health", MODULE_PATH)
assert spec and spec.loader
watch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(watch)


class ScheduleHealthTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / "runs.json"

    def runs(self, items):
        self.path.write_text(json.dumps(items), encoding="utf-8")

    def run_watch(self, *extra):
        stdout, stderr = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            code = watch.main(
                [
                    "--workflow",
                    "nightly.yml",
                    "--runs",
                    str(self.path),
                    "--now",
                    "2026-12-14T12:00:00Z",
                    *extra,
                ]
            )
        return code, stdout.getvalue(), stderr.getvalue()

    def test_recent_success_passes(self):
        self.runs(
            [
                {
                    "workflowName": "Nightly",
                    "event": "schedule",
                    "conclusion": "success",
                    "createdAt": "2026-12-14T02:05:00Z",
                }
            ]
        )
        code, out, err = self.run_watch("--max-age-hours", "36")
        self.assertEqual(code, 0)
        self.assertIn("age 9.9 h", out)
        self.assertEqual(err, "")

    def test_stale_success_fails(self):
        self.runs(
            [
                {
                    "event": "schedule",
                    "conclusion": "success",
                    "createdAt": "2026-12-10T02:05:00Z",
                }
            ]
        )
        code, _, err = self.run_watch("--max-age-hours", "36")
        self.assertEqual(code, 1)
        self.assertIn("STALE", err)

    def test_a_manual_success_does_not_mask_a_dead_schedule(self):
        self.runs(
            [
                {
                    "event": "workflow_dispatch",
                    "conclusion": "success",
                    "createdAt": "2026-12-14T10:00:00Z",
                }
            ]
        )
        code, _, err = self.run_watch("--max-age-hours", "36")
        self.assertEqual(code, 1)
        self.assertIn("no schedule run", err)
        code, _, _ = self.run_watch("--max-age-hours", "36", "--event", "any")
        self.assertEqual(code, 0)

    def test_a_failed_run_still_proves_the_schedule_fired(self):
        # A schedule that fires and then fails is the Nightly badge's
        # business. This script watches for silence, so a failed run counts
        # unless --require-success is given.
        self.runs(
            [
                {
                    "event": "schedule",
                    "conclusion": "failure",
                    "createdAt": "2026-12-14T02:05:00Z",
                },
                {
                    "event": "schedule",
                    "conclusion": "success",
                    "createdAt": "2026-11-20T02:05:00Z",
                },
            ]
        )
        code, out, err = self.run_watch("--max-age-hours", "36")
        self.assertEqual(code, 0, err)
        self.assertIn("age 9.9 h", out)
        code, _, err = self.run_watch("--max-age-hours", "36", "--require-success")
        self.assertEqual(code, 1)
        self.assertIn("STALE", err)

    def test_no_scheduled_run_yet_passes_in_the_bootstrap_grace(self):
        self.runs([])
        code, out, err = self.run_watch(
            "--max-age-hours",
            "960",
            "--workflow-added-at",
            "2026-12-10T00:00:00Z",
        )
        self.assertEqual(code, 0, err)
        self.assertIn("bootstrap", out)
        self.assertEqual(err, "")

    def test_no_scheduled_run_still_fails_after_the_bootstrap_grace(self):
        self.runs([])
        code, _, err = self.run_watch(
            "--max-age-hours",
            "36",
            "--workflow-added-at",
            "2026-12-10T00:00:00Z",
        )
        self.assertEqual(code, 1)
        self.assertIn("no schedule run", err)

    def test_a_malformed_workflow_added_at_is_an_error(self):
        self.runs([])
        code, _, err = self.run_watch(
            "--max-age-hours", "960", "--workflow-added-at", "not-a-time"
        )
        self.assertEqual(code, 2)
        self.assertIn("watchdog", err)

    def test_a_malformed_run_list_is_an_error_not_a_pass(self):
        self.path.write_text("{not json", encoding="utf-8")
        code, _, err = self.run_watch("--max-age-hours", "36")
        self.assertEqual(code, 2)
        self.assertIn("watchdog", err)

    def test_a_timestamp_without_a_time_zone_is_rejected(self):
        self.runs(
            [{"event": "schedule", "conclusion": "success", "createdAt": "2026-12-14T02:05:00"}]
        )
        code, _, err = self.run_watch("--max-age-hours", "36")
        self.assertEqual(code, 2)
        self.assertIn("time zone", err)

    def test_empty_history_is_dead_without_the_flag(self):
        self.runs([])
        code, _, err = self.run_watch("--max-age-hours", "36")
        self.assertEqual(code, 1)
        self.assertIn("never have fired", err)

    def test_pending_first_fire_flag_answers_zero_not_dead(self):
        # A monthly schedule that landed on the default branch after its
        # first cron slot has an empty history that proves nothing. The
        # flag turns the false dead verdict into an honest pending one.
        self.runs([])
        code, _, err = self.run_watch(
            "--max-age-hours", "960", "--allow-pending-first-fire"
        )
        self.assertEqual(code, 0, err)
        self.assertIn("PENDING FIRST FIRE", err)
        # a non-empty history is still judged by the age limit: the flag
        # only covers the zero-run case
        self.runs(
            [
                {
                    "event": "schedule",
                    "conclusion": "success",
                    "createdAt": "2026-11-01T04:05:00Z",
                }
            ]
        )
        code, _, err = self.run_watch(
            "--max-age-hours", "960", "--allow-pending-first-fire"
        )
        self.assertEqual(code, 1)
        self.assertIn("STALE", err)


if __name__ == "__main__":
    unittest.main()
