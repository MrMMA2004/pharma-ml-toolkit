#!/bin/sh
# api2 batch runner: N files per window, r768 run_leg envelope.
# usage: api2_batch.sh <start> <count>   (1-based line range into /tmp/api2_files.txt)
START=$1; COUNT=$2
cd /home/z/my-project/pharma-ml-toolkit || exit 2
FILES=$(sed -n "${START},$((START+COUNT-1))p" /tmp/api2_files.txt | tr '\n' ' ')
echo "batch files:"; echo $FILES | tr ' ' '\n' | sed 's/^/  /'
timeout 570 /home/z/.venv/bin/python -m pytest $FILES -q -p no:cacheprovider --no-header -rfE 2>&1 | tail -4
rc=$?
echo "[api2-batch start=$START count=$COUNT rc=$rc]"
exit 0
