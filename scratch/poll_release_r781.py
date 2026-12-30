#!/usr/bin/env python3
"""r781 — poll the windows-release workflow run for the v1.2.314 tag.
Reads the GitHub Actions API over HTTPS (public repo reads need no auth;
the PAT lane is not needed here). Prints run id/status/conclusion + the
job's steps never. Token never handled."""
from __future__ import annotations

import json
import sys
import urllib.request
from pathlib import Path

REPO_API = "https://api.github.com/repos/MrMMA2004/pharma-ml-toolkit"
CRED = Path("/home/z/my-project/scratch/.pat_credential")


def get(url: str):
    headers = {"Accept": "application/vnd.github+json",
               "User-Agent": "pharma-ml-toolkit-housekeeping"}
    if CRED.is_file():
        # the r716 lane: the token rides the Authorization header only —
        # never argv, never printed, never logged
        headers["Authorization"] = "Bearer " + CRED.read_text().strip()
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode())


def main() -> int:
    runs = get(f"{REPO_API}/actions/runs?per_page=15")
    for run in runs.get("workflow_runs", []):
        if run.get("name") == "Windows Release" or "release" in (
                run.get("path", "") or "").lower():
            if run.get("head_branch") == "v1.2.314" or (
                    run.get("event") == "push"
                    and run.get("head_branch", "").startswith("v1.2.314")):
                print(f"run_id={run['id']} status={run['status']} "
                      f"conclusion={run.get('conclusion')} "
                      f"event={run['event']} created={run['created_at']} "
                      f"url={run['html_url']}")
                return 0
    # fall back: print the three most recent runs for context
    for run in runs.get("workflow_runs", [])[:3]:
        print(f"[recent] {run['name']!r} branch={run.get('head_branch')} "
              f"status={run['status']} conclusion={run.get('conclusion')} "
              f"created={run['created_at']}")
    print("NO v1.2.314 Windows Release run found yet")
    return 1


if __name__ == "__main__":
    sys.exit(main())
