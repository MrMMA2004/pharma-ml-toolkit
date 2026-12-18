#!/usr/bin/env bash
# R490 w-z makeup (the standing zustand-reap class): re-provision the ROOT
# tree then fire the w-z leg IMMEDIATELY (the probes fire inside the
# provision window). First-flight evidence preserved as
# p27_r490_gate_w-z_first.txt.
set -u
cd /home/z/my-project
bun install > /tmp/p27_r490_wz_prov.txt 2>&1
echo "root bun install rc=$?" >> /tmp/p27_r490_wz_prov.txt
cd /home/z/my-project/pharma-ml-toolkit
/home/z/.venv/bin/python -m pytest tests/test_web_parity.py tests/test_windows_pipeline.py tests/test_workflow_contract_r442.py tests/test_workflow_engine.py tests/test_workflow_pipelines.py tests/test_workspace_gaps.py tests/test_xai_registry.py -q -p no:cacheprovider --no-header -rfE > /home/z/my-project/scratch/logs/p27_r490_gate_w-z.txt 2>&1
rc=$?
echo "[makeup] w-z rc=$rc" >> /home/z/my-project/scratch/logs/p27_r490_gate_w-z.txt
echo $rc
