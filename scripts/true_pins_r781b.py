#!/usr/bin/env python3
"""r781b - true the four census pins in src/lib/toolkit-stats.ts
(measurement-last) after the four-seat absorb wave + heal set.

Receipts (all live this round):
  - tests leg: 10,831 collected over 481 test files (pytest tests
    --collect-only, 0 collection errors) + 978 doctests over 248 src files
    -> SHIPPED_TEST_COUNT = 11,809 (scratch/logs/r781b_pytest_census.txt)
  - the full vitest battery: 384 files / 2,470 tests, 1 WIP-duplicate fix
    then green lanes (scratch/logs/r781b_vitest_full.txt)
    -> SHIPPED_COMPONENT_TEST_COUNT = 2,470
  - the buildTree walk (scratch/probes/tree_stats_r765.ts):
    files=2929 dirs=237 lines=838242 -> FILE_COUNT = 2,929,
    SOURCE_LINES = 838,242
"""
from pathlib import Path

F = Path("/home/z/my-project/src/lib/toolkit-stats.ts")
t = F.read_text()

R781B = {
    "SHIPPED_TEST_COUNT": (
        "11777", "11809",
        "r781b re-true (the four-seat absorb wave, measurement-last: the "
        "collection census 10,831 pytest tests over 481 test files + 978 "
        "doctests over 248 src files = 11,809, 0 collection errors -- the "
        "+32 over the r781 11,777 = the absorbed seats' suites: the docking "
        "science/resume tests (pose-rmsd torsion/grid/viz families), the "
        "uncertainty-compare panel lanes, the part36 nested-parser/api-type "
        "lanes plus the merged tree's re-measure)",
    ),
    "SHIPPED_COMPONENT_TEST_COUNT": (
        "2457", "2470",
        "r781b re-measured (the full vitest battery's own receipt: 384 "
        "files / 2,470 tests -- the +13 over the r781 2,457 = the absorbed "
        "seats' component suites: the uncertainty-report comparison + "
        "AdvancedValidationPanel compare lanes, the VinaFolderScanPanel "
        "tests, the nested-validation/api-type client suites)",
    ),
    "SHIPPED_FILE_COUNT": (
        "2923", "2929",
        "r781b re-true (the live buildTree walk on the four-seat absorb "
        "tree: files=2929 dirs=237 -- the +6 over the r781 2,923 = the "
        "seats' new modules: the vinaFolderScan service + its tests, the "
        "uncertaintyReportComparison suite, the VinaFolderScanPanel "
        "component tests)",
    ),
    "SHIPPED_SOURCE_LINES": (
        "837601", "838242",
        "r781b re-true (the live buildTree walk: 838,242 lines -- the +641 "
        "over the r781 837,601 = the absorbed seats' bodies: the Vina "
        "folder-scan service lane, the uncertainty-report comparison, the "
        "docking workflow science/resume additions)",
    ),
}

for name, (old, new, comment) in R781B.items():
    needle = f"{name} = {old};"
    assert needle in t, f"{needle} not found"
    t = t.replace(needle, f"{name} = {new};  /* {comment} */", 1)

F.write_text(t)
print("four pins trued: 11809 / 2470 / 2929 / 838242")
