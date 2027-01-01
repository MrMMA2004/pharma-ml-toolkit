#!/usr/bin/env python3
"""Idempotent asset upload for the v1.2.299 release record: fetch the
existing release by tag, upload the source zip (from the stable
download/ home — dist/ is transient in this sandbox) + SHA256SUMS.txt.
Token in headers only, never in URL/argv/env/output."""
import hashlib
import json
import urllib.request
import urllib.error
from pathlib import Path

CRED = Path("/home/z/my-project/scratch/.pat_credential")
token = CRED.read_text().strip()
ZIP = Path("/home/z/my-project/download/pharma-ml-toolkit-v1.2.299.zip")


def api(path, method="GET", headers=None, data=None):
    h = {"Authorization": f"Bearer {token}", "User-Agent": "pharma-ml-toolkit-housekeeping",
         "Accept": "application/vnd.github+json"}
    if headers:
        h.update(headers)
    req = urllib.request.Request(f"https://api.github.com{path}", method=method,
                                 headers=h, data=data)
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")[:400]


rc, rel = api("/repos/MrMMA2004/pharma-ml-toolkit/releases/tags/v1.2.299")
print(f"release fetch -> {rc}")
if rc != 200:
    print("release missing; CREATE IT FIRST with the earlier script")
    raise SystemExit(1)
print(f"  id={rel['id']} tag={rel['tag_name']} draft={rel['draft']} target={rel.get('target_commitish','')[:10]}")
existing = {a["name"] for a in rel.get("assets", [])}
print(f"  existing assets: {sorted(existing)}")

def upload(upload_base, path, headers=None, data=None):
    h = {"Authorization": f"Bearer {token}", "User-Agent": "pharma-ml-toolkit-housekeeping"}
    if headers:
        h.update(headers)
    req = urllib.request.Request(f"{upload_base}{path}", method="POST", headers=h, data=data)
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")[:400]


UPLOAD_BASE = "https://uploads.github.com"
zip_bytes = ZIP.read_bytes()
digest = hashlib.sha256(zip_bytes).hexdigest()
print(f"  zip {len(zip_bytes)} B sha256 {digest}")

if "pharma-ml-toolkit-v1.2.299.zip" not in existing:
    rc2, asset = upload(UPLOAD_BASE,
                        f"/repos/MrMMA2004/pharma-ml-toolkit/releases/{rel['id']}/assets"
                        f"?name=pharma-ml-toolkit-v1.2.299.zip",
                        headers={"Content-Type": "application/zip"}, data=zip_bytes)
    print(f"zip asset -> {rc2} {str(asset)[:120]}")
else:
    print("zip asset already present — skipping")

sums = f"{digest}  pharma-ml-toolkit-v1.2.299.zip\n"
if "SHA256SUMS.txt" not in existing:
    rc3, sums_asset = upload(UPLOAD_BASE,
                             f"/repos/MrMMA2004/pharma-ml-toolkit/releases/{rel['id']}/assets"
                             f"?name=SHA256SUMS.txt",
                             headers={"Content-Type": "text/plain"}, data=sums.encode())
    print(f"SHA256SUMS asset -> {rc3} {str(sums_asset)[:120]}")
else:
    print("SHA256SUMS already present — skipping")

rc4, rel2 = api("/repos/MrMMA2004/pharma-ml-toolkit/releases/tags/v1.2.299")
if rc4 == 200:
    for a in rel2.get("assets", []):
        print(f"  FINAL asset: {a['name']} {a['size']} B state={a['state']}")
    print(f"  html_url: {rel2.get('html_url')}")
