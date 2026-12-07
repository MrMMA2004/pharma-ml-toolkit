#!/usr/bin/env bash
# R438 ship (the same-version re-ship -- the NO-RELEASE rule stands,
# the tree ships at v1.2.296): sweep every older zip from the tracked
# homes, rebuild at the terminal tree (the round's deltas: the part27
# Phase-0/2/3 lanes -- the R438 current-state report + the historical
# banners, the Superpowers import (15 skills @ 22f0b463 + manifest +
# router + 12 tests), the ride-23 triage (the zap_target one-lifespan
# rewrite + the JobManager revival + the nosniff middleware + the
# preferences echo fix + the gate uri_regex + the two narrow
# suppressions + the register R437b section + the 9-test pen class),
# the CHANGELOG/RELEASE_READINESS addenda + the trued web pins),
# publish five homes + the root dist-archive, byte-verify all six +
# the offsite mirror (the offsite dir is re-created -- the rollback
# wiped it).
set -u
cd /home/z/my-project
V=296
ZIP="pharma-ml-toolkit-v1.2.${V}.zip"
HOMES=(
  /home/z/my-project/download
  /home/z/my-project/dist-archive
  /home/z/my-project/pharma-ml-toolkit/download
  /home/z/my-project/pharma-ml-toolkit/dist-archive
  /home/z/my-project/upload
)
OFFSITE=/home/z/pharma-ml-toolkit-zips
for h in "${HOMES[@]}"; do
  for old in "$h"/pharma-ml-toolkit-v1.2.*.zip; do
    # the SAME-VERSION re-ship rule (the r307 precedent): the target zip
    # is swept too -- the tree changed, the rebuilt artifact supersedes it
    [ -f "$old" ] && rm -f "$old" && echo "swept: $old"
  done
done
cd /home/z/my-project/pharma-ml-toolkit
/home/z/.venv/bin/python tools/build_zip.py || { echo "BUILD FAILED"; exit 1; }
SRC=""
for cand in /home/z/my-project/download/$ZIP /home/z/my-project/pharma-ml-toolkit/download/$ZIP; do
  [ -f "$cand" ] && SRC="$cand" && break
done
[ -z "$SRC" ] && { echo "no built zip found"; exit 1; }
for h in "${HOMES[@]}"; do
  [ "$h/$ZIP" != "$SRC" ] && cp -f "$SRC" "$h/$ZIP" && echo "published: $h"
done
mkdir -p "$OFFSITE" && cp -f "$SRC" "$OFFSITE/$ZIP" && echo "offsite: $(ls "$OFFSITE" | grep -c '^pharma-ml-toolkit-v') zips"
SRC_SHA=$(sha256sum "$SRC" | awk '{print $1}'); SRC_SZ=$(stat -c%s "$SRC")
echo "source: $SRC_SZ B  sha256 ${SRC_SHA:0:16}..."
FAIL=0
for h in "${HOMES[@]}" "$OFFSITE"; do
  f="$h/$ZIP"; s=$(stat -c%s "$f"); x=$(sha256sum "$f" | awk '{print $1}')
  [ "$s" = "$SRC_SZ" ] && [ "$x" = "$SRC_SHA" ] && echo "OK: $f" || { echo "MISMATCH: $f"; FAIL=1; }
done
[ "$FAIL" = "0" ] && echo "ALL SIX HOMES BYTE-IDENTICAL" || exit 1
# the zip-integrity probe (the r437 ritual: testzip x6, one per copy)
for h in "${HOMES[@]}" "$OFFSITE"; do
  /home/z/.venv/bin/python - "$h/$ZIP" << 'PY' || { echo "TESTZIP FAIL: $h"; exit 1; }
import sys, zipfile
z = zipfile.ZipFile(sys.argv[1])
bad = z.testzip()
assert bad is None, bad
print(f"testzip OK: {sys.argv[1]} ({len(z.namelist())} entries)")
PY
done
echo "SHIP R438 COMPLETE"
