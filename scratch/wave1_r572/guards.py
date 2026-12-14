# part27 Phase 6, wave 1 (round r572) — the DL page's export /
# efficiency sub-cards + graph annex aria guards (the aria-label long
# tail). PURE appendable staging block for tests/test_frontend_i18n.py:
# the helpers _read / _ts_branch / SRC / I18N / FRONTEND are the main
# file's own, defined near the top — reused, never redefined. The
# page constant below matches the r571 lane's staging (identical
# value — a re-assignment is a no-op if both blocks land).


DL_PAGE = SRC / "features" / "dl" / "DLPage.tsx"


def test_the_dl_export_efficiency_gnn_aria_consumes_the_dictionary() -> None:
    """The DL page's Save Checkpoint / Export stage (the export
    sub-card's source select, the efficiency sub-card's mode and
    pruning-scope selects) and the graph annex's train card (the
    source/conv/pool selects) ride the live locale through their
    regions' own branches — the aria-labels moved from page-local
    literals to lookups on ``saveStrings`` (``dlSaveCheckpoint``)
    and ``gnnStrings`` (``dlGnn``) — while the option tokens
    (predictions/evaluation, csv/tsv/xlsx, quantize_int8/
    quantize_nf4/prune, local/global, the conv/pool vocabularies)
    and the VISIBLE route-vocabulary labels stay machine — a
    re-frozen English literal in either region is a red test."""
    src = _read(DL_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.dlSaveCheckpoint" in src
    assert "saveStrings" in src
    assert "t.dlGnn" in src
    assert "gnnStrings" in src

    # the re-frozen-literal refusals (the pre-flight aria literals
    # that moved to the dictionary)
    assert 'aria-label="export source"' not in src, (
        "the export-source aria re-froze"
    )
    assert 'aria-label="the efficiency mode"' not in src, (
        "the efficiency-mode aria re-froze"
    )
    assert 'aria-label="the pruning scope"' not in src, (
        "the pruning-scope aria re-froze"
    )
    assert 'aria-label="gnn source"' not in src, (
        "the gnn source aria re-froze"
    )
    assert 'aria-label="gnn conv"' not in src, (
        "the gnn conv aria re-froze"
    )
    assert 'aria-label="gnn pool"' not in src, (
        "the gnn pool aria re-froze"
    )

    # the lookup render sites (the export select, the efficiency
    # mode select, the pruning-scope select, the annex's three)
    for pin in (
        "saveStrings.exportSourceAria",
        "saveStrings.efficiencyModeAria",
        "saveStrings.pruningScopeAria",
        "gnnStrings.gnnSourceAria",
        "gnnStrings.gnnConvAria",
        "gnnStrings.gnnPoolAria",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the stage gating carries the ride (the save/export stage and
    # the annex's own stage id)
    assert 'stage === "save-checkpoint"' in src
    assert 'stage === "graph-neural-network"' in src

    # the machine rows stay machine — the option tokens are the
    # route's own vocabulary and the conv/pool catalog fallbacks
    # stay the backend's own CONV_NAMES / POOL_NAMES
    assert '"quantize_int8"' in src and '"quantize_nf4"' in src and '"prune"' in src
    assert '"local"' in src and '"global"' in src
    assert '"gcn", "sage", "gin", "gat", "edge"' in src
    assert '"mean", "sum", "max", "topk", "sag"' in src


def test_the_dl_export_efficiency_gnn_aria_branch_is_bilingual() -> None:
    """Both dictionaries carry the extended ``dlSaveCheckpoint``
    branch with the identical flat key inventory (35 keys); the
    ``dlGnn`` branch's six wave-1 aria keys are asserted by their
    anchors (the branch's full inventory length is pinned by the
    r573 lane's guard — the same firing extends ``dlGnn`` further).
    The English values are the pre-flight aria literals verbatim
    (the frozen anchors); the Persian is a real translation with
    the machine tokens (GNN, conv, pool) kept Latin inside the
    Persian aria prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dlSaveCheckpoint")
    fa_branch = _ts_branch(I18N / "fa.ts", "dlSaveCheckpoint")

    assert sorted(en_branch) == sorted(fa_branch)
    assert len(en_branch) == 35

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["exportSourceAria"] == "export source"
    assert en_branch["efficiencyModeAria"] == "the efficiency mode"
    assert en_branch["pruningScopeAria"] == "the pruning scope"

    # the Persian values are real Persian
    for key in ("exportSourceAria", "efficiencyModeAria", "pruningScopeAria"):
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch[key]), key

    # the graph annex's trio rides the same contract on ``dlGnn``
    # (the six wave-1 keys' anchors — the r573 lane pins the full
    # inventory)
    en_gnn = _ts_branch(I18N / "en.ts", "dlGnn")
    fa_gnn = _ts_branch(I18N / "fa.ts", "dlGnn")
    assert sorted(en_gnn) == sorted(fa_gnn)
    assert en_gnn["gnnSourceAria"] == "gnn source"
    assert en_gnn["gnnConvAria"] == "gnn conv"
    assert en_gnn["gnnPoolAria"] == "gnn pool"

    # the machine tokens stay Latin inside the Persian aria prose
    for token in ("GNN", "conv", "pool"):
        assert token in fa_gnn["gnnConvAria"], token
        assert token in fa_gnn["gnnPoolAria"], token
    assert "GNN" in fa_gnn["gnnSourceAria"]

    # the Persian values are real Persian
    for key in ("gnnSourceAria", "gnnConvAria", "gnnPoolAria"):
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_gnn[key]), key


def test_the_dl_export_efficiency_gnn_aria_ride_is_pinned() -> None:
    """The export/efficiency + graph annex lanes' vitest twin carries
    the frozen-anchor, machine-row, prune-flip, runtime-switch,
    Persian-from-start, and data-guard assertions so the aria ride
    cannot silently regress to page-local literals."""
    twin = _read(
        SRC / "features" / "dl" / "__tests__"
        / "DLExportEfficiencyGnnAria.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.dlSaveCheckpoint.exportSourceAria",
        "en.dlSaveCheckpoint.efficiencyModeAria",
        "en.dlSaveCheckpoint.pruningScopeAria",
        "fa.dlSaveCheckpoint.exportSourceAria",
        "en.dlGnn.gnnSourceAria",
        "fa.dlGnn.gnnConvAria",
        "fa.dlGnn.gnnPoolAria",
        "Object.keys(fa.dlSaveCheckpoint)",
        "Object.keys(fa.dlGnn)",
        "quantize_int8",
        "quantize_nf4",
        '"gcn", "sage", "gin", "gat", "edge"',
        "12 · GNN / MPNN — مسیرِ گراف",
        "11 · ذخیرهٔ نقطهٔ بازگشت / برون‌ریزی",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
