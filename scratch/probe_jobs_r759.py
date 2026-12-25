#!/usr/bin/env python
"""r759 probe 2: the failing jobs + steps of the two failed runs."""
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


def jobs(run_id: int) -> None:
    d = api(f"/repos/{REPO}/actions/runs/{run_id}/jobs?per_page=40")
    print(f"== run {run_id} ==")
    for job in d.get("jobs", []):
        concl = job["conclusion"]
        mark = "FAIL" if concl not in ("success", "skipped", None) else "ok  "
        print(f"  [{mark}] {job['name'][:44]} | {concl}")
        if mark == "FAIL":
            for step in job.get("steps", []):
                if step["conclusion"] not in ("success", "skipped", None):
                    print(f"        step: {step['name'][:60]} -> {step['conclusion']}")


def main() -> int:
    for run_id in (51818369687, 51820304906):
        jobs(run_id)
    return 0


if __name__ == "__main__":
    sys.exit(main())
