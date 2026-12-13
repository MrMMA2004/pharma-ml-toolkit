# ---------------------------------------------------------------------------
# part27 Phase 6 (r559 — the Visualization page-body's Variables stage lane,
# the thirty-rounds firing continuing): the configuration card, the stat
# family's six §6.4 kind notes, the scalar labels with their schema-anchored
# explanations, the interactive/express labels, the four title labels, the
# template label, the x/y log toggles, the table filename label, the report
# title/subtitle/theme templates with the section toggles and the mode pair,
# and the registered-dataset column bridge card (the ``vizVariables`` branch)
# — the machine VALUE (the chart kind vocabulary, the column names from the
# backend, the request keys, the backend's own route paths, the
# handler-composed bridge notes, the SuggestedValueInput's own tails) stays
# machine page-local.
#
# Staged for tests/test_frontend_i18n.py — the module constants _read,
# _ts_branch, SRC, I18N, FRONTEND already exist there (reused, never
# redefined).

VIZ_PAGE = SRC / "features" / "visualization" / "VisualizationPage.tsx"


def _viz_variables_stage_region(src: str) -> str:
    """The stage-gated region of the Variables lane: from the
    ``stage === "variables"`` gate to the next stage gate
    (``stage === "generate"``) — the slice the region-scoped
    re-frozen-literal refusals police (phrases a neighboring stage
    could legitimately carry — the family notes' own prose, the
    stage-1 paste-lane counters — stay out of scope)."""
    start = src.find('stage === "variables"')
    assert start != -1, "the variables stage gate left the page"
    end = src.find('stage === "generate"', start)
    assert end != -1, "the following stage gate left the page"
    return src[start:end]


def test_the_viz_variables_lane_consumes_the_dictionary() -> None:
    """The Visualization page renders its Variables stage — the
    configuration card's title and description, the stat family's six
    §6.4 kind notes, the bins/whis/n_boot/seed/color scalar labels with
    their schema-anchored explanations, the interactive lane's source
    pair with its traces field and the express dataset/kind/column
    labels with the empty option, the four title labels, the template
    label, the x/y log toggles, the table filename label, the report
    title/subtitle/theme templates with the three section toggles and
    the two mode labels, and the registered-dataset column bridge card
    (title, description, the two aria labels, the two empty options,
    the three-slot option template, the empty state, the pull pair with
    its busy label, and the 500-row cap note) — through the
    ``vizVariables`` branch while every machine VALUE (the chart kind
    vocabulary, the column names from the backend, the request keys,
    the backend's own route paths, the handler-composed bridge notes,
    the SuggestedValueInput's own tails) stays machine — a re-frozen
    English literal in the stage is a red test."""
    src = _read(VIZ_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.vizVariables" in src
    assert "variableStrings" in src, "the lane var left the page top"
    region = _viz_variables_stage_region(src)

    # the lookup render sites — one pin per key of the branch (53):
    # the 47 render-site lookups sit inside the stage region, and the
    # six §6.4 kind-note lookups sit in the component-top
    # machine-keyed record the region renders through
    for pin in (
        "variableStrings.configTitle",
        "variableStrings.configDescription",
        "variableStrings.statBinsLabel",
        "variableStrings.statBinsExplanation",
        "variableStrings.statWhisLabel",
        "variableStrings.statWhisExplanation",
        "variableStrings.statBootLabel",
        "variableStrings.statBootExplanation",
        "variableStrings.statSeedLabel",
        "variableStrings.statSeedExplanation",
        "variableStrings.statColorLabel",
        "variableStrings.statColorExplanation",
        "variableStrings.interactiveTracesOption",
        "variableStrings.interactiveExpressOption",
        "variableStrings.interactiveTracesFieldLabel",
        "variableStrings.expressDatasetLabel",
        "variableStrings.expressDatasetEmptyOption",
        "variableStrings.expressXColumnLabel",
        "variableStrings.expressYColumnLabel",
        "variableStrings.expressColorColumnLabel",
        "variableStrings.interactiveHtmlTitleLabel",
        "variableStrings.interactiveLayoutTitleLabel",
        "variableStrings.interactiveXTitleLabel",
        "variableStrings.interactiveYTitleLabel",
        "variableStrings.interactiveTemplateLabel",
        "variableStrings.interactiveXLogLabel",
        "variableStrings.interactiveYLogLabel",
        "variableStrings.tableFilenameLabel",
        "variableStrings.reportTitleLabel",
        "variableStrings.reportSubtitleLabel",
        "variableStrings.reportThemeLabelTemplate",
        "variableStrings.reportMetricsToggle",
        "variableStrings.reportTablesToggle",
        "variableStrings.reportStatToggle",
        "variableStrings.reportModeJobLabel",
        "variableStrings.reportModeSyncLabel",
        "variableStrings.bridgeTitle",
        "variableStrings.bridgeDescription",
        "variableStrings.bridgeDatasetAriaLabel",
        "variableStrings.bridgeDatasetEmptyOption",
        "variableStrings.bridgeDatasetOptionTemplate",
        "variableStrings.bridgeColumnAriaLabel",
        "variableStrings.bridgeColumnEmptyOption",
        "variableStrings.bridgeEmptyState",
        "variableStrings.bridgePullButton",
        "variableStrings.bridgePullingLabel",
        "variableStrings.bridgeCapNote",
    ):
        assert pin in region, f"the lane lookup left the variables stage: {pin}"

    # the six §6.4 notes ride a machine-keyed record at the component
    # top (the kind vocabulary stays the StatRequest union, never a
    # dictionary key by itself — the record's lookups sit at the
    # component top, next to the binding); the module-level English
    # notes map is gone for good
    for pin in (
        "variableStrings.statKindNoteBox",
        "variableStrings.statKindNoteHistogram",
        "variableStrings.statKindNoteEcdf",
        "variableStrings.statKindNoteRegression",
        "variableStrings.statKindNoteClustermap",
        "variableStrings.statKindNotePairgrid",
    ):
        assert pin in src, f"the kind-note lookup left the page top: {pin}"
    assert "const statKindNotes: Record<StatKind, string> = {" in src, (
        "the machine-keyed notes record left the component top"
    )
    assert "statKindNotes[statKind]" in region, (
        "the region render left the notes record"
    )
    assert "const STAT_KIND_NOTES" not in src, (
        "the module-level English notes map re-froze"
    )

    # the machine VALUE stays machine — the chart kind vocabulary rides
    # the backend's own StatRequest/express_figure unions verbatim
    for vocab in (
        '"box", "histogram", "ecdf", "regression",',
        '"clustermap", "pairgrid",',
        '(["scatter", "line", "bar", "histogram"] as const)',
        '(["PNG", "SVG"] as const)',
        '(["csv", "tsv", "xlsx", "md", "json", "html"] as const)',
        '(["plotly", "plotly_white", "ggplot2", "seaborn"] as const)',
        '(["job", "sync"] as const)',
    ):
        assert vocab in region, f"the machine vocabulary left the stage: {vocab}"
    # the backend's own column names ride the bridge option verbatim
    assert "{bridgeDataset.columns.map((column) => (" in region
    assert "catalog?.report_themes.join(\" / \") ?? \"auto\"" in region

    # the request vocabulary rides the backend's own StatRequest shape
    # (the generate-stage handlers — the shared scalar state this lane
    # edits) and the bridge's pull rides the bounded column() lane
    for request_pin in (
        'bins: statBins === "auto" ? "auto" : Number(statBins),',
        "whis: statWhis,",
        "seed: statSeed,",
        'color: statColor.trim() === "" ? null : statColor,',
        "format: statFormat,",
        "await datasetsApi.column(",
        "numericCell(value, index, bridgeColumn)",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"
    # the handler-composed bridge note stays machine (the bounded view
    # never masquerades as the whole column)
    assert "the column bridge is bounded at 500 rows" in src

    # the re-frozen-literal refusals — the distinctive pre-flight
    # literals that moved into the dictionary (page-wide)
    for refusal in (
        "The configuration",
        "The scalar fields carry the route",
        "Tukey five-number summary",
        "Counts the values into bins to expose",
        "Plots the fraction of values below each point",
        "Ordinary-least-squares line over the (x, y) pairs",
        "Hierarchically clusters the matrix rows",
        "All pairwise scatter panels across the descriptor columns",
        "Histogram bin count",
        "Box-kind Tukey fences",
        "Resample count behind the regression kind",
        "Fixes the bootstrap",
        "A matplotlib color for the figure elements",
        "pasted traces (scatter / bar / heatmap)",
        "express over a registered dataset",
        "the engine validates each",
        "Registered dataset column bridge",
        "A registered dataset's own numeric column",
        "No datasets registered yet",
        "import one in the Datasets workspace to plot its columns",
        "Managed job (default)",
        "the column rides the bounded bridge",
        '"bins (auto or int)"',
        '"whis (whisker span)"',
        '"n_boot (bootstrap replicates)"',
        '"the registered dataset"',
        '"the dataset column"',
        '"select a registered dataset…"',
        '"select the column…"',
        '"— pick a registered dataset —"',
        '"html page title"',
        '"layout title"',
        '"x title"',
        '"y title"',
        '"template"',
        '"dataset"',
        '"x column"',
        '"y column"',
        '"color column (optional)"',
        '"x log"',
        '"y log"',
        '"color (optional)"',
        '"seed"',
        '"filename"',
        '"title"',
        '"subtitle (optional)"',
        '"stat figure"',
        '"metrics (from the last stat run)"',
        '"tables (the pasted series + values)"',
        '"theme ({0})"',
        '"Pull column"',
        '"Pulling column…"',
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"

    # the region-scoped refusals — phrases a neighboring stage could
    # legitimately carry (the option template's rows/columns counts;
    # the family notes' own prose carries "stat figure" unquoted)
    for refusal in (
        "{0} · {1} rows · {2} columns",
        "stat figure",
    ):
        assert refusal not in region, (
            f"the literal re-froze into the variables stage region: {refusal!r}"
        )


def test_the_viz_variables_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``vizVariables`` branch with the
    identical flat key inventory (53 keys); the English values are the
    stage's pre-flight literals verbatim (the JSX entities normalized
    to the rendered characters — the frozen anchors); the Persian is
    a real translation with the machine tokens (StatRequest, bins,
    auto, numpy, Freedman–Diaconis, Sturges, whis·IQR, n_boot,
    regression, heatmap, matplotlib, traces, JSON, hovertext, x, y,
    color, html, seed, metrics, tables, stat, column(), VIZ-1, 422,
    500, Datasets) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "vizVariables")
    fa_branch = _ts_branch(I18N / "fa.ts", "vizVariables")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 53

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["configTitle"] == "The configuration"
    assert en_branch["statBinsLabel"] == "bins (auto or int)"
    assert en_branch["statWhisLabel"] == "whis (whisker span)"
    assert en_branch["statKindNoteBox"] == (
        "Tukey five-number summary of one variable — median, hinges and"
        " whisker fences at q1/q3 ± whis·IQR; points beyond the fences"
        " are the outliers."
    )
    assert en_branch["interactiveTracesOption"] == (
        "pasted traces (scatter / bar / heatmap)"
    )
    assert en_branch["reportThemeLabelTemplate"] == "theme ({0})"
    assert en_branch["reportModeJobLabel"] == "Managed job (default)"
    assert en_branch["reportModeSyncLabel"] == "Synchronous"
    assert en_branch["bridgeTitle"] == "Registered dataset column bridge"
    assert en_branch["bridgeDatasetOptionTemplate"] == (
        "{0} · {1} rows · {2} columns"
    )
    assert en_branch["bridgePullButton"] == "Pull column"
    assert en_branch["bridgePullingLabel"] == "Pulling column…"
    assert en_branch["statBinsExplanation"] == (
        'Histogram bin count — an integer fixes the width; "auto" uses'
        " numpy's max(Freedman–Diaconis, Sturges) rule."
    )
    assert en_branch["bridgeEmptyState"] == (
        "No datasets registered yet — import one in the Datasets"
        " workspace to plot its columns."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in ("bins", "auto", "numpy", "Freedman–Diaconis", "Sturges"):
        assert token in fa_branch["statBinsExplanation"], (
            f"the {token} token left the Persian bins explanation"
        )
    assert "StatRequest" in fa_branch["configDescription"]
    assert "whis" in fa_branch["statWhisExplanation"]
    assert "whis·IQR" in fa_branch["statKindNoteBox"]
    assert "q1/q3" in fa_branch["statKindNoteBox"]
    assert "n_boot" in fa_branch["statBootExplanation"]
    assert "regression" in fa_branch["statBootExplanation"]
    assert "matplotlib" in fa_branch["statColorExplanation"]
    assert "heatmap" in fa_branch["statKindNoteClustermap"]
    assert "JSON" in fa_branch["interactiveTracesFieldLabel"]
    assert "hovertext" in fa_branch["interactiveTracesFieldLabel"]
    assert "column()" in fa_branch["bridgeDescription"]
    assert "VIZ-1" in fa_branch["bridgeDescription"]
    assert "422" in fa_branch["bridgeDescription"]
    assert "500" in fa_branch["bridgeCapNote"]
    assert "Datasets" in fa_branch["bridgeEmptyState"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_viz_variables_ride_is_pinned() -> None:
    """The Visualization Variables stage lane's vitest twin carries the
    frozen-anchor, kind-click-drive, family-branch, busy-label,
    request-payload, machine-note, runtime-switch, Persian-from-start,
    and data-guard assertions so the ride cannot silently regress to
    page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "visualization"
        / "__tests__"
        / "VizVariables.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine vocabularies, the busy pair, the request pin, the
    # runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.vizVariables.configTitle",
        "en.vizVariables.configDescription",
        "en.vizVariables.statKindNoteHistogram",
        "en.vizVariables.statKindNoteEcdf",
        "en.vizVariables.statWhisLabel",
        "en.vizVariables.interactiveTracesOption",
        "en.vizVariables.reportThemeLabelTemplate",
        "en.vizVariables.bridgeDatasetOptionTemplate",
        "en.vizVariables.bridgePullButton",
        "en.vizVariables.bridgeEmptyState",
        "fa.vizVariables.configTitle",
        "fa.vizVariables.statKindNoteEcdf",
        "fa.vizVariables.bridgePullingLabel",
        "Object.keys(fa.vizVariables)",
        "fmtN",
        "clustermap",
        "pairgrid",
        "plotly_white",
        "seaborn",
        "ds-solubility",
        "the column bridge is bounded at 500 rows",
        "در حالِ کشیدنِ ستون…",
        'getSettingsStore().update({ language: "fa" })',
        "fa.stageVocabulary.visualization.variables.label",
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
