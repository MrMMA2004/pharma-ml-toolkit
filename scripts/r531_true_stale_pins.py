#!/usr/bin/env python3
"""r531 verification-pass repair: true the 15 stale page-literal pins to
the r498/r530 lookup class (the r501-530 lanes moved the prose literals
into the i18n branches; the guards' intent is unchanged -- each pin now
rides the page's own branch lookup). Every replacement must appear
EXACTLY once or the script aborts before writing anything."""
from __future__ import annotations

from pathlib import Path

T = Path("/home/z/my-project/pharma-ml-toolkit/tests")

# (file, old, new)
EDITS: list[tuple[str, str, str]] = [
    (
        "test_frontend_dl_efficiency.py",
        '''    assert "Efficiency lab (DL-3" in src, (
        "the efficiency card's title was removed"
    )''',
        '''    assert "saveStrings.efficiencyHeader" in src, (
        "the efficiency card's title lookup was removed"
    )
    # (r501-530 lanes, the r498 truing class: the title's literal moved to
    # the ``dlSaveCheckpoint`` branch -- the lookup pin, intent unchanged)''',
    ),
    (
        "test_frontend_dl_gnn_explain.py",
        '''    assert "Edge attribution (GNN explainability)" in src, (
        "the edge-attribution card's title was removed"
    )''',
        '''    assert "gnnStrings.explainHeader" in src, (
        "the edge-attribution card's title lookup was removed"
    )
    # (r501-530 lanes, the r498 truing class: the title's literal moved to
    # the ``dlGnn`` branch -- the lookup pin, intent unchanged)''',
    ),
    (
        "test_frontend_dl_mpnn.py",
        '''    assert "rejected:" in src
    # the honest task gate (the route's own refusal mirrored)
    assert "the lane needs a regression target" in src''',
        '''    assert "mpnnStrings.rejectedCellTemplate" in src
    # the honest task gate (the route's own refusal mirrored)
    assert "mpnnStrings.taskGateTemplate" in src
    # (r501-530 lanes, the r498 truing class: the rejected-cell + task-gate
    # literals moved to the ``dlMpnn`` branch -- the lookup pins, intent
    # unchanged)''',
    ),
    (
        "test_frontend_dl_tune.py",
        '''    assert "search the hyperparameters instead of one fixed configuration" in (
        src
    ), "the search lane's arming checkbox was removed"''',
        '''    assert "trainStrings.tuneToggleLabel" in src, (
        "the search lane's arming checkbox was removed"
    )
    # (r501-530 lanes, the r498 truing class: the arming checkbox's label
    # moved to the ``dlTrain`` branch -- the lookup pin, intent unchanged)''',
    ),
    (
        "test_frontend_ml_ad_lanes.py",
        '''    assert "Distance-only AD (kNN)" in src, (
        "the distance-only sub-lane title was lost"
    )
    assert "Domain-box check" in src, (
        "the domain-box sub-lane title was lost"
    )''',
        '''    assert "adStrings.knnHeader" in src, (
        "the distance-only sub-lane title lookup was lost"
    )
    assert "adStrings.boxHeader" in src, (
        "the domain-box sub-lane title lookup was lost"
    )
    # (r501-530 lanes, the r498 truing class: the sub-lane titles moved to
    # the ``mlApplicabilityDomain`` branch -- the lookup pins, intent
    # unchanged)''',
    ),
    (
        "test_frontend_ml_ad_lanes.py",
        '''    assert "no trained model required" in src, (
        "the distance-only lane lost its no-model chip"
    )''',
        '''    assert "adStrings.knnBadge" in src, (
        "the distance-only lane lost its no-model chip lookup"
    )''',
    ),
    (
        "test_frontend_ml_ad_lanes.py",
        '''    gate = src.find("Select a trained model in Evaluate or Compare")
    knn_card = src.find("Distance-only AD (kNN)")
    analyze_button = src.find("Run the AD analysis")''',
        '''    gate = src.find("adStrings.emptyState")
    knn_card = src.find("adStrings.knnHeader")
    analyze_button = src.find("adStrings.analyzeButton")
    # (r501-530 lanes, the r498 truing class: the gate/chip/button prose
    # moved to the ``mlApplicabilityDomain`` branch -- the ordering rides
    # the lookup pins, intent unchanged)''',
    ),
    (
        "test_frontend_ml_ad_lanes.py",
        '''    assert "not checked — " in src, (
        "the unchecked rendering lane was lost"
    )''',
        '''    assert "adStrings.boxNotCheckedTemplate" in src, (
        "the unchecked rendering lane was lost"
    )''',
    ),
    (
        "test_frontend_ml_drift.py",
        '''    assert "Data-drift check (PSI + KS)" in src, (
        "the drift card's title was removed"
    )''',
        '''    assert "adStrings.driftHeader" in src, (
        "the drift card's title lookup was removed"
    )
    # (r501-530 lanes, the r498 truing class: the drift title's literal
    # moved to the ``mlApplicabilityDomain`` branch -- the lookup pin,
    # intent unchanged)''',
    ),
    (
        "test_frontend_model_evaluation.py",
        '''    assert "Run the conformal calibration" in page, (
        "the conformal panel's run button vanished"
    )''',
        '''    assert "xaiStrings.conformalButton" in page, (
        "the conformal panel's run button lookup vanished"
    )
    # (r501-530 lanes, the r498 truing class: the run button's literal
    # moved to the ``mlExplainability`` branch -- the lookup pin, intent
    # unchanged)''',
    ),
    (
        "test_frontend_model_evaluation.py",
        '        "finite-sample guarantee needs exchangeable held-out rows",',
        '        "xaiStrings.conformalIntroNote",',
    ),
    (
        "test_frontend_multiresponse.py",
        '''    # the aggregate-alongside-never-instead note
    assert "never instead" in page
    # the bounded residual sample with its bound reported
    assert "the bound is" in page
    # the SYNTHETIC demo labelling rides the provenance line
    assert "the seeded SYNTHETIC demo frame" in page''',
        '''    # the aggregate-alongside-never-instead note
    assert "mrsStrings.aggregatesSuffix" in page
    # the bounded residual sample with its bound reported
    assert "mrsStrings.residualSampleTemplate" in page
    # the SYNTHETIC demo labelling rides the provenance line
    assert "mrsStrings.demoProvenancePhrase" in page
    # (r501-530 lanes, the r498 truing class: the three prose literals
    # moved to the ``mlMultiresponse`` branch -- the lookup pins, intent
    # unchanged)''',
    ),
    (
        "test_frontend_rsm.py",
        '''    # the mandate's own vocabulary rides the section prose
    assert "part17 §6 (R1) lane" in page or "part17 §6, the R1 lane" in page''',
        '''    # the mandate's own vocabulary rides the section prose
    assert "doeStrings.introNote" in page
    # (r501-530 lanes, the r498 truing class: the introNote's literal moved
    # to the ``mlExperimentalDesign`` branch -- the lookup pin, intent
    # unchanged)''',
    ),
    (
        "test_frontend_rsm.py",
        '''    assert "extrapolation flagged on" in page
    # the fixed factors display (both units)
    assert "other factors held fixed" in page
    # the SYNTHETIC demo labelling
    assert "KNOWN surfaces" in page''',
        '''    assert "doeStrings.extrapolationTemplate" in page
    # the fixed factors display (both units)
    assert "doeStrings.fixedFactorsTemplate" in page
    # the SYNTHETIC demo labelling
    assert "doeStrings.demoExperimentOption" in page
    # (r501-530 lanes, the r498 truing class: the three prose literals
    # moved to the ``mlExperimentalDesign`` branch -- the lookup pins,
    # intent unchanged)''',
    ),
    (
        "test_frontend_split_strategy.py",
        '        assert "shared groups across the sides" in src  # the verdict line',
        '''        assert "mlTrainStrings.carveZeroSharedLead" in src  # the honest carve
        assert "mlTrainStrings.sharedGroupsLeakageTemplate" in src  # the verdict
        # (r501-530 lanes, the r498 truing class: the verdict templates moved
        # to the ``mlTrain`` branch -- the lookup pins, intent unchanged)''',
    ),
    (
        "test_frontend_unsupervised_methods.py",
        '''    assert "Reduce (PCA)" in src, "the pca card lost its run button"
    assert "PCA (dimensionality reduction)" in src, (
        "the pca card title was lost"
    )''',
        '''    assert "unsupervisedStrings.pcaButton" in src, (
        "the pca card lost its run button lookup"
    )
    assert "unsupervisedStrings.pcaTitle" in src, (
        "the pca card title lookup was lost"
    )
    # (r501-530 lanes, the r498 truing class: the pca card's literals moved
    # to the ``mlUnsupervised`` branch -- the lookup pins, intent unchanged)''',
    ),
]


def main() -> int:
    plan: dict[Path, list[tuple[str, str]]] = {}
    for fname, old, new in EDITS:
        plan.setdefault(T / fname, []).append((old, new))
    # verify every old block appears exactly once before touching anything
    for path, pairs in plan.items():
        src = path.read_text(encoding="utf-8")
        for old, _ in pairs:
            n = src.count(old)
            if n != 1:
                print(f"ABORT: {path.name} carries {n} occurrences of:\n{old[:120]}")
                return 1
    for path, pairs in plan.items():
        src = path.read_text(encoding="utf-8")
        for old, new in pairs:
            src = src.replace(old, new, 1)
        path.write_text(src, encoding="utf-8")
        print(f"trued: {path.name} ({len(pairs)} pin(s))")
    print(f"OK: {len(EDITS)} pins trued across {len(plan)} files")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
