#!/usr/bin/env python3
"""Fail when a scheduled workflow has not succeeded recently.

A scheduled workflow can stop firing without a red run. GitHub disables a
schedule after 60 days of repository inactivity, and a broken cron entry shows
nothing at all. Silence looks the same as health. This script turns the
silence into a failure.

Read a run list that `gh run list --json ...` wrote, then compare the newest
*scheduled* run with a maximum age::

    gh run list --workflow nightly.yml --event schedule --limit 20 \\
      --json workflowName,createdAt,conclusion,status,event > runs.json
    python scripts/check_schedule_health.py --workflow nightly.yml \\
      --runs runs.json --max-age-hours 36

The default rule is liveness: a schedule that fires and then fails is the
Nightly badge's business, not this script's. Pass `--require-success` to
demand a green run instead.

A workflow added to the default branch cannot have a scheduled run yet.
Pass `--workflow-added-at <ISO time>` (the first commit time of the
workflow file on the default branch): when no scheduled run exists, a
workflow inside its first max-age window answers bootstrap, not stale.
After that window, no run still fails.

Exit status is 0 when a recent run exists, and 1 otherwise.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path


def parse_time(text: str) -> datetime:
    """Parse a GitHub timestamp, which ends in Z."""
    if not isinstance(text, str) or not text.strip():
        raise ValueError(f"run timestamp is missing: {text!r}")
    moment = datetime.fromisoformat(text.strip())
    if moment.tzinfo is None:
        raise ValueError(f"run timestamp has no time zone: {text!r}")
    return moment


def newest_run(
    runs: list[dict], event: str | None, require_success: bool = False
) -> datetime | None:
    """Return the creation time of the newest matching run, or None."""
    newest: datetime | None = None
    for run in runs:
        if event and run.get("event") != event:
            continue
        if require_success and run.get("conclusion") != "success":
            continue
        created = parse_time(run.get("createdAt", ""))
        if newest is None or created > newest:
            newest = created
    return newest


def describe_age(age: timedelta) -> str:
    """Say the age in the unit that reads best."""
    hours = age.total_seconds() / 3600.0
    if hours < 48:
        return f"{hours:.1f} h"
    return f"{hours / 24:.1f} days"


def load_runs(path: str) -> list[dict]:
    """Read the JSON array that `gh run list --json ...` writes."""
    text = sys.stdin.read() if path == "-" else Path(path).read_text(encoding="utf-8")
    payload = json.loads(text or "[]")
    if not isinstance(payload, list):
        raise TypeError("the run list must be a JSON array")
    return [run for run in payload if isinstance(run, dict)]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--workflow", required=True, help="workflow file name, for the report")
    parser.add_argument("--runs", required=True, help="run list JSON written by gh, or - for stdin")
    parser.add_argument("--max-age-hours", type=float, required=True)
    parser.add_argument(
        "--event",
        default="schedule",
        help="only count runs from this event (default: schedule; 'any' counts every event)",
    )
    parser.add_argument("--now", help="override the current time, for tests (ISO 8601)")
    parser.add_argument(
        "--require-success",
        action="store_true",
        help="count only green runs; by default any run proves the schedule fired",
    )
    parser.add_argument(
        "--allow-pending-first-fire",
        action="store_true",
        help="an EMPTY run history answers pending-first-fire (exit 0) instead "
        "of dead -- for a monthly (or slower) schedule that landed on the "
        "default branch after its first cron slot and cannot have fired yet; "
        "a non-empty history is still judged by the age limit as usual",
    )
    parser.add_argument(
        "--workflow-added-at",
        help=(
            "ISO 8601 time the workflow first entered the default branch; "
            "with no scheduled run yet, the check allows the first max-age "
            "window as a bootstrap grace and fails after it"
        ),
    )
    args = parser.parse_args(argv)

    try:
        runs = load_runs(args.runs)
        event = None if args.event == "any" else args.event
        newest = newest_run(runs, event, args.require_success)
        now = parse_time(args.now) if args.now else datetime.now(UTC)
        added = (
            parse_time(args.workflow_added_at)
            if args.workflow_added_at
            else None
        )
    except (OSError, ValueError) as exc:
        print(f"::error title=Schedule watchdog::{args.workflow}: {exc}", file=sys.stderr)
        return 2

    limit = timedelta(hours=args.max_age_hours)
    counts = f"{len(runs)} run(s) in the list, event={args.event}"
    wanted = "successful " if args.require_success else ""
    if newest is None:
        if added is not None and now - added <= limit:
            print(
                f"{args.workflow}: no {wanted}{args.event} run yet; workflow "
                f"entered the default branch {describe_age(now - added)} ago "
                f"(grace {describe_age(limit)}; {counts}) — bootstrap, "
                "not stale."
            )
            return 0
        if args.allow_pending_first_fire:
            message = (
                f"{args.workflow}: no {args.event} run yet — PENDING FIRST FIRE "
                f"({counts}). The schedule landed on the default branch after "
                "its first cron slot and cannot have fired yet; liveness is "
                "unverifiable, not proven dead. The next cron slot decides."
            )
            if os.environ.get("GITHUB_ACTIONS") == "true":
                print(f"::warning title=Schedule watchdog::{message}", file=sys.stderr)
            print(message, file=sys.stderr)
            return 0
            return 0
        message = (
            f"{args.workflow}: no {wanted}{args.event} run in the list ({counts}). "
            "The schedule may never have fired, or it stopped firing."
        )
        if os.environ.get("GITHUB_ACTIONS") == "true":
            print(f"::error title=Schedule watchdog::{message}", file=sys.stderr)
        print(message, file=sys.stderr)
        return 1

    age = now - newest
    line = (
        f"{args.workflow}: newest {wanted}{args.event} run "
        f"{newest.isoformat(timespec='minutes')}, age {describe_age(age)} "
        f"(limit {describe_age(limit)}; {counts})"
    )
    if age > limit:
        message = f"{line} — STALE. The schedule may have stopped firing."
        if os.environ.get("GITHUB_ACTIONS") == "true":
            print(f"::error title=Schedule watchdog::{message}", file=sys.stderr)
        print(message, file=sys.stderr)
        return 1
    print(line)
    return 0


if __name__ == "__main__":
    sys.exit(main())
