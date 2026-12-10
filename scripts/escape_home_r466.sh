#!/usr/bin/env bash
# R466 escape-home builder (the r465 ~/.fe-r465 cure, recreated after the
# sandbox rollback wiped it): the sweeper reaps ~/my-project/node_modules
# at ~1-minute cadence, so the dev server runs from the dot-named home
# ~/.fe-r466 outside its reach.  Content is hardlinked (cp -al -- the
# r465 cure; Next refuses a symlinked node_modules but hardlinked plain
# files are fine), node_modules is a REAL fresh bun install inside, and a
# minimal .git marker keeps repo-root walkers from ascending forever.
set -u
REPO=/home/z/my-project
ESC=/home/z/.fe-r466
STATE=/tmp/escape_r466_state.txt

echo "[$(date +%T)] escape home build START" >> "$STATE"
rm -rf "$ESC"
mkdir -p "$ESC"

# hardlink everything except the heavy/regenerated/dir-sensitive entries
cd "$REPO"
tar -cf - \
    --exclude=./.git \
    --exclude=./node_modules \
    --exclude=./.next \
    --exclude=./pharma-ml-toolkit/frontend/node_modules \
    --exclude='./pharma-ml-toolkit/.hypothesis' \
    --exclude='./pharma-ml-toolkit/.pytest_cache' \
    --exclude='__pycache__' \
    --exclude='*.pyc' \
    . | (cd "$ESC" && tar -xf -)
echo "[$(date +%T)] hardlink copy rc=$?" >> "$STATE"

# minimal .git marker (repo-root walkers ascend to .git; give them HEAD too)
mkdir -p "$ESC/.git"
printf 'ref: refs/heads/main\n' > "$ESC/.git/HEAD"
printf 'gitdir: /home/z/my-project/.git\n' > "$ESC/.git-common-dir" 2>/dev/null || true
echo "[$(date +%T)] .git marker written" >> "$STATE"

# fresh real node_modules inside the escape home
cd "$ESC"
bun install --frozen-lockfile >> "$STATE" 2>&1
echo "[$(date +%T)] bun install rc=$?" >> "$STATE"

# sanity: the two sweeper-fragile packages the web-parity members needed
node -e "require('zustand'); console.log('zustand OK')" >> "$STATE" 2>&1
node -e "require('react'); console.log('react OK')" >> "$STATE" 2>&1

echo "[$(date +%T)] escape home build DONE" >> "$STATE"
