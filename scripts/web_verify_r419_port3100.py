#!/usr/bin/env python3
"""R419 web verification on a DEDICATED port (3100) — port 3000 is
contested by a foreign dev server rooted at /home/z/web-console (the
concurrent firing's leftover), so the zip-size probes must ride a server
whose cwd is the real project tree. Double-fork boot, then the probes.
"""
from __future__ import annotations
import os, subprocess, sys, time
import urllib.request

REPO = "/home/z/my-project"
PORT = 3100
LOG = "/tmp/webverify_r419_3100.log"


def boot() -> None:
    if os.fork() > 0:
        return
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    os.chdir(REPO)
    devnull = os.open(os.devnull, os.O_WRONLY)
    os.dup2(devnull, 0)
    log = open(LOG, "ab", 0)
    os.dup2(log.fileno(), 1)
    os.dup2(log.fileno(), 2)
    subprocess.Popen(
        ["npx", "next", "dev", "-p", str(PORT)],
        stdout=log, stderr=log,
        env={**os.environ, "NODE_ENV": "development"},
    )
    os._exit(0)


def probe(url: str, timeout: float = 30.0) -> tuple[int, str]:
    try:
        with urllib.request.urlopen(url, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "replace")
    except Exception as exc:  # noqa: BLE001
        return 0, f"{type(exc).__name__}: {exc}"


def main() -> int:
    boot()
    time.sleep(3)
    code, body = probe(f"http://localhost:{PORT}/")
    for _ in range(12):
        if code == 200:
            break
        time.sleep(8)
        code, body = probe(f"http://localhost:{PORT}/")
    print(f"GET / -> {code}")
    if code != 200:
        print("server never reached 200; log tail:")
        os.system(f"tail -6 {LOG}")
        return 1
    c2, api = probe(f"http://localhost:{PORT}/api/toolkit/zip-size")
    print(f"zip-size -> {c2} {api.strip()[:200]}")
    c3, html = probe(f"http://localhost:{PORT}/")
    import re
    stamps = sorted(set(re.findall(r"1\.2\.28[0-9]", html)))
    print(f"SSR stamps -> {stamps}")
    ok = c2 == 200 and '"zipBytes":31030082' in api and '"exact":true' in api and stamps == ["1.2.287"]
    print("VERIFY:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
