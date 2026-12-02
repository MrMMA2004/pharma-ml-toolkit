#!/usr/bin/env bash
# R413 same-version re-ship: the shipped 1.2.280 zip carried the
# version_info.txt tuple drift (filevers/prodvers 279) — rebuild at the
# corrected tree, republish six homes + offsite, byte-verify.
set -u
cd /home/z/my-project
ZIP="pharma-ml-toolkit-v1.2.280.zip"
HOMES=(
  /home/z/my-project/download
  /home/z/my-project/dist-archive
  /home/z/my-project/pharma-ml-toolkit/download
  /home/z/my-project/pharma-ml-toolkit/dist-archive
  /home/z/my-project/upload
)
OFFSITE=/home/z/pharma-ml-toolkit-zips
echo "=== sweep the drifted 280 zips ==="
for h in "${HOMES[@]}" "$OFFSITE"; do
  [ -f "$h/$ZIP" ] && rm -f "$h/$ZIP" && echo "swept: $h/$ZIP"
done
echo "=== rebuild at the corrected tree ==="
cd /home/z/my-project/pharma-ml-toolkit
/home/z/.venv/bin/python tools/build_zip.py || { echo "BUILD FAILED"; exit 1; }
echo "=== publish ==="
SRC=""
for cand in /home/z/my-project/download/$ZIP /home/z/my-project/pharma-ml-toolkit/download/$ZIP; do
  [ -f "$cand" ] && SRC="$cand" && break
done
[ -z "$SRC" ] && { echo "no built zip found"; exit 1; }
for h in "${HOMES[@]}"; do
  [ "$h/$ZIP" != "$SRC" ] && cp -f "$SRC" "$h/$ZIP" && echo "published: $h"
done
mkdir -p "$OFFSITE" && cp -f "$SRC" "$OFFSITE/$ZIP" && echo "offsite updated"
echo "=== byte verification ==="
SRC_SHA=$(sha256sum "$SRC" | awk '{print $1}')
SRC_SZ=$(stat -c%s "$SRC")
echo "source: $SRC_SZ B  sha256 ${SRC_SHA:0:16}..."
FAIL=0
for h in "${HOMES[@]}" "$OFFSITE"; do
  f="$h/$ZIP"
  s=$(stat -c%s "$f"); x=$(sha256sum "$f" | awk '{print $1}')
  [ "$s" = "$SRC_SZ" ] && [ "$x" = "$SRC_SHA" ] && echo "OK: $f" || { echo "MISMATCH: $f"; FAIL=1; }
done
[ "$FAIL" = "0" ] && echo "ALL SIX HOMES BYTE-IDENTICAL" || exit 1
