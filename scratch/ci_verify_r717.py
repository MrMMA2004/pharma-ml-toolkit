#!/usr/bin/env python3
"""r717 — verify CI at the r716 terminal 6d01d8ad + record the r717 push runs (never predicted) (the never-predict rule:
the push's CI recorded at close, never predicted). Prints run id, status,
conclusion only. The token is read fresh from the 600-mode credential file
via urllib (never on a command line)."""
import json
import urllib.request
from pathlib import Path

CRED = Path("/home/z/my-project/scratch/.pat_credential")
token = CRED.read_text().strip()

def api(path):
    req = urllib.request.Request(
        f"https://api.github.com{path}",
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "pharma-ml-toolkit-housekeeping",
        })
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, None

SHA = "6d01d8ad8370cfa5e76d20877a212c252820cc28"  # the r716 close — the completed terminal
rc, runs = api(f"/repos/MrMMA2004/pharma-ml-toolkit/actions/runs?head_sha={SHA}&per_page=10")
print("runs query:", rc)
if runs:
    for run in runs.get("workflow_runs", []):
        print(f"  #{run['id']} {run['name']!r} event={run['event']} "
              f"status={run['status']} conclusion={run['conclusion']}")
else:
    print("  NO RUNS AT THIS SHA")

rc2, latest = api("/repos/MrMMA2004/pharma-ml-toolkit/actions/workflows/ci.yml/runs?branch=main&per_page=3")
print("ci.yml on main (context):", rc2)
if latest:
    for run in latest.get("workflow_runs", []):
        print(f"  ci.yml #{run['run_number']} @ {run['head_sha'][:8]} "
              f"status={run['status']} conclusion={run['conclusion']}")

# the r717 push's own runs — recorded as observed at close, never predicted
rc3, mine = api("/repos/MrMMA2004/pharma-ml-toolkit/actions/runs?head_sha=5de26e15&per_page=10")
print("r717 push runs (observed at close):", rc3)
if mine:
    for run in mine.get("workflow_runs", []):
        print(f"  #{run['id']} {run['name']!r} event={run['event']} "
              f"status={run['status']} conclusion={run['conclusion']}")
