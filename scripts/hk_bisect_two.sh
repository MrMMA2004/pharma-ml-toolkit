#!/usr/bin/env bash
# Bisect group two: run each file set separately, report exit codes.
cd /home/z/my-project/pharma-ml-toolkit
export DISPLAY=:99 PYTHONPATH=/home/z/my-project/pharma-ml-toolkit/src QT_QPA_PLATFORM=offscreen
PY=/home/z/.venv/bin/python
for target in "tests/test_m*.py" "tests/test_notebook_variants.py" "tests/test_pd.py" "tests/test_pk.py" "tests/test_pkpd_engines.py"; do
  start=$(date +%s)
  timeout 240 $PY -m pytest -q -p no:warnings --tb=line $target > /tmp/bisect_out.txt 2>&1
  code=$?
  end=$(date +%s)
  echo "TARGET=$target EXIT=$code SECS=$((end-start)) TAIL=$(tail -1 /tmp/bisect_out.txt | head -c 120)"
done
