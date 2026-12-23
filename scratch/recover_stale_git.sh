#!/usr/bin/env bash
# r749 — the stale-git recovery drill, codified (the third recycle fired this
# class; the r748 window ran it inline, this script makes it one command).
#
# The class: the sandbox recycle leaves the working tree at the December
# state but rolls .git back to an old snapshot (HEAD on a stale commit, no
# origin remote, no credential file, drifted/half-eaten venv).  This drill
# walks the standing protocol:
#   1. PAT lane: store upload/GitHub_token.txt into scratch/.pat_credential
#      (mode 600, NEVER printed — the PDF splice source may itself be a
#      recycle casualty, the token file is the standing lane; validity is
#      probed against the live GitHub API in-memory, status code only).
#   2. origin re-added token-free (the askpass helper carries the credential).
#   3. fetch with ghost-pack discipline (timeout, leftover tmp_* sweep).
#   4. rollback sentinel: local HEAD not on the origin/main ff-line =>
#      this script refuses past AUDIT-ONLY and prints the manual steps.
#   5. AUDIT: tree-level delta local-vs-origin/main saved to /tmp (the byte
#      audit stays manual-judgment — the ghost classes (playground twins,
#      toolkit .github, stale zips, dead scaffold) must NOT be restored,
#      the user material (scratch/ml-codes-extract, .env, dev pid, the
#      local askpass helper) MUST be preserved).
#
# Usage: bash scratch/recover_stale_git.sh           # full drill
#        bash scratch/recover_stale_git.sh --audit   # fetch + audit only
set -uo pipefail
ROOT=/home/z/my-project
CRED=$ROOT/scratch/.pat_credential
ASKPASS=$ROOT/scratch/shell/askpass.sh
URL=https://github.com/MrMMA2004/pharma-ml-toolkit.git
MODE="${1:-full}"

echo "[recover] mode=$MODE local HEAD: $(git -C "$ROOT" rev-parse HEAD)"

# 1. the PAT lane (never printed)
if [ ! -s "$CRED" ] && [ -s "$ROOT/upload/GitHub_token.txt" ]; then
  cp "$ROOT/upload/GitHub_token.txt" "$CRED"
fi
chmod 600 "$CRED" 2>/dev/null || echo "[recover] NOTE: chmod on $CRED failed (fs may force modes)"
python3 - <<'PYEOF' || exit 1
import urllib.request, pathlib
tok = pathlib.Path('/home/z/my-project/scratch/.pat_credential').read_text().strip()
if len(tok) < 60: raise SystemExit('credential too short — abort')
req = urllib.request.Request('https://api.github.com/user', headers={'Authorization': f'Bearer {tok}', 'User-Agent': 'recover-probe'})
print('[recover] PAT probe: HTTP', urllib.request.urlopen(req, timeout=20).status)
PYEOF

# 2-3. origin token-free + fetch
git -C "$ROOT" remote get-url origin >/dev/null 2>&1 || git -C "$ROOT" remote add origin "$URL"
timeout 600 git -C "$ROOT" fetch origin main || { echo '[recover] fetch FAILED'; exit 1; }
ls "$ROOT"/.git/objects/pack/tmp_* >/dev/null 2>&1 && { echo '[recover] ghost tmp packs present — removing'; rm -f "$ROOT"/.git/objects/pack/tmp_*; }
REMOTE=$(git -C "$ROOT" rev-parse origin/main)
echo "[recover] origin/main = $REMOTE"

# 4. the sentinel
if git -C "$ROOT" merge-base --is-ancestor HEAD origin/main 2>/dev/null; then
  echo '[recover] sentinel: HEAD is on the ff-line (behind or equal) — safe to continue'
else
  echo '[recover] sentinel: HEAD is DIVERGENT from origin/main — STOP. Manual judgment required'
  echo '[recover] (divergent commits may be supervisor snapshots carrying ghosts/.env/dev.pid — never push them blindly)'
  [ "$MODE" = "--audit" ] || exit 2
fi

# 5. the audit artifacts
git -C "$ROOT" -c core.quotepath=false ls-tree -r --name-only HEAD | sort > /tmp/recover-tree-local.txt
git -C "$ROOT" -c core.quotepath=false ls-tree -r --name-only origin/main | sort > /tmp/recover-tree-remote.txt
comm -23 /tmp/recover-tree-local.txt /tmp/recover-tree-remote.txt > /tmp/recover-local-only.txt
comm -13 /tmp/recover-tree-local.txt /tmp/recover-tree-remote.txt > /tmp/recover-remote-only.txt
echo "[recover] audit: local-only $(wc -l < /tmp/recover-local-only.txt) files, remote-only $(wc -l < /tmp/recover-remote-only.txt) files (see /tmp/recover-*.txt)"
echo '[recover] AUDIT COMPLETE — human/agent judgment on the diff lists, then:'
echo '[recover]   tar czf /tmp/local-keep.tar.gz -T /tmp/recover-local-only.txt   # backup ALL local-only first'
echo '[recover]   git reset --hard origin/main && tar xzf /tmp/local-keep.tar.gz -T <(grep -v <ghost paths> /tmp/recover-local-only.txt)'
echo '[recover]   standing ghost sweep set: playground twins, toolkit .github/, stale v1.2.10x zips, src/app/api/route.ts, retired pngs'
[ "$MODE" = "--audit" ] && echo '[recover] (--audit: stopping here by request)'
exit 0
