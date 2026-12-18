#!/usr/bin/env python3
"""r425 open-of-round API verdicts: CI at HEAD, latest release assets, pen-test runs.

Reads the PAT from .credentials/github_pat (0600). NEVER prints the token or any
derived URL with credentials. Output: verdict lines only.
"""
import json
import os
import sys
import urllib.request
from pathlib import Path

REPO = "MrMMA2004/pharma-ml-toolkit"
ROOT = Path(__file__).resolve().parent.parent
TOKEN = (ROOT / ".credentials" / "github_pat").read_text(encoding="utf-8").strip()

API = "https://api.github.com"


def api(path: str, expect_ok: bool = True):
    req = urllib.request.Request(
        f"{API}{path}",
        headers={
            "Authorization": f"Bearer {TOKEN}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "pharma-ml-toolkit-housekeeping",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", "replace")[:300]
        if expect_ok:
            print(f"  !! HTTP {exc.code} on {path}: {body}")
        return {"error": exc.code, "body": body}


def main() -> int:
    head = sys.argv[1] if len(sys.argv) > 1 else "da722922"

    # 1. CI conclusion at HEAD (branch protection-style check runs)
    runs = api(f"/repos/{REPO}/actions/runs?head_sha={head}&per_page=30")
    if "workflow_runs" in runs:
        rows = runs["workflow_runs"]
        print(f"== CI runs at HEAD {head[:8]}: {len(rows)} ==")
        for r in rows:
            print(
                f"  {r['name'][:44]:44s} {r['status']:12s} "
                f"conclusion={r['conclusion']} id={r['id']}"
            )
    else:
        print("  !! no workflow_runs payload")

    # 2. Latest release + assets
    rel = api(f"/repos/{REPO}/releases/latest")
    if "tag_name" in rel:
        print(f"== latest release: {rel['tag_name']} ({rel.get('name','')}) ==")
        for a in rel.get("assets", []):
            print(f"  asset {a['name']:40s} {a['size']:>13,d} B  state={a['state']}")
        if not rel.get("assets"):
            print("  (no assets attached)")
    else:
        print("  !! no latest release payload")

    # 3. Pen-test dispatches (two known ids)
    for rid in (46921860735, 47176803009):
        r = api(f"/repos/{REPO}/actions/runs/{rid}", expect_ok=False)
        if "id" in r:
            print(
                f"== pen-test {rid}: status={r.get('status')} "
                f"conclusion={r.get('conclusion')} event={r.get('event')} =="
            )
        else:
            print(f"== pen-test {rid}: lookup failed ({r.get('error')}) ==")

    # 4. Recent runs overall (last 8) for the pen-test workflow picture
    recent = api(f"/repos/{REPO}/actions/runs?per_page=8")
    if "workflow_runs" in recent:
        print("== 8 most recent runs ==")
        for r in recent["workflow_runs"]:
            print(
                f"  #{r['id']} {r['name'][:36]:36s} {r['status']:11s} "
                f"concl={r['conclusion']} created={r['created_at']} head={r['head_sha'][:8]}"
            )

    # 5. Open PRs (dependabot #17/#18 state)
    prs = api(f"/repos/{REPO}/pulls?state=open&per_page=20")
    if isinstance(prs, list):
        print(f"== open PRs: {len(prs)} ==")
        for p in prs:
            print(f"  #{p['number']} {p['title'][:60]} head={p['head']['ref']}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
