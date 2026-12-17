#!/usr/bin/env python3
"""r714 — build the batchc_r544-561 / wave1-4_r562-591 consolidation manifest
(the SCRATCH_CLEANUP_AUDIT §7 deferred item, the brief's CONSOLIDATE class:
'multiple small related artifacts can be represented by one reusable script
plus an index/manifest without losing unique evidence'). The 147 files stay
in place (146 unique contents — the single duplicate group fa.keys==en.keys is
the audit's documented referenced pair); this manifest is the index. Also
secret-scans every file (the brief's credential-like class check)."""
import hashlib
import json
import re
from pathlib import Path

SCRATCH = Path("/home/z/my-project/scratch")
FAMILY = sorted(
    p for pat in ("batchc_r5*", "wave*_r5*") for p in SCRATCH.glob(pat)
)
SECRET_PAT = re.compile(rb"github_pat_|ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|PRIVATE KEY")

entries = []
secret_hits = []
for d in FAMILY:
    for p in sorted(d.rglob("*")):
        if not p.is_file():
            continue
        data = p.read_bytes()
        if SECRET_PAT.search(data):
            secret_hits.append(str(p))
        entries.append({
            "path": str(p.relative_to(SCRATCH)),
            "bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
            "class": "KEEP_EVIDENCE",
        })

manifest = {
    "family": "batchc_r544-561 + wave1-4_r562-591 (the bilingual-flight evidence)",
    "generated": "r714 (2026-12-17)",
    "rule": ("CONSOLIDATE per the part28 brief §7.2: the artifacts stay in place; "
             "this index represents the family. 147 files / 146 distinct contents "
             "(the one duplicate group fa.keys==en.keys is the referenced pair "
             "pinned by the frontend i18n test — KEEP_EVIDENCE per the r713 rule)."),
    "secret_scan": "zero hits" if not secret_hits else f"HITS: {secret_hits}",
    "files": entries,
}

out = SCRATCH / "batchc_wave_manifest_r714.json"
out.write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n",
               encoding="utf-8")
print(f"manifest written: {out.name}")
print(f"dirs={len(FAMILY)} files={len(entries)} "
      f"distinct={len({e['sha256'] for e in entries})}")
print("secret-scan:", manifest["secret_scan"])
