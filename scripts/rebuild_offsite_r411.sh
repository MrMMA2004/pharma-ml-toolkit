#!/bin/bash
# Rebuild the offsite zip vault (~/pharma-ml-toolkit-zips) from git blobs.
# r411 rollback recovery: the offsite was wiped to 0; r410 held 42 zips.
set -u
cd ~/my-project
OFF=~/pharma-ml-toolkit-zips
mkdir -p "$OFF"
# Newest 42 distinct version names (version-sort, descending)
tail -42 /tmp/names.txt | sort -V > /tmp/newest42.txt
tac /tmp/newest42.txt > /tmp/newest42d.txt
ok=0; fail=0; total_bytes=0
while read -r name; do
  out="$OFF/$name"
  [ -f "$out" ] && { ok=$((ok+1)); continue; }
  blob=$(awk -v n="$name" 'index($2,n)>0 && $2 ~ ("pharma-ml-toolkit/" n "$|download/" n "$|dist-archive/" n "$|upload/" n "$") {print $1; exit}' /tmp/objects.txt)
  if [ -z "$blob" ]; then
    blob=$(awk -v n="$name" '$2 ~ ("/" n "$") {print $1; exit}' /tmp/objects.txt)
  fi
  if [ -z "$blob" ]; then echo "SKIP $name (no blob)"; fail=$((fail+1)); continue; fi
  if git cat-file blob "$blob" > "$out.tmp" 2>/dev/null && [ -s "$out.tmp" ]; then
    mv "$out.tmp" "$out"
    sz=$(stat -c%s "$out"); total_bytes=$((total_bytes+sz)); ok=$((ok+1))
  else
    rm -f "$out.tmp"; echo "FAIL $name"; fail=$((fail+1))
  fi
done < /tmp/newest42d.txt
echo "restored=$ok failed=$fail bytes=$total_bytes"
ls "$OFF" | wc -l
