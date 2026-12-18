#!/usr/bin/env bash
# R450 ship (the same-version re-ship -- the NO-RELEASE rule stands,
# the tree ships at v1.2.296): sweep every older zip from the tracked
# homes, rebuild at the terminal tree (the round's delta: the part27
# Phase-5 shell-migration lane -- the Docking WorkflowShell migration
# (the sixth per-workspace shell landing) + the 10-stage registry
# truing + the dockStageNav helper + the App stage-request extension
# + the DockingPagePlumbing suite + the ten lane-suite carries + the
# docking contract twin (suite 14 -> 15) + the CHANGELOG/READINESS
# addenda + the trued web pins + the exec-mode re-true (the 2,270-file
# drift repaired from the git index + the four shebang tools
# re-corrected)), publish five homes + the offsite mirror, byte-verify
# all six + testzip x6.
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
with zipfile.ZipFile(sys.argv[1]) as zf:
    bad = zf.testzip()
    assert bad is None, f"corrupt member: {bad}"
    print(f"testzip OK: {len(zf.namelist())} entries")
PY
done
echo "R450 SHIP COMPLETE: $SRC_SZ B / $(/home/z/.venv/bin/python -c "import zipfile,sys; print(len(zipfile.ZipFile(sys.argv[1]).namelist()))" "$SRC") entries / sha256 ${SRC_SHA:0:16}..."
