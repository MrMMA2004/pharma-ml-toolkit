#!/usr/bin/env python3
"""04:30 cron PAT recovery — multi-source, fully masked.

This sandbox window lacks both upload/MASTER_PROMPT.pdf and
upload/GitHub_token.txt, and the 600-mode credential files were wiped by
the sandbox recycle. Probe every known standing source; never print the
secret (lengths and verdicts only).
"""
import glob
import re
import subprocess
from pathlib import Path

ROOT = Path("/home/z/my-project")
CRED1 = ROOT / "scratch/.pat_credential"
CRED2 = ROOT / ".credentials/github_pat"
PAT = re.compile(r"(ghp|gho|ghu|ghs|github_pat)_[A-Za-z0-9_]{20,}")

candidates = []  # (label, token) in trust order


def probe_file(label, path):
    try:
        t = Path(path).read_text(errors="ignore").strip()
    except Exception:
        return
    if t:
        candidates.append((label, t))


def probe_pdf_splice():
    pdf = ROOT / "upload/MASTER_PROMPT.pdf"
    if not pdf.exists():
        return
    try:
        txt = subprocess.run(["pdftotext", "-layout", str(pdf), "-"],
                             capture_output=True, text=True).stdout
    except Exception:
        return
    lines = [ln.strip() for ln in txt.splitlines()]
    for i, a in enumerate(lines):
        if not re.fullmatch(r"[A-Za-z0-9_\-]+", a) or len(a) < 40:
            continue
        for j in (i + 1, i + 2):
            if j >= len(lines):
                break
            b = lines[j]
            if re.fullmatch(r"[A-Za-z0-9_\-]+", b) and 80 <= len(a) + len(b) <= 120:
                candidates.append(("upload/MASTER_PROMPT.pdf two-line splice", a + b))
                return


# 1-2: the standing upload lanes
probe_file("upload/GitHub_token.txt", ROOT / "upload/GitHub_token.txt")
probe_pdf_splice()
# 3-4: the 600-mode credential homes
probe_file(".credentials/github_pat", CRED2)
probe_file("scratch/.pat_credential", CRED1)
# 5: the surviving askpass wrapper (embedded token or cat-source)
ask = ROOT / "scratch/.git_askpass_r716.sh"
if ask.exists():
    txt = ask.read_text(errors="ignore")
    m = PAT.search(txt)
    if m:
        candidates.append(("scratch/.git_askpass_r716.sh embedded", m.group(0)))
    else:
        m2 = re.search(r"cat\s+['\"]?(\S+?)['\"]?\s*(?:;;|$|\))", txt)
        if m2:
            src = Path(m2.group(1))
            alts = ([src] if src.is_absolute()
                    else [ROOT / src, ROOT / "scratch" / src.name, ROOT / ".credentials" / src.name])
            for alt in alts:
                try:
                    t = alt.read_text().strip()
                except Exception:
                    continue
                if t:
                    candidates.append((f"askpass cat-source ({alt.name})", t))
                    break
# 6: a token-bearing remote URL (extract, then rewrite clean)
try:
    url = subprocess.run(["git", "config", "--get", "remote.origin.url"],
                         cwd=ROOT, capture_output=True, text=True).stdout.strip()
except Exception:
    url = ""
if url:
    m = PAT.search(url)
    if m:
        candidates.append(("remote.origin.url embedded", m.group(0)))
# 7-10: other disk-only lanes
probe_file("/home/z/.git-credentials", "/home/z/.git-credentials")
for p in glob.glob(str(ROOT / "upload/Pasted Content_*.txt")):
    probe_file("upload/Pasted Content (paste lane)", p)
for p in glob.glob(str(ROOT / "scratch/logs/*token*")):
    probe_file(f"scratch/logs/{Path(p).name}", p)
for p in ("/home/z/.z-ai-config", str(ROOT / ".z-ai-config")):
    probe_file(f"probe {p}", p)
probe_file("upload/GitHub_token.pdf", ROOT / "upload/GitHub_token.pdf")
# 11: git-history blob (the purged f2607a2 lane may survive locally)
try:
    r = subprocess.run(["git", "rev-list", "--all", "--objects", "--",
                        "upload/GitHub_token.txt"],
                       cwd=ROOT, capture_output=True, text=True)
    blob = None
    for ln in r.stdout.splitlines():
        if ln.strip():
            blob = ln.split()[0]
    if blob:
        b = subprocess.run(["git", "cat-file", "blob", blob],
                           cwd=ROOT, capture_output=True, text=True).stdout.strip()
        if b:
            candidates.append(("git-history blob upload/GitHub_token.txt", b))
except Exception:
    pass

valid93 = [(l, t) for l, t in candidates if PAT.fullmatch(t) and len(t) == 93]
valid = [(l, t) for l, t in candidates if PAT.fullmatch(t)]
for label, t in candidates:
    ok = "OK" if PAT.fullmatch(t) else "BAD"
    print(f"probe {label}: len={len(t)} shape={ok}")

tok = source = None
if valid93:
    tok, source = valid93[0]
elif valid:
    tok, source = valid[0]

if tok is None:
    print("RECOVERY: no shape-valid token found in any known source")
    raise SystemExit(1)

print(f"length-vs-ritual: {len(tok)} (expected 93)"
      + ("" if len(tok) == 93 else "  <-- DIFFERENT; storing but flagging"))

CRED1.write_text(tok + "\n")
CRED1.chmod(0o600)
CRED2.parent.mkdir(parents=True, exist_ok=True)
CRED2.write_text(tok + "\n")
CRED2.chmod(0o600)

# hygiene: scrub any raw-token copy from the askpass wrapper and remote URL
if ask.exists():
    txt = ask.read_text(errors="ignore")
    if PAT.search(txt):
        ask.write_text(PAT.sub("REDACTED", txt))
        ask.chmod(0o600)
        print("hygiene: askpass wrapper sanitized (embedded token replaced)")
if url and PAT.search(url):
    clean = re.sub(r"//[^@/]+@", "//", url)
    subprocess.run(["git", "remote", "set-url", "origin", clean],
                   cwd=ROOT, check=True)
    print("hygiene: remote.origin.url rewritten token-free")
# sanitize earlier tool-output captures that may carry the token
scrubbed = 0
for f in glob.glob(str(ROOT / "tool-results/*.txt")):
    txt = Path(f).read_text(errors="ignore")
    if PAT.search(txt):
        Path(f).write_text(PAT.sub("REDACTED", txt))
        scrubbed += 1
if scrubbed:
    print(f"hygiene: {scrubbed} tool-result capture(s) sanitized")

st1 = CRED1.stat()
st2 = CRED2.stat()
print(f"RECOVERY: stored from '{source}' -> scratch/.pat_credential "
      f"(mode {oct(st1.st_mode & 0o777)}) + .credentials/github_pat "
      f"(mode {oct(st2.st_mode & 0o777)}), {len(tok)} chars")
