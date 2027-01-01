#!/usr/bin/env bash
# scratch/recover_stale_git.sh — the r749-codified stale-git recovery, one command.
#
# The class (observed r748–r762, nine recycles): the sandbox reclaim
# rolls /home/z/my-project/.git back to the Nov-3 snapshot `2eb0ede`
# (no remotes, no credential, no refspec) while origin/main has moved
# far ahead; the working tree itself is usually ALREADY the modern
# round's tree (only .git rolled back).  This script runs the whole
# recovery FOREGROUND (the r712-r714 lesson: detached git/pip dies
# mid-flight; foreground batches inside one window are the honest
# shape):
#   1. re-store the PAT (from upload/GitHub_token.txt — 93 chars,
#      mode 600, NEVER printed, never in argv/URLs/logs)
#   2. re-add origin token-free + the askpass helper
#   3. fetch --prune
#   4. the blob-level audit (temp-index read-tree + add -u): the TRUE
#      on-disk vs origin/main delta — anything that genuinely differs
#      backs up to /tmp/local-keep BEFORE the reset (never trust the
#      stale-index `git diff` — it inflates the delta)
#   5. the ff-only reset (local HEAD is an ancestor; the ref moves to
#      origin/main, untracked evidence untouched)
#   6. absorb any live non-main remote branch as a REAL merge, push,
#      then delete the ref (origin/main the only branch again)
#
# Usage: bash scratch/recover_stale_git.sh          (from the repo root)
set -uo pipefail
ROOT=/home/z/my-project
TK=$ROOT/pharma-ml-toolkit
cd "$ROOT" || exit 1

echo "[recover] 1/6 the PAT lane (never printed)"
umask 077
tr -d '\n\r' < upload/GitHub_token.txt > scratch/.pat_credential
mkdir -p .credentials && chmod 700 .credentials
cp scratch/.pat_credential .credentials/github_pat
chmod 600 scratch/.pat_credential .credentials/github_pat
cat > scratch/.git_askpass.sh <<'EOF'
#!/usr/bin/env bash
case "$1" in
  *"Username"*) echo "x-access-token" ;;
  *"Password"*) cat /home/z/my-project/scratch/.pat_credential ;;
  *) exit 1 ;;
esac
EOF
chmod 700 scratch/.git_askpass.sh
echo "  credential bytes: $(wc -c < scratch/.pat_credential)"

echo "[recover] 2/6 origin token-free + the askpass"
git remote remove origin 2>/dev/null
git remote add origin https://github.com/MrMMA2004/pharma-ml-toolkit.git
git config remote.origin.fetch "+refs/heads/*:refs/remotes/origin/*"
export GIT_ASKPASS=$ROOT/scratch/.git_askpass.sh GIT_TERMINAL_PROMPT=0

echo "[recover] 3/6 fetch"
git fetch origin --prune --prune-tags || exit 1

echo "[recover] 4/6 the blob-level audit (temp index)"
export GIT_INDEX_FILE=/tmp/audit-index
rm -f /tmp/audit-index
git read-tree origin/main
git add -u 2>/dev/null
DIFF=$(git diff --cached --name-only origin/main)
if [ -n "$DIFF" ]; then
  echo "  genuinely differing on disk (backing up to /tmp/local-keep):"
  mkdir -p /tmp/local-keep
  while IFS= read -r f; do
    [ -f "$f" ] || continue
    mkdir -p "/tmp/local-keep/$(dirname "$f")"
    cp "$f" "/tmp/local-keep/$f"
    echo "    kept: $f"
  done <<< "$DIFF"
else
  echo "  tree byte-identical to origin/main (the pure .git rollback class)"
fi
unset GIT_INDEX_FILE

echo "[recover] 5/6 the ff-only reset"
git merge-base --is-ancestor HEAD origin/main || { echo "  local HEAD NOT an ancestor — STOP for manual merge"; exit 1; }
git reset --hard origin/main || exit 1
git status --short | head -5

echo "[recover] 6/6 absorb any non-main branch, then delete the ref"
for REF in $(git ls-remote --heads origin | awk '{print $2}' | grep -v 'refs/heads/main$'); do
  NAME=${REF#refs/heads/}
  echo "  absorbing $NAME as a real merge..."
  git fetch origin "$NAME" || continue
  git merge --no-allow-single-branch "FETCH_HEAD" -m "merge: absorb the $NAME continuation into main (the r762 recovery script)" || { echo "  MERGE CONFLICT on $NAME — resolve manually"; exit 1; }
  export GIT_ASKPASS=$ROOT/scratch/.git_askpass.sh
  git push origin main || exit 1
  git push origin --delete "$NAME" || exit 1
done
git ls-remote --heads origin | awk '{print "  remote head:", $2}'

echo "RECOVER-DONE — venv next: bash scratch/venv_repair.sh FOREGROUND (the r762 pins include the notebook/legacy/freeze lanes)"
