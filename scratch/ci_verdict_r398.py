#!/usr/bin/env python3
"""r398: report the live CI verdict for the r397-addendum push (ecf6df5d)
and the G-4 studio-frontend lane. Token used only in headers, never printed."""
import json
import subprocess

TOKEN = open("/home/z/my-project/.credentials/github_pat").read().strip()
H = ["-H", f"Authorization: Bearer {TOKEN}",
     "-H", "Accept: application/vnd.github+json"]
REPO = "MrMMA2004/pharma-ml-toolkit"
SHA = "ecf6df5d84f017d27c6c076852f1fe07a32695c8"


def get(url):
    return json.loads(subprocess.run(
        ["curl", "-sS", *H, url],
        capture_output=True, text=True, timeout=60).stdout)


# workflow runs for this head sha (all workflows)
runs = get(f"https://api.github.com/repos/{REPO}/actions/runs?head_sha={SHA}&per_page=50")
wf_runs = runs.get("workflow_runs", [])
print(f"workflow runs for {SHA[:8]}: {len(wf_runs)}")
for w in wf_runs:
    print(f"  {w['name']!r}: status={w['status']} conclusion={w['conclusion']} run_id={w['id']}")

# combined check-runs summary for the sha
combo = get(f"https://api.github.com/repos/{REPO}/commits/{SHA}/check-runs?per_page=100")
cruns = combo.get("check_runs", []) or combo.get("total_count", 0)
if isinstance(cruns, list):
    bad = [c for c in cruns if c.get("conclusion") not in ("success", "skipped", "neutral")]
    print(f"check-runs: total={len(cruns)} non-green={len(bad)}")
    for c in bad:
        print(f"  RED: {c['name']} conclusion={c.get('conclusion')} details={c.get('details_url')}")
    if not bad and cruns:
        print("ALL CHECK-RUNS GREEN for the r397 addendum push")
