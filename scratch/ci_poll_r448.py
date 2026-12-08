#!/usr/bin/env python3
"""r448 post-close: poll the GitHub Actions runs dispatched by the R448 push
(origin/main = d3abc39c...) and record their conclusions. PAT is read from
the 600-mode credential file in-process; never printed, never in argv."""
import json
import sys
import urllib.request
from pathlib import Path

PAT_FILE = Path("/home/z/my-project/.credentials/github_pat")
REPO = "MrMMA2004/pharma-ml-toolkit"


def main() -> int:
    pat = PAT_FILE.read_text().strip()
    full_sha = sys.argv[1] if len(sys.argv) > 1 else None
    if not full_sha or len(full_sha) != 40:
        print("FAIL: pass the full 40-char head sha")
        return 2
    url = (f"https://api.github.com/repos/{REPO}/actions/runs"
           f"?head_sha={full_sha}&per_page=30")
    req = urllib.request.Request(
        url,
        headers={
            "Authorization": f"Bearer {pat}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "ci-poll-r448",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = json.loads(resp.read().decode())
    runs = data.get("workflow_runs", [])
    print(f"total runs at {full_sha[:12]}: {data.get('total_count', 0)}")
    if not runs:
        print("no runs yet — CI may still be dispatching")
        return 1
    pending = 0
    for r in runs:
        name = r.get("name", "?")
        status = r.get("status", "?")
        concl = r.get("conclusion")
        run_id = r.get("id")
        print(f"  [{run_id}] {name}: {status} / {concl or 'in-flight'}")
        if status != "completed":
            pending += 1
    print("PENDING" if pending else "ALL-COMPLETED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
