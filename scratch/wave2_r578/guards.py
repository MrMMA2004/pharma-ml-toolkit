# part27 Phase 6 (r578 — the thirty-rounds firing continuing, the
# wave-2 registry lane) — the Model registry COMPONENT's guards (the
# ``modelRegistry`` branch, the twin, and the ride). Staged for
# tests/test_frontend_i18n.py — the module constants _read, _ts_branch,
# SRC, I18N, FRONTEND are the main file's own (reused, never
# redefined; MODEL_REGISTRY_COMPONENT is defined fresh here — grep
# confirmed it does not exist in the main file).


MODEL_REGISTRY_COMPONENT = SRC / "components" / "registry" / "ModelRegistry.tsx"


def test_the_model_registry_component_consumes_the_dictionary() -> None:
    """The Model registry component (the joined catalog + trained
    registry card) rides the live locale through its OWN
    ``modelRegistry`` binding (the r490 BulkActionBar component
    precedent — the card is self-contained, the host page needs no
    wiring): the card's title and description, the error banner prefix,
    the catalog heading/count/filter chrome with the show-unavailable
    toggle, the two tables' aria-labels and their twelve column
    headers, the availability badges with the honest requires template,
    the detail record's three section arias with its labels and the
    best_params heading, the four row action aria templates with the
    version cell template, the busy/empty states, the delete-confirm
    label, the action status templates (the export/report digest
    verdict pair, the queued job line, the evicted line — composed at
    render time from the MACHINE payload state, the r488 lesson), and
    the two footnotes localize while every registry VALUE — the model
    ids and names, the backend's task vocabulary, the requires tokens,
    the notes, the metrics, the timestamps, the dataset ids, the
    filenames, the digest verdict slots, the store bound, the
    backend's own error strings — stays machine — a re-frozen English
    literal in the component is a red test."""
    src = _read(MODEL_REGISTRY_COMPONENT)

    assert "useTranslation" in src, "the component left the binding"
    assert "t.modelRegistry" in src
    assert "const strings = t.modelRegistry" in src, (
        "the lane var left the component top"
    )
    # the error banner's own binding (the module-level component binds
    # itself — the DatasetsPage ErrorBanner precedent)
    assert "t.modelRegistry.requestFailedPrefix" in src

    # the lookup render sites — one pin per key of the branch (the 70:
    # 69 ride the component's ``strings`` binding, the error banner
    # prefix rides the ErrorBanner's own ``t.modelRegistry`` binding
    # pinned above)
    for pin in (
        # the card chrome
        "strings.title",
        "strings.description",
        # the catalog section chrome
        "strings.catalogSectionAria",
        "strings.catalogHeading",
        "strings.catalogCountAria",
        "strings.catalogCountTemplate",
        "strings.catalogFilterAria",
        "strings.showUnavailableAria",
        "strings.showUnavailableLabel",
        "strings.catalogBusyState",
        "strings.catalogTableAria",
        "strings.catalogEmptyState",
        "strings.availableBadge",
        "strings.optionalBackendMissingTitle",
        "strings.requiresTemplate",
        "strings.catalogFootnote",
        # the four filter labels (the module array carries keys only)
        "strings.filterAll",
        "strings.filterClassification",
        "strings.filterRegression",
        "strings.filterDualTask",
        # the catalog table's four headers
        "strings.headerModel",
        "strings.headerTask",
        "strings.headerAvailable",
        "strings.headerNotes",
        # the trained section chrome
        "strings.trainedCountAria",
        "strings.refreshAria",
        "strings.trainedSectionAria",
        "strings.trainedHeading",
        "strings.trainedBoundAria",
        "strings.trainedCountTemplate",
        "strings.trainedTableAria",
        "strings.trainedBusyState",
        "strings.trainedEmptyState",
        "strings.recordBusyState",
        "strings.confirmButton",
        # the trained table's eight headers
        "strings.headerVersion",
        "strings.headerDataset",
        "strings.headerCvMeanStd",
        "strings.headerTrainRows",
        "strings.headerCreated",
        "strings.headerActions",
        # the detail record's three sections + labels
        "strings.identitySectionAria",
        "strings.identityHeading",
        "strings.detailDatasetLabel",
        "strings.detailTargetLabel",
        "strings.detailTrainRowsLabel",
        "strings.detailFitSecondsLabel",
        "strings.detailCreatedLabel",
        "strings.evaluationSectionAria",
        "strings.evaluationHeading",
        "strings.detailCvMeanLabel",
        "strings.detailCvStdLabel",
        "strings.detailCvScoresLabel",
        "strings.detailFeaturesLabel",
        "strings.configurationSectionAria",
        "strings.configurationHeading",
        # the row action aria templates + the version cell
        "strings.trainedRowAriaTemplate",
        "strings.reportAriaTemplate",
        "strings.exportAriaTemplate",
        "strings.deleteAriaTemplate",
        "strings.versionCellTemplate",
        # the action status lines (composed at render time)
        "strings.exportStatusTemplate",
        "strings.reportStatusTemplate",
        "strings.digestVerifiedTemplate",
        "strings.reportQueuedTemplate",
        "strings.evictedStatusTemplate",
        "strings.trainedFootnoteTemplate",
        "strings.digestLocalUnavailable",
        "strings.digestMismatch",
    ):
        assert pin in src, f"the lane lookup left the component: {pin}"

    # the machine VALUE stays machine — the model ids/names, the
    # backend's task vocabulary, the requires tokens, the notes, the
    # metrics, the timestamps, the filenames, the digest verdict slots,
    # the store bound, and the request shapes ride verbatim (composed
    # into the templates' slots, never frozen back into the prose)
    for machine_pin in (
        "mlApi.catalog(undefined, false)",
        "mlApi.trained()",
        "mlApi.trainedView(modelId)",
        "mlApi.exportTrained(model.model_id)",
        "mlApi.evictTrained(model.model_id)",
        "mlApi.modelReport({",
        "artifactsApi.download(artifact.artifact_id)",
        "artifactsApi.download(\n        response.artifact.artifact_id,",
        "{entry.name}",
        "{entry.task}",
        "{entry.notes || \"—\"}",
        "entry.requires",
        "{model.name}",
        "{model.task}",
        "{model.dataset_id || \"—\"}",
        "{model.created_at}",
        "{model.n_train_rows}",
        "model.cv_mean.toFixed(4)",
        "model.cv_std.toFixed(4)",
        "{model.features.join(\" · \")}",
        "download.filename",
        "response.job.job_id",
        "answer.evicted",
        "answer.remaining",
        "label=\"model_id\"",
        "TRAINED_STORE_BOUND",
        "describeError",
        "URL.createObjectURL(download.blob)",
        "/ ${TRAINED_STORE_BOUND}",
        # the r488 discipline: the action-status STATE holds the
        # machine payload; the sentence composes at render time
        "useState<ActionStatus | null>(null)",
        "digestVerdictOf",
        "kind: \"exported\"",
        "kind: \"reported\"",
        "kind: \"reportQueued\"",
        "kind: \"evicted\"",
        "actionStatusLine(actionStatus)",
    ):
        assert machine_pin in src, f"the machine pin left: {machine_pin}"

    # the re-frozen-literal refusals — the distinctive pre-flight
    # literals that moved into the dictionary (component-wide)
    for refusal in (
        '"Request failed:"',
        '"Model registry"',
        "The registry joined in one view",
        '"trained model count"',
        '"refresh the model registry"',
        '"Trained model registry"',
        '"trained count against the store bound"',
        '"Trained models"',
        '"Registry catalog"',
        '"catalog entry count"',
        '"catalog task filter"',
        '"include unavailable catalog entries"',
        '"Model registry catalog"',
        '"Catalog"',
        '"show unavailable"',
        '"loading the registry catalog…"',
        '"No catalog entries under this filter."',
        '"available"',
        '"optional backend missing"',
        "The catalog is the backend registry",
        "their missing dependency",
        '"All"',
        '"Classification"',
        '"Regression"',
        '"Dual-task"',
        '"Model", "Task", "Available", "Notes"',
        '"Version", "Model", "Task", "Dataset", "CV mean ± std", "Train rows", "Created", "Actions"',
        '"loading the trained-model registry…"',
        '"loading the registry record…"',
        "No trained models in this session yet",
        '"Confirm"',
        '"registry identity"',
        '"registry evaluation"',
        '"registry configuration"',
        '"Identity"',
        '"Evaluation"',
        '"Training configuration (best_params)"',
        '"Dataset"',
        '"Target"',
        '"Train rows"',
        '"Fit seconds"',
        '"Created"',
        '"CV mean"',
        '"CV std"',
        '"CV scores"',
        '"Features"',
        "The trained registry is the backend store",
        "the experiment lineage and the exported artifacts survive it",
        # the template-literal forms that moved into the templates
        "${visible.length} of ${total}",
        "of ${TRAINED_STORE_BOUND}",
        "v{version} of {total}",
        "requires ${entry.requires}",
        "trained model ${model.model_id}",
        "generate the PDF report for ${model.name}",
        "export ${model.name} as a joblib artifact",
        "delete ${model.name} from the session registry",
        "exported ${download.filename}",
        "evicted ${model.name}",
        "was submitted as job",
        "remaining in the session registry",
        "local digest unavailable (insecure context)",
        "DIGEST MISMATCH",
        "digest verified: ",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"


def test_the_model_registry_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``modelRegistry`` branch with the
    identical flat key inventory (70 keys); the English values are the
    component's pre-flight literals verbatim (the JSX `&apos;`
    entities and the multi-line prose normalized to the rendered
    characters — the frozen anchors); the Persian is a real translation
    with the machine tokens (GET /api/v1/ml/models, best_params, joblib,
    CV, std, PDF, X-Artifact-SHA256, digest, v) kept Latin inside the
    Persian prose — every Persian value carries Arabic-script
    characters."""
    en_branch = _ts_branch(I18N / "en.ts", "modelRegistry")
    fa_branch = _ts_branch(I18N / "fa.ts", "modelRegistry")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 70

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the component's pre-flight literals verbatim)
    assert en_branch["title"] == "Model registry"
    assert en_branch["description"] == (
        "The registry joined in one view — the catalog of trainable models"
        " with their availability, and the session's trained models with"
        " the derived versions, the on-demand record, the joblib export"
        " and the evict lane."
    )
    assert en_branch["requestFailedPrefix"] == "Request failed:"
    assert en_branch["trainedSectionAria"] == "Trained model registry"
    assert en_branch["trainedTableAria"] == "Trained models"
    assert en_branch["trainedBoundAria"] == "trained count against the store bound"
    assert en_branch["catalogTableAria"] == "Model registry catalog"
    assert en_branch["catalogSectionAria"] == "Registry catalog"
    assert en_branch["showUnavailableAria"] == "include unavailable catalog entries"
    assert en_branch["catalogFootnote"] == (
        "The catalog is the backend registry's own projection — one source"
        " of truth (`GET /api/v1/ml/models`); the unavailable entries carry"
        " their missing dependency, never a silent omission."
    )
    assert en_branch["filterDualTask"] == "Dual-task"
    assert en_branch["headerCvMeanStd"] == "CV mean ± std"
    assert en_branch["headerActions"] == "Actions"
    assert en_branch["identitySectionAria"] == "registry identity"
    assert en_branch["configurationHeading"] == "Training configuration (best_params)"
    assert en_branch["trainedEmptyState"] == (
        "No trained models in this session yet — train one in stage 7 and"
        " the registry holds it here."
    )
    assert en_branch["catalogCountTemplate"] == "{0} of {1}"
    assert en_branch["trainedCountTemplate"] == "{0} of {1}"
    assert en_branch["requiresTemplate"] == "requires {0}"
    assert en_branch["trainedRowAriaTemplate"] == "trained model {0}"
    assert en_branch["reportAriaTemplate"] == "generate the PDF report for {0}"
    assert en_branch["exportAriaTemplate"] == "export {0} as a joblib artifact"
    assert en_branch["deleteAriaTemplate"] == "delete {0} from the session registry"
    assert en_branch["versionCellTemplate"] == "v{0} of {1}"
    assert en_branch["exportStatusTemplate"] == "exported {0} ({1} B) — {2}"
    assert en_branch["reportStatusTemplate"] == "report {0} ({1} B) — {2}"
    assert en_branch["digestVerifiedTemplate"] == "digest verified: {0}…"
    assert en_branch["reportQueuedTemplate"] == (
        "the report for {0} was submitted as job {1} — its artifact lands"
        " in the workflow artifacts card"
    )
    assert en_branch["evictedStatusTemplate"] == (
        "evicted {0} ({1}) — {2} remaining in the session registry"
    )
    assert en_branch["trainedFootnoteTemplate"] == (
        "The trained registry is the backend store's own projection —"
        " the newest {0} held, the oldest evicted first (the store's"
        " bound, not a UI choice). The version column is derived from"
        " the created_at order within each model+dataset identity; the"
        " export writes the toolkit's own backward-compatible joblib"
        " format (an independent copy that outlives the row); the delete"
        " evicts the session row only — the experiment lineage and the"
        " exported artifacts survive it."
    )
    assert en_branch["digestLocalUnavailable"] == (
        "local digest unavailable (insecure context) — the route's"
        " X-Artifact-SHA256 was received"
    )
    assert en_branch["digestMismatch"] == (
        "DIGEST MISMATCH — the downloaded bytes differ from the route's"
        " promise"
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "GET /api/v1/ml/models" in fa_branch["catalogFootnote"]
    assert "best_params" in fa_branch["configurationHeading"]
    assert "joblib" in fa_branch["exportAriaTemplate"]
    assert "CV" in fa_branch["headerCvMeanStd"]
    assert "std" in fa_branch["headerCvMeanStd"]
    assert "PDF" in fa_branch["reportAriaTemplate"]
    assert "X-Artifact-SHA256" in fa_branch["digestLocalUnavailable"]
    for key in ("digestLocalUnavailable", "digestVerifiedTemplate"):
        assert "digest" in fa_branch[key], key
    for key in (
        "versionCellTemplate",
        "exportStatusTemplate",
        "reportStatusTemplate",
    ):
        assert "B" in fa_branch[key], key

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_model_registry_ride_is_pinned() -> None:
    """The Model registry component's vitest twin carries the frozen-
    anchor, runtime-switch, machine-row, export-drive, evict-drive,
    report-drive, detail-drive, error-path, Persian-from-start, and
    data-guard assertions so the ride cannot silently regress to
    component-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "components"
        / "registry"
        / "__tests__"
        / "ModelRegistry.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # composed templates, the machine vocabularies, the request pins,
    # the runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.modelRegistry.title",
        "en.modelRegistry.description",
        "en.modelRegistry.catalogTableAria",
        "en.modelRegistry.trainedTableAria",
        "en.modelRegistry.trainedEmptyState",
        "en.modelRegistry.exportStatusTemplate",
        "en.modelRegistry.evictedStatusTemplate",
        "en.modelRegistry.digestVerifiedTemplate",
        "en.modelRegistry.digestMismatch",
        "fa.modelRegistry.title",
        "fa.modelRegistry.trainedHeading",
        "fa.modelRegistry.catalogFootnote",
        "fa.modelRegistry.trainedEmptyState",
        "fa.modelRegistry.exportStatusTemplate",
        "Object.keys(fa.modelRegistry)",
        "fmt(",
        "fmt2(",
        "fmtN(",
        "fmt(en.modelRegistry.requiresTemplate, \"xgboost\")",
        "fmt(en.modelRegistry.digestVerifiedTemplate, \"0f0f0f0f0f0f0f0f\")",
        "fmt(en.modelRegistry.trainedRowAriaTemplate, \"mdl-20250601-0002\")",
        "fmt(en.modelRegistry.exportAriaTemplate, \"logistic_regression\")",
        "fmt(en.modelRegistry.deleteAriaTemplate, \"logistic_regression\")",
        "fmt(en.modelRegistry.reportAriaTemplate, \"logistic_regression\")",
        "logistic_regression",
        "xgboost",
        "ridge",
        "both",
        "mdl-20250601-0002",
        "ds-20250601-0001",
        "logistic_regression-model.joblib",
        "logistic_regression-report.pdf",
        "0f0f0f0f0f0f0f0f",
        "1837",
        "48310",
        "job-20250601-0007",
        "2 / 16",
        "1 / 16",
        "0.9150",
        "2025-06-01T10:00:04+00:00",
        "backend not booted",
        "the linear baseline",
        'getByText("model_id")',
        "درخواست شکست خورد:",
        "never a frozen closure",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
