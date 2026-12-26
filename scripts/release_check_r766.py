#!/usr/bin/env python3
"""r766 release-check probe: list the repo's GitHub releases and their
asset filenames via the REST API, authenticating through a 600-mode
netrc file inside the gitignored .credentials/ home (the token is read
from scratch/.pat_credential, written to the netrc by this script, and
NEVER printed, echoed, or passed on a command line). The netrc is
removed after the probe. Prints release tags + asset names only."""
import json
import os
import stat
import subprocess
from pathlib import Path

ROOT = Path("/home/z/my-project")
CRED = ROOT / "scratch/.pat_credential"
NETRC = ROOT / ".credentials/netrc"
REPO = "MrMMA2004/pharma-ml-toolkit"

tok = CRED.read_text().strip()
NETRC.parent.mkdir(mode=0o700, exist_ok=True)
NETRC.write_text(
    f"machine api.github.com\n    login x-access-token\n    password {tok}\n"
)
NETRC.chmod(0o600)
try:
    r = subprocess.run(
        ["curl", "-sS", "--netrc-file", str(NETRC),
         "-H", "Accept: application/vnd.github+json",
         "-H", "X-GitHub-Api-Version: 2022-11-28",
         f"https://api.github.com/repos/{REPO}/releases?per_page=20"],
        capture_output=True, text=True, check=False, timeout=60,
    )
finally:
    NETRC.unlink(missing_ok=True)

print("curl rc:", r.returncode, "| stderr:", (r.stderr or "").strip()[:120])
try:
    rels = json.loads(r.stdout)
except Exception:
    print("non-JSON response head:", (r.stdout or "")[:200])
    raise SystemExit(1)

print(f"releases: {len(rels)}")
exe_or_msi = []
for rel in rels:
    assets = rel.get("assets", []) or []
    names = [a.get("name", "") for a in assets]
    bad = [n for n in names if n.lower().endswith((".exe", ".msi"))]
    exe_or_msi.extend(bad)
    print(f"  tag={rel.get('tag_name')} name={rel.get('name')!r} "
          f"draft={rel.get('draft')} assets={names or 'none'}")
print("EXE/MSI assets on any release:", exe_or_msi or "NONE")
print("VERDICT:", "CLEAN" if not exe_or_msi else "VIOLATION")
