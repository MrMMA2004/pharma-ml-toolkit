"""r555 — the PK/PD Fit/Simulate stage lane guards (the ``pkpdFit``
branch, the twin, and the ride). Staged by the batch-C wave-3 authoring
agent for the main session to land; expects the main file's existing
``_read`` / ``_ts_branch`` / ``SRC`` / ``I18N`` / ``FRONTEND`` helpers
and the r553 Diagnostics guard's own ``PKPD_PAGE`` constant to be in
scope — all reused, never redefined."""


def _pkpd_fit_stage_region(src: str) -> str:
    """The Fit/Simulate stage's own render region — from its stage gate
    to the Diagnostics stage's gate, so refusals for phrases that
    legitimately live in a neighbor stage's region (the Inspect
    stage's own busy labels, the Visualization stage's own axis
    labels, the binding's own flight comment naming the Latin route
    paths and machine tokens) stay region-scoped."""
    start = src.index('{stage === "fit"')
    end = src.index('{stage === "diagnostics"')
    return src[start:end]


def test_the_pkpd_fit_lane_consumes_the_dictionary() -> None:
    """The PK/PD page renders its Fit/Simulate stage — the run-model
    card's title with its three model-branch descriptions (the
    population lane, the PD effect_table, the analytic template), the
    simulate pair with its busy label, the population mode/grid-point
    meta templates, the population job relay's label with its progress
    template and idle note, the five analytic lanes' report templates
    (IV bolus, bateman, superposition, PBPK, PD) with the population
    report template and its p5/p95-envelope + subject-profile headers,
    the seven CurveFigure call-sites' axis labels, the PBPK frame
    table's headers with the population summary table's, and the PK-2
    custom compartmental card's chrome (its title and description, the
    model-source and event-list labels with their arias, the NCA-column
    label with its aria, the run pair with its busy label, the grid
    note, the states/outputs/points report leads, and the NCA
    readout's lead) — through the ``pkpdFit`` branch while every
    machine VALUE (the parameter names — the c0/ka/ke/dose/V/τ class,
    e0/emax/ec50/hill, the measured report values; the model names
    iv-bolus/bateman/superposition/pbpk/pd/population and the iv/oral
    route tokens; the response's own column names — the PBPK
    compartments, C_plasma, the ODE states/outputs and the NCA
    summary's metric keys, the population summary's mean/p5/p95 series
    names; the request vocabulary and the backend's own route paths
    POST /api/v1/pkpd/…) stays machine — a re-frozen English literal in
    the stage region is a red test."""
    src = _read(PKPD_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.pkpdFit" in src
    assert "fitStrings" in src, "the lane var left the page top"
    region = _pkpd_fit_stage_region(src)

    # the lookup render sites — one pin per key of the branch (45)
    for key in (
        "title",
        "descriptionPopulation",
        "descriptionPd",
        "descriptionAnalyticTemplate",
        "simulateButton",
        "runningLabel",
        "popMetaTemplate",
        "gridPointsTemplate",
        "popRelayLabel",
        "popProgressTemplate",
        "popProgressIdleNote",
        "ivReportTemplate",
        "batReportTemplate",
        "supReportTemplate",
        "pbReportTemplate",
        "pdReportTemplate",
        "popReportTemplate",
        "xTimeLabel",
        "concLabel",
        "yCplasmaLabel",
        "yEffectLabel",
        "ySubjectOneConcLabel",
        "yModelUnitsTemplate",
        "tableHeaderTime",
        "tableHeaderCPlasma",
        "popEnvelopeHeader",
        "tableHeaderP5",
        "tableHeaderMean",
        "tableHeaderP95",
        "subjectProfilesTemplate",
        "odeTitle",
        "odeDescription",
        "odeModelLabel",
        "odeModelAria",
        "odeEventsLabel",
        "odeEventsAria",
        "odeNcaLabel",
        "odeNcaAria",
        "odeRunButton",
        "odeSimulatingLabel",
        "odeGridTemplate",
        "odeStatesLeadTemplate",
        "odeOutputsSuffixTemplate",
        "odePointsSuffixTemplate",
        "ncaLeadTemplate",
    ):
        assert f"fitStrings.{key}" in region, (
            f"the lane lookup left the Fit/Simulate stage region: {key}"
        )

    # the machine VALUE stays machine: the population envelope's series
    # names ride the response's own summary keys verbatim, the PBPK
    # frame's compartment columns and the ODE engine's own sample/
    # column tokens stay page-local (never localized)
    for machine_pin in (
        'name: "mean",',
        'name: "p5",',
        'name: "p95",',
        '{c}</th>',
        'placeholder="C2"',
        'row["C_plasma"]',
        "pbResult.compartments.join(\" \")",
        "odeResult.states.join(\" · \")",
        "Object.keys(odeResult.outputs).join(\" · \")",
        "`${k} ${typeof v === \"number\" ? formatValue(v) : v}`",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the request vocabulary rides the backend's own request shapes
    # (the handlers sit above the region, at the component top)
    for request_pin in (
        "setIvResult(await pkpdApi.ivBolus({ c0, ke, times: grid }));",
        "await pkpdApi.bateman({ dosePerVolume: dose, ka, ke, times: grid }),",
        "await pkpdApi.superposition({",
        "nDoses: doses,",
        "await pkpdApi.pbpk({",
        "route: pbRoute,",
        "await pkpdApi.pd({",
        "hill: pdHill,",
        "await pkpdApi.population({",
        "omegaDiag: [omega],",
        "nSubjects: subjects,",
        "mode: popMode,",
        "await pkpdApi.ode({",
        'ncaColumn: odeNcaColumn.trim() === "" ? null : odeNcaColumn.trim(),',
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (page-wide for the distinctive
    # phrases, region-scoped where a neighboring stage, a stage-5
    # handler, or the binding's own flight comment legitimately
    # carries the same phrase)
    for refusal in (
        '"Run the model"',
        "the seeded simulate_population with IIV on ka",
        "the sigmoid Emax effect_table (the response curve is the"
        " engine's own verdict).",
        "the analytical model curve over the configured grid",
        '"Simulate"',
        '"the population body relay"',
        "job.progress envelopes · last:",
        "the backend's own progress callback drives one",
        "the backend&apos;s own progress callback drives one",
        "one-compartment IV bolus",
        "one-compartment oral (bateman)",
        "oral superposition · τ",
        "minimal PBPK (",
        "sigmoid Emax · e0",
        "population simulation · ",
        "subject profiles (",
        "the p5/p95 envelope (the first/last third of the grid)",
        '"Custom compartmental model"',
        "the REAL `ODEModel`",
        "`solve_ode` engines",
        "the model source (the engine's own grammar)",
        "the model source (the engine&apos;s own grammar)",
        "the dosing event list (one record per line: time amt",
        '"NCA column (blank = none)"',
        '"the ODE model source"',
        '"the ODE dosing event list"',
        '"the ODE NCA column"',
        '"Simulate ODE"',
        "the grid rides the stage-4 time grid",
        "NCA over {odeResult.nca.column}",
        '` · outputs ${Object.keys(odeResult.outputs)',
        '>C_plasma</th>',
        ">p5</th>",
        ">mean</th>",
        ">p95</th>",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # the region-scoped refusals — the Inspect stage's own busy labels
    # carry the quoted "running…"; the Visualization stage's own figure
    # call-sites carry the same axis-label attributes; the binding's
    # own flight comment names the Latin route paths and the machine
    # tokens as Latin-in-Persian rules
    for refusal in (
        '"running\u2026"',
        '"simulating\u2026"',
        'xLabel="time (h)"',
        'yLabel="concentration (mg/L)"',
        'yLabel="C_plasma (mg/L)"',
        'xLabel="concentration (mg/L)"',
        'yLabel="effect (model units)"',
        'yLabel="subject 1 concentration (mg/L)"',
        "time (h) \u2192 concentration (mg/L)",
        "time (h) \u2192 C_plasma (mg/L)",
        "concentration (mg/L) \u2192 effect (model units)",
        ">time</th>",
        "POST /api/v1/pkpd/",
        "RK4",
        "· outputs",
    ):
        assert refusal not in region, (
            f"the literal re-froze into the Fit/Simulate stage region: {refusal}"
        )


def test_the_pkpd_fit_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``pkpdFit`` branch with the
    identical flat key inventory (45 keys); the English values are the
    stage's pre-flight literals verbatim (the JSX `&apos;` entity and
    the multi-line prose normalized to the rendered characters — the
    frozen anchors); the Persian is a real translation with the
    machine tokens (IV bolus, bateman, superposition, PBPK, Emax, c0,
    ka, ke, e0, emax, ec50, hill, τ, dose/V, C_plasma, job.progress,
    simulate_population, IIV, CANCELLED, FAILED, effect_table, mean,
    p5, p95, seed, RK4, NCA, ODE, ODEModel, solve_ode, d/dt(...), ii,
    addl, amt, rate, cmt, mg/L, 1/h, (h), (model units) and the POST
    /api/v1/pkpd/* route paths) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "pkpdFit")
    fa_branch = _ts_branch(I18N / "fa.ts", "pkpdFit")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 45

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["title"] == "Run the model"
    assert en_branch["simulateButton"] == "Simulate"
    assert en_branch["runningLabel"] == "running\u2026"
    assert en_branch["descriptionPopulation"] == (
        "POST /api/v1/pkpd/population \u2014 the seeded"
        " simulate_population with IIV on ka; job mode batches 50"
        " subjects per progress envelope, cancelling is native"
        " (CANCELLED, never FAILED)."
    )
    assert en_branch["descriptionPd"] == (
        "POST /api/v1/pkpd/pd \u2014 the sigmoid Emax effect_table (the"
        " response curve is the engine's own verdict)."
    )
    assert en_branch["descriptionAnalyticTemplate"] == (
        "POST /api/v1/pkpd/{0} \u2014 the analytical model curve over"
        " the configured grid."
    )
    assert en_branch["popMetaTemplate"] == "{0} subjects · {1} mode"
    assert en_branch["gridPointsTemplate"] == "{0} grid points"
    assert en_branch["popRelayLabel"] == "the population body relay"
    assert en_branch["popProgressTemplate"] == (
        "{0} job.progress envelopes · last: {1}% · {2}"
    )
    assert en_branch["popProgressIdleNote"] == (
        "the backend's own progress callback drives one job.progress"
        " envelope per 50-subject batch"
    )
    assert en_branch["ivReportTemplate"] == (
        "one-compartment IV bolus · c0 {0} mg/L · ke {1} 1/h · {2}"
        " points · time (h) \u2192 concentration (mg/L) · POST"
        " /api/v1/pkpd/iv-bolus"
    )
    assert en_branch["batReportTemplate"] == (
        "one-compartment oral (bateman) · dose/V {0} mg/L · ka {1} 1/h"
        " · ke {2} 1/h · {3} points · time (h) \u2192 concentration"
        " (mg/L) · POST /api/v1/pkpd/bateman"
    )
    assert en_branch["supReportTemplate"] == (
        "oral superposition · τ {0} h · {1} doses · {2} points · time"
        " (h) \u2192 concentration (mg/L) · POST /api/v1/pkpd/superposition"
    )
    assert en_branch["pbReportTemplate"] == (
        "minimal PBPK ({0}) · {1} mg · {2} + C_plasma · {3} rows ·"
        " time (h) \u2192 C_plasma (mg/L) · POST /api/v1/pkpd/pbpk"
    )
    assert en_branch["pdReportTemplate"] == (
        "sigmoid Emax · e0 {0} · emax {1} · ec50 {2} · hill {3} · {4}"
        " points · concentration (mg/L) \u2192 effect (model units) ·"
        " POST /api/v1/pkpd/pd"
    )
    assert en_branch["popReportTemplate"] == (
        "population simulation · {0} subjects · {1} grid points ·"
        " seed {2} · mean/p5/p95 + {3} subject profiles · time (h)"
        " \u2192 concentration (mg/L)"
    )
    assert en_branch["xTimeLabel"] == "time (h)"
    assert en_branch["concLabel"] == "concentration (mg/L)"
    assert en_branch["yCplasmaLabel"] == "C_plasma (mg/L)"
    assert en_branch["yEffectLabel"] == "effect (model units)"
    assert en_branch["ySubjectOneConcLabel"] == (
        "subject 1 concentration (mg/L)"
    )
    assert en_branch["yModelUnitsTemplate"] == "{0} (model units)"
    assert en_branch["tableHeaderTime"] == "time"
    assert en_branch["tableHeaderCPlasma"] == "C_plasma"
    assert en_branch["popEnvelopeHeader"] == (
        "the p5/p95 envelope (the first/last third of the grid)"
    )
    assert en_branch["tableHeaderP5"] == "p5"
    assert en_branch["tableHeaderMean"] == "mean"
    assert en_branch["tableHeaderP95"] == "p95"
    assert en_branch["subjectProfilesTemplate"] == "subject profiles ({0} shown)"
    assert en_branch["odeTitle"] == "Custom compartmental model"
    assert en_branch["odeDescription"] == (
        "POST /api/v1/pkpd/ode \u2014 the REAL `ODEModel` + `solve_ode`"
        " engines over the engine's own model grammar (`d/dt(...)`"
        " lines, parameter assignments, declared outputs) and its event"
        " table (bolus, infusion, `ii`/`addl` regimens, missed doses as"
        " zero-`amt` rows); the NCA-on-top rides the column you name."
    )
    assert en_branch["odeModelLabel"] == (
        "the model source (the engine's own grammar)"
    )
    assert en_branch["odeModelAria"] == "the ODE model source"
    assert en_branch["odeEventsLabel"] == (
        "the dosing event list (one record per line: time amt [rate="
        " cmt= ii= addl=])"
    )
    assert en_branch["odeEventsAria"] == "the ODE dosing event list"
    assert en_branch["odeNcaLabel"] == "NCA column (blank = none)"
    assert en_branch["odeNcaAria"] == "the ODE NCA column"
    assert en_branch["odeRunButton"] == "Simulate ODE"
    assert en_branch["odeSimulatingLabel"] == "simulating\u2026"
    assert en_branch["odeGridTemplate"] == (
        "the grid rides the stage-4 time grid ({0} points) · RK4"
    )
    assert en_branch["odeStatesLeadTemplate"] == "states {0}"
    assert en_branch["odeOutputsSuffixTemplate"] == " · outputs {0}"
    assert en_branch["odePointsSuffixTemplate"] == (
        "· {0} points · POST /api/v1/pkpd/ode"
    )
    assert en_branch["ncaLeadTemplate"] == "NCA over {0} \u2014 "

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in (
        "POST /api/v1/pkpd/population",
        "simulate_population",
        "IIV",
        "ka",
        "job",
        "CANCELLED",
        "FAILED",
    ):
        assert token in fa_branch["descriptionPopulation"], (
            f"the {token} token left the Persian population description"
        )
    for token in ("POST /api/v1/pkpd/pd", "effect_table", "Emax"):
        assert token in fa_branch["descriptionPd"], (
            f"the {token} token left the Persian PD description"
        )
    assert "POST /api/v1/pkpd/{0}" in fa_branch["descriptionAnalyticTemplate"]
    assert "job.progress" in fa_branch["popProgressTemplate"]
    assert "job.progress" in fa_branch["popProgressIdleNote"]
    for token in ("c0", "ke", "mg/L", "1/h", "POST /api/v1/pkpd/iv-bolus"):
        assert token in fa_branch["ivReportTemplate"], (
            f"the {token} token left the Persian IV report"
        )
    for token in ("dose/V", "ka", "ke", "bateman", "POST /api/v1/pkpd/bateman"):
        assert token in fa_branch["batReportTemplate"], (
            f"the {token} token left the Persian bateman report"
        )
    for token in ("τ", "POST /api/v1/pkpd/superposition"):
        assert token in fa_branch["supReportTemplate"], (
            f"the {token} token left the Persian superposition report"
        )
    for token in ("PBPK", "C_plasma", "mg", "POST /api/v1/pkpd/pbpk"):
        assert token in fa_branch["pbReportTemplate"], (
            f"the {token} token left the Persian PBPK report"
        )
    for token in ("Emax", "e0", "emax", "ec50", "hill", "mg/L", "POST /api/v1/pkpd/pd"):
        assert token in fa_branch["pdReportTemplate"], (
            f"the {token} token left the Persian PD report"
        )
    for token in ("mean/p5/p95", "seed"):
        assert token in fa_branch["popReportTemplate"], (
            f"the {token} token left the Persian population report"
        )
    assert "mg/L" in fa_branch["concLabel"]
    assert "C_plasma" in fa_branch["yCplasmaLabel"]
    assert "mg/L" in fa_branch["yCplasmaLabel"]
    assert "p5/p95" in fa_branch["popEnvelopeHeader"]
    assert "p5" in fa_branch["tableHeaderP5"]
    assert "mean" in fa_branch["tableHeaderMean"]
    assert "p95" in fa_branch["tableHeaderP95"]
    assert "C_plasma" in fa_branch["tableHeaderCPlasma"]
    for token in (
        "POST /api/v1/pkpd/ode",
        "ODEModel",
        "solve_ode",
        "d/dt(...)",
        "ii",
        "addl",
        "amt",
        "NCA",
    ):
        assert token in fa_branch["odeDescription"], (
            f"the {token} token left the Persian ODE description"
        )
    assert "ODE" in fa_branch["odeModelAria"]
    assert "ODE" in fa_branch["odeEventsAria"]
    assert "time amt [rate= cmt= ii= addl=]" in fa_branch["odeEventsLabel"]
    assert "NCA" in fa_branch["odeNcaAria"]
    assert "ODE" in fa_branch["odeNcaLabel"]
    assert "ODE" in fa_branch["odeRunButton"]
    assert "RK4" in fa_branch["odeGridTemplate"]
    assert "POST /api/v1/pkpd/ode" in fa_branch["odePointsSuffixTemplate"]
    assert "NCA" in fa_branch["ncaLeadTemplate"]
    assert "1" in fa_branch["ySubjectOneConcLabel"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_pkpd_fit_ride_is_pinned() -> None:
    """The Fit/Simulate stage lane's vitest twin carries the
    frozen-anchor, idle-chrome, model-branch-description, analytic-run
    with its request-payload pin and report templates, the axis-label
    probes, the population job lane (request pin, relay, idle note,
    progress template), the PBPK frame table, the ODE run with its
    request pins and NCA readout, the busy-pair, error-path,
    runtime-switch, Persian-from-start, and data-guard assertions so
    the ride cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "pkpd"
        / "__tests__"
        / "PkpFit.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # request payloads, the machine reports, the axis labels, the
    # population job relay, the runtime switch, the Persian drive, the
    # data guards)
    for pin in (
        "en.pkpdFit.title",
        "en.pkpdFit.descriptionPopulation",
        "en.pkpdFit.descriptionAnalyticTemplate",
        "en.pkpdFit.simulateButton",
        "en.pkpdFit.runningLabel",
        "en.pkpdFit.gridPointsTemplate",
        "en.pkpdFit.popMetaTemplate",
        "en.pkpdFit.popRelayLabel",
        "en.pkpdFit.popProgressIdleNote",
        "en.pkpdFit.popProgressTemplate",
        "en.pkpdFit.ivReportTemplate",
        "en.pkpdFit.batReportTemplate",
        "en.pkpdFit.supReportTemplate",
        "en.pkpdFit.pbReportTemplate",
        "en.pkpdFit.pdReportTemplate",
        "en.pkpdFit.popReportTemplate",
        "en.pkpdFit.xTimeLabel",
        "en.pkpdFit.concLabel",
        "en.pkpdFit.yCplasmaLabel",
        "en.pkpdFit.yEffectLabel",
        "en.pkpdFit.ySubjectOneConcLabel",
        "en.pkpdFit.yModelUnitsTemplate",
        "en.pkpdFit.tableHeaderTime",
        "en.pkpdFit.tableHeaderCPlasma",
        "en.pkpdFit.popEnvelopeHeader",
        "en.pkpdFit.tableHeaderP5",
        "en.pkpdFit.tableHeaderMean",
        "en.pkpdFit.tableHeaderP95",
        "en.pkpdFit.subjectProfilesTemplate",
        "en.pkpdFit.odeTitle",
        "en.pkpdFit.odeDescription",
        "en.pkpdFit.odeModelAria",
        "en.pkpdFit.odeEventsAria",
        "en.pkpdFit.odeNcaLabel",
        "en.pkpdFit.odeRunButton",
        "en.pkpdFit.odeSimulatingLabel",
        "en.pkpdFit.odeGridTemplate",
        "en.pkpdFit.odeStatesLeadTemplate",
        "en.pkpdFit.odeOutputsSuffixTemplate",
        "en.pkpdFit.odePointsSuffixTemplate",
        "en.pkpdFit.ncaLeadTemplate",
        "fa.pkpdFit.title",
        "fa.pkpdFit.simulateButton",
        "fa.pkpdFit.batReportTemplate",
        "fa.pkpdFit.odeModelAria",
        "Object.keys(fa.pkpdFit)",
        "bateman",
        "iv-bolus",
        "superposition",
        "pbpk",
        "d/dt(depot) = -KA * depot",
        "gut lung liver kidney rest",
        "C_plasma",
        "mean/p5/p95",
        "theta: [5, 1.5, 0.25],",
        "nSubjects: 120,",
        'mode: "job",',
        'expect(options.ncaColumn).toBe("C2")',
        "AUC",
        "t_half_terminal",
        "job-r555-pop",
        "bateman curve failed: engine offline",
        "\u062f\u0631 \u062d\u0627\u0644\u0650 \u0627\u062c\u0631\u0627\u2026",
        'getSettingsStore().update({ language: "fa" })',
        "fa.stageVocabulary.pkpd.fit.label",
        "5 · Fit/Simulate",
        "renderAndOpen",
        "gotoFit",
        "selectModel",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
