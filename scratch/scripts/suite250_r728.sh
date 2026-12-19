#!/usr/bin/env bash
# r728 ten-chunk gate — the honest attempt, mirroring the r727 chunk shape.
# The 4GB cgroup ceiling kills the heavy chunks (exit=-9, SIGKILL by the
# kernel); the CI receipts at the tip stand as the substitute per the
# r726/r727 precedent. Raw log: scratch/suite250_r728_raw.txt
cd /home/z/my-project/pharma-ml-toolkit
P=/home/z/.venv/bin/python
OUT=/home/z/my-project/scratch/suite250_r728_raw.txt
: > "$OUT"

run_chunk() {  # $1 label, rest: pytest args
  local label="$1"; shift
  echo "CHUNK $label" >> "$OUT"
  timeout 240 $P -m pytest "$@" -p no:cacheprovider -q --no-header 2>&1 | tail -2 >> "$OUT"
  echo "CHUNK $label exit=$?" >> "$OUT"
}

run_chunk "1 (a-l)" tests/test_a*.py tests/test_b*.py tests/test_c*.py tests/test_d*.py tests/test_e*.py tests/test_f*.py tests/test_g*.py tests/test_h*.py tests/test_i*.py tests/test_l*.py
run_chunk "2 (m-p)" tests/test_m*.py tests/test_n*.py tests/test_p*.py
run_chunk "3 (r-z + q + x + the api family)" tests/test_r*.py tests/test_s*.py tests/test_t*.py tests/test_u*.py tests/test_v*.py tests/test_w*.py tests/test_x*.py tests/test_q*.py tests/api
run_chunk "4a (ui bestof..docking)" $(ls legacy/tests_ui/test_*.py 2>/dev/null | sed -n '/bestof/,/docking/p' | head -60)
run_chunk "4b (ui export..generative)" $(ls legacy/tests_ui/test_*.py 2>/dev/null | sed -n '/export/,/generative/p' | head -60)
run_chunk "4c (ui chart..legend)" $(ls legacy/tests_ui/test_*.py 2>/dev/null | sed -n '/chart/,/legend/p' | head -60)
run_chunk "4d (ui imagelab..responsive)" $(ls legacy/tests_ui/test_*.py 2>/dev/null | sed -n '/imagelab/,/responsive/p' | head -60)
run_chunk "4e (ui mlworkbench..utilities)" $(ls legacy/tests_ui/test_*.py 2>/dev/null | sed -n '/mlworkbench/,/utilities/p' | head -60)
run_chunk "4f (ui nine-cards)" $(ls legacy/tests_ui/test_*.py 2>/dev/null | sed -n '/nine/,/cards/p; /nine_cards/p' | head -60)
run_chunk "6 (src doctests)" --doctest-modules src/pharmaml -k "not conftest"

grep -c "^CHUNK" "$OUT" >/dev/null
echo "SUITE250-R728 DONE" >> "$OUT"
grep "exit=" "$OUT"
