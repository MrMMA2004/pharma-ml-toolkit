# part27 Phase 6 (r576 — the aria-label long tail) — the guards for the
# Validate stage's three aria rides, the SELFIES-robustness annex's two
# select arias, and the Filter stage's two prose placeholders
# (``generativeValidate``: referenceSourceAria, headlineMetricsAria,
# propertyShiftsTableAria, selfiesDatasetAria, selfiesSmilesColumnAria,
# lowerBoundPlaceholder, upperBoundPlaceholder).
#
# PURE APPEND to tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND, GENERATIVE_PAGE already
# exist there (defined by the r550 lane); nothing below redefines any
# of them. The r576 lane's rides live in THREE stage-gated regions
# (the Validate stage proper, the Filter stage's two placeholder
# inputs, and the SELFIES-robustness annex), so this lane defines its
# own region-slice helper over the three gates.


def _generative_validate_aria_regions(src: str) -> str:
    """The three stage-gated regions the r576 aria lane rides: the
    Validate stage (``{stage === "validate" && (`` to ``{stage ===
    "properties" && (``), the Filter stage (to the rank gate), and the
    SELFIES-robustness annex (to the feature-generative gate) — the
    slices the region-scoped re-frozen-literal refusals police."""
    slices: list[str] = []
    for start_gate, end_gate in (
        ('{stage === "validate" && (', '{stage === "properties" && ('),
        ('{stage === "filter" && (', '{stage === "rank" && ('),
        ('{stage === "selfies-robustness" && (', '{stage === "feature-generative" && ('),
    ):
        start = src.find(start_gate)
        assert start != -1, f"the stage gate left the page: {start_gate}"
        end = src.find(end_gate, start)
        assert end != -1, f"the following stage gate left the page: {end_gate}"
        slices.append(src[start:end])
    return "\n".join(slices)


def test_the_generative_validate_aria_lane_consumes_the_dictionary() -> None:
    """The Generative page's Validate stage rides its three aria labels
    (the metrics reference select, the MOSES headline-metrics grid, the
    MOSES property-shift table), the SELFIES-robustness annex rides its
    two select arias, and the Filter stage's min/max inputs ride their
    two prose placeholders through the ``generativeValidate`` branch
    while every machine VALUE (the reference select's
    none/inline/dataset values, the MOSES headline labels, the
    property rows' own names, the annex's own dataset rows and column
    names, the Filter body's own labels, and the chart instrumentation)
    stays machine — a re-frozen English aria or placeholder literal in
    the three regions is a red test."""
    src = _read(GENERATIVE_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.generativeValidate" in src
    assert "validateStrings" in src, "the lane var left the page top"
    regions = _generative_validate_aria_regions(src)

    # the lookup render sites — one pin per new key of the lane
    for pin in (
        "validateStrings.referenceSourceAria",
        "validateStrings.headlineMetricsAria",
        "validateStrings.propertyShiftsTableAria",
        "validateStrings.selfiesDatasetAria",
        "validateStrings.selfiesSmilesColumnAria",
        "validateStrings.lowerBoundPlaceholder",
        "validateStrings.upperBoundPlaceholder",
    ):
        assert pin in regions, f"the lane lookup left the ridden regions: {pin}"

    # the re-frozen-literal refusals (the pre-flight aria and
    # placeholder literals that moved into the dictionary)
    for refusal in (
        'aria-label="metrics reference source"',
        'aria-label="moses headline metrics"',
        'aria-label="moses property shifts"',
        'aria-label="the SELFIES robustness dataset"',
        'aria-label="the SELFIES robustness smiles column"',
        'placeholder="no lower bound"',
        'placeholder="no upper bound"',
    ):
        assert refusal not in regions, f"the literal re-froze: {refusal}"

    # the machine VALUE stays machine — the reference select's own
    # values, the MOSES headline labels, the annex's own dataset rows,
    # the Filter body's own labels, and the chart aria (the
    # chart-instrument precedent)
    for machine_pin in (
        'event.target.value as "none" | "inline" | "dataset"',
        'label: "validity"',
        'label: "IntDiv1"',
        "label: \"scaffold diversity\"",
        "{entry.name || entry.dataset_id}",
        "min (blank = none)",
        "max (blank = none)",
        'ariaLabel="the MOSES property shifts as generated-versus-reference mean bars"',
    ):
        assert machine_pin in regions, f"the machine pin left: {machine_pin}"


def test_the_generative_validate_aria_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``generativeValidate`` branch with
    the identical flat key inventory (36 keys after the r576 append);
    the seven new English values are the pre-flight literals verbatim;
    the Persian is a real translation with the machine tokens MOSES /
    SELFIES / SMILES kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "generativeValidate")
    fa_branch = _ts_branch(I18N / "fa.ts", "generativeValidate")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 36

    # the frozen English aria anchors and placeholders (the pre-flight
    # literals verbatim)
    assert en_branch["referenceSourceAria"] == "metrics reference source"
    assert en_branch["headlineMetricsAria"] == "moses headline metrics"
    assert en_branch["propertyShiftsTableAria"] == "moses property shifts"
    assert en_branch["selfiesDatasetAria"] == "the SELFIES robustness dataset"
    assert (
        en_branch["selfiesSmilesColumnAria"]
        == "the SELFIES robustness smiles column"
    )
    assert en_branch["lowerBoundPlaceholder"] == "no lower bound"
    assert en_branch["upperBoundPlaceholder"] == "no upper bound"

    # the machine tokens stay Latin inside the Persian prose
    assert "MOSES" in fa_branch["headlineMetricsAria"]
    assert "MOSES" in fa_branch["propertyShiftsTableAria"]
    assert "SELFIES" in fa_branch["selfiesDatasetAria"]
    assert "SELFIES" in fa_branch["selfiesSmilesColumnAria"]
    assert "SMILES" in fa_branch["selfiesSmilesColumnAria"]

    # the Persian is real Persian (the seven new values carry
    # Arabic-script characters)
    for key in (
        "referenceSourceAria",
        "headlineMetricsAria",
        "propertyShiftsTableAria",
        "selfiesDatasetAria",
        "selfiesSmilesColumnAria",
        "lowerBoundPlaceholder",
        "upperBoundPlaceholder",
    ):
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch[key]), key


def test_the_generative_validate_aria_ride_is_pinned() -> None:
    """The r576 aria lane's vitest twin carries the dictionary-aria,
    machine-row, filter-placeholder, annex-select, runtime-switch, and
    data-guard assertions so the ride cannot silently regress to
    page-local aria or placeholder literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "generative"
        / "__tests__"
        / "GenerativeValidateAria.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the dictionary arias, the
    # machine rows, the filter placeholders, the annex selects, the
    # runtime switch, the data guards)
    for pin in (
        "en.generativeValidate.referenceSourceAria",
        "en.generativeValidate.headlineMetricsAria",
        "en.generativeValidate.propertyShiftsTableAria",
        "en.generativeValidate.selfiesDatasetAria",
        "en.generativeValidate.selfiesSmilesColumnAria",
        "en.generativeValidate.lowerBoundPlaceholder",
        "en.generativeValidate.upperBoundPlaceholder",
        "fa.generativeValidate.referenceSourceAria",
        "fa.generativeValidate.selfiesDatasetAria",
        "fa.generativeValidate.lowerBoundPlaceholder",
        "Object.keys(fa.generativeValidate)",
        "60.0% (3/5)",
        "IntDiv1",
        "min (blank = none)",
        "max (blank = none)",
        "MolWt",
        "corpus.csv",
        'getSettingsStore().update({ language: "fa" })',
        "منبعِ مرجعِ سنجه‌ها",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
