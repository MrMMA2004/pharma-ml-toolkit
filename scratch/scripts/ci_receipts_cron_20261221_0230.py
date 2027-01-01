#!/usr/bin/env python3
"""Cron firing 2026-12-21 02:30 CI receipts: verdicts for the pushed tips
bbb70e1f (the 00:30 receipt) and 6d12835e (the part30 Phase 8 substance,
pushed by this firing). Token read from the 600-mode credential into a
request header only — never in URL/argv/env/output."""
import json
import urllib.request
from pathlib import Path

CRED = Path("/home/z/my-project/scratch/.pat_credential")
token = CRED.read_text().strip()
TIPS = ["bbb70e1fcaf4203936752aa79c5d358e6c2a5048", "6d12835e84eb0696ceca10e589d7e7caacba0c5d"]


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


for tip in TIPS:
    rc, runs = api(f"/repos/MrMMA2004/pharma-ml-toolkit/actions/runs?head_sha={tip}&per_page=20")
    print(f"GET actions/runs @ {tip[:8]} -> {rc}")
    if runs:
        for run in runs.get("workflow_runs", []):
            print(f"  #{run['id']} [{run['name'][:44]}] {run['status']}/{run['event']} -> {run['conclusion']} (attempt {run['run_attempt']}, {run['created_at']})")

rc2, latest = api("/repos/MrMMA2004/pharma-ml-toolkit/actions/runs?per_page=8")
print(f"GET latest actions/runs -> {rc2}")
if latest:
    for run in latest.get("workflow_runs", []):
        print(f"  #{run['id']} [{run['name'][:44]}] {run['status']}/{run['event']} -> {run['conclusion']} @ {run['head_sha'][:8]} ({run['created_at']})")
