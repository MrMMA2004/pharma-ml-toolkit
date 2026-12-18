#!/usr/bin/env python3
"""r718 — diagnose the red CI at main HEAD: ci.yml #808 @ 4d7bbdb8 failed.
Pulls the run's jobs + failed steps and the failing job's log tail.
Token from the 600-mode credential file, never printed."""
import json
import urllib.request
from pathlib import Path

CRED = Path("/home/z/my-project/.credentials/github_pat")
token = CRED.read_text().strip()

def api(path, raw=False):
    req = urllib.request.Request(
        f"https://api.github.com{path}",
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "pharma-ml-toolkit-housekeeping",
        })
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            data = r.read()
            return r.status, (data if raw else json.loads(data.decode()))
    except urllib.error.HTTPError as e:
        return e.code, None

run_id = None
rc, runs = api("/repos/MrMMA2004/pharma-ml-toolkit/actions/workflows/ci.yml/runs?branch=main&per_page=5")
for run in runs.get("workflow_runs", []):
    if run["head_sha"].startswith("4d7bbdb8"):
        run_id = run["id"]
        print(f"#808 id={run_id} event={run['event']} status={run['status']} "
              f"conclusion={run['conclusion']}")
        break
if not run_id:
    print("run not found"); raise SystemExit(1)

rc, jobs = api(f"/repos/MrMMA2004/pharma-ml-toolkit/actions/runs/{run_id}/jobs?per_page=50")
print(f"jobs: {rc}")
for job in jobs.get("jobs", []):
    print(f"  {job['name']!r}: {job['conclusion']}")
    for step in job.get("steps", []):
        if step.get("conclusion") not in ("success", "skipped", None):
            print(f"    step {step['number']} {step['name']!r} -> {step['conclusion']}")
