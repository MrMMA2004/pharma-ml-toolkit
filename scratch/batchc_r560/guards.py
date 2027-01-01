# ---------------------------------------------------------------------------
# part27 Phase 6 (r560 — the Visualization page-body's Compare stage lane,
# the thirty-rounds firing continuing): the Filter/compare card, the
# cross-workflow rollup with its comparison-only gate, the per-workflow
# pickers and the comparison view (the ``vizCompare`` branch) — the machine
# VALUE (the registry's own artifact kinds, the producing workflow ids and
# their owned row values, the ownership token, the request keys (unowned,
# workflow, limit), the handler-composed refusal and verdict prose, and the
# backend's own route paths) stays machine page-local.
#
# Staged for tests/test_frontend_i18n.py — the module constants _read,
# _ts_branch, SRC, I18N, FRONTEND already exist there (reused, never
# redefined), and the page constant VIZ_PAGE is the r559 guards' own —
# reused here, never redefined.


def _viz_compare_stage_region(src: str) -> str:
    """The stage-gated region of the Compare lane: from the
    ``stage === "compare"`` gate to the next stage gate
    (``stage === "export"``) — the slice the region-scoped
    re-frozen-literal refusals police (phrases the neighboring stages
    legitimately carry — the select stage's own view-record row labels,
    the choose stage's own catalog table headers, the stage registry's
    own ``Compare`` label, the ArtifactRow's own Select button — stay
    out of scope)."""
    start = src.find('stage === "compare"')
    assert start != -1, "the compare stage gate left the page"
    end = src.find('stage === "export"', start)
    assert end != -1, "the following stage gate left the page"
    return src[start:end]


def test_the_viz_compare_lane_consumes_the_dictionary() -> None:
    """The Visualization page renders its folded Compare stage — the
    Filter/compare card's title and description, the kind-filter chips
    (the "all" chip with its count, the per-kind chip template, the
    refresh button), the compare pair's latest/previous header template
    with the four record-field row labels and the digest-verified
    download button, the two honest empty states, and the Cross-workflow
    card (title and description, the empty state, the sr-only caption,
    the six table headers, the unowned row template over the machine
    ownership token, the select/deselect pair with the aria template and
    the two button labels, the comparison-set heading with the two-slot
    gate note, the per-workflow picker with its busy and no-rows notes,
    its label and aria template, the empty option and the filename/kind
    option template, the compare button, the build-a-set empty state,
    and the comparison view's two-slot heading and record-caption
    templates with the nine field row labels and the not-stated
    fallback) — through the ``vizCompare`` branch while every machine
    VALUE (the registry's own artifact kinds, the producing workflow
    ids and their owned row values, the ownership token, the request
    keys, the handler-composed refusal and verdict prose, and the
    backend's own route paths) stays machine — a re-frozen English
    literal in the stage is a red test."""
    src = _read(VIZ_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.vizCompare" in src
    assert "compareStrings" in src, "the lane var left the page top"
    region = _viz_compare_stage_region(src)

    # the lookup render sites — one pin per key of the branch (50)
    for pin in (
        "compareStrings.filterCompareTitle",
        "compareStrings.filterCompareDescription",
        "compareStrings.allKindsChipTemplate",
        "compareStrings.kindChipTemplate",
        "compareStrings.refreshButton",
        "compareStrings.latestLabel",
        "compareStrings.previousLabel",
        "compareStrings.pairRoleKindTemplate",
        "compareStrings.filenameLabel",
        "compareStrings.sizeLabel",
        "compareStrings.shaRowLabel",
        "compareStrings.createdLabel",
        "compareStrings.downloadVerifiedButton",
        "compareStrings.needOneMoreEmptyState",
        "compareStrings.needTwoEmptyState",
        "compareStrings.crossWorkflowTitle",
        "compareStrings.crossWorkflowDescription",
        "compareStrings.noWorkflowArtifactsEmptyState",
        "compareStrings.rollupCaption",
        "compareStrings.headerWorkflow",
        "compareStrings.headerArtifacts",
        "compareStrings.headerKinds",
        "compareStrings.headerBytes",
        "compareStrings.headerNewest",
        "compareStrings.headerCompare",
        "compareStrings.unownedRowTemplate",
        "compareStrings.selectWord",
        "compareStrings.deselectWord",
        "compareStrings.selectWorkflowAriaTemplate",
        "compareStrings.selectButton",
        "compareStrings.selectedButton",
        "compareStrings.comparisonSetHeading",
        "compareStrings.gateNoteTemplate",
        "compareStrings.loadingWorkflowArtifactsLabel",
        "compareStrings.noRowsLoadedNote",
        "compareStrings.workflowOwnsNothingNote",
        "compareStrings.artifactToCompareLabel",
        "compareStrings.artifactToCompareAriaTemplate",
        "compareStrings.pickOneOption",
        "compareStrings.artifactOptionTemplate",
        "compareStrings.compareAcrossWorkflowsButton",
        "compareStrings.buildSetEmptyState",
        "compareStrings.comparisonHeadingTemplate",
        "compareStrings.comparisonRecordCaptionTemplate",
        "compareStrings.sourceIdLabel",
        "compareStrings.runIdLabel",
        "compareStrings.kindLabel",
        "compareStrings.familyLabel",
        "compareStrings.unitsLabel",
        "compareStrings.notStatedLabel",
    ):
        assert pin in region, f"the lane lookup left the compare stage: {pin}"

    # the machine VALUE stays machine — the ownership token rides the
    # unowned row template and the two unowned fallbacks verbatim, the
    # kinds ×n cell stays the machine composition, and the honest dash
    # stays the machine placeholder
    for machine_pin in (
        'fmt(compareStrings.unownedRowTemplate, "unowned")',
        'artifactWorkflow(row) ?? "unowned"',
        "`${kind} ×${n}`",
        '"—"',
    ):
        assert machine_pin in region, (
            f"the machine value left the stage: {machine_pin}"
        )

    # the request vocabulary rides the backend's own filter lanes (the
    # mount's unowned pull, the picker's bounded workflow pull, and the
    # rollup's own workflow-summary lane)
    for request_pin in (
        "list({ unowned: true })",
        "list({ workflow, limit: 20 })",
        "workflowSummary()",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"
    # the handler-composed refusal and compatibility verdict stay machine
    # (the comparison-only gate's own prose, never a dictionary lookup)
    for handler_pin in (
        "Comparison refused — the generic Visualization surface compares only ACROSS workflows",
        "different artifact kinds (",
        "format-compatible side by side",
    ):
        assert handler_pin in src, f"the handler pin left: {handler_pin}"

    # the re-frozen-literal refusals — the distinctive pre-flight
    # literals that moved into the dictionary (page-wide)
    for refusal in (
        "Filter &amp; compare",
        "Filter & compare",
        "This pane compares THIS page",
        "the registry filter narrows the",
        "all ({registry",
        "{kind} (",
        "generate one more artifact to compare (two are needed)",
        "generate artifacts first — the compare pane needs two",
        "Cross-workflow comparison",
        "this rollup compares them across",
        "no workflow-owned artifacts yet",
        "The cross-workflow artifact rollup",
        "unowned (this page)",
        "The comparison set — one artifact per selected workflow",
        "the gate: ",
        "loading this workflow's artifacts",
        "no rows loaded (deselect and reselect to retry)",
        "this workflow owns no registered artifacts yet",
        "the artifact to compare",
        "— pick one —",
        "Compare across workflows",
        "select one or more workflows in the table above",
        "The comparison — {compareView.length} artifacts across",
        "comparison record",
        '"not stated"',
        "the cross-workflow comparison",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"

    # the region-scoped refusals — phrases the neighboring stages
    # legitimately carry (the select stage's own view-record row labels
    # and the choose stage's catalog header, the stage registry's own
    # Compare label, the ArtifactRow's own Select button)
    for refusal in (
        "Refresh",
        ">filename</td>",
        ">size</td>",
        ">sha256</td>",
        ">created</td>",
        ">source id</td>",
        ">run id</td>",
        ">kind</td>",
        ">family</td>",
        ">units</td>",
        ">Workflow</th>",
        ">Artifacts</th>",
        ">Kinds</th>",
        ">Bytes</th>",
        ">Newest</th>",
        ">Compare</th>",
        '"latest"',
        '"previous"',
        '"deselect"',
        '"select"',
        '"Selected"',
        '"Select"',
    ):
        assert refusal not in region, (
            f"the literal re-froze into the compare stage region: {refusal!r}"
        )


def test_the_viz_compare_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``vizCompare`` branch with the
    identical flat key inventory (50 keys); the English values are the
    stage's pre-flight literals verbatim (the JSX entities normalized
    to the rendered characters — the frozen anchors); the Persian is a
    real translation with the machine tokens (unowned, sha256, ML,
    deep-learning, docking, MD, dock, trajectory, digest, and the
    {0}/{1} slots riding the machine kinds, workflow ids and counts)
    kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "vizCompare")
    fa_branch = _ts_branch(I18N / "fa.ts", "vizCompare")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 50

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["filterCompareTitle"] == "Filter & compare"
    assert en_branch["crossWorkflowTitle"] == "Cross-workflow comparison"
    assert en_branch["selectWorkflowAriaTemplate"] == (
        "{0} the {1} workflow for comparison"
    )
    assert en_branch["gateNoteTemplate"] == (
        "the gate: {0} artifact(s) picked across {1} workflow(s) — the"
        " comparison requires artifacts from at least TWO distinct"
        " workflow IDs"
    )
    assert en_branch["comparisonHeadingTemplate"] == (
        "The comparison — {0} artifacts across {1} workflows"
    )
    assert en_branch["comparisonRecordCaptionTemplate"] == (
        "The {0} comparison record"
    )
    assert en_branch["unownedRowTemplate"] == "{0} (this page)"
    assert en_branch["pickOneOption"] == "— pick one —"
    assert en_branch["downloadVerifiedButton"] == "Download (digest-verified)"
    assert en_branch["compareAcrossWorkflowsButton"] == (
        "Compare across workflows"
    )
    assert en_branch["loadingWorkflowArtifactsLabel"] == (
        "loading this workflow's artifacts…"
    )
    assert en_branch["needTwoEmptyState"] == (
        "generate artifacts first — the compare pane needs two"
    )
    assert en_branch["notStatedLabel"] == "not stated"
    assert en_branch["crossWorkflowDescription"] == (
        "Workflow-owned artifacts live under their producing workflows'"
        " result cards (the ML, deep-learning, docking and MD pages);"
        " this rollup compares them across families. Unowned artifacts"
        " (this page's own outputs) roll up under \"unowned\" and are"
        " never classified as cross-workflow. The comparison requires"
        " artifacts from at least TWO distinct workflow IDs — select"
        " workflows in the table, pick one artifact each, and compare."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in ("unowned", "sha256"):
        assert token in fa_branch["filterCompareDescription"], (
            f"the {token} token left the Persian filter description"
        )
    for token in ("unowned", "ML", "deep-learning", "docking", "MD"):
        assert token in fa_branch["crossWorkflowDescription"], (
            f"the {token} token left the Persian cross-workflow description"
        )
    for token in ("dock", "trajectory"):
        assert token in fa_branch["noWorkflowArtifactsEmptyState"], (
            f"the {token} token left the Persian empty state"
        )
    assert "digest" in fa_branch["downloadVerifiedButton"]
    assert "sha256" in fa_branch["shaRowLabel"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_viz_compare_ride_is_pinned() -> None:
    """The Visualization Compare stage lane's vitest twin carries the
    frozen-anchor, filter-chip, pair-card-generate-drive,
    cross-workflow-compare-drive, refusal, busy-label, request-payload,
    machine-verdict, runtime-switch, Persian-from-start, and data-guard
    assertions so the ride cannot silently regress to page-local
    literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "visualization"
        / "__tests__"
        / "VizCompare.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the machine
    # values, the busy label, the request pins, the runtime switch, the
    # Persian drive, the data guards)
    for pin in (
        "en.vizCompare.filterCompareTitle",
        "en.vizCompare.crossWorkflowTitle",
        "en.vizCompare.selectWorkflowAriaTemplate",
        "en.vizCompare.gateNoteTemplate",
        "en.vizCompare.comparisonHeadingTemplate",
        "en.vizCompare.unownedRowTemplate",
        "en.vizCompare.downloadVerifiedButton",
        "en.vizCompare.loadingWorkflowArtifactsLabel",
        "en.vizCompare.needTwoEmptyState",
        "en.vizCompare.notStatedLabel",
        "en.vizCompare.compareAcrossWorkflowsButton",
        "fa.vizCompare.crossWorkflowTitle",
        "fa.vizCompare.loadingWorkflowArtifactsLabel",
        "fa.vizCompare.pairRoleKindTemplate",
        "Object.keys(fa.vizCompare)",
        "fmtN",
        "figure",
        "table",
        "art-ml-1",
        "art-dock-1",
        "run-ml-1",
        "job-dock-9",
        "figure ×1, table ×1",
        "Comparison refused",
        "same artifact kind \\(figure\\) — format-compatible",
        "در حالِ بارگیریِ مصنوع‌هایِ این گردش‌کار…",
        'getSettingsStore().update({ language: "fa" })',
        "fa.stageVocabulary.visualization.compare.label",
        'workflow: "ml"',
        "limit: 20",
        "{ unowned: true }",
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
