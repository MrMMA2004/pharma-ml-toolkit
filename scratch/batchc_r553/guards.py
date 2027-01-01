# ---------------------------------------------------------------------------
# part27 Phase 6 (r553 — the thirty-rounds firing continuing, batch C wave 1)
# — the PK/PD page-body's Diagnostics stage lane guards (the
# ``pkpdDiagnostics`` branch, the twin, and the ride): the
# model-diagnostics card, the DDI risk-assessment card, and the NLME
# estimation card's poppk sub-card. Staged for tests/test_frontend_i18n.py
# — expects the main file's existing _read / _ts_branch / SRC / I18N /
# FRONTEND helpers to be in scope — reused, never redefined.

PKPD_PAGE = SRC / "features" / "pkpd" / "PKPDPage.tsx"


def _pkpd_diagnostics_region(src: str) -> str:
    """The Diagnostics stage's own render region — from its stage gate to
    the visualize stage's gate, so refusals for phrases that legitimately
    live in a neighbor stage's region (the Inspect stage's own steady-state
    lane, the Fit stage's population prose) stay region-scoped."""
    start = src.index('{stage === "diagnostics"')
    end = src.index('{stage === "visualize"')
    return src[start:end]


def test_the_pkpd_diagnostics_lane_consumes_the_dictionary() -> None:
    """The PK/PD page renders its Diagnostics stage — the model-
    diagnostics card's title/description/empty state with the terminal-
    phase regression pair and the steady-state/population verdict
    templates, the DDI risk-assessment card's mode/sample/scalar chrome
    with the assess pair, the inhibition + qualification verdict
    templates and the network table's headers, and the NLME estimation
    card's source/mode/demo-knob/records chrome with the fit verdict's
    templates, the poppk sub-card and its computed line — through the
    ``pkpdDiagnostics`` branch while every machine VALUE (the model
    names, the AIC/BIC-class metric keys, the backend's own route paths
    and plot vocabulary, the option tokens, the classification strings,
    the network's own perpetrator rows) stays machine — a re-frozen
    English literal in the stage region is a red test."""
    src = _read(PKPD_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.pkpdDiagnostics" in src
    assert "diagnosticsStrings" in src, "the lane var left the page top"
    region = _pkpd_diagnostics_region(src)

    # the lookup render sites — one pin per key of the branch (103)
    for key in (
        "title",
        "description",
        "emptyState",
        "terminalHeader",
        "terminalFitTemplate",
        "spanLeadTemplate",
        "spanLowNote",
        "spanAdequateNote",
        "ssIntervalHeaderTemplate",
        "ssMetricsTemplate",
        "rAccumNote",
        "popEnvelopeTemplate",
        "gridMidpointTemplate",
        "popSeedTemplate",
        "ddiTitle",
        "ddiDescription",
        "ddiModeLabel",
        "ddiModeAria",
        "ddiSampleButton",
        "ddiSampleNote",
        "ddiKiLabel",
        "ddiKiHint",
        "ddiInhibitorConcLabel",
        "ddiFmLabel",
        "ddiFmHint",
        "ddiIcLabel",
        "ddiIcHint",
        "ddiSubstrateLabel",
        "ddiKmLabel",
        "ddiObservedRatioLabel",
        "ddiObservedRatioHint",
        "ddiIncludeNetworkAria",
        "ddiIncludeNetworkLabel",
        "ddiObservedListLabel",
        "ddiObservedListAria",
        "ddiPredictedListLabel",
        "ddiPredictedListAria",
        "ddiAssessButton",
        "ddiAssessingLabel",
        "ddiInhibitionModeNote",
        "ddiQualificationModeNote",
        "ddiAucLeadTemplate",
        "ddiRLineTemplate",
        "ddiKiDerivedNote",
        "ddiKiDirectNote",
        "ddiGuestWindowTemplate",
        "ddiGuestInsideNote",
        "ddiGuestOutsideNote",
        "ddiTwofoldWithinNote",
        "ddiTwofoldOutsideNote",
        "ddiObservedCategoryLead",
        "ddiNoObservedNote",
        "ddiScorecardTemplate",
        "ddiGmfeTemplate",
        "ddiNetworkLeadTemplate",
        "ddiNetworkHeaderPerpetrator",
        "ddiNetworkHeaderRoute",
        "ddiNetworkHeaderN",
        "ddiNetworkHeaderMedianAuc",
        "ddiNetworkHeaderMin",
        "ddiNetworkHeaderMax",
        "ddiNetworkHeaderMedianCmax",
        "nlmeTitle",
        "nlmeDescription",
        "nlmeSourceAria",
        "nlmeSourceDemoOption",
        "nlmeSourceRecordsOption",
        "nlmeModeAria",
        "nlmeModeJobOption",
        "nlmeSeedLabel",
        "nlmeSeedExplanation",
        "nlmeSubjectsLabel",
        "nlmeSubjectsExplanation",
        "nlmeIterationsLabel",
        "nlmeIterationsExplanation",
        "nlmeRecordsLabel",
        "nlmeRecordsAria",
        "nlmeRunButton",
        "nlmeEstimatingLabel",
        "nlmeCancelNote",
        "nlmeFitRelayLabel",
        "nlmeFitHeaderTemplate",
        "nlmeTableHeaderTheta",
        "nlmeTableHeaderFit",
        "nlmeTableHeaderTruth",
        "nlmeTableHeaderDelta",
        "nlmeEtaShrinkageTemplate",
        "nlmeCountsTemplate",
        "nlmeEmptyState",
        "poppkTitle",
        "poppkEtasLabel",
        "poppkEtasAria",
        "poppkOmegaLabel",
        "poppkOmegaAria",
        "poppkListsLabel",
        "poppkObservedAria",
        "poppkPredictedAria",
        "poppkIwresAria",
        "poppkComputeButton",
        "poppkComputingLabel",
        "poppkComputedLead",
        "poppkEtaSuffixTemplate",
        "poppkEpsilonSuffixTemplate",
    ):
        assert f"diagnosticsStrings.{key}" in region, (
            f"the lane lookup left the Diagnostics stage region: {key}"
        )

    # the machine VALUE stays machine: the option tokens ride the
    # backend's own unions verbatim (never localized)
    for option in (
        '<option value="inhibition">inhibition</option>',
        '<option value="qualification">qualification</option>',
        '<option value="sync">sync</option>',
        '<option value="job">',
        '<option value="demo">',
        '<option value="records">',
    ):
        assert option in region, f"the option token left: {option}"
    assert 'setDdiMode(' in src, "the ddi mode state left the page"
    assert (
        'setNlmeSource(event.target.value as "demo" | "records")' in src
    ), "the nlme source union left the handler"
    assert (
        'setNlmeMode(event.target.value as "job" | "sync")' in src
    ), "the nlme mode union left the handler"
    assert (
        'useState<"inhibition" | "qualification">("inhibition")' in src
    ), "the ddi mode union left the state"

    # the request vocabulary rides the backend's own route shapes
    for request_pin in (
        "pkpdApi.ddi({",
        'mode: "qualification",',
        "includeNetwork: ddiIncludeNetwork,",
        'ki: scalar(ddiKi, "Ki"),',
        'ic50: scalar(ddiIc50, "IC50"),',
        'fm: scalar(ddiFm, "fm"),',
        "pkpdNlmeApi.nlmeFit({",
        "source: nlmeSource,",
        "seed: nlmeSeed,",
        "nSubjects: nlmeSubjects,",
        "iterations: nlmeIterations,",
        "lr: 0.08,",
        "mode: nlmeMode,",
        "pkpdNlmeApi.nlmeDiagnostics({",
        "etas,",
        "omegaVariances: omega,",
        "covariance: null,",
        "iwres,",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"

    # the machine report lines stay machine verbatim (the backend's own
    # metric keys and table cells, composed at render time — never
    # localized, never re-frozen)
    for machine_pin in (
        "clast_pred {formatValue(ncaResult.terminal.clast_pred)}",
        "Cmax_ss {formatValue(ssResult.metrics.Cmax_ss)}",
        "ncaResult.terminal.span_low",
        '{ddiResult.classification}',
        '{ddiResult.observed.classification}',
        'ddiResult.ki_source === "chen_prusoff"',
        "{group.perpetrator}",
        "{group.route}",
        "{group.n}",
        "formatValue(group.median_auc_ratio)",
        "diagResult.computed.join(\", \")",
        "`${k} ${formatValue(v)}%`",
        "nlmeBody.fit.theta[key]",
        'placeholder={"1.34',
        'placeholder={"1.29',
        'placeholder={"1\\t0.5\\t2.9\\t320\\t70',
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (page-wide for the distinctive
    # phrases, region-scoped where a neighboring stage or a source
    # comment legitimately carries the same phrase)
    for refusal in (
        '"Model diagnostics"',
        '"DDI risk assessment"',
        '"NLME population estimation"',
        '"Assess DDI"',
        '"assess\u2026"',
        '"Run estimation"',
        '"estimating\u2026"',
        '"Compute diagnostics"',
        '"computing\u2026"',
        '"Load the strong-inhibition sample"',
        '"the fit body relay"',
        '"Ki (direct)"',
        '"[I] inhibitor conc"',
        '"fm (fraction metabolized)"',
        '"IC50 (Cheng-Prusoff)"',
        '"substrate conc [S]"',
        '"observed AUC ratio (optional)"',
        "the Guest et al. window anchor",
        "the DDI include-network toggle",
        "include the digoxin P-gp network block",
        "AUC-ratio list (one value per line)",
        "the DDI observed ratio list",
        "the DDI predicted ratio list",
        "the FDA-2020 basic model over the engine's own R",
        "the GMFE scorecard over the pasted ratio pairs",
        "the predicted AUC ratio",
        "CLint multiplier",
        "derived through the engine's Cheng-Prusoff lane",
        "the prediction lands INSIDE the Guest window",
        "the prediction lands OUTSIDE the Guest window",
        "no Guest-window verdict",
        "the qualification scorecard",
        "median AUC ratio",
        "median Cmax ratio",
        "The RNG seed behind the simulated population",
        "pin the random effects tighter",
        "refine the theta/eta estimates",
        "records — one row per observation",
        "cancellation lands between Adam steps",
        "the backend's own verdicts rendered verbatim",
        "tail points — the backend's own fit",
        "not computable without dose/lambda_z",
        "the real simulated spread at one point",
        "the same seed reproduces the same population",
        "the sample: ki 1",
        "run the NCA (stage two)",
        "nothing is invented here",
        "poppk diagnostics over your parameter tables",
        "etas (one row per subject)",
        "omega variances (one per eta column)",
        "IWRES (one list each)",
        "the demo lane answers the ground truth",
        "no fabricated truth",
        "either/or Ki conflict",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    for refusal in (
        "SPAN_LOW",
        "span adequate",
        "steady-state interval (\u03c4",
        "population envelope (",
        "half-lives",
        "job mode",
        "records paste",
        "demo ground truth",
        "a strong inhibitor inside the Guest cone",
        "the grid midpoint",
        "computed: ",
        "\u03b5-shrinkage",
        "\u03b7-shrinkage",
    ):
        assert refusal not in region, (
            f"the literal re-froze into the Diagnostics stage region: {refusal}"
        )


def test_the_pkpd_diagnostics_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``pkpdDiagnostics`` branch with the
    identical flat key inventory (103 keys); the English values are the
    stage's pre-flight literals verbatim (the frozen anchors); the
    Persian is a real translation with the machine tokens (POST
    /api/v1/pkpd/ddi, POST /api/v1/pkpd/nlme/fit, FDA-2020, GMFE,
    Cheng-Prusoff, Ki, [I], fm, IC50, [S], SPAN_LOW, span_half_lives,
    span_low, digoxin P-gp, NCA, AUC, R = 1 + I/Ki, ofv, AIC, BIC,
    eta_ka, eta_cl, eta_v, PRED/IPRED/CWRES, ID, TIME_H, CONC_MG_L,
    DOSE_MG, WEIGHT_KG, theta) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "pkpdDiagnostics")
    fa_branch = _ts_branch(I18N / "fa.ts", "pkpdDiagnostics")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 103

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["title"] == "Model diagnostics"
    assert en_branch["ddiTitle"] == "DDI risk assessment"
    assert en_branch["ddiAssessButton"] == "Assess DDI"
    assert en_branch["ddiAssessingLabel"] == "assessing\u2026"
    assert en_branch["nlmeRunButton"] == "Run estimation"
    assert en_branch["nlmeEstimatingLabel"] == "estimating\u2026"
    assert en_branch["poppkComputeButton"] == "Compute diagnostics"
    assert en_branch["poppkComputingLabel"] == "computing\u2026"
    assert en_branch["terminalFitTemplate"] == (
        "r\u00b2 {0} (adjusted {1}) over {2} tail points — the backend's"
        " own fit, method {3}"
    )
    assert en_branch["spanLowNote"] == (
        "— SPAN_LOW: the tail covers under one half-life (the backend's"
        " own warning, rendered verbatim)"
    )
    assert en_branch["ddiAucLeadTemplate"] == "the predicted AUC ratio {0} — "
    assert en_branch["ddiGmfeTemplate"] == (
        "GMFE {0} · {1} within the 2-fold band · {2} within the Guest"
        " window — the engine's own `qualification_metrics` scorecard"
    )
    assert en_branch["nlmeEtaShrinkageTemplate"] == (
        "\u03b7-shrinkage: eta_ka {0}% · eta_cl {1}% · eta_v {2}% ·"
        " \u03a9 condition number {3}"
    )
    assert en_branch["poppkComputedLead"] == "computed: "
    assert en_branch["poppkEpsilonSuffixTemplate"] == " · \u03b5-shrinkage {0}%"
    assert en_branch["emptyState"] == (
        "run the NCA (stage two), the steady-state lane or the population"
        " simulation — the diagnostics are their own honest outputs,"
        " nothing is invented here."
    )
    assert en_branch["ddiDescription"] == (
        "POST /api/v1/pkpd/ddi — the REAL DDI stack: the inhibition lane"
        " answers the FDA-2020 basic-model AUC ratio 1/(fm/R + 1 - fm)"
        " over the engine's own R = 1 + I/Ki (Ki direct, or derived"
        " through the Cheng-Prusoff triple) with the FDA classification"
        " and — against an optional observed ratio — the Guest et al."
        " window verdict; the qualification lane answers the GMFE"
        " scorecard over the pasted ratio pairs; include-network serves"
        " the real 34-record digoxin P-gp group table. The either/or Ki"
        " conflict and the missing scalars are the route's own honest"
        " 422s."
    )
    assert en_branch["nlmeEmptyState"] == (
        "run the estimation — the demo lane answers the ground truth +"
        " the measured recovery (the pre-registered acceptance), the"
        " paste lane fits your rows with no fabricated truth."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in (
        "POST /api/v1/pkpd/ddi",
        "FDA-2020",
        "GMFE",
        "Cheng-Prusoff",
        "1/(fm/R + 1 - fm)",
        "R = 1 + I/Ki",
        "digoxin P-gp",
        "422",
    ):
        assert token in fa_branch["ddiDescription"], (
            f"the {token} token left the Persian DDI description"
        )
    assert "SPAN_LOW" in fa_branch["spanLowNote"]
    assert "span_half_lives" in fa_branch["description"]
    assert "span_low" in fa_branch["description"]
    assert "NCA" in fa_branch["emptyState"]
    assert "AUC" in fa_branch["ddiAucLeadTemplate"]
    assert "R = 1 + I/Ki" in fa_branch["ddiRLineTemplate"]
    assert "CLint" in fa_branch["ddiRLineTemplate"]
    assert "fluctuation" in fa_branch["ssMetricsTemplate"]
    assert "swing" in fa_branch["ssMetricsTemplate"]
    assert "lambda_z" in fa_branch["rAccumNote"]
    assert "p5" in fa_branch["gridMidpointTemplate"]
    assert "p95" in fa_branch["gridMidpointTemplate"]
    assert "seed" in fa_branch["popSeedTemplate"]
    assert "POST /api/v1/pkpd/nlme/fit" in fa_branch["nlmeDescription"]
    assert "ofv" in fa_branch["nlmeFitHeaderTemplate"]
    assert "AIC" in fa_branch["nlmeFitHeaderTemplate"]
    assert "BIC" in fa_branch["nlmeFitHeaderTemplate"]
    assert "eta_ka" in fa_branch["nlmeEtaShrinkageTemplate"]
    assert "eta_cl" in fa_branch["nlmeEtaShrinkageTemplate"]
    assert "eta_v" in fa_branch["nlmeEtaShrinkageTemplate"]
    assert "PRED/IPRED/CWRES" in fa_branch["nlmeCountsTemplate"]
    assert "ID, TIME_H, CONC_MG_L, DOSE_MG, WEIGHT_KG" in (
        fa_branch["nlmeRecordsLabel"]
    )
    assert "theta" in fa_branch["nlmeTableHeaderTheta"]
    assert "n" in fa_branch["ddiNetworkHeaderN"]
    assert "min" in fa_branch["ddiNetworkHeaderMin"]
    assert "max" in fa_branch["ddiNetworkHeaderMax"]
    assert "AUC" in fa_branch["ddiNetworkHeaderMedianAuc"]
    assert "Cmax" in fa_branch["ddiNetworkHeaderMedianCmax"]
    assert "etas" in fa_branch["poppkEtasLabel"]
    assert "omega" in fa_branch["poppkOmegaLabel"]
    assert "IWRES" in fa_branch["poppkListsLabel"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_pkpd_diagnostics_ride_is_pinned() -> None:
    """The PK/PD Diagnostics stage lane's vitest twin carries the
    frozen-anchor, idle-chrome, sample-click, request-payload, machine-
    verdict, network-table, qualification-drive, busy-pair, error-path,
    runtime-switch, Persian-from-start, and data-guard assertions so the
    ride cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "pkpd"
        / "__tests__"
        / "PkpDiagnostics.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # request payloads, the machine verdicts, the runtime switch, the
    # Persian drive, the data guards)
    for pin in (
        "en.pkpdDiagnostics.title",
        "en.pkpdDiagnostics.emptyState",
        "en.pkpdDiagnostics.ddiModeAria",
        "en.pkpdDiagnostics.ddiSampleButton",
        "en.pkpdDiagnostics.ddiAssessButton",
        "en.pkpdDiagnostics.ddiRLineTemplate",
        "en.pkpdDiagnostics.ddiGuestWindowTemplate",
        "en.pkpdDiagnostics.ddiNetworkLeadTemplate",
        "en.pkpdDiagnostics.ddiScorecardTemplate",
        "en.pkpdDiagnostics.ddiGmfeTemplate",
        "en.pkpdDiagnostics.ddiAssessingLabel",
        "en.pkpdDiagnostics.nlmeRunButton",
        "en.pkpdDiagnostics.nlmeFitHeaderTemplate",
        "en.pkpdDiagnostics.nlmeEtaShrinkageTemplate",
        "en.pkpdDiagnostics.nlmeCountsTemplate",
        "en.pkpdDiagnostics.poppkComputeButton",
        "en.pkpdDiagnostics.poppkComputingLabel",
        "en.pkpdDiagnostics.poppkComputedLead",
        "en.pkpdDiagnostics.poppkEtaSuffixTemplate",
        "en.pkpdDiagnostics.poppkEpsilonSuffixTemplate",
        "fa.pkpdDiagnostics.title",
        "fa.pkpdDiagnostics.ddiModeAria",
        "fa.pkpdDiagnostics.ddiAssessButton",
        "fa.pkpdDiagnostics.emptyState",
        "fa.pkpdDiagnostics.ddiGuestWindowTemplate",
        "Object.keys(fa.pkpdDiagnostics)",
        "inhibition",
        "qualification",
        "sync",
        "strong inhibitor",
        "amiodarone",
        "clarithromycin",
        "eta_ka 22.5000%",
        "tka",
        "0.1400",
        "observedRatio: 11,",
        "omegaVariances: [0.01, 0.02],",
        "lr: 0.08,",
        "ddi verdict failed: engine offline",
        "\u062f\u0631 \u062d\u0627\u0644\u0650 \u0627\u0631\u0632\u06cc\u0627\u0628\u06cc\u2026",
        'getSettingsStore().update({ language: "fa" })',
        "fa.stageVocabulary.pkpd.diagnostics.label",
        "6 · Diagnostics",
        "renderAndOpen",
        "gotoDiagnostics",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
