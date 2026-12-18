import json
import time
import urllib.request

PAT = open("/home/z/my-project/.credentials/github_pat").read().strip()
REPO = "MrMMA2004/pharma-ml-toolkit"
SHA = open("/home/z/r494_495_sha.txt").read().strip()


def get(url):
    req = urllib.request.Request(
        url,
        headers={
            "Authorization": f"Bearer {PAT}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "pharmaml-check",
        },
    )
    with urllib.request.urlopen(req) as r:
        return json.load(r)


deadline = time.time() + 540
seen: dict[str, tuple[int, str, str | None]] = {}
while time.time() < deadline:
    runs = get(
        f"https://api.github.com/repos/{REPO}/actions/runs"
        f"?head_sha={SHA}&per_page=20"
    )
    for r in runs.get("workflow_runs", []):
        seen[r["name"]] = (r["id"], r["status"], r["conclusion"])
    if seen and all(s == "completed" for (_, s, _) in seen.values()):
        break
    time.sleep(30)

for name, (rid, status, concl) in sorted(seen.items()):
    print(f"{name}: id={rid} status={status} conclusion={concl}")
if not seen:
    print("no runs visible yet for the head sha")
