#!/usr/bin/env bash
# R412 ship: sweep the retired 279 zips from the tracked homes, rebuild
# the zip at the terminal tree, publish six homes, byte-verify, update
# the offsite mirror (42 -> 43 zips).
set -u
cd /home/z/my-project

V=280
OLD=279
ZIP="pharma-ml-toolkit-v1.2.${V}.zip"
HOMES=(
  /home/z/my-project/download
  /home/z/my-project/dist-archive
  /home/z/my-project/pharma-ml-toolkit/download
  /home/z/my-project/pharma-ml-toolkit/dist-archive
  /home/z/my-project/upload
)
OFFSITE=/home/z/pharma-ml-toolkit-zips

echo "=== sweep retired ${OLD} zips from tracked homes ==="
for h in "${HOMES[@]}"; do
  if [ -f "$h/pharma-ml-toolkit-v1.2.${OLD}.zip" ]; then
    rm -f "$h/pharma-ml-toolkit-v1.2.${OLD}.zip" && echo "swept ${OLD}: $h"
  fi
done

echo "=== rebuild the zip at the terminal tree ==="
cd /home/z/my-project/pharma-ml-toolkit
/home/z/.venv/bin/python tools/build_zip.py || { echo "BUILD FAILED"; exit 1; }

echo "=== publish to the five tracked homes ==="
SRC=""
for cand in /home/z/my-project/download/$ZIP /home/z/my-project/pharma-ml-toolkit/download/$ZIP; do
  [ -f "$cand" ] && SRC="$cand" && break
done
[ -z "$SRC" ] && { echo "no built zip found"; exit 1; }
echo "source: $SRC"
for h in "${HOMES[@]}"; do
  if [ "$h/$ZIP" != "$SRC" ]; then
    cp -f "$SRC" "$h/$ZIP" && echo "published: $h"
  fi
done

echo "=== offsite mirror update ==="
mkdir -p "$OFFSITE"
cp -f "$SRC" "$OFFSITE/$ZIP" && echo "offsite updated: $OFFSITE"
echo "offsite zip count: $(ls "$OFFSITE" | grep -c '^pharma-ml-toolkit-v')"

echo "=== six-home byte verification ==="
SRC_SHA=$(sha256sum "$SRC" | awk '{print $1}')
SRC_SZ=$(stat -c%s "$SRC")
echo "source: $SRC_SZ B  sha256 ${SRC_SHA:0:16}..."
FAIL=0
for h in "${HOMES[@]}" "$OFFSITE"; do
  f="$h/$ZIP"
  if [ ! -f "$f" ]; then echo "MISSING: $f"; FAIL=1; continue; fi
  s=$(stat -c%s "$f"); x=$(sha256sum "$f" | awk '{print $1}')
  if [ "$s" = "$SRC_SZ" ] && [ "$x" = "$SRC_SHA" ]; then
    echo "OK: $f ($s B)"
  else
    echo "MISMATCH: $f ($s B, ${x:0:16}...)"; FAIL=1
  fi
done
[ "$FAIL" = "0" ] && echo "ALL SIX HOMES BYTE-IDENTICAL" || exit 1
