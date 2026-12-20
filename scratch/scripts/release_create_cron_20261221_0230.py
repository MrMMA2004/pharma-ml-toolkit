#!/usr/bin/env python3
"""Create the v1.2.299 source-only release record via the API (no tag
push: a refs/tags push would dispatch windows-release.yml against the
no-new-exe/MSI directive). Assets: the re-shipped source zip + its
SHA256SUMS.txt. Token in headers only, never in URL/argv/env/output."""
import json
import urllib.request
from pathlib import Path

CRED = Path("/home/z/my-project/scratch/.pat_credential")
token = CRED.read_text().strip()
ZIP = Path("/home/z/my-project/pharma-ml-toolkit/dist/pharma-ml-toolkit-v1.2.299.zip")

BODY = """The source-only release record for **v1.2.299** (round 731, the part30 phases 4/5/6 window + the Phase-8 AMR localization window, completed by the 02:30 housekeeping firing).

Per the standing directive, **no new EXE/MSI installers were built for this release**. The release carries the versioned source archive only:

- `pharma-ml-toolkit-v1.2.299.zip` — built from the tracked files with `tools/build_source_archive.py` (2446 tracked files, 42,198,988 B, SHA-256 `801cbcbdb16689f782e2b9611dd56195e48524c2b6daa74e6bf8577dcd97b38c`), byte-identical across the four committed homes + the offsite mirror.
- `SHA256SUMS.txt` — covers every asset on this release.

Highlights (see the CHANGELOG [1.2.299] section for the whole record): the Applicability Domain feature space for 1000+ feature models (phases 4), the wrong-`.bin` export root cause (phase 5), the Windows CPU-temperature WMI bridge root cause (phase 6), and the AMR report Persian localization lane (phase 8). The landing-page guard's release-record contract is satisfied by this record; the README release-record link points here.
"""


def api(path, method="GET", payload=None, headers=None, data=None):
    h = {"Authorization": f"Bearer {token}", "User-Agent": "pharma-ml-toolkit-housekeeping",
         "Accept": "application/vnd.github+json"}
    if headers:
        h.update(headers)
    req = urllib.request.Request(f"https://api.github.com{path}", method=method,
                                 headers=h, data=data if data is not None else
                                 (json.dumps(payload).encode() if payload else None))
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")
        print(f"HTTP {e.code} on {method} {path}: {body[:300]}")
        raise


import subprocess
FULL_SHA = subprocess.run(["git", "-C", "/home/z/my-project", "rev-parse", "HEAD"],
                          capture_output=True, text=True).stdout.strip()
print(f"target_commitish = {FULL_SHA}")

# 1) create the release (API-created tag does NOT fire the push-tags trigger)
rc, rel = api("/repos/MrMMA2004/pharma-ml-toolkit/releases", "POST", {
    "tag_name": "v1.2.299",
    "target_commitish": FULL_SHA,
    "name": "v1.2.299",
    "body": BODY,
    "draft": False,
    "prerelease": False,
})
print(f"release create -> {rc} id={rel.get('id')} tag={rel.get('tag_name')} html={rel.get('html_url')}")

# 2) upload the source zip asset
upload_url = rel["upload_url"].split("{")[0]
import hashlib
zip_bytes = ZIP.read_bytes()
digest = hashlib.sha256(zip_bytes).hexdigest()
rc2, asset = api(f"/repos/MrMMA2004/pharma-ml-toolkit/releases/{rel['id']}/assets"
                 f"?name=pharma-ml-toolkit-v1.2.299.zip", "POST",
                 headers={"Content-Type": "application/zip"}, data=zip_bytes)
print(f"zip asset -> {rc2} id={asset.get('id')} size={asset.get('size')}")

# 3) SHA256SUMS.txt covering every asset
sums = f"{digest}  pharma-ml-toolkit-v1.2.299.zip\n"
rc3, sums_asset = api(f"/repos/MrMMA2004/pharma-ml-toolkit/releases/{rel['id']}/assets"
                      f"?name=SHA256SUMS.txt", "POST",
                      headers={"Content-Type": "text/plain"}, data=sums.encode())
print(f"SHA256SUMS asset -> {rc3} id={sums_asset.get('id')}")
