#!/usr/bin/env python3
"""r781 — poll the windows-release workflow run for the v1.2.314 tag
(v2: query the workflow's own runs list — the repo-wide list's first
page got crowded off by the push-triggered CI runs)."""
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
        headers["Authorization"] = "Bearer " + CRED.read_text().strip()
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode())


def main() -> int:
    wf = get(f"{REPO_API}/actions/workflows/windows-release.yml/runs"
             "?per_page=5")
    for run in wf.get("workflow_runs", []):
        if run.get("head_branch") == "v1.2.314":
            status, conc = run["status"], run.get("conclusion")
            print(f"run_id={run['id']} status={status} conclusion={conc} "
                  f"created={run['created_at']} "
                  f"updated={run['updated_at']}")
            # the release assets check when complete
            if status == "completed":
                tag = get(f"{REPO_API}/releases/tags/v1.2.314")
                assets = tag.get("assets", [])
                print(f"release: {tag.get('name')} draft={tag.get('draft')} "
                      f"assets={len(assets)}")
                for a in assets:
                    print(f"  {a['name']}: {a['size']:,} B")
                exe = [a for a in assets if a["name"].endswith(".exe")]
                msi = [a for a in assets if a["name"].endswith(".msi")]
                print("EXE-MSI-VERDICT:",
                      "BOTH-PRESENT" if exe and msi else "MISSING")
            return 0
    print("no v1.2.314 run in the workflow's recent list")
    return 1


if __name__ == "__main__":
    sys.exit(main())
