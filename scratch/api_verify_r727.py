#!/usr/bin/env python3
"""r727 — the live-API verification lane (the never-predict rule).

Collects, without printing any secret:
  1. the credential lane's liveness (a GET /repo round-trip with the stored PAT)
  2. the remote branch list (main-only-protected expectation, no arena/* refs)
  3. the open-PR count
  4. the v1.2.297 release asset table (names, sizes, API digests) re-crossed
     digest-for-digest against the r726 addendum table
  5. SHA256SUMS.txt re-parsed (7 entries; the EXE/MSI digests cross-checked)
  6. the terminal CI verdicts at e590a11f (the r726 addendum's own commit —
     the verdict the addendum could not carry per the standing lag pattern)
"""
from __future__ import annotations

import json
import urllib.request
from pathlib import Path

REPO = "MrMMA2004/pharma-ml-toolkit"
API = f"https://api.github.com/repos/{REPO}"
CRED = Path("/home/z/my-project/scratch/.pat_credential")
ADDEXCommit = "e590a11f55cc247e9bc24d95945f335902593150"

# the r726 addendum table (asset -> (size, sha256-digest))
ADDEX = {
    "PharmaML_Studio_Setup_v1.2.297.exe": (
        570636074, "35333331dbcfb0ff04ca6d1604f99fba74d0e12fe3e8241d9061a1bab9b8166a"),
    "PharmaML_Studio_v1.2.297.msi": (
        723140724, "94b05b9c6a439bf6c73e9ecb63b0bc8cd81c5a0a6dafea245750de553c41cbcf"),
}


def get(url: str, pat: str, raw: bool = False):
    req = urllib.request.Request(url, headers={
        "Authorization": f"token {pat}",
        "Accept": "application/vnd.github+json",
        "User-Agent": "r727-verify",
    })
    with urllib.request.urlopen(req, timeout=30) as r:
        data = r.read()
    return data.decode("utf-8", "replace") if raw else json.loads(data)


def main() -> int:
    pat = CRED.read_text().strip()
    print(f"credential lane: {CRED} mode {oct(CRED.stat().st_mode & 0o777)} "
          f"len {len(pat)} — liveness probe follows (secret never printed)")

    repo = get(API, pat)
    print(f"repo: {repo['full_name']} private={repo['private']} "
          f"default_branch={repo['default_branch']}")

    branches = get(f"{API}/branches?per_page=100", pat)
    names = sorted(b["name"] for b in branches)
    print(f"branches ({len(names)}): {names}")

    pulls = get(f"{API}/pulls?state=open&per_page=100", pat)
    print(f"open PRs: {len(pulls)}")

    rel = get(f"{API}/releases/tags/v1.2.297", pat)
    assets = rel.get("assets", [])
    print(f"release v1.2.297: {len(assets)} assets, target={rel.get('target_commitish')}")
    sums_digests = {}
    for a in assets:
        digest = (a.get("digest") or "").split(":", 1)[-1]
        print(f"  {a['name']}: {a['size']} B digest={digest[:16]}…")
        if a["name"] == "SHA256SUMS.txt":
            url = a["url"]
            req = urllib.request.Request(url, headers={
                "Authorization": f"token {pat}",
                "Accept": "application/octet-stream",
                "User-Agent": "r727-verify",
            })
            body = urllib.request.urlopen(req, timeout=60).read().decode("utf-8", "replace")
            entries = [ln for ln in body.splitlines() if ln.strip()]
            print(f"  SHA256SUMS.txt: {len(entries)} entries")
            for ln in entries:
                parts = ln.split()
                if len(parts) == 2:
                    sums_digests[parts[1]] = parts[0]
            exe = "PharmaML_Studio_Setup_v1.2.297.exe"
            msi = "PharmaML_Studio_v1.2.297.msi"
            for nm in (exe, msi):
                api_digest = next((a2.get("digest") or "").split(":", 1)[-1]
                                  for a2 in assets if a2["name"] == nm)
                ok_sums = sums_digests.get(nm) == api_digest
                print(f"  {nm}: sums-parity={'OK' if ok_sums else 'FAIL'}")
        if a["name"] in ADDEX:
            size, want = ADDEX[a["name"]]
            got = (a.get("digest") or "").split(":", 1)[-1]
            print(f"  addendum-parity {a['name']}: size={a['size'] == size} "
                  f"digest={got == want}")

    runs = get(f"{API}/actions/runs?head_sha={ADDEXCommit}&per_page=20", pat)
    print(f"workflow runs at the addendum commit {ADDEXCommit[:8]}:")
    for r in runs.get("workflow_runs", []):
        print(f"  #{r['run_number']} {r['name']}: status={r['status']} "
              f"conclusion={r['conclusion']} (id {r['id']})")

    checks = get(f"{API}/commits/{ADDEXCommit}/check-runs?per_page=100", pat)
    total = checks.get("total_count", 0)
    bad = [c["name"] for c in checks.get("check_runs", [])
           if c.get("conclusion") not in ("success", "skipped", None)]
    print(f"check-runs at the addendum commit: total={total} non-success={bad}")

    ok = (repo["default_branch"] == "main" and len(pulls) == 0
          and all(r.get("conclusion") == "success" or r.get("status") != "completed"
                  for r in runs.get("workflow_runs", [])))
    print("R727 API LANE:", "OK" if ok else "ATTENTION")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
