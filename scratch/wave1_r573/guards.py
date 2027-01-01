# part27 Phase 6, wave 1 (round r573) — the DL page's explain /
# molecular / convolutional / representation annex aria guards plus
# the page-wide error-banner prefix (the aria-label long tail). PURE
# appendable staging block for tests/test_frontend_i18n.py: the
# helpers _read / _ts_branch / SRC / I18N / FRONTEND are the main
# file's own, defined near the top — reused, never redefined. The
# page constant below matches the r571/r572 lanes' staging
# (identical value — a re-assignment is a no-op if several blocks
# land).


DL_PAGE = SRC / "features" / "dl" / "DLPage.tsx"


def test_the_dl_explain_molecular_cnn_ae_aria_consumes_the_dictionary() -> None:
    """The DL page's explain sub-lane (the method select, the graphs
    textarea, the two prose-carrying knob labels), the molecular
    annex's three selects/textarea, the convolutional annex's two
    selects, the representation annex's latent-dim input, the
    sequence result card's artifacts title, and the page-wide
    error banner's prefix ride the live locale through their
    regions' own branches (``dlGnn`` / ``dlMpnn`` / ``dlSequence`` /
    ``dlAutoencoder`` / ``dlSelectDataset`` — the banner rides the
    page's entry lane, the datasetsImport.requestFailedPrefix
    precedent) — while the pure route-vocabulary labels (method,
    top_k, seed, hidden, depth, epochs, lr), the pure-VALUE
    placeholders (argmax, [0, 1], the JSON sample shapes, the
    SMILES sample), and the backend's own error string stay
    machine — a re-frozen English literal in any of these regions
    is a red test."""
    src = _read(DL_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    for binding in (
        "t.dlGnn",
        "t.dlMpnn",
        "t.dlSequence",
        "t.dlAutoencoder",
        "t.dlSelectDataset",
    ):
        assert binding in src, f"the page left the binding: {binding}"

    # the re-frozen-literal refusals (the pre-flight aria/label/
    # title literals that moved to the dictionary)
    assert 'aria-label="the explain method"' not in src, (
        "the explain-method aria re-froze"
    )
    assert 'aria-label="the graphs to explain"' not in src, (
        "the graphs-to-explain aria re-froze"
    )
    assert "iters (optimizer methods)" not in src, (
        "the iters knob label re-froze"
    )
    assert "labels (pgexplainer only — JSON list)" not in src, (
        "the labels knob label re-froze"
    )
    assert 'aria-label="the molecular lane\'s dataset"' not in src, (
        "the molecular dataset aria re-froze"
    )
    assert 'aria-label="the SMILES column"' not in src, (
        "the SMILES-column aria re-froze"
    )
    assert 'aria-label="the SMILES to predict"' not in src, (
        "the SMILES-to-predict aria re-froze"
    )
    assert 'aria-label="cnn source"' not in src, (
        "the cnn source aria re-froze"
    )
    assert 'aria-label="cnn task"' not in src, (
        "the cnn task aria re-froze"
    )
    assert 'aria-label="autoencoder latent dim"' not in src, (
        "the autoencoder latent-dim aria re-froze"
    )
    assert '"Deep-learning workflow artifacts"' not in src, (
        "the artifacts title re-froze"
    )
    assert '"Request failed:"' not in src, (
        "the error banner prefix re-froze"
    )

    # the lookup render sites (the explain sub-lane, the molecular
    # annex, the convolutional annex, the representation annex, the
    # result card's title, the banner's prefix)
    for pin in (
        "gnnStrings.explainMethodAria",
        "gnnStrings.graphsToExplainAria",
        "gnnStrings.itersLabel",
        "gnnStrings.labelsInputLabel",
        "mpnnStrings.molecularDatasetAria",
        "mpnnStrings.smilesColumnAria",
        "mpnnStrings.smilesPredictAria",
        "seqStrings.cnnSourceAria",
        "seqStrings.cnnTaskAria",
        "aeStrings.latentDimAria",
        "t.dlSequence.workflowArtifactsTitle",
        "t.dlSelectDataset.requestFailedPrefix",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the pure-VALUE placeholders stay machine (never dictionary
    # chrome) and the bare route-vocabulary labels stand page-local
    assert 'placeholder="argmax"' in src
    assert 'placeholder="[0, 1]"' in src
    assert 'placeholder={"CCO\\nCCN\\nc1ccccc1"}' in src
    assert 'placeholder=\'{"graphs"' in src

    # the banner's message stays the machine error string (the
    # prefix is the only localized chrome)
    assert "message={" in src or "{message}" in src

    # the stage gating carries the ride (the four annex stages)
    for stage in (
        '"graph-neural-network"',
        '"directed-mpnn"',
        '"sequence-cnn"',
        '"tabular-autoencoder"',
    ):
        assert stage in src


def test_the_dl_explain_molecular_cnn_ae_aria_branch_is_bilingual() -> None:
    """Both dictionaries carry the five extended branches with the
    identical flat key inventories — ``dlGnn`` 43 (36 + this lane's
    four explain keys + the r572 lane's three aria keys),
    ``dlMpnn`` 25, ``dlSequence`` 28, ``dlAutoencoder`` 16, and
    ``dlSelectDataset`` 4 — the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (pgexplainer, iters,
    SMILES, CNN, JSON) kept Latin inside the Persian prose."""
    for branch_name, expected_len in (
        ("dlGnn", 43),
        ("dlMpnn", 25),
        ("dlSequence", 28),
        ("dlAutoencoder", 16),
        ("dlSelectDataset", 4),
    ):
        en_branch = _ts_branch(I18N / "en.ts", branch_name)
        fa_branch = _ts_branch(I18N / "fa.ts", branch_name)

        assert sorted(en_branch) == sorted(fa_branch), branch_name
        assert len(en_branch) == expected_len, branch_name

    en_gnn = _ts_branch(I18N / "en.ts", "dlGnn")
    fa_gnn = _ts_branch(I18N / "fa.ts", "dlGnn")
    en_mpnn = _ts_branch(I18N / "en.ts", "dlMpnn")
    fa_mpnn = _ts_branch(I18N / "fa.ts", "dlMpnn")
    en_seq = _ts_branch(I18N / "en.ts", "dlSequence")
    fa_seq = _ts_branch(I18N / "fa.ts", "dlSequence")
    en_ae = _ts_branch(I18N / "en.ts", "dlAutoencoder")
    fa_ae = _ts_branch(I18N / "fa.ts", "dlAutoencoder")
    en_select = _ts_branch(I18N / "en.ts", "dlSelectDataset")
    fa_select = _ts_branch(I18N / "fa.ts", "dlSelectDataset")

    # the English frozen anchors (the pre-flight literals verbatim —
    # the JSX &apos; entity renders the apostrophe)
    assert en_gnn["explainMethodAria"] == "the explain method"
    assert en_gnn["graphsToExplainAria"] == "the graphs to explain"
    assert en_gnn["itersLabel"] == "iters (optimizer methods)"
    assert en_gnn["labelsInputLabel"] == "labels (pgexplainer only — JSON list)"
    assert en_mpnn["molecularDatasetAria"] == "the molecular lane's dataset"
    assert en_mpnn["smilesColumnAria"] == "the SMILES column"
    assert en_mpnn["smilesPredictAria"] == "the SMILES to predict"
    assert en_seq["cnnSourceAria"] == "cnn source"
    assert en_seq["cnnTaskAria"] == "cnn task"
    assert en_seq["workflowArtifactsTitle"] == "Deep-learning workflow artifacts"
    assert en_ae["latentDimAria"] == "autoencoder latent dim"
    assert en_select["requestFailedPrefix"] == "Request failed:"

    # the machine tokens stay Latin inside the Persian prose
    assert "iters" in fa_gnn["itersLabel"]
    assert "labels" in fa_gnn["labelsInputLabel"]
    assert "pgexplainer" in fa_gnn["labelsInputLabel"]
    assert "JSON" in fa_gnn["labelsInputLabel"]
    assert "SMILES" in fa_mpnn["smilesColumnAria"]
    assert "SMILES" in fa_mpnn["smilesPredictAria"]
    assert "CNN" in fa_seq["cnnSourceAria"]
    assert "CNN" in fa_seq["cnnTaskAria"]

    # the Persian values are real Persian (every new value carries
    # Arabic-script characters)
    for value in (
        fa_gnn["explainMethodAria"],
        fa_gnn["graphsToExplainAria"],
        fa_gnn["itersLabel"],
        fa_gnn["labelsInputLabel"],
        fa_mpnn["molecularDatasetAria"],
        fa_mpnn["smilesColumnAria"],
        fa_mpnn["smilesPredictAria"],
        fa_seq["cnnSourceAria"],
        fa_seq["cnnTaskAria"],
        fa_seq["workflowArtifactsTitle"],
        fa_ae["latentDimAria"],
        fa_select["requestFailedPrefix"],
    ):
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), value


def test_the_dl_explain_molecular_cnn_ae_aria_ride_is_pinned() -> None:
    """The explain/molecular/cnn/autoencoder lanes' vitest twin
    carries the frozen-anchor, machine-row, error-banner,
    train-drive, runtime-switch, and data-guard assertions so the
    aria ride cannot silently regress to page-local literals."""
    twin = _read(
        SRC / "features" / "dl" / "__tests__"
        / "DLExplainMolecularCnnAeAria.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.dlGnn.explainMethodAria",
        "fa.dlGnn.graphsToExplainAria",
        "en.dlMpnn.molecularDatasetAria",
        "fa.dlMpnn.smilesPredictAria",
        "en.dlSequence.cnnSourceAria",
        "fa.dlSequence.cnnTaskAria",
        "en.dlSequence.workflowArtifactsTitle",
        "en.dlAutoencoder.latentDimAria",
        "en.dlSelectDataset.requestFailedPrefix",
        "fa.dlSelectDataset.requestFailedPrefix",
        "Object.keys(fa.dlGnn)",
        "Object.keys(fa.dlMpnn)",
        "Object.keys(fa.dlSequence)",
        "Object.keys(fa.dlAutoencoder)",
        "Object.keys(fa.dlSelectDataset)",
        "gnnexplainer",
        "subgraphx",
        "argmax",
        "CCO\\nCCN\\nc1ccccc1",
        "view failed: engine offline",
        "درخواست شکست خورد:",
        "13 · D-MPNN — مسیرِ مولکولی",
        "getSettingsStore().update({ language: \"fa\" })",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
