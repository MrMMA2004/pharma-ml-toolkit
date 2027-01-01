# part27 Phase 6 (r580 — the thirty-rounds firing continuing, the
# chart-family chrome lane) — the guards for the four shared
# chart-family components' ride of the ``chartChrome`` dictionary
# branch (EvaluationCharts' six panel titles + the heading/sample-bound
# templates + the explanatory states; LossCurveChart's default aria +
# legend names + axis titles + the under-two-epochs note + the detail
# template; Molecule3D's no-atoms note + default description +
# scene-failure card + Play/Pause; ShapResultViews' ranking
# caption/aria/axis + beeswarm aria/caption + headers + the
# all-features note + the download row — while the six SHAP provenance
# badges stay machine (the r525 explainability twin's adjudication).
#
# PURE APPEND to tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND and COMPONENTS already exist
# there; nothing below redefines any of them. The four component files
# are single-purpose component files (no stage-gated regions), so the
# re-frozen-literal refusals police each whole file; the 3D lane's own
# machine chrome is pinned machine here because
# tests/test_molecular3d.py pins it in the component source (the
# chart-instrument precedent's negative space for the sibling
# sub-charts is pinned against their own files).


EVALUATION_CHARTS = COMPONENTS / "evaluation" / "EvaluationCharts.tsx"
LOSS_CURVE_CHART = COMPONENTS / "training" / "LossCurveChart.tsx"
MOLECULE_3D = COMPONENTS / "molecular3d" / "Molecule3D.tsx"
SHAP_RESULT_VIEWS = COMPONENTS / "explainability" / "ShapResultViews.tsx"
CHART_FAMILY_TWIN = (
    COMPONENTS / "evaluation" / "__tests__" / "ChartFamily.i18n.test.tsx"
)
PARITY_CHART = COMPONENTS / "evaluation" / "ParityChart.tsx"
ROC_CURVE_CHART = COMPONENTS / "evaluation" / "RocCurveChart.tsx"


def test_the_chart_chrome_lane_consumes_the_dictionary() -> None:
    """The four shared chart-family components render their chrome
    through the ``chartChrome`` branch while every machine VALUE stays
    machine: the task word, the row counts, the residual stats, the
    class labels, the epochs and losses, the feature names and
    figures, the engine/model/task identities, the sha256 prefixes,
    the caller-supplied labels, the Plotly hovertemplates, and the 3D
    lane's own pinned machine chrome (the tests/test_molecular3d.py
    source pins) — a re-frozen English literal in any of the four
    component files is a red test."""
    evaluation = _read(EVALUATION_CHARTS)
    loss_curve = _read(LOSS_CURVE_CHART)
    molecule = _read(MOLECULE_3D)
    shap_views = _read(SHAP_RESULT_VIEWS)

    # the binding — every component binds the shared branch (the r490
    # BulkActionBar precedent)
    for src in (evaluation, loss_curve, molecule, shap_views):
        assert "useTranslation" in src, "the component left the binding"
        assert "t.chartChrome" in src, "the component left the branch"
        assert "const strings = t.chartChrome;" in src, (
            "the lane var left the component top"
        )

    # the lookup render sites — one pin per ridden key, per component
    for pin in (
        "strings.noEvaluationNote",
        "strings.sharedHeadingTemplate",
        "strings.regressionDiagnosticsWord",
        "strings.classificationDiagnosticsWord",
        "strings.noPlottablePairsWord",
        "strings.boundSampleTemplate",
        "strings.boundAllTemplate",
        "strings.residualDistributionTitle",
        "strings.qqTitle",
        "strings.residualSummaryTemplate",
        "strings.perClassMetricsTitle",
        "strings.rocCurvesTitle",
        "strings.prCurvesTitle",
        "strings.calibrationTitle",
        "strings.noCurvesNote",
        "strings.noPairsEmptyState",
    ):
        assert pin in evaluation, f"the lane lookup left EvaluationCharts: {pin}"

    for pin in (
        "strings.liveCurveAria",
        "strings.legendTrainLoss",
        "strings.legendValLoss",
        "strings.epochAxisTitle",
        "strings.lossAxisTitle",
        "strings.tooFewPointsNote",
        "strings.epochDetailTemplate",
        "strings.bestValNoteTemplate",
    ):
        assert pin in loss_curve, f"the lane lookup left LossCurveChart: {pin}"

    for pin in (
        "strings.emptyStateNote",
        "strings.defaultDescription",
        "strings.sceneFailedTitle",
        "strings.sceneFailedFallbackMessage",
        "strings.playButton",
        "strings.pauseButton",
    ):
        assert pin in molecule, f"the lane lookup left Molecule3D: {pin}"

    for pin in (
        "strings.rankingCaptionTemplate",
        "strings.rankingBarAriaTemplate",
        "strings.rankingBarAxisTitle",
        "strings.beeswarmAria",
        "strings.beeswarmCaptionTemplate",
        "strings.rankingHeaderFeature",
        "strings.rankingHeaderMeanAbsShap",
        "strings.rankingNoteOneColumnTemplate",
        "strings.rankingNoteColumnsTemplate",
        "strings.downloadButtonTemplate",
        "strings.artifactMetaTemplate",
    ):
        assert pin in shap_views, f"the lane lookup left ShapResultViews: {pin}"

    # the machine VALUE stays machine — the caller's explicit instrument
    # aria wins over the branch default (the r550 chart-instrument
    # precedent) and the missing-series em-dash stays the machine glyph
    assert "ariaLabel ?? strings.liveCurveAria" in loss_curve, (
        "the caller-first aria precedence left LossCurveChart"
    )
    for machine_pin in (
        '"epoch %{customdata[0]} · train %{y:.4g}<extra></extra>"',
        '"epoch %{customdata[0]} · val %{y:.4g}<extra></extra>"',
        'detail.trainLoss === null ? "—"',
    ):
        assert machine_pin in loss_curve, f"the machine pin left: {machine_pin}"
    for machine_pin in (
        '"%{customdata[0]}<br>mean |SHAP| %{x:.4g}<extra></extra>"',
        "artifactStatuses[artifact.artifact_id]",
        # the six provenance badges stay machine — the r525
        # explainability twin's adjudication (machine report lines,
        # pinned under the fa locale)
        "engine: {result.engine}",
        "model: {result.model_name}",
        "task: {result.task}",
        "explained {result.n_samples} of {result.n_rows_available} rows",
        "features: {result.n_features}",
        "base value: {result.base_value",
    ):
        assert machine_pin in shap_views, f"the machine pin left: {machine_pin}"

    # the 3D lane's own machine chrome is pinned by
    # tests/test_molecular3d.py's source pins — it stays frozen here
    # (the chart-family lane rides only the localizable card chrome)
    for machine_pin in (
        'aria-label="Trajectory frame"',
        "WebGL unavailable — the 3D view is disabled.",
        "The textual and 2D lanes remain the scientific authority",
        "Frame {frameIndex + 1} / {frameCount}",
        "atoms · ",
        "bbox ",
        "selected atom #",
        'throw new Error("Molecule3D: the display-bond honesty note is required")',
    ):
        assert machine_pin in molecule, f"the 3D machine pin left: {machine_pin}"

    # the sibling sub-charts' own instrument aria labels stay machine in
    # their own files (the r550 chart-instrument precedent's negative
    # space — this lane does not ride the sub-chart components)
    parity = _read(PARITY_CHART)
    roc = _read(ROC_CURVE_CHART)
    assert 'ariaLabel="the actual-versus-predicted parity scatter over the evaluation sample"' in parity, (
        "the parity instrument aria left its own file"
    )
    assert 'ariaLabel="the one-vs-rest ROC curves per class over the evaluation sample"' in roc, (
        "the ROC instrument aria left its own file"
    )

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (each file policed whole: the four
    # components are single-purpose files)
    for refusal in (
        "No evaluation block in this answer",
        "Shared evaluation charts (Plotly)",
        "rows plotted (the route's own sample bound)",
        "Residual distribution (the sample's own residuals)",
        "Normal Q–Q of the residuals",
        "Residual summary — mean",
        "Per-class metrics over the sample",
        "ROC curves (one-vs-rest, per class)",
        "Precision–Recall curves (one-vs-rest, per class)",
        "Reliability diagram (positive class)",
        "No ROC/PR/calibration charts",
        "No plottable numeric pairs in the evaluation sample",
        '"regression diagnostics"',
        '"classification diagnostics"',
        '"no plottable pairs"',
    ):
        assert refusal not in evaluation, f"the literal re-froze: {refusal}"

    for refusal in (
        'ariaLabel = "the live train and validation loss per epoch"',
        'name: "train loss"',
        'name: "validation loss"',
        'title: { text: "epoch" }',
        'title: { text: "loss" }',
        "Waiting for at least two epochs of telemetry",
        "epoch ${detail.epoch}",
        "best validation loss so far (the envelope's own best_val)",
    ):
        assert refusal not in loss_curve, f"the literal re-froze: {refusal}"

    for refusal in (
        "Nothing to render yet",
        "Ball-and-stick, interactive orbit / zoom / pan",
        "The 3D scene failed to construct.",
        "the 3D scene could not be constructed",
        '{playing ? "Pause" : "Play"}',
    ):
        assert refusal not in molecule, f"the literal re-froze: {refusal}"

    for refusal in (
        "Mean |SHAP| ranking (Plotly)",
        "the mean absolute SHAP value bar chart",
        "SHAP beeswarm preview: one dot per explained sample per top feature",
        "beeswarm preview: the top",
        "All {result.ranking.length} features ranked",
        "{result.preview.features.length} column",
        "Download {artifact.filename}",
        "{artifact.size_bytes} bytes · sha256",
        'text: "mean |SHAP|"',
    ):
        assert refusal not in shap_views, f"the literal re-froze: {refusal}"


def test_the_chart_chrome_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``chartChrome`` branch with the
    identical flat key inventory (41 keys); the English values are the
    four components' pre-flight literals verbatim (the JSX `&apos;`
    entities and the multi-line prose normalized to the rendered
    characters — the frozen anchors); the Persian is a real
    translation with the machine tokens (Plotly, SHAP, ROC, PR, Q–Q,
    sha256, training.metrics, best_val, Ball-and-stick, std, beeswarm)
    kept Latin inside the Persian prose; every template carries the
    same positional slots in both locales (the flight-14 placeholder
    parity); every Persian value carries Arabic-script characters."""
    en_branch = _ts_branch(I18N / "en.ts", "chartChrome")
    fa_branch = _ts_branch(I18N / "fa.ts", "chartChrome")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 41

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["noEvaluationNote"] == (
        "No evaluation block in this answer — inline-row predictions carry"
        " no aligned actuals to chart (the dataset-mode lane plots them)."
    )
    assert en_branch["sharedHeadingTemplate"] == (
        "Shared evaluation charts (Plotly) — {0}"
    )
    assert en_branch["regressionDiagnosticsWord"] == "regression diagnostics"
    assert en_branch["classificationDiagnosticsWord"] == (
        "classification diagnostics"
    )
    assert en_branch["noPlottablePairsWord"] == "no plottable pairs"
    assert en_branch["boundSampleTemplate"] == (
        " · {0} of {1} rows plotted (the route's own sample bound)"
    )
    assert en_branch["boundAllTemplate"] == " · {0} rows plotted"
    assert en_branch["residualDistributionTitle"] == (
        "Residual distribution (the sample's own residuals)"
    )
    assert en_branch["qqTitle"] == "Normal Q–Q of the residuals"
    assert en_branch["residualSummaryTemplate"] == (
        "Residual summary — mean {0} · median {1} · std {2} · range"
        " [{3}, {4}] over {5} numeric residuals"
    )
    assert en_branch["perClassMetricsTitle"] == "Per-class metrics over the sample"
    assert en_branch["rocCurvesTitle"] == "ROC curves (one-vs-rest, per class)"
    assert en_branch["prCurvesTitle"] == (
        "Precision–Recall curves (one-vs-rest, per class)"
    )
    assert en_branch["calibrationTitle"] == "Reliability diagram (positive class)"
    assert en_branch["noCurvesNote"] == (
        "No ROC/PR/calibration charts — this answer carried no probability"
        " block (ask for probabilities on the predict call; the curves need"
        " the real class scores)."
    )
    assert en_branch["noPairsEmptyState"] == (
        "No plottable numeric pairs in the evaluation sample — the parity"
        " lane needs numeric actual/predicted values."
    )
    assert en_branch["liveCurveAria"] == (
        "the live train and validation loss per epoch"
    )
    assert en_branch["legendTrainLoss"] == "train loss"
    assert en_branch["legendValLoss"] == "validation loss"
    assert en_branch["epochAxisTitle"] == "epoch"
    assert en_branch["lossAxisTitle"] == "loss"
    assert en_branch["tooFewPointsNote"] == (
        "Waiting for at least two epochs of telemetry — the backend"
        " publishes one `training.metrics` envelope per epoch."
    )
    assert en_branch["epochDetailTemplate"] == (
        "epoch {0} · train loss {1} · val loss {2}"
    )
    assert en_branch["bestValNoteTemplate"] == (
        " · best validation loss so far (the envelope's own best_val)"
    )
    assert en_branch["emptyStateNote"] == (
        "Nothing to render yet — the 3D view draws only structures that"
        " actually arrived."
    )
    assert en_branch["defaultDescription"] == (
        "Ball-and-stick, interactive orbit / zoom / pan — click an atom"
        " to inspect it."
    )
    assert en_branch["sceneFailedTitle"] == "The 3D scene failed to construct."
    assert en_branch["sceneFailedFallbackMessage"] == (
        "the 3D scene could not be constructed"
    )
    assert en_branch["playButton"] == "Play"
    assert en_branch["pauseButton"] == "Pause"
    assert en_branch["rankingCaptionTemplate"] == (
        "Mean |SHAP| ranking (Plotly) — top {0} of {1} features"
    )
    assert en_branch["rankingBarAriaTemplate"] == (
        "the mean absolute SHAP value bar chart over the top {0} of {1}"
        " ranked features"
    )
    assert en_branch["rankingBarAxisTitle"] == "mean |SHAP|"
    assert en_branch["beeswarmAria"] == (
        "SHAP beeswarm preview: one dot per explained sample per top feature"
    )
    assert en_branch["beeswarmCaptionTemplate"] == (
        "beeswarm preview: the top {0} features, one dot per explained"
        " sample (x = the SHAP value normalized per strip; colour = the"
        " feature's own value, amber = low → teal = high). The beeswarm"
        " artifact carries the true figure."
    )
    assert en_branch["rankingHeaderFeature"] == "feature"
    assert en_branch["rankingHeaderMeanAbsShap"] == "mean |SHAP|"
    assert en_branch["rankingNoteOneColumnTemplate"] == (
        "All {0} features ranked (descending mean |SHAP|) — the preview"
        " matrices below carry only the top {1} column (the route's own"
        " {2}-column bound)"
    )
    assert en_branch["rankingNoteColumnsTemplate"] == (
        "All {0} features ranked (descending mean |SHAP|) — the preview"
        " matrices below carry only the top {1} columns (the route's own"
        " {2}-column bound)"
    )
    assert en_branch["downloadButtonTemplate"] == "Download {0}"
    assert en_branch["artifactMetaTemplate"] == "{0} bytes · sha256 {1}…"

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "Plotly" in fa_branch["sharedHeadingTemplate"]
    assert "std" in fa_branch["residualSummaryTemplate"]
    assert "ROC" in fa_branch["rocCurvesTitle"]
    assert "Q–Q" in fa_branch["qqTitle"]
    assert "training.metrics" in fa_branch["tooFewPointsNote"]
    assert "best_val" in fa_branch["bestValNoteTemplate"]
    assert "Ball-and-stick" in fa_branch["defaultDescription"]
    assert "SHAP" in fa_branch["rankingCaptionTemplate"]
    assert "SHAP" in fa_branch["rankingBarAriaTemplate"]
    assert "|SHAP|" in fa_branch["rankingHeaderMeanAbsShap"]
    assert "beeswarm" in fa_branch["beeswarmAria"]
    assert "sha256" in fa_branch["artifactMetaTemplate"]

    # every template carries the same positional slots in BOTH locales
    # (the flight-14 placeholder parity — a lost slot is a red test)
    for key, en_value in en_branch.items():
        if "{" not in en_value:
            continue
        fa_value = fa_branch[key]
        for slot in ("{0}", "{1}", "{2}"):
            assert en_value.count(slot) == fa_value.count(slot), (
                f"the template lost its slot parity: {key} {slot}"
            )

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_chart_chrome_ride_is_pinned() -> None:
    """The chart-family lane's vitest twin carries the frozen-anchor,
    composed-template, machine-value, runtime-switch,
    caller-aria-precedence, pinned-3D-machine-chrome, and
    branch-inventory assertions so the ride cannot silently regress to
    component-local literals."""
    twin = _read(CHART_FAMILY_TWIN)
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the dictionary chrome from both
    # locales, the composed templates, the machine values, the runtime
    # switch, the pinned 3D chrome, the sub-chart instrument arias)
    for pin in (
        "en.chartChrome.perClassMetricsTitle",
        "en.chartChrome.rocCurvesTitle",
        "en.chartChrome.prCurvesTitle",
        "en.chartChrome.calibrationTitle",
        "en.chartChrome.sharedHeadingTemplate",
        "en.chartChrome.boundSampleTemplate",
        "en.chartChrome.residualSummaryTemplate",
        "en.chartChrome.noEvaluationNote",
        "en.chartChrome.noCurvesNote",
        "en.chartChrome.liveCurveAria",
        "en.chartChrome.legendTrainLoss",
        "en.chartChrome.epochDetailTemplate",
        "en.chartChrome.bestValNoteTemplate",
        "en.chartChrome.emptyStateNote",
        "en.chartChrome.defaultDescription",
        "en.chartChrome.playButton",
        "en.chartChrome.rankingCaptionTemplate",
        "en.chartChrome.rankingBarAriaTemplate",
        "en.chartChrome.beeswarmAria",
        "en.chartChrome.downloadButtonTemplate",
        "en.chartChrome.artifactMetaTemplate",
        "en.chartChrome.rankingNoteColumnsTemplate",
        "en.chartChrome.regressionDiagnosticsWord",
        "en.chartChrome.noPlottablePairsWord",
        "en.chartChrome.boundAllTemplate",
        "en.chartChrome.epochAxisTitle",
        "en.chartChrome.lossAxisTitle",
        "en.chartChrome.tooFewPointsNote",
        "en.chartChrome.noPairsEmptyState",
        "en.chartChrome.rankingBarAxisTitle",
        "en.chartChrome.rankingNoteOneColumnTemplate",
        "fa.chartChrome.perClassMetricsTitle",
        "fa.chartChrome.liveCurveAria",
        "fa.chartChrome.legendTrainLoss",
        "fa.chartChrome.epochDetailTemplate",
        "fa.chartChrome.sharedHeadingTemplate",
        "fa.chartChrome.rankingHeaderMeanAbsShap",
        "fa.chartChrome.defaultDescription",
        "Object.keys(fa.chartChrome)",
        "fmtN",
        "fmt2",
        'getSettingsStore().update({ language: "fa" })',
        # the machine VALUES the twin pins verbatim
        "0.6667",
        "mol_wt",
        "0.0830",
        "shap-importance.png",
        "digest verified: aaaaaaaaaaaaaaaa…",
        "Frame 1 / 2",
        "3 atoms · 1 display bonds",
        "WebGL unavailable — the 3D view is disabled.",
        # the six provenance badges stay machine — the twin pins the
        # engine badge verbatim under BOTH locales (the r525
        # explainability twin's adjudication)
        "engine: shap_summary",
        # the caller's explicit instrument aria wins (the r550
        # chart-instrument precedent)
        "the completed run's train and validation loss per epoch (the training history)",
        # the sibling sub-charts' instrument arias stay machine in their
        # own files
        "the actual-versus-predicted parity scatter over the evaluation sample",
        "the one-vs-rest ROC curves per class over the evaluation sample",
        # the Plotly hovertemplates stay the chart's own machine payloads
        "epoch %{customdata[0]} · train %{y:.4g}<extra></extra>",
        "%{customdata[0]}<br>mean |SHAP| %{x:.4g}<extra></extra>",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
