#!/usr/bin/env python3
"""r716 PAT recovery: two-line splice from upload/MASTER_PROMPT.pdf -> 93-char token.

Store ONLY in scratch/.pat_credential (mode 600). Never print the token or any
candidate substring; report only lengths, positions and hash-equality booleans.
Cross-check by sha256 against upload/GitHub_token.txt (93 B).
"""
import hashlib
import os
import re
import subprocess
import sys

UPLOAD = "/home/z/my-project/upload"
PDF = os.path.join(UPLOAD, "MASTER_PROMPT.pdf")
TXT = os.path.join(UPLOAD, "GitHub_token.txt")
OUT = "/home/z/my-project/scratch/.pat_credential"

# 1. extract text
raw = subprocess.run(
    ["pdftotext", "-layout", PDF, "-"],
    capture_output=True, text=True, timeout=60,
)
if raw.returncode != 0:
    raw = subprocess.run(["pdftotext", PDF, "-"], capture_output=True, text=True, timeout=60)
if raw.returncode != 0:
    sys.exit("pdftotext failed")

lines = raw.stdout.splitlines()

# 2. hunt for candidate lines: any line containing a token-ish core
CORE = re.compile(r"(ghp_[A-Za-z0-9]{8,}|github_pat_[A-Za-z0-9_]{8,})")
cand = [(i, ln.strip()) for i, ln in enumerate(lines) if CORE.search(ln)]
print(f"candidate lines with a token core: {len(cand)} at {[(i) for i, _ in cand]}")

def sha(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()

ok = False

if len(cand) >= 1:
    # single (or multiple) candidate: splice with the neighbouring line(s).
    # The token is split across two lines ("two-line splice"); a line holding
    # the core is 76 chars and needs the adjacent line's tail to reach 93.
    i0 = cand[0][0]
    core_txt = re.sub(r"\s+", "", cand[0][1])
    best = None
    for j in (i0 + 1, i0 + 2, i0 - 1, i0 - 2):
        if 0 <= j < len(lines):
            for combo in (core_txt + re.sub(r"\s+", "", lines[j]),
                          re.sub(r"\s+", "", lines[j]) + core_txt):
                if len(combo) == 93 and re.match(r"^(ghp_|github_pat_|gho_|ghu_|ghs_|ghr_)", combo):
                    best = combo
                    print(f"spliced with line {j}: joined length {len(combo)}")
                    break
            if best:
                break
    tok_final = best if best else core_txt
    print(f"single-candidate core length: {len(core_txt)}; spliced: {bool(best)}")

if not tok_final:
    sys.exit("no token candidate recovered")

print(f"final candidate length: {len(tok_final)}")

# 3. cross-check against GitHub_token.txt by hash
txt_bytes = open(TXT, "rb").read().strip()
h_txt = sha(txt_bytes)
h_cand = sha(tok_final.encode())
match = (h_txt == h_cand) and (len(txt_bytes.decode()) == len(tok_final))
print(f"reference GitHub_token.txt length: {len(txt_bytes)}")
print(f"hash match vs GitHub_token.txt: {match}")
print(f"prefix family ok: {bool(re.match(r'^(ghp_|github_pat_|gho_|ghu_|ghs_|ghr_)', tok_final))}")

# 4. store 600-mode
old = None
if os.path.exists(OUT):
    old = sha(open(OUT, "rb").read().strip())
    print(f"existing credential file hash equal to candidate: {old == h_cand}")

if old != h_cand:
    fd = os.open(OUT, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    os.write(fd, tok_final.encode())
    os.close(fd)
    os.chmod(OUT, 0o600)

st = os.stat(OUT)
print(f"stored: mode {oct(st.st_mode & 0o777)}, size {st.st_size}")

sys.exit(0 if match else 2)
