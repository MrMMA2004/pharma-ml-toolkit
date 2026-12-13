# ---------------------------------------------------------------------------
# part27 Phase 6, r532 — the ML page-body's statistical Distributions
# lane (the thirty-rounds firing r532-561 continuing, the ML page's
# annex long tail) — the lane rides the live locale through the
# ``mlDistributions`` branch (the FeatureChips precedent: the component
# itself binds the dictionary, so the MLPage mount at the
# ``distributions`` stage needs no change). (Staged for the
# tests/test_frontend_i18n.py merge — the helpers ``_read`` and
# ``_ts_branch`` and the constants ``SRC`` / ``I18N`` / ``FRONTEND`` /
# ``ML_PAGE`` are the main file's own, defined near its top;
# ``DISTRIBUTIONS_LANE`` below is this block's one new constant.)
# ---------------------------------------------------------------------------

DISTRIBUTIONS_LANE = SRC / "features" / "ml" / "DistributionsLane.tsx"


def test_the_ml_distributions_lane_consumes_the_dictionary() -> None:
    """The ML page's statistical Distributions lane rides the live
    dictionary through the component's OWN ``mlDistributions`` binding
    (the FeatureChips precedent): the card title with its two-slot
    description, the family-kind select with its optgroup labels, the
    item-78 family badge with the units lead, the four gating pointers,
    the buttons with their busy labels, the sr-only table caption with
    the item-78 measure words, and the moments/sample/goodness-of-fit
    report-line templates localize while the kind option tokens, the
    parameter keys with their backend rules, the units strings, the
    math column headers, the q(·) quantile line, the honest-null
    phrases, and every measured VALUE stay machine — a re-frozen
    English literal in the component is a red test."""
    src = _read(DISTRIBUTIONS_LANE)
    page = _read(ML_PAGE)

    assert "useTranslation" in src, "the component left the binding"
    assert "t.mlDistributions" in src
    assert "distributionStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that
    # moved — the distinctive forms; the aria-label vocabulary keeps
    # its own machine strings)
    assert "Statistical Distributions" not in src, "the lane title re-froze"
    assert "The nine scipy-backed families" not in src, (
        "the header note re-froze"
    )
    assert "The distribution catalog failed to load" not in src, (
        "the catalog banner re-froze"
    )
    assert "Family kind" not in src, "the family-kind label re-froze"
    assert "Continuous (density)" not in src, "the continuous optgroup re-froze"
    assert "Discrete (probability mass)" not in src, (
        "the discrete optgroup re-froze"
    )
    assert "Provide at least one finite evaluation point" not in src, (
        "the points gate re-froze"
    )
    assert "Provide at least one probability in [0, 1]" not in src, (
        "the probabilities gate re-froze"
    )
    assert "The sample size must be an integer in [2, 100000]" not in src, (
        "the size gate re-froze"
    )
    assert "The seed must be a non-negative integer" not in src, (
        "the seed gate re-froze"
    )
    assert "Moments — mean" not in src, "the moments template re-froze"
    assert "Goodness of fit — " not in src, "the GoF template re-froze"
    assert "Sample mean" not in src, "the sample-moments template re-froze"
    assert "Probabilities (PPF input)" not in src, (
        "the probabilities label re-froze"
    )
    assert "Draw sample" not in src, "the sample button re-froze"
    # the lookup render sites (the title, the labels, the buttons, the
    # templates, the measure words, the badges)
    for pin in (
        "distributionStrings.title",
        "distributionStrings.headerNoteTemplate",
        "distributionStrings.catalogErrorTemplate",
        "distributionStrings.familyKindLabel",
        "distributionStrings.continuousGroupLabel",
        "distributionStrings.discreteGroupLabel",
        "distributionStrings.familyBadgeContinuous",
        "distributionStrings.familyBadgeDiscrete",
        "distributionStrings.unitsLeadTemplate",
        "distributionStrings.needPointsError",
        "distributionStrings.needProbsError",
        "distributionStrings.sizeError",
        "distributionStrings.seedError",
        "distributionStrings.pointsLabel",
        "distributionStrings.evaluateButton",
        "distributionStrings.evaluatingLabel",
        "distributionStrings.captionTemplate",
        "distributionStrings.measureWordDensity",
        "distributionStrings.measureWordMass",
        "distributionStrings.momentsTemplate",
        "distributionStrings.probabilitiesLabel",
        "distributionStrings.quantilesButton",
        "distributionStrings.computingLabel",
        "distributionStrings.sampleSizeLabel",
        "distributionStrings.seedLabel",
        "distributionStrings.sampleButton",
        "distributionStrings.drawingLabel",
        "distributionStrings.sampleLineTemplate",
        "distributionStrings.sampleMomentsTemplate",
        "distributionStrings.goodnessOfFitTemplate",
    ):
        assert pin in src, f"the lane lookup left the component: {pin}"
    # the ML page still mounts the lane at its own stage (the component
    # itself owns the dictionary ride — the page needs no wiring)
    assert "<DistributionsLane />" in page
    assert 'stage === "distributions"' in page
    # the machine rows stay machine — the aria vocabulary, the math
    # column headers, the honest-null phrases, the backend parameter
    # rules, the clipped-tail suffix, and the service boundary
    assert 'aria-label="Distribution kind"' in src
    assert 'aria-label="Evaluation points"' in src
    assert 'aria-label="Quantile probabilities"' in src
    assert 'aria-label="Sample size"' in src
    assert 'aria-label="Random seed"' in src
    assert "aria-label={`${kind} parameter ${key}`}" in src
    assert '"not defined"' in src
    assert '"n/a"' in src
    assert '"no statistic"' in src
    assert '"P(X = x)"' in src
    assert '"f(x)  (density)"' in src
    assert ">CDF P(X ≤ x)</th>" in src
    assert "evaluation.cdf_values" in src
    assert "spec?.parameters[key]" in src
    assert "spec.units" in src
    assert "sampleResult.values" in src
    assert "slice(0, 12)" in src
    assert '", …"' in src
    assert "diagnostics.test.reason" in src
    assert "q(${probability})" in src
    assert 'join("   ·   ")' in src
    assert "distributionsApi" in src
    assert ".catalog()" in src
    assert "distributionsApi.evaluate" in src
    assert "distributionsApi.quantiles" in src
    assert "distributionsApi.sample" in src
    assert "distributionsApi.summary" in src
    assert "distributionsApi.diagnostics" in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(distributionStrings.headerNoteTemplate" in src
    assert "fmtN(distributionStrings.catalogErrorTemplate" in src
    assert "fmtN(distributionStrings.unitsLeadTemplate" in src
    assert "fmtN(distributionStrings.captionTemplate" in src
    assert "fmtN(distributionStrings.momentsTemplate" in src
    assert "fmtN(distributionStrings.sampleLineTemplate" in src
    assert "fmtN(distributionStrings.sampleMomentsTemplate" in src
    assert "fmtN(distributionStrings.goodnessOfFitTemplate" in src


def test_the_ml_distributions_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlDistributions`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (part25 Phase 13, scipy,
    PDF/PMF, CDF, PPF, the kind option tokens, the parameter keys, the
    units strings, "not defined") kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlDistributions")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlDistributions")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 30

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["title"] == "Statistical Distributions"
    assert en_branch["headerNoteTemplate"] == (
        "The nine scipy-backed families (part25 Phase 13): {0} continuous "
        "densities + {1} discrete masses — the PDF/PMF + CDF, the PPF "
        "quantiles, seeded sampling and the goodness-of-fit diagnostics, "
        "each against the real backend."
    )
    assert en_branch["catalogErrorTemplate"] == (
        "The distribution catalog failed to load: {0}"
    )
    assert en_branch["familyKindLabel"] == "Family kind"
    assert en_branch["continuousGroupLabel"] == "Continuous (density)"
    assert en_branch["discreteGroupLabel"] == "Discrete (probability mass)"
    assert en_branch["familyBadgeContinuous"] == "continuous · PDF"
    assert en_branch["familyBadgeDiscrete"] == "discrete · PMF"
    assert en_branch["unitsLeadTemplate"] == "— units/scale: {0}"
    assert en_branch["captionTemplate"] == (
        "The {0} and the CDF at the evaluation points"
    )
    assert en_branch["momentsTemplate"] == (
        "Moments — mean {0}, std {1}, median {2}, skew {3}, excess "
        'kurtosis {4} (a missing moment is "not defined", never '
        "fabricated)"
    )
    assert en_branch["goodnessOfFitTemplate"] == (
        "Goodness of fit — {0}: {1}, p {2}, verdict {3}"
    )
    assert en_branch["sampleLineTemplate"] == "n {0} · seed {1} · first 12: {2}"
    assert en_branch["sampleMomentsTemplate"] == (
        "Sample mean {0} (population {1}) · sample std {2} (population {3})"
    )

    # the machine tokens stay Latin inside the Persian prose
    for token in ("part25 Phase 13", "scipy", "PDF/PMF"):
        assert token in fa_branch["headerNoteTemplate"], token
    assert "CDF" in fa_branch["captionTemplate"]
    assert "PPF" in fa_branch["probabilitiesLabel"]
    assert '"not defined"' in fa_branch["momentsTemplate"]
    assert "[0, 1]" in fa_branch["needProbsError"]
    assert "PDF" in fa_branch["familyBadgeContinuous"]
    assert "PMF" in fa_branch["familyBadgeDiscrete"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_distributions_ride_is_pinned() -> None:
    """The statistical Distributions lane's vitest twin carries the
    frozen-anchor, the busy-label, the gating-pointer, the
    runtime-switch, the Persian-from-start, the item-78 discrete drive,
    and the data-guard assertions so the ride cannot silently regress
    to component-local literals."""
    twin = _read(
        SRC / "features" / "ml" / "__tests__" / "MLDistributions.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the busy
    # label, the gating pointers, the machine rows, the runtime switch,
    # the Persian-from-start drives, the item-78 discrete drive, the
    # data guards)
    for pin in (
        "en.mlDistributions.title",
        "en.mlDistributions.headerNoteTemplate",
        "en.mlDistributions.familyBadgeContinuous",
        "en.mlDistributions.familyBadgeDiscrete",
        "en.mlDistributions.evaluateButton",
        "en.mlDistributions.evaluatingLabel",
        "en.mlDistributions.needPointsError",
        "en.mlDistributions.sizeError",
        "fa.mlDistributions.title",
        "fa.mlDistributions.familyBadgeContinuous",
        "fa.mlDistributions.sampleButton",
        "fa.mlDistributions.evaluateButton",
        "Object.keys(fa.mlDistributions)",
        "The nine scipy-backed families (part25 Phase 13)",
        "The density and the CDF at the evaluation points",
        "The probability mass and the CDF at the evaluation points",
        "The distribution catalog failed to load: network unreachable",
        "Moments — mean 0.0000, std 1.0000",
        '"not defined", never fabricated',
        "n 200 · seed 0 · first 12",
        "Sample mean -0.0136 (population 0.0000)",
        "Goodness of fit — shapiro: 0.9938, p 0.7146, verdict ok",
        "q(0.025) = -1.9600",
        "n 200 · بذر 0 · نخستینِ ۱۲",
        "گشتاورها — میانگین",
        "چگالی و CDF در نقطه‌های ارزیابی",
        "حداقل یک نقطهٔ",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
