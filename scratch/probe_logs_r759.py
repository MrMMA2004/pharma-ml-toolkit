#!/usr/bin/env python
"""r759 probe 3: fetch the failing jobs' logs, extract the error windows."""
from __future__ import annotations

import json
import sys
import urllib.request
from pathlib import Path

REPO = "MrMMA2004/pharma-ml-toolkit"
CRED = Path("/home/z/my-project/scratch/.pat_credential")


def api(path: str, raw: bool = False):
    tok = CRED.read_text(encoding="utf-8").strip()
    req = urllib.request.Request(
        f"https://api.github.com{path}",
        headers={
            "Authorization": f"token {tok}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "pharmaml-r759-probe",
        },
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        data = r.read()
        return data if raw else json.loads(data.decode("utf-8"))


def job_log(job_id: int) -> str:
    """The /logs endpoint 302s to Azure blob storage; the auth header must
    NOT ride the redirect (the SAS signature breaks if it does)."""
    tok = CRED.read_text(encoding="utf-8").strip()

    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            return None

    opener = urllib.request.build_opener(NoRedirect)
    req = urllib.request.Request(
        f"https://api.github.com/repos/{REPO}/actions/jobs/{job_id}/logs",
        headers={
            "Authorization": f"token {tok}",
            "User-Agent": "pharmaml-r759-probe",
        },
    )
    try:
        opener.open(req, timeout=60)
        raise RuntimeError("expected a redirect")
    except urllib.request.HTTPError as exc:
        if exc.code not in (301, 302, 303, 307):
            raise
        loc = exc.headers["Location"]
    plain = urllib.request.Request(loc, headers={"User-Agent": "pharmaml-r759-probe"})
    with urllib.request.urlopen(plain, timeout=120) as r:
        return r.read().decode("utf-8", errors="replace")


def failing_jobs(run_id: int) -> list:
    d = api(f"/repos/{REPO}/actions/runs/{run_id}/jobs?per_page=40")
    out = []
    for job in d.get("jobs", []):
        if job["conclusion"] not in ("success", "skipped", None):
            out.append((job["id"], job["name"]))
    return out


def tail_errors(log_text: str, label: str) -> None:
    lines = log_text.splitlines()
    # keep the last error window: find lines around 'error', 'FAILED', 'failed'
    hot = [
        i for i, l in enumerate(lines)
        if any(k in l.lower() for k in ("error", "failed", "failures", "assert", "exit code", "non-zero"))
    ]
    if not hot:
        print(f"--- {label}: no hot lines in {len(lines)} lines; tail 30 ---")
        for l in lines[-30:]:
            print("   ", l[:200])
        return
    # print the last contiguous-ish window
    start = max(0, hot[-1] - 25)
    print(f"--- {label}: {len(lines)} lines, {len(hot)} hot; window {start}..{hot[-1]+5} ---")
    for i in range(start, min(len(lines), hot[-1] + 6)):
        print("   ", lines[i][:200])


def main() -> int:
    targets = [(51818369687, "win-release"), (51820304906, "ci-head")]
    for run_id, tag in targets:
        for job_id, name in failing_jobs(run_id):
            print(f"\n===== {tag} run {run_id} job {job_id}: {name} =====")
            try:
                text = job_log(job_id)
                tail_errors(text, name[:40])
            except Exception as exc:
                print(f"  log fetch error: {exc!r}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
