# part27 Phase 6 (r579 — the thirty-rounds firing continuing, the runs
# lineage's own lane) — the guards for the Experiment log card's NEW
# ``runLineage`` branch: the card header (the title, the description,
# the counted-noun count phrase, the run-count aria, the refresh aria),
# the lineage table (the aria, the sr-only bulk column + its visible
# twin, the seven column headers, the row-aria + checkbox-aria
# templates, the busy/empty states, the note), the §15.2 record's nine
# section titles + row labels + boolean words + the n_jobs template +
# the honest no-artifact state, the G-9 environment-card lane, the G-7
# comparison lane, the trash lane, and the error banner's prefix.
#
# PURE APPEND to tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND already exist there (defined
# near its top), and the RUN_LINEAGE constant (COMPONENTS / "runs" /
# "RunLineage.tsx") is already defined at the r488 bulk-bar guards —
# reused as-is, never redefined here.


def test_the_run_lineage_lane_consumes_the_dictionary() -> None:
    """The runs lineage card (part16 §15.2, the Compare stage's query
    surface) rides its whole chrome through the NEW ``runLineage``
    branch — the card header, the table's aria + headers, the row-aria
    templates, the busy/empty states, the §15.2 record's nine section
    titles + row labels, the G-9 lane, the G-7 lane, the trash lane,
    and the error banner's prefix — while every machine VALUE (the run
    ids, states, modes, timestamps, metric numbers, the backend's error
    payloads, notices and comparison rows, the record's lowercase
    field-name labels, the sync-mode and unclamped fallbacks, the G-9
    card's own field vocabulary) stays machine — a re-frozen English
    literal in the component is a red test."""
    src = _read(RUN_LINEAGE)
    assert "useTranslation" in src, "the card left the binding"
    assert "t.runLineage" in src, "the card left the branch lookup"
    assert "const strings = t.runLineage" in src, (
        "the lane var left the component top"
    )

    # the lookup render sites — one pin per key of the branch (89)
    for pin in (
        "strings.requestFailedPrefix",
        "strings.cardTitle",
        "strings.cardDescription",
        "strings.runCountAria",
        "strings.runsCountNoun",
        "strings.refreshAria",
        "strings.loadingLogState",
        "strings.loadingRecordState",
        "strings.emptyState",
        "strings.tableAria",
        "strings.selectBulkColumnSr",
        "strings.bulkColumn",
        "strings.headerStatus",
        "strings.headerModel",
        "strings.headerDataset",
        "strings.headerCvMean",
        "strings.headerMode",
        "strings.headerSeed",
        "strings.headerCreated",
        "strings.runRowAriaTemplate",
        "strings.selectRunAriaTemplate",
        "strings.tableNote",
        "strings.datasetLineageTitle",
        "strings.algorithmTitle",
        "strings.preprocessingTitle",
        "strings.hyperparametersTitle",
        "strings.crossValidationTitle",
        "strings.evaluationTitle",
        "strings.modelArtifactTitle",
        "strings.environmentTitle",
        "strings.jobReferenceTitle",
        "strings.labelName",
        "strings.labelShape",
        "strings.labelTarget",
        "strings.labelSourceFile",
        "strings.labelSize",
        "strings.labelFeatures",
        "strings.labelCreated",
        "strings.labelTask",
        "strings.labelToolkit",
        "strings.labelEnabled",
        "strings.labelTuned",
        "strings.labelRandomSeed",
        "strings.labelFolds",
        "strings.labelTuning",
        "strings.labelParallelism",
        "strings.labelCvMean",
        "strings.labelCvStd",
        "strings.labelCvScores",
        "strings.labelPrimaryMetric",
        "strings.labelTrainRows",
        "strings.labelFitSeconds",
        "strings.labelFetch",
        "strings.labelPython",
        "strings.labelPlatform",
        "strings.labelMachine",
        "strings.labelJob",
        "strings.labelHistory",
        "strings.onWord",
        "strings.offWord",
        "strings.yesWord",
        "strings.noWord",
        "strings.nJobsTemplate",
        "strings.noArtifactState",
        "strings.envCardTitle",
        "strings.envCardDescription",
        "strings.readEnvCardAriaTemplate",
        "strings.readEnvCardButton",
        "strings.readingEnvCardLabel",
        "strings.compareSelectedNoteTemplate",
        "strings.compareButtonAria",
        "strings.compareButton",
        "strings.comparingLabel",
        "strings.comparisonTableAria",
        "strings.comparisonSummaryTemplate",
        "strings.comparisonDatasetPrefixTemplate",
        "strings.comparisonDatasetTargetTemplate",
        "strings.bestCvMeanChip",
        "strings.comparisonHeaderRun",
        "strings.comparisonHeaderModel",
        "strings.comparisonHeaderCvMeanStd",
        "strings.comparisonHeaderSeed",
        "strings.comparisonHeaderTuned",
        "strings.trashHeadingTemplate",
        "strings.analysisResultNoun",
        "strings.trashDescription",
        "strings.restoreModeButton",
        "strings.purgeModeButton",
        "strings.selectTrashRunAriaTemplate",
    ):
        assert pin in src, f"the lane lookup left the card: {pin}"

    # the counted-noun machinery (the r490 BulkActionBar precedent):
    # the machine count rides the slot, the noun's morphology rides
    # the locale through countedNoun
    assert "countedNoun(locale, strings.runsCountNoun, count)" in src, (
        "the count phrase left the counted-noun machinery"
    )
    assert (
        "countedNoun(locale, strings.analysisResultNoun, trash.length)" in src
    ), "the trash heading left the counted-noun machinery"

    # the re-frozen-literal refusals (the pre-flight literals that
    # moved into the dictionary — each was unique to this card)
    for refusal in (
        '"Request failed:"',
        '"Experiment log"',
        "Every training run's lineage record",
        '"run count"',
        'aria-label="refresh the experiment log"',
        '"loading the experiment log…"',
        '"loading the run record…"',
        '"No runs recorded yet',
        '"Experiment runs"',
        '"Select for bulk actions"',
        '"Bulk"',
        '"Status"',
        '"Model"',
        '"Dataset"',
        '"CV mean"',
        '"Mode"',
        '"Seed"',
        '"Created"',
        'aria-label={`run ${run.run_id}`}',
        'aria-label={`Select run ${run.run_id} for bulk actions`}',
        'aria-label={`Select trashed run ${run.run_id}`}',
        'aria-label={`Read the environment card for run ${runId}`}',
        'aria-label="The G-7 run comparison"',
        'aria-label="Compare the selected runs through the G-7 lane"',
        '"Dataset lineage"',
        '"Algorithm"',
        '"Preprocessing"',
        '"Hyperparameters"',
        '"Cross-validation"',
        '"Evaluation"',
        '"Model artifact"',
        '"Environment"',
        '"Job reference"',
        '"Name"',
        '"Shape"',
        '"Target"',
        '"Source file"',
        '"Size"',
        '"Features"',
        '"Task"',
        '"Toolkit"',
        '"Enabled"',
        '"Tuned"',
        '"Random seed"',
        '"Folds"',
        '"Tuning"',
        '"Parallelism"',
        '"CV std"',
        '"CV scores"',
        '"Primary metric"',
        '"Train rows"',
        '"Fit seconds"',
        '"Fetch"',
        '"Python"',
        '"Platform"',
        '"Machine"',
        '"Job"',
        '"History"',
        '"on" : "off"',
        '"yes" : "no"',
        "requested →",
        '"No model artifact — the run never produced one (never invented)."',
        '"The G-9 environment card"',
        "GET /api/v1/runs/&#123;run_id&#125;/environment-card",
        '"Reading…"',
        '"Read the card"',
        "Compare the selected ({bulkSelected.length}/8)",
        '"Comparing…"',
        '"Compare the selected"',
        "{comparison.runs.length} runs · task",
        " · target ${comparison.dataset_target}",
        '"best cv mean"',
        '">run</th>',
        '">model</th>',
        '">cv mean ± std</th>',
        '">seed</th>',
        '">tuned</th>',
        "The lineage table (newest first)",
        "Trash — {trash.length} analysis result",
        '"Restore mode"',
        '"Permanently-delete mode"',
        "Bulk-deleted runs stay here",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"

    # the machine VALUE stays machine — the record's lowercase
    # field-name labels, the sync-mode and unclamped fallback
    # vocabularies, the G-9 card's own field vocabulary and its
    # honest-absence markers, the run states, and the backend's own
    # payloads render verbatim, page-local
    for machine_pin in (
        'label="n_jobs"',
        'label="model_id"',
        "{run.hyperparameters.requested}",
        "{run.hyperparameters.best_params}",
        'run.job_id ?? "sync mode"',
        '?? "unclamped"',
        "{run.status}",
        "{run.run_id}",
        "{run.model_name}",
        "{run.dataset.source_filename}",
        "{comparison.notice}",
        "{comparison.metric_semantics}",
        '"— (not captured)"',
        "honest nulls",
        "app version",
        "config hash",
        "runsApi.list()",
    ):
        assert machine_pin in src, f"the machine pin left: {machine_pin}"


def test_the_run_lineage_branch_is_bilingual() -> None:
    """Both dictionaries carry the NEW ``runLineage`` branch with the
    identical flat key inventory (89 keys); the English values are the
    card's pre-flight literals verbatim (the frozen anchors — the JSX
    &apos;/&#123;/&#125;/&rsquo; entities normalized to the rendered
    characters); the Persian is a real translation with the machine
    tokens (G-7, G-9, CV, Python, RUN, the backend's route) kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "runLineage")
    fa_branch = _ts_branch(I18N / "fa.ts", "runLineage")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 89

    # the English frozen anchors (the pre-flight literals verbatim —
    # the entities normalized: &apos; -> ', &rsquo; -> the right
    # single quotation mark, &#123;/&#125; -> the literal braces)
    assert en_branch["requestFailedPrefix"] == "Request failed:"
    assert en_branch["cardTitle"] == "Experiment log"
    assert en_branch["cardDescription"] == (
        "Every training run's lineage record — the dataset, the "
        "configuration, the environment and the model artifact joined "
        "per run (the record writes itself when a model trains)."
    )
    assert en_branch["runCountAria"] == "run count"
    assert en_branch["runsCountNoun"] == "run"
    assert en_branch["refreshAria"] == "refresh the experiment log"
    assert en_branch["loadingLogState"] == "loading the experiment log…"
    assert en_branch["loadingRecordState"] == "loading the run record…"
    assert en_branch["emptyState"] == (
        "No runs recorded yet — train a model in stage 7 and the lineage "
        "records itself."
    )
    assert en_branch["tableAria"] == "Experiment runs"
    assert en_branch["selectBulkColumnSr"] == "Select for bulk actions"
    assert en_branch["bulkColumn"] == "Bulk"
    assert en_branch["runRowAriaTemplate"] == "run {0}"
    assert en_branch["selectRunAriaTemplate"] == (
        "Select run {0} for bulk actions"
    )
    assert en_branch["tableNote"] == (
        "The lineage table (newest first) — select a row for the run's "
        "full record; failed runs carry their typed error, and the "
        "fit-only fields stay honestly absent."
    )
    assert en_branch["datasetLineageTitle"] == "Dataset lineage"
    assert en_branch["algorithmTitle"] == "Algorithm"
    assert en_branch["preprocessingTitle"] == "Preprocessing"
    assert en_branch["hyperparametersTitle"] == "Hyperparameters"
    assert en_branch["crossValidationTitle"] == "Cross-validation"
    assert en_branch["evaluationTitle"] == "Evaluation"
    assert en_branch["modelArtifactTitle"] == "Model artifact"
    assert en_branch["environmentTitle"] == "Environment"
    assert en_branch["jobReferenceTitle"] == "Job reference"
    assert en_branch["nJobsTemplate"] == "{0} requested → {1} effective"
    assert en_branch["noArtifactState"] == (
        "No model artifact — the run never produced one (never invented)."
    )
    assert en_branch["envCardTitle"] == "The G-9 environment card"
    assert en_branch["envCardDescription"] == (
        "GET /api/v1/runs/{run_id}/environment-card — provenance built "
        "FROM the stored record (the environment captured at training "
        "time, the seed, the hashed configuration echo): a card read "
        "years later describes the RUN’s environment, not the "
        "reader’s."
    )
    assert en_branch["readEnvCardAriaTemplate"] == (
        "Read the environment card for run {0}"
    )
    assert en_branch["compareSelectedNoteTemplate"] == (
        "Compare the selected ({0}/8) — the G-7 cross-workflow comparison"
    )
    assert en_branch["compareButtonAria"] == (
        "Compare the selected runs through the G-7 lane"
    )
    assert en_branch["comparisonSummaryTemplate"] == (
        "{0} — {1} runs · task {2} · metric {3}"
    )
    assert en_branch["comparisonDatasetPrefixTemplate"] == "dataset {0}"
    assert en_branch["comparisonDatasetTargetTemplate"] == "target {0}"
    assert en_branch["bestCvMeanChip"] == "best cv mean"
    assert en_branch["comparisonHeaderCvMeanStd"] == "cv mean ± std"
    assert en_branch["trashHeadingTemplate"] == "Trash — {0} {1}"
    assert en_branch["analysisResultNoun"] == "analysis result"
    assert en_branch["trashDescription"] == (
        "Bulk-deleted runs stay here, restorable; the permanent purge "
        "never touches the model artifact, the job history or the "
        "dataset they reference."
    )
    assert en_branch["restoreModeButton"] == "Restore mode"
    assert en_branch["purgeModeButton"] == "Permanently-delete mode"
    assert en_branch["selectTrashRunAriaTemplate"] == "Select trashed run {0}"

    # the machine tokens stay Latin inside the Persian prose
    assert "G-9" in fa_branch["envCardTitle"]
    assert "GET /api/v1/runs/{run_id}/environment-card" in (
        fa_branch["envCardDescription"]
    )
    assert "RUN" in fa_branch["envCardDescription"]
    for key in (
        "compareSelectedNoteTemplate",
        "compareButtonAria",
        "comparisonTableAria",
    ):
        assert "G-7" in fa_branch[key], key
    for key in ("headerCvMean", "labelCvStd", "bestCvMeanChip"):
        assert "CV" in fa_branch[key], key
    assert "Python" in fa_branch["labelPython"]

    # the templates keep their positional slots in both locales
    for slot in ("{0}", "{3}"):
        assert slot in fa_branch["comparisonSummaryTemplate"]
    assert "{1}" in fa_branch["trashHeadingTemplate"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_run_lineage_ride_is_pinned() -> None:
    """The r579 runs-lineage lane's vitest twin carries the frozen-
    anchor, table-header, section-title, row-label, G-9-card-read,
    G-7-compare, trash-heading, error-banner, runtime-switch,
    Persian-from-start, machine-value, and data-guard assertions so
    the ride cannot silently regress to component-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "components"
        / "runs"
        / "__tests__"
        / "RunLineage.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the dictionary chrome, the
    # templates' byte-fidelity, the machine rows, the runtime switch,
    # the data guards)
    for pin in (
        "en.runLineage.cardTitle",
        "en.runLineage.cardDescription",
        "en.runLineage.runCountAria",
        "en.runLineage.refreshAria",
        "en.runLineage.tableAria",
        "en.runLineage.selectBulkColumnSr",
        "en.runLineage.headerStatus",
        "en.runLineage.emptyState",
        "en.runLineage.tableNote",
        "en.runLineage.datasetLineageTitle",
        "en.runLineage.algorithmTitle",
        "en.runLineage.preprocessingTitle",
        "en.runLineage.hyperparametersTitle",
        "en.runLineage.crossValidationTitle",
        "en.runLineage.evaluationTitle",
        "en.runLineage.modelArtifactTitle",
        "en.runLineage.environmentTitle",
        "en.runLineage.jobReferenceTitle",
        "en.runLineage.labelSourceFile",
        "en.runLineage.labelParallelism",
        "en.runLineage.envCardTitle",
        "en.runLineage.envCardDescription",
        "en.runLineage.compareButtonAria",
        "en.runLineage.comparisonTableAria",
        "en.runLineage.comparisonHeaderCvMeanStd",
        "en.runLineage.bestCvMeanChip",
        "en.runLineage.trashDescription",
        "en.runLineage.restoreModeButton",
        "en.runLineage.purgeModeButton",
        "en.runLineage.requestFailedPrefix",
        "fa.runLineage.cardTitle",
        "fa.runLineage.cardDescription",
        "fa.runLineage.tableAria",
        "fa.runLineage.runRowAriaTemplate",
        "fa.runLineage.selectRunAriaTemplate",
        "fa.runLineage.datasetLineageTitle",
        "fa.runLineage.labelShape",
        "fa.runLineage.jobReferenceTitle",
        "Object.keys(fa.runLineage)",
        "Object.keys(en.runLineage)",
        "run-4f0a9c21b7d3",
        "Select run run-4f0a9c21b7d3 for bulk actions",
        "Select trashed run run-9911aabbccdd",
        "Trash — 1 analysis result",
        "logistic_regression",
        "random_forest",
        "0.9123",
        "120 × 9",
        "walkthrough_classification.csv",
        "1 requested → 1 effective",
        "GET /api/v1/ml/trained/model-20250601-0001",
        "unclamped",
        "sync mode (no job history)",
        "— (not captured)",
        "honest nulls",
        "pharmaml-environment-card/1",
        "descriptive comparison only",
        "the backend endpoint is not configured yet",
        '"2 runs"',
        '"0 runs"',
        '"1 اجرا"',
        "getSettingsStore().update({ language: \"fa\" })",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
