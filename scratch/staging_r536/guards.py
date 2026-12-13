# ---------------------------------------------------------------------------
# part27 Phase 6, r536 — the ML page-body's AD-method catalog annex lane
# (the thirty-rounds firing continuing, the fifth lane of the batch
# closing the ML page's annex long tail): the applicability-domain
# method catalog card over GET /api/v1/applicability-domain/catalog
# (the r426 connect-up) rides the live locale through the
# ``mlAdMethodCatalog`` branch (the FeatureChips precedent: the
# component itself binds the dictionary, so the MLPage mount at the
# ``ad-method-catalog`` stage needs no change). (Staged for the
# tests/test_frontend_i18n.py merge — the constants _read/_ts_branch/
# SRC/I18N/FRONTEND/ML_PAGE are the main file's own, defined near the
# top.)

AD_METHOD_CATALOG_LANE = SRC / "features" / "ml" / "AdCatalogLane.tsx"


def test_the_ml_ad_method_catalog_lane_consumes_the_dictionary() -> None:
    """The ML page's AD-method catalog annex lane — the applicability-
    domain method catalog card over GET /api/v1/applicability-domain/
    catalog (the r426 connect-up) — rides the live dictionary through
    the component's OWN ``mlAdMethodCatalog`` binding (the FeatureChips
    precedent): the card's title and description, the read button with
    its busy label, the table's aria-label with its three column
    headers, the two column-list captions, and the busy/empty states
    localize while every registry VALUE — the method entry point names,
    the engine names, the default parameter keys, the result and
    williams column names, the backend's own error string — stays
    machine — a re-frozen English literal in the component is a red
    test."""
    src = _read(AD_METHOD_CATALOG_LANE)
    page = _read(ML_PAGE)

    assert "useTranslation" in src, "the component left the binding"
    assert "t.mlAdMethodCatalog" in src
    assert "adMethodCatalogStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert '"The applicability-domain method catalog"' not in src, (
        "the card title re-froze"
    )
    assert "The registry&rsquo;s own answer" not in src, (
        "the card description re-froze (the entity form)"
    )
    assert "The registry’s own answer" not in src, (
        "the card description re-froze (the normalized form)"
    )
    assert '"Reading…"' not in src, "the busy button label re-froze"
    assert '"Read the catalog"' not in src, "the idle button label re-froze"
    assert '"The AD entry points"' not in src, "the table aria-label re-froze"
    assert '"Entry point"' not in src, "the entry-point header re-froze"
    assert '"Backend engine"' not in src, "the backend-engine header re-froze"
    assert '"Defaults"' not in src, "the defaults header re-froze"
    assert '"Shared result columns"' not in src, (
        "the result-columns caption re-froze"
    )
    assert '"Williams plot columns"' not in src, (
        "the williams-columns caption re-froze"
    )
    assert '"Reading the AD catalog…"' not in src, "the busy state re-froze"
    assert "Read the catalog to see the four analyze lanes" not in src, (
        "the empty state re-froze"
    )
    # the lookup render sites (the title, the description, the button
    # pair, the table label, the headers, the captions, the states)
    for pin in (
        "adMethodCatalogStrings.title",
        "adMethodCatalogStrings.description",
        "adMethodCatalogStrings.readButton",
        "adMethodCatalogStrings.readingLabel",
        "adMethodCatalogStrings.tableLabel",
        "adMethodCatalogStrings.headerEntryPoint",
        "adMethodCatalogStrings.headerBackendEngine",
        "adMethodCatalogStrings.headerDefaults",
        "adMethodCatalogStrings.resultColumnsLabel",
        "adMethodCatalogStrings.williamsColumnsLabel",
        "adMethodCatalogStrings.busyState",
        "adMethodCatalogStrings.emptyState",
    ):
        assert pin in src, f"the lane lookup left the component: {pin}"
    # the ML page still mounts the lane at its own stage (the component
    # itself owns the dictionary ride — the page needs no wiring)
    assert "<AdCatalogLane />" in page
    assert 'stage === "ad-method-catalog"' in page
    # the machine rows stay machine — the registry's own answer rides
    # verbatim: the method entry point names, the engine names, the
    # default parameter keys (through the lane's own defaults
    # renderer), and the joined result/williams column lists
    assert "mlApi.adCatalog()" in src
    assert "{entry.route}" in src
    assert "{entry.backend}" in src
    assert "{describeDefaults(entry.defaults)}" in src
    assert 'catalog.resultColumns.join(" · ")' in src
    assert 'catalog.williamsColumns.join(" · ")' in src
    # the backend's own error string stays machine (rendered verbatim)
    assert "{error}" in src


def test_the_ml_ad_method_catalog_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlAdMethodCatalog`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors — the JSX &rsquo; entity
    normalized to the rendered ’); the Persian is a real translation
    with the machine tokens (AD, Williams) kept Latin inside the
    Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlAdMethodCatalog")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlAdMethodCatalog")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 12

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &rsquo; renders ’)
    assert en_branch["title"] == "The applicability-domain method catalog"
    assert en_branch["description"] == (
        "The registry’s own answer — the four AD entry points with their "
        "backend engines and default parameters, the shared result columns "
        "and the Williams plot’s own columns. The AD cards’ method pickers "
        "above are checked against this, never the other way round."
    )
    assert en_branch["readButton"] == "Read the catalog"
    assert en_branch["readingLabel"] == "Reading…"
    assert en_branch["tableLabel"] == "The AD entry points"
    assert en_branch["headerEntryPoint"] == "Entry point"
    assert en_branch["headerBackendEngine"] == "Backend engine"
    assert en_branch["headerDefaults"] == "Defaults"
    assert en_branch["resultColumnsLabel"] == "Shared result columns"
    assert en_branch["williamsColumnsLabel"] == "Williams plot columns"
    assert en_branch["busyState"] == "Reading the AD catalog…"
    assert en_branch["emptyState"] == (
        "Read the catalog to see the four analyze lanes’ live registry "
        "answer (routes, engines, defaults, result columns)."
    )

    # the machine tokens stay Latin inside the Persian prose
    for token in ("AD", "Williams"):
        assert token in fa_branch["description"], token
    assert "Williams" in fa_branch["williamsColumnsLabel"]
    for key in ("tableLabel", "busyState"):
        assert "AD" in fa_branch[key], key

    # the Persian title mirrors the flight-4 stage vocabulary's own
    # label for the stage (one lane, one rendering, both places)
    assert fa_branch["title"] == "کاتالوگِ روش‌های دامنهٔ کاربرد"

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_ad_method_catalog_ride_is_pinned() -> None:
    """The ML AD-method catalog lane's vitest twin carries the frozen-
    anchor, runtime-switch, machine-row, read-drive, busy-label,
    error-path, Persian-from-start, and data-guard assertions so the
    ride cannot silently regress to component-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLAdMethodCatalog.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine rows, the runtime switch, the read drive, the busy
    # label, the error path, the data guards)
    for pin in (
        "en.mlAdMethodCatalog.title",
        "en.mlAdMethodCatalog.description",
        "fa.mlAdMethodCatalog.headerEntryPoint",
        "fa.mlAdMethodCatalog.emptyState",
        "Object.keys(fa.mlAdMethodCatalog)",
        "knn_applicability_domain",
        "/leverage-williams",
        "residual_limit=3 · figure=false",
        "name · leverage · std_residual · inside",
        "ad catalog: entry_points is not an array",
        "کاتالوگِ روش‌های دامنهٔ کاربرد",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
