# part27 Phase 6, wave 1 (round r571) — the DL page's transformer
# card + tune lane aria guards (the aria-label long tail). PURE
# appendable staging block for tests/test_frontend_i18n.py: the
# helpers _read / _ts_branch / SRC / I18N / FRONTEND are the main
# file's own, defined near the top — reused, never redefined. The
# page constant below is fresh (grep-confirmed: no DL_PAGE in the
# main file).


DL_PAGE = SRC / "features" / "dl" / "DLPage.tsx"


def test_the_dl_transformer_tune_aria_consumes_the_dictionary() -> None:
    """The DL page's Configure Model transformer card (the four
    tabular-Transformer knobs) and the Train lane's tune block ride
    the live locale through their regions' own branches — the
    aria-labels moved from page-local literals to lookups on
    ``cfgModelStrings`` (``dlConfigureModel``) and ``trainStrings``
    (``dlTrain``) — while the VISIBLE key labels (d_model (divisible
    by heads), heads, blocks, feedforward) and the route's own
    vocabulary (n_trials, sampler, seed, tpe/random) stay machine —
    a re-frozen English literal in either region is a red test."""
    src = _read(DL_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.dlConfigureModel" in src
    assert "cfgModelStrings" in src
    assert "t.dlTrain" in src
    assert "trainStrings" in src

    # the re-frozen-literal refusals (the pre-flight aria literals
    # that moved to the dictionary)
    assert 'aria-label="transformer d_model"' not in src, (
        "the transformer d_model aria re-froze"
    )
    assert 'aria-label="transformer heads"' not in src, (
        "the transformer heads aria re-froze"
    )
    assert 'aria-label="transformer blocks"' not in src, (
        "the transformer blocks aria re-froze"
    )
    assert 'aria-label="transformer feedforward"' not in src, (
        "the transformer feedforward aria re-froze"
    )
    assert 'aria-label="arm the hyperparameter search"' not in src, (
        "the tune toggle aria re-froze"
    )
    assert 'aria-label="the tune search block"' not in src, (
        "the tune search-block aria re-froze"
    )
    assert 'aria-label="the tune sampler"' not in src, (
        "the tune sampler aria re-froze"
    )

    # the lookup render sites (the four transformer knobs, the tune
    # toggle, the search block, the sampler)
    for pin in (
        "cfgModelStrings.transformerDModelAria",
        "cfgModelStrings.transformerHeadsAria",
        "cfgModelStrings.transformerBlocksAria",
        "cfgModelStrings.transformerFeedforwardAria",
        "trainStrings.tuneToggleAria",
        "trainStrings.searchBlockAria",
        "trainStrings.tuneSamplerAria",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the machine rows stay machine — the transformer card's VISIBLE
    # key labels are the request's own vocabulary, and the tune
    # lane's knob labels + option tokens stay page-local
    assert "d_model (divisible by heads)" in src
    assert "n_trials" in src
    assert '"tpe"' in src and '"random"' in src
    assert "TUNE_SEARCH_SAMPLE" in src


def test_the_dl_transformer_tune_aria_branch_is_bilingual() -> None:
    """Both dictionaries carry the extended ``dlConfigureModel`` and
    ``dlTrain`` branches with the identical flat key inventory (9
    and 15 keys); the English values are the pre-flight aria
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (d_model/heads/blocks/
    feedforward, tune) kept Latin inside the Persian aria prose."""
    for branch_name, expected_len in (("dlConfigureModel", 9), ("dlTrain", 15)):
        en_branch = _ts_branch(I18N / "en.ts", branch_name)
        fa_branch = _ts_branch(I18N / "fa.ts", branch_name)

        assert sorted(en_branch) == sorted(fa_branch), branch_name
        assert len(en_branch) == expected_len, branch_name

    en_cfg = _ts_branch(I18N / "en.ts", "dlConfigureModel")
    fa_cfg = _ts_branch(I18N / "fa.ts", "dlConfigureModel")
    en_train = _ts_branch(I18N / "en.ts", "dlTrain")
    fa_train = _ts_branch(I18N / "fa.ts", "dlTrain")

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_cfg["transformerDModelAria"] == "transformer d_model"
    assert en_cfg["transformerHeadsAria"] == "transformer heads"
    assert en_cfg["transformerBlocksAria"] == "transformer blocks"
    assert en_cfg["transformerFeedforwardAria"] == "transformer feedforward"
    assert en_train["tuneToggleAria"] == "arm the hyperparameter search"
    assert en_train["searchBlockAria"] == "the tune search block"
    assert en_train["tuneSamplerAria"] == "the tune sampler"

    # the machine tokens stay Latin inside the Persian aria prose
    assert "d_model" in fa_cfg["transformerDModelAria"]
    assert "heads" in fa_cfg["transformerHeadsAria"]
    assert "blocks" in fa_cfg["transformerBlocksAria"]
    assert "feedforward" in fa_cfg["transformerFeedforwardAria"]
    assert "tune" in fa_train["searchBlockAria"]
    assert "tune" in fa_train["tuneSamplerAria"]

    # the Persian values are real Persian (every new value carries
    # Arabic-script characters)
    for value in (
        fa_cfg["transformerDModelAria"],
        fa_cfg["transformerHeadsAria"],
        fa_cfg["transformerBlocksAria"],
        fa_cfg["transformerFeedforwardAria"],
        fa_train["tuneToggleAria"],
        fa_train["searchBlockAria"],
        fa_train["tuneSamplerAria"],
    ):
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), value


def test_the_dl_transformer_tune_aria_ride_is_pinned() -> None:
    """The transformer + tune lanes' vitest twin carries the
    frozen-anchor, machine-row, runtime-switch, Persian-from-start,
    and data-guard assertions so the aria ride cannot silently
    regress to page-local literals."""
    twin = _read(
        SRC / "features" / "dl" / "__tests__"
        / "DLTransformerTuneAria.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.dlConfigureModel.transformerDModelAria",
        "en.dlConfigureModel.transformerFeedforwardAria",
        "fa.dlConfigureModel.transformerDModelAria",
        "en.dlTrain.tuneToggleAria",
        "fa.dlTrain.tuneSamplerAria",
        "Object.keys(fa.dlConfigureModel)",
        "Object.keys(fa.dlTrain)",
        "d_model (divisible by heads)",
        "tabular_transformer_classifier",
        '"learning_rate"',
        '"tpe"',
        "جست‌وجویِ ابرپارامترها",
        "7 · آموزش",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
