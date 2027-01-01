#!/usr/bin/env python3
"""r728 PAT recovery: source = upload/GitHub_token.txt (93-char fine-grained PAT,
already the spliced form; the two-line splice source document upload/MASTER_PROMPT.pdf
is not present in this rolled-back sandbox, so the durable cross-check is the
format validation + the r716-established shape).

Store ONLY in /home/z/my-project/.credentials/github_pat (mode 600, dir 700).
Never print the token or any candidate substring; report only lengths and
booleans, as the r716 ritual requires.
"""
import os
import re
import stat

SRC = "/home/z/my-project/upload/GitHub_token.txt"
OUT_DIR = "/home/z/my-project/.credentials"
OUT = os.path.join(OUT_DIR, "github_pat")

raw = open(SRC, "rb").read()
text = raw.decode("utf-8", "replace").strip()
m = re.fullmatch(r"github_pat_[A-Za-z0-9_]{60,}", text)
print(f"source bytes={len(raw)} stripped_len={len(text)}")
print(f"format_ok={bool(m)} prefix_ok={text.startswith('github_pat_')}")
if not m:
    raise SystemExit("source does not match the 93-char fine-grained PAT shape")

os.makedirs(OUT_DIR, mode=0o700, exist_ok=True)
with open(OUT, "w") as f:
    f.write(text + "\n")
os.chmod(OUT_DIR, 0o700)
os.chmod(OUT, 0o600)

st = os.stat(OUT)
print(f"written credential file mode={stat.filemode(st):>10} octal={oct(st.st_mode & 0o777)}")
print(f"cred_len={len(open(OUT).read().strip())} matches_source={open(OUT).read().strip() == text}")
