"""r538 — the Datasets Clean/Standardize stage lane guards (the
``datasetsClean`` branch, the twin, and the ride). Staged by the
completion agent A for the main session to land; expects the main
file's existing ``_read`` / ``_ts_branch`` / ``SRC`` / ``I18N`` /
``FRONTEND`` / ``DATASETS_PAGE`` helpers to be in scope — reused,
never redefined."""


def test_the_datasets_clean_lane_consumes_the_dictionary() -> None:
    """The Datasets page renders its Clean stage — the need-dataset
    pointer, the Standardize workbench (title, SMILES-column label, the
    tautomer/REINVENT4-chain/uncharge checkboxes, the action button with
    its busy label, the provenance note) and the Prepare-endpoint
    workbench (title, the endpoint/unit/output/duplicate labels, the
    auto-detect option, the aria name, the action button with its busy
    label, the two derived-dataset select actions) — through the
    ``datasetsClean`` branch while every machine VALUE (the report
    counts lines, the ops vocabulary, the unit and duplicate-aggregate
    vocabularies, the backend's own column names, the derived dataset
    identities) stays machine — a re-frozen English literal inside the
    clean stage region is a red test."""
    src = _read(DATASETS_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.datasetsClean" in src
    assert "cleanStrings" in src

    # the lookup render sites (one per key of the branch)
    for pin in (
        "cleanStrings.needDataset",
        "cleanStrings.standardizeTitle",
        "cleanStrings.smilesColumnLabel",
        "cleanStrings.tautomerCheck",
        "cleanStrings.chainCheck",
        "cleanStrings.unchargeCheck",
        "cleanStrings.submittingLabel",
        "cleanStrings.standardizeButton",
        "cleanStrings.standardizeNote",
        "cleanStrings.selectDerivedButton",
        "cleanStrings.endpointTitle",
        "cleanStrings.endpointColumnLabel",
        "cleanStrings.endpointAutoOption",
        "cleanStrings.unitLabel",
        "cleanStrings.outputColumnLabel",
        "cleanStrings.outputColumnAria",
        "cleanStrings.duplicateSmilesLabel",
        "cleanStrings.preparingLabel",
        "cleanStrings.prepareButton",
        "cleanStrings.endpointNote",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the r538 close's endpointNote repair (the completion pass caught the
    # concurrent session's frozen note; the main session landed the 20th
    # key + the ride): the paragraph rides the branch and the frozen prose
    # is gone page-wide
    assert "The engine converts the magnitude column" not in src, (
        "the endpoint note re-froze"
    )

    # the machine VALUE stays machine: the engines' own route
    # vocabularies ride the requests verbatim
    assert "await chemistryApi.standardize(selectedId, {" in src, (
        "the standardize request left the page"
    )
    assert 'ops.push("canonical_tautomer")' in src, (
        "the tautomer op literal left the payload builder"
    )
    assert 'ops.push("reinvent")' in src, (
        "the chain op literal left the payload builder"
    )
    assert "column: stdColumn," in src
    assert "neutralize: stdNeutralize," in src
    assert "await datasetsApi.endpoint(selectedId, {" in src, (
        "the endpoint request left the page"
    )
    assert 'value_column: epColumn === "" ? null : epColumn,' in src
    assert "out_col: out," in src
    assert "aggregate: epAggregate," in src
    # the knob vocabularies stay machine (the engine's own lists)
    assert '(["nM", "uM", "µM", "mM", "M", "pM"] as const)' in src, (
        "the unit vocabulary list left the endpoint workbench"
    )
    assert '(["median", "mean", "first", "keep"] as const)' in src, (
        "the duplicate-aggregate vocabulary list left the workbench"
    )
    # the report lines render machine verbatim (never localized)
    assert (
        "{stdReport.counts.n_rows} rows → {stdReport.counts.changed} changed"
        in src
    ), "the standardization counts line left the report lane"
    assert (
        "{epReport.report.rows_in} rows in → {epReport.report.rows_out} out"
        in src
    ), "the endpoint counts line left the report lane"
    assert (
        "derived dataset: {stdReport.dataset.name} ({stdReport.dataset.dataset_id})"
        in src
    ), "the standardization derived-identity line left the report lane"
    assert (
        "derived dataset: {epReport.dataset.name} ({epReport.dataset.dataset_id})"
        in src
    ), "the endpoint derived-identity line left the report lane"
    assert 'kind "standardized" from {stdReport.source_dataset_id}' in src, (
        "the provenance machine phrase left the standardization lane"
    )
    assert (
        'kind &quot;endpoint-prepared&quot; from {epReport.source_dataset_id}'
        in src
    ), "the provenance machine phrase left the endpoint lane"
    assert 'resultLabel="the standardization report"' in src, (
        "the job card's machine result label left the standardization lane"
    )
    assert '<option value="">select…</option>' in src, (
        "the machine placeholder option left the column select"
    )

    # the re-frozen-literal refusals — scoped to the clean stage region
    # slice (the same phrases legitimately live in other stage regions:
    # the descriptor-generation stage keeps its own frozen prose and
    # its own "Select the derived dataset" buttons), so each refusal
    # fails exactly when the literal returns to THIS stage's region
    start = src.index('{stage === "clean" && (')
    end = src.index('{stage === "descriptor-generation" && (')
    clean = src[start:end]
    for literal in (
        "Select a dataset in Inspect to see the loader",
        "arm the standardization action",
        "Standardize — the Clean stage's verb",
        "SMILES column",
        "canonical tautomer pass",
        "REINVENT4 chain",
        "the chain's step 4",
        "the chain&apos;s step 4",
        "Standardize → derived dataset",
        "Prepare → derived dataset",
        "Submitting…",
        "Preparing…",
        "The standardized frame registers",
        "carried in its view",
        "Rows the engine rejects are reported below",
        "Select the derived dataset",
        "Prepare endpoint",
        "the potency engine",
        "Endpoint column",
        "auto-detect (EC50 / IC50 candidates)",
        "Output column",
        "Output column name",
        "Duplicate SMILES",
        ">Unit</span>",
    ):
        assert literal not in clean, (
            f"the literal re-froze into the clean stage region: {literal!r}"
        )


def test_the_datasets_clean_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``datasetsClean`` branch with the
    identical flat key inventory (20 keys — the 19 the concurrent
    session landed + the endpointNote repair the completion pass
    caught); the English values are the
    ride's pre-flight literals verbatim (the frozen anchors); the
    Persian is a real translation with the canonical Latin machine
    tokens (SMILES, REINVENT4, pIC50/pKi, EC50 / IC50) kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "datasetsClean")
    fa_branch = _ts_branch(I18N / "fa.ts", "datasetsClean")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 20

    # the English frozen anchors (the LIVE en values, exact equality)
    assert en_branch["needDataset"] == (
        "Select a dataset in Inspect to see the loader's column policy "
        "and arm the standardization action."
    )
    assert en_branch["standardizeTitle"] == (
        "Standardize — the Clean stage's verb (the REINVENT-style engine)"
    )
    assert en_branch["standardizeNote"] == (
        "The standardized frame registers as a NEW derived dataset "
        "(provenance — source id, column, ops — carried in its view); the "
        "source dataset is never modified. Rows the engine rejects are "
        "reported below, never silently dropped."
    )
    assert en_branch["chainCheck"] == (
        "REINVENT4 chain (fragment → salts → uncharge → cleanup → gates)"
    )
    assert en_branch["endpointAutoOption"] == (
        "auto-detect (EC50 / IC50 candidates)"
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "SMILES" in fa_branch["smilesColumnLabel"], (
        "the SMILES token left the Persian label"
    )
    assert "REINVENT4" in fa_branch["chainCheck"], (
        "the REINVENT4 token left the Persian chain label"
    )
    assert "pIC50/pKi" in fa_branch["endpointTitle"], (
        "the pIC50/pKi token left the Persian endpoint title"
    )
    assert "EC50" in fa_branch["endpointAutoOption"], (
        "the EC50 token left the Persian auto-detect option"
    )
    assert "IC50" in fa_branch["endpointAutoOption"], (
        "the IC50 token left the Persian auto-detect option"
    )
    assert "SMILES" in fa_branch["duplicateSmilesLabel"], (
        "the SMILES token left the Persian duplicate label"
    )

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_datasets_clean_ride_is_pinned() -> None:
    """The Datasets Clean stage lane's vitest twin carries the
    need-dataset, workbench-chrome, click-drive, request-payload,
    busy-label, machine-report, error-path, runtime-switch,
    Persian-from-start, and data-guard assertions so the ride cannot
    silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "datasets"
        / "__tests__"
        / "DatasetsClean.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # request payloads, the machine report lines, the busy pair, the
    # runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.datasetsClean.needDataset",
        "en.datasetsClean.standardizeButton",
        "en.datasetsClean.endpointTitle",
        "en.datasetsClean.outputColumnAria",
        "en.datasetsClean.submittingLabel",
        "fa.datasetsClean.standardizeTitle",
        "fa.datasetsClean.prepareButton",
        "Object.keys(fa.datasetsClean)",
        'expect(chemistryMocks.standardize).toHaveBeenCalledWith("ds-1"',
        'expect(datasetsMocks.endpoint).toHaveBeenCalledWith("ds-1"',
        "canonical_tautomer",
        "REINVENT4",
        "5 rows → 2 changed",
        "4 rows in → 1 out",
        "target pIC50",
        "در حالِ ارسال…",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
