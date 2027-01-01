# part27 Phase 6 (r562 — the aria-label long tail, the thirty-rounds
# firing r562-r591 opening) — the guards for the ML page's Applicability
# Domain stage's ten aria-label rides (``mlApplicabilityDomain``:
# knnTrainMatrixAria, knnTestMatrixAria, knnMetricAria, boxMetadataAria,
# boxRowsAria, boxBridgeDatasetAria, driftReferenceKindAria,
# driftReferenceModelAria, driftReferenceDatasetAria,
# driftCurrentDatasetAria).
#
# PURE APPEND to tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND and ML_PAGE already exist there
# (defined near its top); nothing below redefines any of them.


def test_the_ml_ad_aria_lane_consumes_the_dictionary() -> None:
    """The ML page's Applicability Domain stage rides its ten controls'
    aria-label chrome through the ``mlApplicabilityDomain`` branch — the
    kNN sub-lane's two matrix textareas and the metric select, the
    domain-box sub-lane's two textareas and the bridge-dataset select,
    and the drift sub-lane's four selects — while every machine VALUE
    (the seeded matrix/metadata/rows payloads, the k/percentile/metric
    bare request-key labels, the euclidean/manhattan/cosine option
    values, the dataset option names and counts) stays machine — a
    re-frozen English aria literal in the page is a red test."""
    src = _read(ML_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlApplicabilityDomain" in src
    assert "adStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per new key of the lane
    for pin in (
        "adStrings.knnTrainMatrixAria",
        "adStrings.knnTestMatrixAria",
        "adStrings.knnMetricAria",
        "adStrings.boxMetadataAria",
        "adStrings.boxRowsAria",
        "adStrings.boxBridgeDatasetAria",
        "adStrings.driftReferenceKindAria",
        "adStrings.driftReferenceModelAria",
        "adStrings.driftReferenceDatasetAria",
        "adStrings.driftCurrentDatasetAria",
    ):
        assert pin in src, f"the aria lookup left the page: {pin}"

    # the re-frozen-literal refusals (the pre-flight aria literals that
    # moved into the dictionary — each was unique to this stage's
    # regions)
    for refusal in (
        'aria-label="the x_train matrix"',
        'aria-label="the x_test matrix"',
        'aria-label="the kNN metric"',
        'aria-label="the persisted bundle\'s metadata JSON"',
        'aria-label="the rows to check"',
        'aria-label="the box-bridge dataset"',
        'aria-label="the drift reference kind"',
        'aria-label="the drift reference model"',
        'aria-label="the drift reference dataset"',
        'aria-label="the drift current dataset"',
    ):
        assert refusal not in src, f"the aria literal re-froze: {refusal}"

    # the machine VALUE stays machine — the bare request-key labels and
    # the option values stay page-local verbatim (the n_jobs precedent)
    for machine_pin in (
        '<option value="euclidean">euclidean</option>',
        '<option value="manhattan">manhattan</option>',
        '<option value="cosine">cosine</option>',
    ):
        assert machine_pin in src, f"the machine pin left: {machine_pin}"


def test_the_ml_ad_aria_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlApplicabilityDomain`` branch with
    the identical flat key inventory (79 keys after the r562 append);
    the ten new English values are the pre-flight aria literals
    verbatim; the Persian is a real translation with the machine tokens
    x_train / x_test / kNN / JSON kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlApplicabilityDomain")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlApplicabilityDomain")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 79

    # the frozen English aria anchors (the pre-flight literals verbatim)
    assert en_branch["knnTrainMatrixAria"] == "the x_train matrix"
    assert en_branch["knnTestMatrixAria"] == "the x_test matrix"
    assert en_branch["knnMetricAria"] == "the kNN metric"
    assert en_branch["boxMetadataAria"] == "the persisted bundle's metadata JSON"
    assert en_branch["boxRowsAria"] == "the rows to check"
    assert en_branch["boxBridgeDatasetAria"] == "the box-bridge dataset"
    assert en_branch["driftReferenceKindAria"] == "the drift reference kind"
    assert en_branch["driftReferenceModelAria"] == "the drift reference model"
    assert en_branch["driftReferenceDatasetAria"] == "the drift reference dataset"
    assert en_branch["driftCurrentDatasetAria"] == "the drift current dataset"

    # the machine tokens stay Latin inside the Persian arias
    assert "x_train" in fa_branch["knnTrainMatrixAria"]
    assert "x_test" in fa_branch["knnTestMatrixAria"]
    assert "kNN" in fa_branch["knnMetricAria"]
    assert "JSON" in fa_branch["boxMetadataAria"]

    # the Persian is real Persian (the ten new values carry
    # Arabic-script characters)
    for key in (
        "knnTrainMatrixAria",
        "knnTestMatrixAria",
        "knnMetricAria",
        "boxMetadataAria",
        "boxRowsAria",
        "boxBridgeDatasetAria",
        "driftReferenceKindAria",
        "driftReferenceModelAria",
        "driftReferenceDatasetAria",
        "driftCurrentDatasetAria",
    ):
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch[key]), key


def test_the_ml_ad_aria_ride_is_pinned() -> None:
    """The r562 aria lane's vitest twin carries the dictionary-aria,
    machine-payload, runtime-switch, and data-guard assertions so the
    ride cannot silently regress to page-local aria literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "ml"
        / "__tests__"
        / "MLApplicabilityDomainAria.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlApplicabilityDomain.knnTrainMatrixAria",
        "en.mlApplicabilityDomain.knnMetricAria",
        "en.mlApplicabilityDomain.boxBridgeDatasetAria",
        "en.mlApplicabilityDomain.driftCurrentDatasetAria",
        "fa.mlApplicabilityDomain.knnTrainMatrixAria",
        "fa.mlApplicabilityDomain.driftReferenceDatasetAria",
        "Object.keys(fa.mlApplicabilityDomain)",
        "1.2 0.4 38.5",
        "euclidean",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
