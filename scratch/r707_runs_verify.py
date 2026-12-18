#!/usr/bin/env python3
"""R707 close: verify the Windows Release #74 / Uninstaller Matrix #22 /
CI #782 / Schedule watchdog #1 outcomes plus the release assets."""
import json
import sys
import urllib.request

TOK = open("/home/z/my-project/scratch/.pat_credential").read().strip()
HDRS = {
    "Authorization": f"Bearer {TOK}",
    "Accept": "application/vnd.github+json",
    "User-Agent": "pharma-ml-toolkit-r707-close",
}
BASE = "https://api.github.com"
REPO = "MrMMA2004/pharma-ml-toolkit"


def get(url):
    req = urllib.request.Request(url, headers=HDRS)
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def main():
    runs = get(f"{BASE}/repos/{REPO}/actions/runs?per_page=20")
    wanted = {}
    for r in runs.get("workflow_runs", []):
        name = r["name"]
        key = f"{name}#{r['run_number']}"
        if key in ("Windows Release#74", "Uninstaller Matrix#22", "CI#782",
                   "Schedule watchdog#1", "Release#3", "Push on main#489",
                   "CI#781", "Nightly#20", "Nightly#21"):
            if key not in wanted:  # first (newest) occurrence wins
                wanted[key] = r
    for key, r in wanted.items():
        print(f"{key:24} {r['status']}/{r.get('conclusion')}  "
              f"{r['head_sha'][:9]}  {r['created_at']}  "
              f"url={r['html_url'].rsplit('/', 1)[-1]}")
    # release assets refreshed?
    rel = get(f"{BASE}/repos/{REPO}/releases/tags/v1.2.296")
    print("\nassets:")
    for a in rel.get("assets", []):
        print(f"  {a['name']:42} {a['size']:>13,} B  {a['updated_at']}")


if __name__ == "__main__":
    sys.exit(main())
