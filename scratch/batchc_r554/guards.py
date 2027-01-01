"""r554 — the PK/PD Configure Parameters stage lane guards (the
``pkpdConfigure`` branch, the twin, and the ride). Staged by the
batch-C wave-2 authoring agent for the main session to land; expects
the main file's existing ``_read`` / ``_ts_branch`` / ``SRC`` /
``I18N`` / ``FRONTEND`` helpers to be in scope — reused, never
redefined. The ``PKPD_PAGE`` constant re-asserts the r553 Diagnostics
guard's own definition (the identical value, a safe re-binding)."""

PKPD_PAGE = SRC / "features" / "pkpd" / "PKPDPage.tsx"


def _pkpd_configure_stage_region(src: str) -> str:
    """The Configure Parameters stage's own render region — from its
    stage gate to the Fit/Simulate stage's gate, so refusals for
    phrases that legitimately live outside it (the population
    handler's own honest grid error, the Inspect/Fit stages' busy
    labels, the binding's own flight comment naming the Latin route
    path) stay region-scoped."""
    start = src.index('{stage === "configure"')
    end = src.index('{stage === "fit"')
    return src[start:end]


def test_the_pkpd_configure_lane_consumes_the_dictionary() -> None:
    """The PK/PD page renders its Configure Parameters stage — the
    model-parameter card's six model titles with its value-bounds
    description, the shared grid trio with its unusable note and
    grid-points template, the per-model scalar labels (c0, dose per
    volume, tau, the PBPK route label with the physiology set, the PD
    concentration grid with e0 and the Hill coefficient's label and
    explanation, the population omega hint with its mode label and the
    job-default note), and the parameter-sensitivity card's chrome
    (title/description, the model/pk_parameter labels with their aria,
    the optional-F pair, the run pair with its busy label, the
    supported-parameters template, the verdict meta line, the
    tornado's axis templates and aria, the ranking table's headers,
    the cumulative-0.9 template, and the registry's show/hide pair
    with its table headers) — through the ``pkpdConfigure`` branch
    while every machine VALUE (the parameter names — the CL/V/ka-class
    keys, the theta[0..2] keys, omega_diag, n_subjects/seed/
    n_profiles, sigma_add/prop, n_doses, dose_mg, bw, CLint, emax/
    ec50, the pk_parameter/dose labels, the model names iv-bolus/
    bateman and the iv/oral route tokens, the job/sync mode tokens,
    the request vocabulary, the backend's own route paths, and the
    answer's own rows/registry) stays machine — a re-frozen English
    literal in the stage region is a red test."""
    src = _read(PKPD_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.pkpdConfigure" in src
    assert "configureStrings" in src, "the lane var left the page top"
    region = _pkpd_configure_stage_region(src)

    # the lookup render sites — one pin per key of the branch (55)
    for key in (
        "titleIvBolus",
        "titleBateman",
        "titleSuperposition",
        "titlePbpk",
        "titlePd",
        "titlePopulation",
        "description",
        "gridStartLabel",
        "gridStopLabel",
        "gridStepLabel",
        "gridUnusableNote",
        "gridPointsTemplate",
        "initialConcLabel",
        "dosePerVolumeLabel",
        "tauLabel",
        "routeLabel",
        "kaOralLabel",
        "fBioavailabilityLabel",
        "fuLabel",
        "bpLabel",
        "kpLungLabel",
        "kpLiverLabel",
        "kpKidneyLabel",
        "kpRestLabel",
        "pdGridLabel",
        "baselineLabel",
        "hillLabel",
        "hillExplanation",
        "omegaHint",
        "modeLabel",
        "popModeNote",
        "sensTitle",
        "sensDescription",
        "sensModelLabel",
        "sensModelAria",
        "sensPkParameterAria",
        "fOptionalLabel",
        "fHint",
        "sensRunButton",
        "sensRunningLabel",
        "sensSupportedTemplate",
        "sensMetaTemplate",
        "sensXAxisTemplate",
        "sensYAxisLabel",
        "sensTornadoAriaTemplate",
        "sensTableHeaderParameter",
        "sensTableHeaderPkParameter",
        "sensTableHeaderValue",
        "cumulativeTemplate",
        "registryHideButton",
        "registryShowTemplate",
        "registryHeaderName",
        "registryHeaderDisplayName",
        "registryHeaderMode",
        "registryHeaderDimension",
    ):
        assert f"configureStrings.{key}" in region, (
            f"the lane lookup left the Configure Parameters stage region: {key}"
        )

    # the machine VALUE stays machine: the parameter-name labels the
    # stage keeps page-local ride the route's own vocabulary verbatim
    # (never localized)
    for label in (
        'label="ke (1/h)"',
        'label="ka (1/h)"',
        'label="theta[0] dose_per_volume"',
        'label="theta[1] ka (1/h)"',
        'label="theta[2] ke (1/h)"',
        'label="n_doses"',
        'label="dose_mg"',
        'label="bw (kg)"',
        'label="CLint (L/h)"',
        'label="emax"',
        'label="ec50"',
        'label="omega_diag[0] (IIV var)"',
        'label="n_subjects"',
        'label="seed"',
        'label="n_profiles"',
        'label="sigma_add"',
        'label="sigma_prop"',
        'label="dose"',
        'label="CL (L/h)"',
        'label="V (L)"',
        'label="ka (1/h, bateman)"',
    ):
        assert label in region, f"the machine parameter label left: {label}"
    # the model/route option tokens ride the backend's own unions
    # verbatim; the pk_parameter label text node is the request key's
    # own name; the pop-mode radios render the job/sync tokens
    for option in (
        '<option value="iv-bolus">iv-bolus</option>',
        '<option value="bateman">bateman</option>',
        '<option value="iv">iv</option>',
        '<option value="oral">oral</option>',
    ):
        assert option in region, f"the option token left: {option}"
    assert "                pk_parameter\n" in region, (
        "the pk_parameter label text node left the region"
    )
    assert '(["job", "sync"] as const)' in region, (
        "the pop-mode token pair left the region"
    )
    assert 'setPbRoute(event.target.value === "oral" ? "oral" : "iv")' in region, (
        "the pbpk route union left the handler"
    )

    # the request vocabulary rides the backend's own SensitivityRequest
    # shape (the handler sits above the region, at the component top)
    for request_pin in (
        "pkpdApi.sensitivity({",
        "model: sensModel,",
        "const params: Record<string, number> = { CL: cl, V: v };",
        "pkParameter: sensPkParameter,",
        "variationRange: 0.1,",
        "numberOfSteps: 2,",
        'setSensPkParameter("AUC_inf")',
        'useState<"iv-bolus" | "bateman">("iv-bolus")',
        'useState<"job" | "sync">("job")',
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"

    # the machine report cells stay machine verbatim (the engine's own
    # rows and registry, composed at render time — never localized,
    # never re-frozen)
    for machine_pin in (
        "{row.Parameter}",
        "{row.PKParameter}",
        "formatValue(row.Value)",
        "{row.name}",
        "{row.displayName}",
        "{row.mode}",
        "{row.dimension}",
        "SENSITIVITY_METRICS[sensModel].map((name) => (",
        "SENSITIVITY_METRICS[sensModel].length",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (page-wide for the distinctive
    # phrases; region-scoped where a neighboring lane, a stage-5
    # handler, or the binding's own flight comment legitimately
    # carries the same phrase)
    for refusal in (
        '"IV bolus parameters"',
        '"Bateman parameters"',
        '"Superposition parameters"',
        '"Minimal PBPK parameters"',
        '"Sigmoid Emax parameters"',
        '"Population simulation parameters"',
        "The value bounds are the backend's own honest 422s",
        '"grid start (h)"',
        '"grid stop (h)"',
        '"grid step (h)"',
        "(the shared simulation grid)",
        '"c0 (initial conc)"',
        '"dose per volume"',
        '"tau (dosing interval)"',
        '"ka (oral, 1/h)"',
        '"f (bioavailability)"',
        '"fu (unbound fraction)"',
        '"bp (blood:plasma)"',
        '"Kp lung"',
        '"Kp liver"',
        '"Kp kidney"',
        '"Kp rest"',
        "concentration grid (whitespace separated)",
        '"e0 (baseline)"',
        '"Hill coefficient"',
        "The sigmoidicity exponent of the Emax curve",
        "the route's own 422 otherwise",
        "job is the default — the COMPLETED job's REST result",
        '"Parameter sensitivity"',
        "the REAL OSP-Suite sensitivity workflow",
        '"the sensitivity model"',
        '"the sensitivity PK parameter"',
        '"F (optional)"',
        "blank = the route's own 1.0 default",
        '"Run sensitivity"',
        "supported PK parameters",
        "the registry rides the answer",
        "d ln(p) — dimensionless",
        'text: "parameter"',
        "signed elasticity on X",
        "zero baseline at 0",
        "the cumulative-0.9 filter keeps",
        '"Hide the PK-parameter registry"',
        "Show the PK-parameter registry (",
        ">Parameter</th>",
        ">PKParameter</th>",
        ">Value (elasticity)</th>",
        ">name</th>",
        ">displayName</th>",
        ">mode</th>",
        ">dimension</th>",
        ">mode:</span>",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # the region-scoped refusals — the population handler's own honest
    # grid error (stage 5) carries the unusable-grid phrase; the
    # Inspect/Fit stages' busy labels carry the quoted "running…";
    # the binding's flight comment names the route path as a Latin
    # machine token; the route/model label text nodes left the region
    for refusal in (
        "the time grid is not usable",
        '"running\u2026"',
        "POST /api/v1/pkpd/sensitivity",
        "                  route\n",
        "                model\n",
    ):
        assert refusal not in region, (
            f"the literal re-froze into the Configure Parameters stage region: {refusal}"
        )


def test_the_pkpd_configure_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``pkpdConfigure`` branch with the
    identical flat key inventory (55 keys); the English values are the
    stage's pre-flight literals verbatim (the JSX `&apos;`/`&lt;`/
    `&gt;` entities normalized to the rendered characters — the
    frozen anchors); the Persian is a real translation with the
    machine tokens (IV bolus, Bateman, Superposition, PBPK, Emax, c0,
    tau, ka, f, fu, bp, Kp, e0, Hill, job, COMPLETED, REST, 422,
    AUC_inf, OSP-Suite, sa.csv, cumulative-0.9, ±10%,
    d ln(PK)/d ln(p), d ln({0}) / d ln(p), X, displayName and POST
    /api/v1/pkpd/sensitivity) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "pkpdConfigure")
    fa_branch = _ts_branch(I18N / "fa.ts", "pkpdConfigure")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 55

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["titleIvBolus"] == "IV bolus parameters"
    assert en_branch["titlePopulation"] == "Population simulation parameters"
    assert en_branch["description"] == (
        "The value bounds are the backend's own honest 422s — a"
        " scientific verdict, surfaced verbatim, never a client-side"
        " guess."
    )
    assert en_branch["gridUnusableNote"] == (
        "the time grid is not usable — start < stop and step > 0"
    )
    assert en_branch["gridPointsTemplate"] == (
        "{0} grid points (the shared simulation grid)"
    )
    assert en_branch["hillExplanation"] == (
        "The sigmoidicity exponent of the Emax curve — 1 is the plain"
        " hyperbola, higher values steepen the switch (the route"
        " accepts up to 20)."
    )
    assert en_branch["popModeNote"] == (
        "job is the default — the COMPLETED job's REST result is"
        " authoritative"
    )
    assert en_branch["sensTitle"] == "Parameter sensitivity"
    assert en_branch["sensRunButton"] == "Run sensitivity"
    assert en_branch["sensRunningLabel"] == "running\u2026"
    assert en_branch["sensSupportedTemplate"] == (
        "{0} supported PK parameters for {1} · the registry rides the"
        " answer"
    )
    assert en_branch["sensMetaTemplate"] == (
        "{0} · {1} parameters · output {2} · POST"
        " /api/v1/pkpd/sensitivity"
    )
    assert en_branch["sensXAxisTemplate"] == (
        "elasticity d ln({0}) / d ln(p) — dimensionless"
    )
    assert en_branch["sensTornadoAriaTemplate"] == (
        "the {0} sensitivity tornado over {1} parameters (signed"
        " elasticity on X, zero baseline at 0)"
    )
    assert en_branch["cumulativeTemplate"] == (
        "the cumulative-0.9 filter keeps {0} of {1} rows: {2}"
    )
    assert en_branch["registryShowTemplate"] == (
        "Show the PK-parameter registry ({0} entries)"
    )
    assert en_branch["registryHideButton"] == "Hide the PK-parameter registry"

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    # (the model names ride the Persian titles verbatim)
    assert "IV bolus" in fa_branch["titleIvBolus"]
    assert "Bateman" in fa_branch["titleBateman"]
    assert "Superposition" in fa_branch["titleSuperposition"]
    assert "PBPK" in fa_branch["titlePbpk"]
    assert "Emax" in fa_branch["titlePd"]
    assert "422" in fa_branch["description"]
    assert "c0" in fa_branch["initialConcLabel"]
    assert "tau" in fa_branch["tauLabel"]
    assert "ka" in fa_branch["kaOralLabel"]
    assert "1/h" in fa_branch["kaOralLabel"]
    assert "fu" in fa_branch["fuLabel"]
    assert "bp" in fa_branch["bpLabel"]
    assert "Kp" in fa_branch["kpLungLabel"]
    assert "e0" in fa_branch["baselineLabel"]
    assert "Hill" in fa_branch["hillLabel"]
    assert "Emax" in fa_branch["hillExplanation"]
    assert "422" in fa_branch["omegaHint"]
    assert "job" in fa_branch["popModeNote"]
    assert "COMPLETED" in fa_branch["popModeNote"]
    assert "REST" in fa_branch["popModeNote"]
    for token in (
        "POST /api/v1/pkpd/sensitivity",
        "OSP-Suite",
        "sa.csv",
        "cumulative-0.9",
        "d ln(PK)/d ln(p)",
        "422",
    ):
        assert token in fa_branch["sensDescription"], (
            f"the {token} token left the Persian sensitivity description"
        )
    assert "d ln({0}) / d ln(p)" in fa_branch["sensXAxisTemplate"]
    assert "X" in fa_branch["sensTornadoAriaTemplate"]
    assert "cumulative-0.9" in fa_branch["cumulativeTemplate"]
    assert "POST /api/v1/pkpd/sensitivity" in fa_branch["sensMetaTemplate"]
    assert "displayName" in fa_branch["registryHeaderDisplayName"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_pkpd_configure_ride_is_pinned() -> None:
    """The Configure Parameters stage lane's vitest twin carries the
    frozen-anchor, idle-chrome, six-model drive, per-model parameter
    labels, unusable-grid note, sensitivity run with its request
    payload pins and the verdict templates, the optional-F pair, the
    busy label, the error path, the registry round-trip, the
    runtime-switch, Persian-from-start, and data-guard assertions so
    the ride cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "pkpd"
        / "__tests__"
        / "PkpConfigure.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # request payloads, the machine verdicts, the axis templates, the
    # registry rows, the runtime switch, the Persian drive, the data
    # guards)
    for pin in (
        "en.pkpdConfigure.titleBateman",
        "en.pkpdConfigure.description",
        "en.pkpdConfigure.gridStartLabel",
        "en.pkpdConfigure.gridPointsTemplate",
        "en.pkpdConfigure.gridUnusableNote",
        "en.pkpdConfigure.initialConcLabel",
        "en.pkpdConfigure.tauLabel",
        "en.pkpdConfigure.routeLabel",
        "en.pkpdConfigure.hillLabel",
        "en.pkpdConfigure.sensTitle",
        "en.pkpdConfigure.sensModelAria",
        "en.pkpdConfigure.sensPkParameterAria",
        "en.pkpdConfigure.sensRunButton",
        "en.pkpdConfigure.sensRunningLabel",
        "en.pkpdConfigure.sensSupportedTemplate",
        "en.pkpdConfigure.sensMetaTemplate",
        "en.pkpdConfigure.sensXAxisTemplate",
        "en.pkpdConfigure.sensTornadoAriaTemplate",
        "en.pkpdConfigure.cumulativeTemplate",
        "en.pkpdConfigure.registryShowTemplate",
        "en.pkpdConfigure.registryHideButton",
        "en.pkpdConfigure.sensTableHeaderParameter",
        "fa.pkpdConfigure.titleBateman",
        "fa.pkpdConfigure.description",
        "fa.pkpdConfigure.sensModelAria",
        "fa.pkpdConfigure.sensRunButton",
        "fa.pkpdConfigure.sensMetaTemplate",
        "Object.keys(fa.pkpdConfigure)",
        "iv-bolus",
        "bateman",
        "AUC_inf",
        "CL",
        "V",
        "Organism|PeripheralVenousBlood|Drug",
        'pkParameter: "AUC_inf",',
        "variationRange: 0.1,",
        "numberOfSteps: 2,",
        "params: { CL: 5, V: 20 },",
        "theta[0] dose_per_volume",
        "omega_diag[0] (IIV var)",
        "ka (1/h, bateman)",
        "sensitivity verdict failed: engine offline",
        "Volume per body weight",
        "\u062f\u0631 \u062d\u0627\u0644\u0650 \u0627\u062c\u0631\u0627\u2026",
        'getSettingsStore().update({ language: "fa" })',
        "fa.stageVocabulary.pkpd.configure.label",
        "4 · Configure Parameters",
        "renderAndOpen",
        "gotoConfigure",
        "selectModel",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
