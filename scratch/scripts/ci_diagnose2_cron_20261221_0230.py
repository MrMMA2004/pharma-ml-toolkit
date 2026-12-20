#!/usr/bin/env python3
"""Deep CI diagnosis: verdicts at the phase-tips + the actual lint errors
from the failed Python 3.12 job log. Token in header only."""
import json
import re
import urllib.request
from pathlib import Path

CRED = Path("/home/z/my-project/scratch/.pat_credential")
token = CRED.read_text().strip()


def api(path, raw=False):
    req = urllib.request.Request(
        f"https://api.github.com{path}",
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "text/plain" if raw else "application/vnd.github+json",
            "User-Agent": "pharma-ml-toolkit-housekeeping",
        })
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            data = r.read()
            return r.status, data.decode("utf-8", "replace") if raw else json.loads(data.decode())
    except urllib.error.HTTPError as e:
        return e.code, None


# 1) verdicts at the earlier tips
import subprocess

TIP_SHA = {
    "ee2d4c74": subprocess.run(["git", "-C", "/home/z/my-project", "rev-parse", "ee2d4c74"],
                              capture_output=True, text=True).stdout.strip(),
    "fb473060": subprocess.run(["git", "-C", "/home/z/my-project", "rev-parse", "fb473060"],
                              capture_output=True, text=True).stdout.strip(),
}
for tip, label in [("ee2d4c74", "phases 4/5/6"), ("fb473060", "r730 final")]:
    full = TIP_SHA[tip]
    rc, runs = api(f"/repos/MrMMA2004/pharma-ml-toolkit/actions/runs?head_sha={full}&per_page=10")
    if runs:
        for run in runs.get("workflow_runs", []):
            print(f"{label} {tip[:8]} #{run['id']} [{run['name'][:30]}] -> {run['conclusion']}")

# 2) the lint errors from the Python 3.12 job of run 50661312060
rc, jobs = api("/repos/MrMMA2004/pharma-ml-toolkit/actions/runs/50661312060/jobs?per_page=30")
job_id = None
if jobs:
    for j in jobs.get("jobs", []):
        if j["name"] == "Python 3.12":
            job_id = j["id"]
print(f"\nPython 3.12 job id: {job_id}")
if job_id:
    rc2, log = api(f"/repos/MrMMA2004/pharma-ml-toolkit/actions/jobs/{job_id}/logs", raw=True)
    print(f"log fetch -> {rc2} ({len(log or '')} bytes)")
    if log:
        lines = log.splitlines()
        for i, ln in enumerate(lines):
            if re.search(r"(error|would reformat|F[0-9]{3}|E[0-9]{3}|Failed|failed)", ln, re.I):
                print(f"  {ln[:160]}")
        # tail context
        print("  --- tail ---")
        for ln in lines[-12:]:
            print(f"  | {ln[:160]}")
