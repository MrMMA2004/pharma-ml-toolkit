# part27 Phase 6 (r561 — the thirty-rounds firing continuing, the
# firing's final lane) — the Visualization page-body's Inspect stage
# lane guards (the ``vizInspect`` branch, the twin, and the ride).
# Staged for tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND already exist there (reused,
# never redefined), and the VIZ_PAGE constant the r559 guards already
# defined is reused as-is (never redefined here).


def _viz_inspect_stage_region(src: str) -> str:
    """The stage-gated region of the Inspect lane: from the
    ``stage === "inspect"`` gate to the compare stage's gate — the
    slice the lane-lookup pins and the region-scoped re-frozen-literal
    refusals police (phrases a neighboring stage could legitimately
    carry — the count-word tails a sibling summary line could own —
    stay out of the page-wide set)."""
    start = src.find('{stage === "inspect"')
    assert start != -1, "the inspect stage gate left the page"
    end = src.find('{stage === "compare"', start)
    assert end != -1, "the following stage gate left the page"
    return src[start:end]


def test_the_viz_inspect_lane_consumes_the_dictionary() -> None:
    """The Visualization page renders its Inspect stage — the verdict
    card's title and description, the stat verdict's two-slot summary
    template, the VIZ-4 echo's one-slot aria template, the interactive
    branch's three-slot summary template with the sha256 digest
    template, the express row-cap note and the exported-figure aria,
    the table branch's one-slot summary template, the report branch's
    title/figures summary template with the stages template, and the
    honest empty state — through the ``vizInspect`` branch while every
    machine VALUE (the figure/trace vocabulary — the stat kind, the
    trace_types, the traces/express source; the stats dict's own keys
    and numbers — the column names from the backend; the sha256
    fingerprint and byte count; the 5000-row cap number; the report's
    own title, stages and figure count; the request keys and the
    backend's own route paths) stays machine — a re-frozen English
    literal in the inspect stage region is a red test."""
    src = _read(VIZ_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.vizInspect" in src
    assert "inspectStrings" in src, "the lane var left the page top"
    region = _viz_inspect_stage_region(src)

    # the lookup render sites — one pin per key of the branch (12)
    for pin in (
        "inspectStrings.resultTitle",
        "inspectStrings.resultDescription",
        "inspectStrings.statSummaryTemplate",
        "inspectStrings.statEchoAriaTemplate",
        "inspectStrings.interactiveSummaryTemplate",
        "inspectStrings.interactiveDigestTemplate",
        "inspectStrings.rowCapNote",
        "inspectStrings.interactiveExportAria",
        "inspectStrings.tableSummaryTemplate",
        "inspectStrings.reportSummaryTemplate",
        "inspectStrings.reportStagesTemplate",
        "inspectStrings.emptyState",
    ):
        assert pin in region, f"the lane lookup left the inspect stage: {pin}"

    # the machine VALUE stays machine — the figure/trace vocabulary,
    # the stats dict's own keys and numbers, the fingerprint and the
    # counts ride the backend's own shapes verbatim, composed into the
    # templates' slots (never frozen back into the prose)
    for machine_pin in (
        "fmtN(inspectStrings.statSummaryTemplate, [",
        "statResult.kind,",
        "String(statResult.n_points),",
        "statsEntries(statResult.stats)",
        "formatValue(value)",
        "statEchoTraces(statResult)",
        'layout={{ hovermode: "closest" }}',
        "ariaLabel={fmt(",
        "String(interactiveResult.n_traces),",
        'interactiveResult.trace_types.join(", "),',
        "interactiveResult.source,",
        "interactiveResult.html_sha256.slice(0, 16),",
        "String(interactiveResult.html_bytes),",
        "interactiveResult.row_cap_applied",
        "interactiveTraces(interactiveResult)",
        "interactivePlotLayout(",
        "interactiveResult.figure.layout,",
        "String(tableResult.rows),",
        "reportBody.title,",
        "String(reportBody.figures),",
        'reportBody.stages.join(" · "),',
        "onDownload={handleDownload}",
        "statResult === null && interactiveResult === null &&",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the digest-verified download lane the stage's result rows ride
    # (the §15 token-header raw lane) stays the typed client's own
    # shape — the request pin
    for request_pin in (
        "const download = await artifactsApi.download(artifact.artifact_id);",
        "verifiedDownload(artifact)",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"

    # the re-frozen-literal refusals — the distinctive pre-flight
    # literals that moved into the dictionary (page-wide)
    for refusal in (
        "The result",
        "Every number below",
        "statplots stats dict (type-aware, bounded)",
        "Nothing is client-side imputed",
        "own stages and figure count",
        "{statResult.kind} stats — {statResult.n_points} points",
        "figure's own arrays, inline",
        "interactive figure — {interactiveResult.n_traces} trace(s)",
        "{interactiveResult.source} lane",
        "byte-identical across identical requests",
        "the engine's determinism pin",
        "the express lane capped the frame at 5000 rows",
        "the exported interactive figure's own traces, inline",
        "table — {tableResult.rows} rows",
        "report “{reportBody.title}” · {reportBody.figures} figures",
        'stages: {reportBody.stages.join(" · ")}',
        "generate a figure first (stage four)",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"

    # the region-scoped refusals — count-word tails and summary
    # fragments a neighboring stage's own prose could legitimately
    # carry (the export stage's last-table-export line, the compare
    # stage's registry cells, the inter-gate fold comment's own
    # "lane" wording), refused only inside THIS stage's region
    for refusal in (
        " stats — ",
        " points",
        " rows",
        " figures",
        "stages: ",
        "trace(s)",
        " · the express lane capped",
    ):
        assert refusal not in region, (
            f"the literal re-froze into the inspect stage region: {refusal!r}"
        )


def test_the_viz_inspect_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``vizInspect`` branch with the
    identical flat key inventory (12 keys); the English values are the
    stage's pre-flight literals verbatim (the JSX `&apos;` entities
    and the multi-line prose normalized to the rendered characters —
    the frozen anchors); the Persian is a real translation with the
    machine tokens (statplots, sha256, B, express, 5000, trace(s),
    trace) kept Latin inside the Persian prose — every Persian value
    carries Arabic-script characters."""
    en_branch = _ts_branch(I18N / "en.ts", "vizInspect")
    fa_branch = _ts_branch(I18N / "fa.ts", "vizInspect")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 12

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["resultTitle"] == "The result"
    assert en_branch["resultDescription"] == (
        "Every number below is the backend's own verdict — the statplots"
        " stats dict (type-aware, bounded), the report's own stages and"
        " figure count. Nothing is client-side imputed."
    )
    assert en_branch["statSummaryTemplate"] == "{0} stats — {1} points"
    assert en_branch["statEchoAriaTemplate"] == (
        "the {0} figure's own arrays, inline"
    )
    assert en_branch["interactiveSummaryTemplate"] == (
        "interactive figure — {0} trace(s) · {1} · {2} lane"
    )
    assert en_branch["interactiveDigestTemplate"] == (
        "sha256 {0}… · {1} B — byte-identical across identical requests"
        " (the engine's determinism pin)"
    )
    assert en_branch["rowCapNote"] == (
        " · the express lane capped the frame at 5000 rows"
    )
    assert en_branch["interactiveExportAria"] == (
        "the exported interactive figure's own traces, inline"
    )
    assert en_branch["tableSummaryTemplate"] == "table — {0} rows"
    assert en_branch["reportSummaryTemplate"] == (
        "report “{0}” · {1} figures"
    )
    assert en_branch["reportStagesTemplate"] == "stages: {0}"
    assert en_branch["emptyState"] == "generate a figure first (stage four)"

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "statplots" in fa_branch["resultDescription"]
    assert "sha256" in fa_branch["interactiveDigestTemplate"]
    assert "B" in fa_branch["interactiveDigestTemplate"]
    assert "express" in fa_branch["rowCapNote"]
    assert "5000" in fa_branch["rowCapNote"]
    assert "trace(s)" in fa_branch["interactiveSummaryTemplate"]
    assert "trace" in fa_branch["interactiveExportAria"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_viz_inspect_ride_is_pinned() -> None:
    """The Visualization Inspect stage lane's vitest twin carries the
    frozen-anchor, stat-drive, interactive-drive, table/report-drive,
    download-click, request-payload, machine-values, runtime-switch,
    Persian-from-start, and data-guard assertions so the ride cannot
    silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "visualization"
        / "__tests__"
        / "VizInspect.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # composed templates, the machine vocabularies, the request pins,
    # the runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.vizInspect.resultTitle",
        "en.vizInspect.resultDescription",
        "en.vizInspect.statSummaryTemplate",
        "en.vizInspect.statEchoAriaTemplate",
        "en.vizInspect.interactiveSummaryTemplate",
        "en.vizInspect.interactiveDigestTemplate",
        "en.vizInspect.rowCapNote",
        "en.vizInspect.interactiveExportAria",
        "en.vizInspect.tableSummaryTemplate",
        "en.vizInspect.reportSummaryTemplate",
        "en.vizInspect.reportStagesTemplate",
        "en.vizInspect.emptyState",
        "fa.vizInspect.resultTitle",
        "fa.vizInspect.resultDescription",
        "fa.vizInspect.statSummaryTemplate",
        "fa.vizInspect.emptyState",
        "Object.keys(fa.vizInspect)",
        "fmtN",
        "fmt(",
        "histogram",
        "bar, scatter",
        "780eaf507ffadc3b",
        "4244 B",
        "5000 rows",
        "12.5000",
        "mean",
        "interactive-figure.html",
        "visualization-table.csv",
        "report.html",
        "digest verified: aaaaaaaaaaaaaaaa…",
        'getSettingsStore().update({ language: "fa" })',
        "fa.stageVocabulary.visualization.inspect.label",
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
