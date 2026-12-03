import json, urllib.request
PAT = open('.credentials/github_pat').read().strip()
REPO = "MrMMA2004/pharma-ml-toolkit"
def get(url):
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {PAT}", "Accept": "application/vnd.github+json", "User-Agent": "pharmaml-check"})
    with urllib.request.urlopen(req) as r:
        return json.load(r)

# 1) CI verdict for HEAD commit 91f46cfe (r416 push)
sha = "91f46cfe"
runs = get(f"https://api.github.com/repos/{REPO}/actions/runs?head_sha={sha}&per_page=20")
print(f"== runs for {sha[:8]} (r416):")
for r in runs.get("workflow_runs", []):
    print(f"  id={r['id']} wf={r['name']!r} status={r['status']} conclusion={r['conclusion']} event={r['event']} created={r['created_at']}")

# 2) Pen-test workflow runs (latest state)
runs = get(f"https://api.github.com/repos/{REPO}/actions/workflows/penetration-test.yml/runs?per_page=10")
print("== penetration-test.yml latest 6:")
for r in runs.get("workflow_runs", [])[:6]:
    print(f"  id={r['id']} status={r['status']} conclusion={r['conclusion']} branch={r['head_branch']} created={r['created_at']} updated={r['updated_at']}")

# 3) Latest release check
rel = get(f"https://api.github.com/repos/{REPO}/releases?per_page=3")
print("== releases:")
for r in rel:
    print(f"  {r['tag_name']} draft={r['draft']} prerelease={r['prerelease']}")
