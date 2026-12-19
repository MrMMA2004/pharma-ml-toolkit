#!/usr/bin/env python3
"""r722 CI receipts: collect the workflow-run verdicts for the durable tip
3fab6100 (the r721 push) and any queued/running states. Never prints tokens.
"""
import json
import urllib.request
from pathlib import Path

CRED = Path("/home/z/my-project/scratch/.pat_credential")
token = CRED.read_text().strip()
HEAD = "3fab6100c4b9c0235cae972003c8fa1a1ac29239"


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


rc, runs = api(f"/repos/MrMMA2004/pharma-ml-toolkit/actions/runs?head_sha={HEAD}&per_page=20")
print(f"GET actions/runs @ {HEAD[:8]} -> {rc}")
if runs:
    for run in runs.get("workflow_runs", []):
        print(f"  #{run['id']} [{run['name']}] {run['status']} / {run['event']} -> conclusion: {run['conclusion']} (attempt {run['run_attempt']})")

# also the latest runs overall (any newer pushes?)
rc2, latest = api("/repos/MrMMA2004/pharma-ml-toolkit/actions/runs?per_page=8")
print(f"GET latest actions/runs -> {rc2}")
for run in latest.get("workflow_runs", []):
    print(f"  #{run['id']} [{run['name']}] {run['status']}/{run['event']} -> {run['conclusion']} @ {run['head_sha'][:10]} ({run['created_at']})")
