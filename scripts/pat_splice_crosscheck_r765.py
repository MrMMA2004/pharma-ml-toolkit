#!/usr/bin/env python3
"""r765 — two-line splice cross-check: scan every upload/MASTER_PROMPT*.pdf,
find token-core lines, splice with adjacent lines to the 93-char target,
compare sha256 against scratch/.pat_credential. Prints only lengths,
positions and MATCH/DIFFER booleans — the secret is never printed."""
import glob
import hashlib
import os
import re
import subprocess

CRED = "/home/z/my-project/scratch/.pat_credential"
CORE = re.compile(r"(ghp_[A-Za-z0-9]{8,}|github_pat_[A-Za-z0-9_]{8,})")


def sha(b):
    return hashlib.sha256(b).hexdigest()


target = open(CRED, "rb").read().strip()
t_sha = sha(target)
t_len = len(target)
print(f"credential target length: {t_len}")

hits = 0
checked = 0
for pdf in sorted(glob.glob("/home/z/my-project/upload/MASTER_PROMPT*.pdf")):
    try:
        r = subprocess.run(["pdftotext", "-layout", pdf, "-"],
                           capture_output=True, text=True, timeout=120)
        if r.returncode != 0:
            continue
        lines = r.stdout.splitlines()
    except Exception:
        continue
    checked += 1
    for i, ln in enumerate(lines):
        if not CORE.search(ln):
            continue
        core = re.sub(r"\s+", "", ln)
        for j in (i + 1, i + 2, i - 1, i - 2):
            if not 0 <= j < len(lines):
                continue
            adj = re.sub(r"\s+", "", lines[j])
            for combo in (core + adj, adj + core):
                if len(combo) == 93 and sha(combo.encode()) == t_sha:
                    hits += 1
                    print(f"MATCH: {os.path.basename(pdf)} lines {i+1}+{j+1} "
                          f"splice == credential (93 chars)")

print(f"pdfs scanned: {checked}")
print(f"splice matches: {hits}")
print("VERDICT:", "CROSS-CHECKED" if hits else "TOKEN FILE STANDS ALONE (no plain master PDF carries the splice this cycle)")
