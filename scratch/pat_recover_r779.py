#!/usr/bin/env python3
"""r779 — recover the 93-char fine-grained PAT (two-line splice) from any
upload/ artifact now that MASTER_PROMPT.pdf and GitHub_token.txt were lost to
the sandbox rollback. Scans every text-bearing upload file (txt, docx xml,
pdf via pdftotext) for the splice rule: two nearby lines of [A-Za-z0-9_-]+
(first >= 60, second >= 10, total == 93) whose concatenation is a syntactically
valid fine-grained PAT. Verifies each candidate against GitHub over HTTPS
(authentication check) BEFORE storing; prints only lengths / MATCH verdicts —
the secret is never printed, logged, or echoed. Stored to scratch/.pat_credential (0600)."""
import re
import subprocess
import sys
import zipfile
from pathlib import Path

UPLOAD = Path("/home/z/my-project/upload")
CRED = Path("/home/z/my-project/scratch/.pat_credential")
REPO_URL = "https://github.com/MrMMA2004/pharma-ml-toolkit.git"

LINE_RE = re.compile(r"^[A-Za-z0-9_\-]+$")
TOKEN_RE = re.compile(r"^github_pat_[A-Za-z0-9_]{82}$")  # 93 chars total


def texts_from_docx(path: Path) -> str:
    with zipfile.ZipFile(path) as z:
        xml = z.read("word/document.xml").decode("utf-8", "replace")
    return re.sub(r"<[^>]+>", "\n", xml)


def texts_from_pdf(path: Path) -> str:
    r = subprocess.run(["pdftotext", "-layout", str(path), "-"],
                       capture_output=True, text=True)
    return r.stdout if r.returncode == 0 else ""


def collect_splices(txt: str, label: str, found: list) -> None:
    lines = [ln.strip() for ln in txt.splitlines()]
    for i, a in enumerate(lines):
        if not a or not LINE_RE.match(a) or len(a) < 60:
            continue
        for j in (i + 1, i + 2):
            if j >= len(lines):
                break
            b = lines[j]
            if not b or not LINE_RE.match(b) or len(b) < 10:
                continue
            if len(a) + len(b) != 93:
                continue
            tok = a + b
            if TOKEN_RE.match(tok):
                found.append((label, i + 1, j + 1, len(a), len(b), tok))
                break


def verify(tok: str) -> bool:
    """Auth probe via the GitHub API: a valid token with push access to the
    repo returns 200 with permissions.push == true. Prints nothing."""
    import json as _json
    import urllib.request
    req = urllib.request.Request(
        "https://api.github.com/repos/MrMMA2004/pharma-ml-toolkit",
        headers={"Authorization": f"Bearer {tok}",
                 "Accept": "application/vnd.github+json",
                 "User-Agent": "pharma-ml-toolkit-housekeeping"})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            payload = _json.loads(resp.read().decode())
            perms = payload.get("permissions", {})
            return resp.status == 200 and bool(perms.get("push"))
    except Exception:  # noqa: BLE001 — 401/403/network all mean "not usable"
        return False


def main() -> int:
    found = []
    for p in sorted(UPLOAD.iterdir()):
        if not p.is_file():
            continue
        try:
            if p.suffix == ".txt":
                collect_splices(p.read_text(encoding="utf-8", errors="replace"),
                                p.name, found)
            elif p.suffix == ".docx":
                collect_splices(texts_from_docx(p), p.name, found)
            elif p.suffix == ".pdf":
                collect_splices(texts_from_pdf(p), p.name, found)
        except Exception as exc:  # noqa: BLE001 — skip unreadable artifacts
            print(f"skip {p.name}: {type(exc).__name__}")

    if not found:
        print("NO 93-char github_pat_ splice found in any upload artifact")
        return 1
    for label, i, j, la, lb, _ in found:
        print(f"candidate: {label} lines {i}+{j} ({la}+{lb}=93)")

    verified = []
    for label, i, j, la, lb, tok in found:
        if verify(tok):
            verified.append((label, i, j, la, lb, tok))
            print(f"VERIFY-OK: {label} lines {i}+{j} authenticates to the repo")
        else:
            print(f"VERIFY-FAIL: {label} lines {i}+{j} rejected")

    if not verified:
        print("no candidate authenticates")
        return 1

    label, i, j, la, lb, tok = verified[0]
    CRED.write_text(tok + "\n")
    CRED.chmod(0o600)
    st = CRED.stat()
    print(f"stored -> scratch/.pat_credential (mode {oct(st.st_mode & 0o777)}, "
          f"{len(tok)} chars, source {label} lines {i}+{j})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
