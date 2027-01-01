# part27 Phase 6 (r586 — the placeholder long tail, the thirty-rounds
# firing r562-r591 continuing) — the VERIFICATION-ONLY guards for the
# Datasets page's machine-placeholder lane: the three named candidates
# (placeholder="smiles" ~3500, placeholder="MolWt, LogP" ~3511,
# placeholder="mol_id" ~3538) and the sweep's one extra find
# (placeholder={"CCO\nCCC\nc1ccccc1"} ~2555) are ALL pure VALUE
# examples — machine literals that stay in the page, never dictionary
# keys. Staged for tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND, DATASETS_PAGE already exist
# there (reused, never redefined; DATASETS_PAGE was defined by the
# r539-era datasets lanes); DATASETS_TAIL_TWIN is defined fresh below
# (grep confirmed the name does not exist in the file yet).

DATASETS_TAIL_TWIN = (
    FRONTEND
    / "src"
    / "features"
    / "datasets"
    / "__tests__"
    / "DatasetsTail.i18n.test.tsx"
)


def test_the_datasets_chem_placeholders_stay_machine_in_the_page() -> None:
    """The r586 verification-only lane: the Datasets page's three
    chem-figure placeholders (``smiles``, ``MolWt, LogP``, ``mol_id``)
    and the descriptor-generation direct-SMILES textarea's placeholder
    (``CCO\\nCCC\\nc1ccccc1`` — the sweep's one extra find) are PURE
    VALUE examples — column names from the backend's own tables and
    real SMILES structures, with no prose wrapper around any of them —
    so they stay page-local machine literals by the Phase-6 rule and
    no dictionary key is invented for them; the LABELS around them
    already ride the dictionary branches, the shell's title prop stays
    the machine fallback pageChrome overrides, and the dtype tooltip is
    the backend's own machine value — the page's aria/placeholder/title
    surface is otherwise fully ridden (the sweep found nothing else)."""
    src = _read(DATASETS_PAGE)

    # the four pure-VALUE placeholders stay page-local machine literals
    for machine_pin in (
        'placeholder="smiles"',
        'placeholder="MolWt, LogP"',
        'placeholder="mol_id"',
        'placeholder={"CCO\\nCCC\\nc1ccccc1"}',
    ):
        assert machine_pin in src, (
            f"the machine placeholder literal left the page: {machine_pin}"
        )

    # the shell title prop stays the machine fallback (pageChrome
    # overrides it at runtime — machine by design); the dtype tooltip
    # is the backend's own machine value, never chrome
    assert 'title="Datasets"' in src
    assert 'title={preview.dtypes[column] ?? ""}' in src

    # the surrounding labels ride the dictionary branches (the chrome
    # localizes AROUND the machine values)
    for pin in (
        "vizStrings.chemSmilesLabel",
        "vizStrings.chemColumnsLabel",
        "vizStrings.chemIdColumnLabel",
        "vizStrings.chemSecondDatasetLabel",
        "descriptorStrings.smilesSourceLabel",
        "descriptorStrings.directInputLabel",
    ):
        assert pin in src, f"the label lookup left the page: {pin}"

    # no dictionary key was invented for the machine examples: the
    # branches the labels ride never carry the examples as values
    for branch_name in ("datasetsVisualize", "datasetsDescriptorGeneration"):
        en_branch = _ts_branch(I18N / "en.ts", branch_name)
        for literal in (
            "smiles",
            "MolWt, LogP",
            "mol_id",
            "CCO\nCCC\nc1ccccc1",
        ):
            assert literal not in en_branch.values(), (
                f"{branch_name} invented a key for the machine example: {literal!r}"
            )


def test_the_datasets_chem_placeholder_labels_stay_bilingual() -> None:
    """Both dictionaries keep the label branches the machine
    placeholders sit inside key-for-key bilingual — the English labels
    are the frozen anchors and the Persian labels are real Persian
    with the machine tokens (smiles, similarity-heatmap, SMILES) kept
    Latin inside the Persian prose; the machine placeholder examples
    never became dictionary values on either side."""
    for branch_name in ("datasetsVisualize", "datasetsDescriptorGeneration"):
        en_branch = _ts_branch(I18N / "en.ts", branch_name)
        fa_branch = _ts_branch(I18N / "fa.ts", branch_name)
        assert sorted(en_branch) == sorted(fa_branch), branch_name

    en_viz = _ts_branch(I18N / "en.ts", "datasetsVisualize")
    fa_viz = _ts_branch(I18N / "fa.ts", "datasetsVisualize")
    fa_desc = _ts_branch(I18N / "fa.ts", "datasetsDescriptorGeneration")

    # the frozen English label anchors (the pre-flight literals)
    assert en_viz["chemSmilesLabel"] == "smiles column (similarity-heatmap)"
    assert en_viz["chemColumnsLabel"] == "columns (comma separated, optional)"
    assert en_viz["chemIdColumnLabel"] == "id column (both tables)"

    # the machine tokens stay Latin inside the Persian labels
    assert "smiles" in fa_viz["chemSmilesLabel"]
    assert "similarity-heatmap" in fa_viz["chemSmilesLabel"]
    assert "SMILES" in fa_desc["directInputLabel"]

    # the Persian labels are real Persian
    for key in ("chemSmilesLabel", "chemColumnsLabel", "chemIdColumnLabel"):
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_viz[key]), key

    # the machine placeholder examples never became dictionary values
    for literal in (
        "smiles",
        "MolWt, LogP",
        "mol_id",
        "CCO\nCCC\nc1ccccc1",
    ):
        assert literal not in en_viz.values(), literal
        assert literal not in fa_viz.values(), literal


def test_the_datasets_chem_placeholder_machine_state_is_pinned() -> None:
    """The r586 lane's vitest twin carries the machine-placeholder,
    label-rides-dictionary, request-payload, runtime-switch, and
    data-guard assertions — the machine state under BOTH locales — so
    the machine judgment cannot silently regress into a dictionary
    ride (or a re-frozen prose placeholder)."""
    twin = _read(DATASETS_TAIL_TWIN)
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        'toHaveAttribute("placeholder", "smiles")',
        'toHaveAttribute("placeholder", "MolWt, LogP")',
        'toHaveAttribute("placeholder", "mol_id")',
        'toHaveAttribute("placeholder", "CCO\\nCCC\\nc1ccccc1")',
        "en.datasetsVisualize.chemSmilesLabel",
        "en.datasetsVisualize.chemColumnsLabel",
        "en.datasetsVisualize.chemIdColumnLabel",
        "fa.datasetsVisualize.chemSmilesLabel",
        "fa.datasetsVisualize.chemColumnsLabel",
        "fa.datasetsVisualize.chemIdColumnLabel",
        "en.datasetsDescriptorGeneration.smilesSourceLabel",
        "fa.datasetsDescriptorGeneration.directInputLabel",
        "en.stageVocabulary.datasets",
        "fa.stageVocabulary.datasets",
        "Object.keys(fa.datasetsVisualize)",
        "Object.keys(fa.datasetsDescriptorGeneration)",
        "smilesColumn: \"smiles\"",
        "similarity-heatmap",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
