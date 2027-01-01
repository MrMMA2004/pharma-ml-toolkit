#!/usr/bin/env python3
"""r772 release watcher — poll the windows-release workflow run for the
v1.2.310 tag and the release it produces.  The PAT is read from the
600-mode credential file into process memory ONLY (never argv, env,
logs, or URLs).

Modes: runs | jobs <run_id> | log <job_id> | release | dispatch-run
"""
import json
import sys
import urllib.request
from pathlib import Path

CRED = Path("/home/z/my-project/.credentials/github_pat")
REPO = "MrMMA2004/pharma-ml-toolkit"


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def api(path: str) -> dict:
    token = CRED.read_text().strip()
    req = urllib.request.Request(
        f"https://api.github.com{path}",
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "pharmaml-r772-release-watcher",
        },
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode())


def main() -> int:
    mode = sys.argv[1] if len(sys.argv) > 1 else "runs"
    if mode == "runs":
        runs = api(
            f"/repos/{REPO}/actions/workflows/windows-release.yml/runs?per_page=3"
        )
        for r in runs.get("workflow_runs", []):
            print(
                f"run {r['id']} | {r['event']} | {r['status']} | "
                f"conclusion={r['conclusion']} | head={r['head_sha'][:12]} | "
                f"created {r['created_at']}"
            )
        return 0
    if mode == "jobs":
        run_id = sys.argv[2]
        jobs = api(f"/repos/{REPO}/actions/runs/{run_id}/jobs")
        for j in jobs.get("jobs", []):
            print(f"job {j['id']} | {j['name']} | {j['status']} | "
                  f"conclusion={j['conclusion']}")
            for s in j.get("steps", []):
                if s["status"] != "completed" or s.get("conclusion") != "success":
                    print(f"  step: {s['name']} | {s['status']} | {s['conclusion']}")
        return 0
    if mode == "log":
        job_id = sys.argv[2]
        token = CRED.read_text().strip()
        # the logs endpoint 302s to a pre-signed blob URL that rejects the
        # Authorization header — follow the redirect WITHOUT credentials
        req = urllib.request.Request(
            f"https://api.github.com/repos/{REPO}/actions/jobs/{job_id}/logs",
            headers={
                "Authorization": f"Bearer {token}",
                "User-Agent": "pharmaml-r772-release-watcher",
            },
        )
        opener = urllib.request.build_opener(_NoRedirect())
        target = None
        try:
            with opener.open(req, timeout=120) as resp:
                text = resp.read().decode("utf-8", errors="replace")
        except urllib.error.HTTPError as e:
            if e.code in (301, 302, 303, 307):
                target = e.headers["Location"]
            else:
                raise
        if target:
            with urllib.request.urlopen(target, timeout=120) as r2:
                text = r2.read().decode("utf-8", errors="replace")
        out = Path("/home/z/my-project/scratch/r772_release_job.log")
        out.write_text(text, encoding="utf-8")
        print(f"log saved: {out} ({len(text)} chars)")
        return 0
    if mode == "release":
        rel = api(f"/repos/{REPO}/releases/tags/v1.2.310")
        print(f"release: {rel.get('name')!r} draft={rel.get('draft')} "
              f"published={rel.get('published_at')}")
        for a in rel.get("assets", []):
            print(f"  asset: {a['name']} ({a['size']} B)")
        return 0
    return 1


if __name__ == "__main__":
    sys.exit(main())
