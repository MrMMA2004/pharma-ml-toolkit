"""r542 — the Datasets Visualize stage lane guards (the
``datasetsVisualize`` branch, the twin, and the ride). Staged by the
completion agent E for the main session to land; expects the main
file's existing ``_read`` / ``_ts_branch`` / ``SRC`` / ``I18N`` /
``FRONTEND`` / ``DATASETS_PAGE`` helpers to be in scope — reused,
never redefined."""


def test_the_datasets_visualize_lane_consumes_the_dictionary() -> None:
    """The Datasets page renders its Visualize stage — the histogram
    card's numeric-column label, the compute pair with its busy label,
    the figure-artifact template, the pre-run empty state, and the
    download template; and the chemistry figures card's title with its
    long description, the registered-dataset label with its empty
    option, the three kind-conditional input labels with the
    comparison's empty option, the render pair with its busy label,
    the route note, and the no-datasets pointer — through the
    ``datasetsVisualize`` branch while every machine VALUE (the stats
    dict's keys and numbers, the backend's own column names, the chem
    kind tokens, the dataset names and row counts in the options, the
    figure result line and its two answer sentences, the artifact
    metadata, and the handler-composed digest statuses) stays machine
    — a re-frozen English literal inside the visualize stage region is
    a red test."""
    src = _read(DATASETS_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.datasetsVisualize" in src
    assert "vizStrings" in src

    # the lookup render sites (one per key of the branch — 19 keys)
    for pin in (
        "vizStrings.numericColumnLabel",
        "vizStrings.computeButton",
        "vizStrings.computingLabel",
        "vizStrings.figureArtifactTemplate",
        "vizStrings.downloadTemplate",
        "vizStrings.emptyState",
        "vizStrings.chemTitle",
        "vizStrings.chemDescription",
        "vizStrings.chemDatasetLabel",
        "vizStrings.chemDatasetEmptyOption",
        "vizStrings.chemSmilesLabel",
        "vizStrings.chemColumnsLabel",
        "vizStrings.chemSecondDatasetLabel",
        "vizStrings.chemSecondDatasetEmptyOption",
        "vizStrings.chemIdColumnLabel",
        "vizStrings.chemRenderButton",
        "vizStrings.chemRenderingLabel",
        "vizStrings.chemRouteNote",
        "vizStrings.chemNoDatasets",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the machine VALUE stays machine: the stat engine's own request
    # vocabulary rides the POST verbatim (never localized)
    assert "datasetsApi.column(selectedId, vizColumn)" in src, (
        "the column pull left the stat handler"
    )
    assert '"/api/v1/visualization/stat"' in src, (
        "the stat route literal left the handler"
    )
    for field in (
        'kind: "histogram",',
        'bins: "auto",',
        "whis: 1.5,",
        "n_boot: 200,",
        "seed: 0,",
        'format: "PNG",',
        "with_artifact: true,",
    ):
        assert field in src, f"the stat request field left: {field}"
    # the stats dict's own bins keys stay machine (the inline
    # histogram re-renders exactly the bars the backend figure drew)
    assert 'statsNumberArray(statResult.stats, "centers")' in src, (
        "the centers-bin extraction left the trace builder"
    )
    assert 'statsNumberArray(statResult.stats, "counts")' in src, (
        "the counts-bin extraction left the trace builder"
    )
    assert 'type: "bar",' in src, "the bar trace type left the builder"
    assert (
        'hovertemplate: "bin center %{x}: %{y} values<extra></extra>",' in src
    ), "the machine hovertemplate left the trace builder"
    # the stats badges render the dict's keys verbatim (numbers at 4
    # decimals, arrays at their own string form)
    assert (
        '{key}: {typeof value === "number" ? Number(value.toFixed(4))'
        " : String(value)}" in src
    ), "the machine badge rendering left the stat lane"
    # the inline histogram mounts the real chart component
    assert "<PlotlyFigure" in src, "the inline histogram left the stage"

    # the chem figure request's own payload vocabulary stays machine
    for field in (
        "bins: 25,",
        "maxColumns: 9,",
        "annotate: null,",
        "dpi: 150,",
        'format: "PNG",',
    ):
        assert field in src, f"the chem request field left: {field}"
    assert 'assertChemFigureBounds("chemistry figures", options)' in src, (
        "the route-mirrored pre-flight call left the chem handler"
    )
    assert "vizApi.chem(options)" in src, (
        "the typed chem client call left the handler"
    )

    # the chem kind tokens and the machine picker hint stay machine
    # (the visualize stage region carries them; the other stages keep
    # their own copies until their own lanes land)
    start = src.index('{stage === "visualize"')
    end = src.index('{stage === "export"')
    region = src[start:end]
    for kind in (
        '"descriptor-distributions",',
        '"similarity-heatmap",',
        '"table-comparison",',
        "] as const",
    ):
        assert kind in region, f"the chem kind vocabulary left: {kind}"
    assert '<option value="">select…</option>' in region, (
        "the machine placeholder option left the numeric-column select"
    )
    # the figure result's two answer sentences + the artifact
    # metadata stay machine verbatim
    assert "no inline arrays ride the response" in region, (
        "the honest route sentence left the chem answer"
    )
    assert "no distribution arrays ride the response" in region, (
        "the descriptor-specific honest sentence left the chem answer"
    )
    assert "bytes ·" in region, "the artifact byte meta left the answer"
    assert "sha256" in region, "the artifact digest meta left the answer"

    # the handler-composed digest statuses stay machine page-local
    # (the stat + the chem download handlers of THIS lane only)
    h_start = src.index("const handleStat = useCallback")
    h_end = src.index("// stage 8: export + the verified download")
    handlers = src[h_start:h_end]
    assert "digest verified: " in handlers, (
        "the verified status left the stat/chem download handlers"
    )
    assert (
        "DIGEST MISMATCH — the downloaded bytes differ from the route's"
        " promise" in handlers
    ), "the mismatch status left the stat/chem download handlers"

    # the re-frozen-literal refusals — scoped to the visualize stage
    # region slice (the same phrases could legitimately live in other
    # stage regions: "registered dataset" rides the shell's own stage
    # definitions, "Download" rides the compute/export lanes), so each
    # refusal fails exactly when the literal returns to THIS stage's
    # region
    for literal in (
        "Numeric column",
        "Histogram + stats",
        "Computing…",
        "figure artifact registered:",
        "Download ",
        "The stat engine computes",
        "render inline after the run.",
        "Chemistry figures",
        "descriptor distributions, the Tanimoto similarity heatmap",
        "the digest-verified download instead of fabricating a preview",
        "registered dataset",
        "— pick a registered dataset —",
        "smiles column (similarity-heatmap)",
        "columns (comma separated, optional)",
        "second dataset",
        "— pick the other dataset —",
        "id column (both tables)",
        "Generate the figure",
        "Rendering figure…",
        "POST /api/v1/visualization/chem — the figure registers as a"
        " real artifact",
        "No datasets registered yet",
        "import one in the Import stage to draw its chemistry figures",
    ):
        assert literal not in region, (
            f"the literal re-froze into the visualize stage region: {literal!r}"
        )


def test_the_datasets_visualize_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``datasetsVisualize`` branch with
    the identical flat key inventory (19 keys); the English values are
    the ride's pre-flight literals verbatim (the frozen anchors); the
    Persian is a real translation with the machine tokens (Tanimoto,
    matplotlib, POST /api/v1/visualization/chem, bins, smiles,
    similarity-heatmap) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "datasetsVisualize")
    fa_branch = _ts_branch(I18N / "fa.ts", "datasetsVisualize")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 19

    # the English frozen anchors (the LIVE en values, exact equality)
    assert en_branch["numericColumnLabel"] == "Numeric column"
    assert en_branch["computeButton"] == "Histogram + stats"
    assert en_branch["computingLabel"] == "Computing…"
    assert en_branch["downloadTemplate"] == "Download {0}"
    assert en_branch["chemTitle"] == "Chemistry figures"
    assert en_branch["chemRenderButton"] == "Generate the figure"
    assert en_branch["emptyState"] == (
        "The stat engine computes the distribution's statistics and"
        " registers a real figure artifact — the histogram's own bins"
        " render inline after the run."
    )
    assert en_branch["figureArtifactTemplate"] == (
        "figure artifact registered: {0} ({1} bytes) — the download"
        " rides the token-header lane and verifies the served digest."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "bins" in fa_branch["emptyState"], (
        "the bins token left the Persian empty state"
    )
    assert "Tanimoto" in fa_branch["chemDescription"], (
        "the Tanimoto token left the Persian description"
    )
    assert "matplotlib" in fa_branch["chemDescription"], (
        "the matplotlib token left the Persian description"
    )
    assert "POST /api/v1/visualization/chem" in fa_branch["chemRouteNote"], (
        "the chem route token left the Persian route note"
    )
    assert "similarity-heatmap" in fa_branch["chemSmilesLabel"], (
        "the similarity-heatmap token left the Persian smiles label"
    )
    assert "smiles" in fa_branch["chemSmilesLabel"], (
        "the smiles token left the Persian smiles label"
    )

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_datasets_visualize_ride_is_pinned() -> None:
    """The Datasets Visualize stage lane's vitest twin carries the
    frozen-anchor, disabled-idle, stat-click-drive, request-payload,
    busy-pair, machine-payload, chem-click-drive, honest-answer,
    error-path, runtime-switch, Persian-from-start, and data-guard
    assertions so the ride cannot silently regress to page-local
    literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "datasets"
        / "__tests__"
        / "DatasetsVisualize.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the stat
    # request payload, the machine bins, the busy pair, the chem
    # payload, the runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.datasetsVisualize.computeButton",
        "en.datasetsVisualize.emptyState",
        "en.datasetsVisualize.chemTitle",
        "en.datasetsVisualize.figureArtifactTemplate",
        "en.datasetsVisualize.chemNoDatasets",
        "fa.datasetsVisualize.numericColumnLabel",
        "fa.datasetsVisualize.chemRenderButton",
        "Object.keys(fa.datasetsVisualize)",
        '"/api/v1/visualization/stat"',
        "POST /api/v1/visualization/chem",
        "n: 6",
        "counts: 2,2,2",
        "descriptor-distributions",
        "similarity-heatmap",
        "table-comparison",
        "digest verified: ffffffffffffffff…",
        "در حالِ محاسبه…",
        "درخواست شکست خورد:",
        'getSettingsStore().update({ language: "fa" })',
        "fa.stageVocabulary.datasets.visualize.label",
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
