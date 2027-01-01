#!/usr/bin/env bash
# R466 ship (the same-version re-ship -- the NO-RELEASE rule stands, the
# tree ships at v1.2.296): sweep every older zip from the tracked homes,
# rebuild at the terminal tree (the round's delta: directive round two of
# the two-in-a-row -- viz/ml_plots.py 4,532 -> the 219-line compat hub +
# four family modules + the shared _ml_plot_helpers.py (55 function
# blocks verbatim, the pinned surface resolving identically); cli.py
# 4,101 -> cli.py 1,493 + cli_commands.py 2,677 along the clean parser/
# commands seam; the 24 duplicate route-helper names CLEARED (the two
# identical-body groups hoisted to api/routes/_helpers.py, the 22
# family-specific groups renamed per family, the openapi contract
# re-exported with unique operationIds, api.d.ts regenerated); the
# measurement re-committed 371/1,051/0/0 with duplicate groups 0; the
# census 2,339 files / 710,105 lines), publish the homes + the offsite
# mirror, byte-verify all six + testzip x6.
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
mkdir -p "$OFFSITE" && cp -f "$SRC" "$OFFSITE/$ZIP" && echo "offsite: $(ls "$OFFSITE" | grep -c '^pharma-ml-toolkit-v1.2') zips"
# the r439 durability addendum: the authoritative design canvas rides
# the offsite home too (never git, never the zip -- the REQ-15 pin
# survives the next drop-zone wipe)
CANVAS="/home/z/my-project/upload/Design System.svg"
[ -f "$CANVAS" ] && cp -f "$CANVAS" "$OFFSITE/Design System.svg" \
  && sha256sum "$OFFSITE/Design System.svg" | awk '{print "offsite canvas: sha256", substr($1,1,16)"..."}'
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
bad = zipfile.ZipFile(sys.argv[1]).testzip()
sys.exit(1 if bad is not None else 0)
PY
  echo "testzip OK: $h"
done
echo "R466 SHIP COMPLETE: $SRC_SHA ($SRC_SZ B)"
