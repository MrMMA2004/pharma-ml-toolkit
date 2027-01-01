#!/usr/bin/env python3
"""R707 close verification: query the GitHub API for the release v1.2.296
assets and the recent Actions runs (windows-release, install-smoke,
uninstaller-matrix, security-scan, CI). The PAT is read from the 600-mode
credential file and is NEVER printed."""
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


def get(url):
    req = urllib.request.Request(url, headers=HDRS)
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def main():
    repo = "MrMMA2004/pharma-ml-toolkit"
    # 1. the release + its assets
    rel = get(f"{BASE}/repos/{repo}/releases/tags/v1.2.296")
    print(f"release: {rel.get('name')!r} tag={rel.get('tag_name')} "
          f"draft={rel.get('draft')} prerelease={rel.get('prerelease')} "
          f"target={str(rel.get('target_commitish'))[:12]}")
    for a in rel.get("assets", []):
        print(f"  asset: {a['name']}  {a['size']:,} B  "
              f"downloads={a['download_count']}  updated={a['updated_at']}")
    # 2. recent workflow runs
    runs = get(f"{BASE}/repos/{repo}/actions/runs?per_page=12")
    print(f"\nrecent runs (total {runs.get('total_count')}):")
    for r in runs.get("workflow_runs", [])[:12]:
        print(f"  #{r['run_number']:>4} {r['name'][:38]:38} "
              f"{r['status']}/{r.get('conclusion')}  {r['head_sha'][:9]}  "
              f"{r['created_at']}")
    # 3. HEAD of main
    br = get(f"{BASE}/repos/{repo}/branches/main")
    print(f"\nmain HEAD: {br['commit']['sha'][:12]} "
          f"msg={br['commit']['commit']['message'][:80]!r}")


if __name__ == "__main__":
    sys.exit(main())
