#!/usr/bin/env python
"""r759 monitor: the release lane's step progress (run id as argv)."""
from __future__ import annotations

import json
import sys
import urllib.request
from pathlib import Path

REPO = "MrMMA2004/pharma-ml-toolkit"
CRED = Path("/home/z/my-project/scratch/.pat_credential")


def api(path: str) -> dict:
    tok = CRED.read_text(encoding="utf-8").strip()
    req = urllib.request.Request(
        f"https://api.github.com{path}",
        headers={
            "Authorization": f"token {tok}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "pharmaml-r759-probe",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def main() -> int:
    run_id = int(sys.argv[1])
    d = api(f"/repos/{REPO}/actions/runs/{run_id}/jobs?per_page=30")
    for job in d.get("jobs", []):
        print(f"[{job['conclusion'] or job['status']}] {job['name'][:50]}")
        for step in job.get("steps", []):
            print(f"    {step['conclusion'] or step['status']:>9}  {step['name'][:58]}")
    run = api(f"/repos/{REPO}/actions/runs/{run_id}")
    print(f"run: {run['status']} / {run['conclusion']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
