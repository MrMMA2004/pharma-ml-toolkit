#!/usr/bin/env python3
"""r492 recovery prologue: recover PAT after the post-r484 sandbox
rollback (the r448/r450/r480/r485 drill).

Primary source: upload/GitHub_token.txt (93 bytes, the raw fine-grained
token). Fallback: upload/MASTER_PROMPT.pdf two-line splice (the r333
drill). Validate (93 chars, github_pat_ prefix, charset) + GitHub API
check. Store 600-mode at .credentials/github_pat. Never prints the
secret."""
import json
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

REPO = Path("/home/z/my-project")
TXT = REPO / "upload" / "GitHub_token.txt"
PDF = REPO / "upload" / "MASTER_PROMPT.pdf"
OUT = REPO / ".credentials" / "github_pat"
EXPECTED_LEN = 93
PREFIX = "github_pat_"
CHARSET = re.compile(r"^[A-Za-z0-9_]+$")


def fail(msg: str) -> None:
    print(f"FAIL: {msg}")
    sys.exit(1)


def candidate_from_txt() -> str | None:
    if not TXT.is_file():
        return None
    raw = TXT.read_text().strip()
    return raw if len(raw) == EXPECTED_LEN and CHARSET.match(raw) else None


def candidates_from_pdf() -> list[str]:
    try:
        r = subprocess.run(["pdftotext", "-layout", str(PDF), "-"],
                           capture_output=True, text=True, timeout=60)
        if r.returncode != 0 or not r.stdout.strip():
            return []
        lines = [ln.strip() for ln in r.stdout.splitlines()]
    except Exception:
        return []
    out: list[str] = []
    for i, a in enumerate(lines):
        if not re.match(r"^[A-Za-z0-9_\-]+$", a) or len(a) < 10:
            continue
        for j in (i + 1, i + 2):
            if j >= len(lines):
                break
            b = lines[j]
            if not re.match(r"^[A-Za-z0-9_\-]+$", b) or len(b) < 10:
                continue
            for spliced in (a + b, a + b[::-1]):
                if len(spliced) == EXPECTED_LEN and CHARSET.match(spliced):
                    out.append(spliced)
    return out


def main() -> int:
    tok = candidate_from_txt()
    src = "upload/GitHub_token.txt"
    if tok is None:
        pdf_c = candidates_from_pdf()
        if not pdf_c:
            fail("no candidate from either source")
        tok = pdf_c[0]
        src = "upload/MASTER_PROMPT.pdf (splice)"
    ok_len = len(tok) == EXPECTED_LEN
    ok_prefix = tok.startswith(PREFIX)
    ok_charset = bool(CHARSET.match(tok))
    print(f"candidate: len={len(tok)} prefix_ok={ok_prefix} charset_ok={ok_charset} src={src}")
    if not (ok_len and ok_prefix and ok_charset):
        fail("candidate failed validation")

    # API validation (PAT read in-process, never in argv)
    req = urllib.request.Request(
        "https://api.github.com/user",
        headers={
            "Authorization": f"Bearer {tok}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "pat-recover-r492",
        },
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            code = resp.status
            login = json.loads(resp.read().decode()).get("login", "?")
    except urllib.error.HTTPError as e:
        fail(f"API validation rejected the token: HTTP {e.code}")
    except Exception as e:  # noqa: BLE001
        fail(f"API validation error: {e}")
    print(f"api: HTTP {code}, login={login}")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(tok)
    OUT.chmod(0o600)
    mode = oct(OUT.stat().st_mode & 0o777)
    print(f"stored: .credentials/github_pat mode={mode}")
    print("OK: PAT recovered, validated, stored (never printed)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
