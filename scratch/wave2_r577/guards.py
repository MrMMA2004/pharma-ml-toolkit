# ---------------------------------------------------------------------------
# part27 Phase 6 (r577 — the thirty-rounds firing, wave 2, the artifacts-card
# lane): the workflow result card's chrome rides the live locale through the
# NEW top-level ``workflowArtifactsCard`` branch (the BulkActionBar r490
# component-branch precedent)


WORKFLOW_ARTIFACTS_CARD = COMPONENTS / "artifacts" / "WorkflowArtifactsCard.tsx"
WORKFLOW_ARTIFACTS_CARD_TWIN = (
    COMPONENTS / "artifacts" / "__tests__" / "WorkflowArtifactsCard.i18n.test.tsx"
)


def test_the_workflow_artifacts_card_consumes_the_dictionary() -> None:
    """The workflow result card — every artifact a workflow produced,
    under the workflow itself (part25 Phase 8) — renders its whole
    chrome through the component's OWN ``workflowArtifactsCard``
    binding (the BulkActionBar precedent): the title/description
    templates with the machine workflow token in the title slot, the
    refresh button with its aria, the loading/unavailable status
    words, the error template with the machine payload verbatim, the
    busy/empty states, the summary template with the counted artifact
    noun, the table's caption with the four column headers and the
    sr-only Actions, the provenance ref templates with the machine
    run/job/dataset/model ids, the per-row save-lane statuses (the
    machine pieces held in state, the wording composed at render time
    — the r485 stale-closure lesson), the download/view aria
    templates, and the metadata disclosure labels — while every
    machine VALUE (the artifact filenames, kinds, MIME, sizes,
    sha256s, timestamps, the ids, the workflow token, the download
    routes, the backend's error payload) stays machine — a re-frozen
    English literal in the card is a red test."""
    src = _read(WORKFLOW_ARTIFACTS_CARD)

    assert "useTranslation" in src, "the card left the binding"
    assert "t.workflowArtifactsCard" in src
    assert "const strings = t.workflowArtifactsCard" in src

    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Workflow artifacts — " not in src, "the title template re-froze"
    assert "Every artifact this workflow produced" not in src, (
        "the description re-froze"
    )
    assert '"loading…"' not in src, "the loading status word re-froze"
    assert '"unavailable"' not in src, "the unavailable status word re-froze"
    assert "Refresh the workflow artifacts" not in src, (
        "the refresh aria re-froze"
    )
    assert "\n            Refresh\n" not in src, "the refresh label re-froze"
    assert "the workflow artifacts could not be loaded" not in src, (
        "the error template re-froze"
    )
    assert "loading the workflow" not in src, "the busy line re-froze"
    assert "no artifacts recorded under this workflow" not in src, (
        "the empty state re-froze"
    )
    assert "artifact${artifacts.length === 1" not in src, (
        "the summary's plural morphology re-froze (countedNoun owns it)"
    )
    assert "The artifacts produced by the " not in src, (
        "the table caption re-froze"
    )
    assert ">File</th>" not in src, "the File header re-froze"
    assert ">Kind</th>" not in src, "the Kind header re-froze"
    assert ">Size</th>" not in src, "the Size header re-froze"
    assert ">Created</th>" not in src, "the Created header re-froze"
    assert ">Actions</span>" not in src, "the sr-only Actions re-froze"
    assert "run ${runId}" not in src, "the run ref template re-froze"
    assert "job ${jobId}" not in src, "the job ref template re-froze"
    assert "dataset ${datasetId}" not in src, "the dataset ref re-froze"
    assert "model ${modelId}" not in src, "the model ref re-froze"
    assert '"unowned"' not in src, "the unowned fallback re-froze"
    assert "verifying + saving" not in src, "the verifying label re-froze"
    assert "save cancelled (the dialog was closed)" not in src, (
        "the cancellation message re-froze"
    )
    assert "digest verified" not in src, "the digest-verified note re-froze"
    assert "route digest received" not in src, (
        "the unverified-digest note re-froze"
    )
    assert "saved ${formatBytes" not in src, "the tauri save line re-froze"
    assert "downloaded ${result.filename}" not in src, (
        "the browser download line re-froze"
    )
    assert "DIGEST MISMATCH — the bytes differ" not in src, (
        "the digest-mismatch refusal re-froze"
    )
    assert "Download ${artifact.filename}" not in src, (
        "the download aria template re-froze"
    )
    assert "View metadata for ${artifact.filename}" not in src, (
        "the metadata aria template re-froze"
    )
    assert "\n                            Download\n" not in src, (
        "the download button label re-froze"
    )
    assert '"View"' not in src, "the View label re-froze"
    assert '"Hide"' not in src, "the Hide label re-froze"
    assert '"sha256:"' not in src, "the sha256 disclosure label re-froze"
    assert '"suggested name:"' not in src, (
        "the suggested-name disclosure label re-froze"
    )
    assert '"download:"' not in src, "the download disclosure label re-froze"

    # the lookup render sites (the title/description pair, the status
    # words, the refresh pair, the templates, the headers, the refs,
    # the save-lane statuses, the buttons, the disclosure labels)
    for pin in (
        "strings.titleTemplate",
        "strings.description",
        "strings.loadingStatus",
        "strings.unavailableStatus",
        "strings.refreshAria",
        "strings.refreshButton",
        "strings.errorTemplate",
        "strings.busyLine",
        "strings.emptyState",
        "strings.summaryTemplate",
        "strings.artifactNoun",
        "strings.captionTemplate",
        "strings.headerFile",
        "strings.headerKind",
        "strings.headerSize",
        "strings.headerCreated",
        "strings.headerActions",
        "strings.runRefTemplate",
        "strings.jobRefTemplate",
        "strings.datasetRefTemplate",
        "strings.modelRefTemplate",
        "strings.unowned",
        "strings.verifyingSavingLabel",
        "strings.cancelledMessage",
        "strings.digestVerifiedTemplate",
        "strings.digestUnverifiedNote",
        "strings.savedTauriTemplate",
        "strings.downloadedBrowserTemplate",
        "strings.digestMismatchMessage",
        "strings.downloadButton",
        "strings.downloadAriaTemplate",
        "strings.viewButton",
        "strings.hideButton",
        "strings.viewMetadataAriaTemplate",
        "strings.shaLabel",
        "strings.suggestedNameLabel",
        "strings.downloadLabel",
    ):
        assert pin in src, f"the lane lookup left the card: {pin}"

    # the counted-noun morphology rides the house helper (the summary's
    # {1} slot), never a re-frozen plural suffix
    assert "countedNoun(locale, strings.artifactNoun" in src

    # the machine values stay machine — the registry rows ride verbatim
    assert "artifactsApi.list" in src
    assert "saveArtifact" in src
    assert "{artifact.filename}" in src
    assert "{artifact.kind}" in src
    assert "{artifact.content_type}" in src
    assert "{artifact.sha256}" in src
    assert "{artifact.download_url}" in src
    assert "formatBytes" in src
    assert "formatTimestamp" in src
    assert 'artifact.provenance["run_id"]' in src
    assert 'parts.join(" · ")' in src
    assert "cause.message" in src, "the machine error payload left the row status"
    assert "String(cause)" in src


def test_the_workflow_artifacts_card_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``workflowArtifactsCard`` branch with
    the identical flat key inventory; the English values are the
    card's pre-flight literals verbatim (the frozen anchors — the
    multi-line JSX prose normalized to the rendered characters); the
    Persian is a real translation with the machine tokens (sha256,
    digest, DIGEST, the "->" arrow) kept Latin inside the Persian
    prose, and every template keeps its {0}/{1}/{2} placeholders in
    both locales."""
    en_branch = _ts_branch(I18N / "en.ts", "workflowArtifactsCard")
    fa_branch = _ts_branch(I18N / "fa.ts", "workflowArtifactsCard")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 37

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["titleTemplate"] == "Workflow artifacts — {0}"
    assert en_branch["description"] == (
        "Every artifact this workflow produced, with its run/job + "
        "dataset/model provenance, digest-verified downloads and "
        "metadata."
    )
    assert en_branch["loadingStatus"] == "loading…"
    assert en_branch["unavailableStatus"] == "unavailable"
    assert en_branch["refreshAria"] == "Refresh the workflow artifacts"
    assert en_branch["refreshButton"] == "Refresh"
    assert en_branch["errorTemplate"] == (
        "the workflow artifacts could not be loaded: {0}"
    )
    assert en_branch["busyLine"] == "loading the workflow's artifacts…"
    assert en_branch["emptyState"] == (
        "no artifacts recorded under this workflow yet — run a "
        "calculation and its outputs (charts, tables, exports) will "
        "appear here."
    )
    assert en_branch["summaryTemplate"] == "{0} {1} · {2}"
    assert en_branch["artifactNoun"] == "artifact"
    assert en_branch["captionTemplate"] == (
        "The artifacts produced by the {0} workflow"
    )
    assert en_branch["headerFile"] == "File"
    assert en_branch["headerKind"] == "Kind"
    assert en_branch["headerSize"] == "Size"
    assert en_branch["headerCreated"] == "Created"
    assert en_branch["headerActions"] == "Actions"
    assert en_branch["runRefTemplate"] == "run {0}"
    assert en_branch["jobRefTemplate"] == "job {0}"
    assert en_branch["datasetRefTemplate"] == "dataset {0}"
    assert en_branch["modelRefTemplate"] == "model {0}"
    assert en_branch["unowned"] == "unowned"
    assert en_branch["verifyingSavingLabel"] == "verifying + saving…"
    assert en_branch["cancelledMessage"] == (
        "save cancelled (the dialog was closed)"
    )
    assert en_branch["digestVerifiedTemplate"] == "digest verified {0}…"
    assert en_branch["digestUnverifiedNote"] == (
        "route digest received; local re-computation unavailable"
    )
    assert en_branch["savedTauriTemplate"] == "saved {0} -> {1} ({2})"
    assert en_branch["downloadedBrowserTemplate"] == "downloaded {0} ({1}, {2})"
    assert en_branch["digestMismatchMessage"] == (
        "DIGEST MISMATCH — the bytes differ from the registry's "
        "promise; the save was REFUSED"
    )
    assert en_branch["downloadButton"] == "Download"
    assert en_branch["downloadAriaTemplate"] == "Download {0}"
    assert en_branch["viewButton"] == "View"
    assert en_branch["hideButton"] == "Hide"
    assert en_branch["viewMetadataAriaTemplate"] == "View metadata for {0}"
    assert en_branch["shaLabel"] == "sha256:"
    assert en_branch["suggestedNameLabel"] == "suggested name:"
    assert en_branch["downloadLabel"] == "download:"

    # the placeholders survive verbatim in both locales (the machine
    # values ride the slots; the Persian templates reorder freely)
    one_slot = (
        "titleTemplate",
        "errorTemplate",
        "captionTemplate",
        "runRefTemplate",
        "jobRefTemplate",
        "datasetRefTemplate",
        "modelRefTemplate",
        "digestVerifiedTemplate",
        "downloadAriaTemplate",
        "viewMetadataAriaTemplate",
    )
    three_slot = ("summaryTemplate", "savedTauriTemplate", "downloadedBrowserTemplate")
    for branch in (en_branch, fa_branch):
        for key in one_slot:
            assert "{0}" in branch[key], key
        for key in three_slot:
            for slot in ("{0}", "{1}", "{2}"):
                assert slot in branch[key], (key, slot)

    # the machine tokens stay Latin inside the Persian prose
    assert "sha256" in fa_branch["shaLabel"]
    assert "DIGEST" in fa_branch["digestMismatchMessage"]
    assert "digest" in fa_branch["digestVerifiedTemplate"]
    assert "digest" in fa_branch["digestUnverifiedNote"]
    assert "->" in fa_branch["savedTauriTemplate"]
    assert fa_branch["titleTemplate"] == "مصنوع‌هایِ گردش‌کار — {0}"
    assert fa_branch["artifactNoun"] == "مصنوع"

    # the Persian branch is real Persian (every value with prose
    # carries Arabic-script characters; the pure slot template
    # summaryTemplate carries none by design — the {1} noun slot is
    # the countedNoun slot)
    for key, value in fa_branch.items():
        if key == "summaryTemplate":
            assert value == "{0} {1} · {2}"
            continue
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_workflow_artifacts_card_ride_is_pinned() -> None:
    """The card's vitest twin carries the frozen-anchor,
    runtime-switch, live-status-composition (the r485 lesson),
    digest-mismatch, error-path, empty-state, machine-value, and
    data-guard assertions so the ride cannot silently regress to
    component-local literals."""
    twin = _read(WORKFLOW_ARTIFACTS_CARD_TWIN)
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors from the
    # dictionary, the runtime switch, the r485 live status lines, the
    # machine rows, the data guards)
    for pin in (
        "en.workflowArtifactsCard.titleTemplate",
        "en.workflowArtifactsCard.refreshAria",
        "en.workflowArtifactsCard.summaryTemplate",
        "en.workflowArtifactsCard.digestMismatchMessage",
        "fa.workflowArtifactsCard.titleTemplate",
        "fa.workflowArtifactsCard.refreshAria",
        "fa.workflowArtifactsCard.downloadedBrowserTemplate",
        "Object.keys(fa.workflowArtifactsCard)",
        "countedNoun",
        "ridge-report.pdf",
        "run-77",
        "application/pdf",
        "ffffffffffff",
        "4.0 KiB",
        "2026-12-05 10:00:00",
        "DIGEST",
        "مصنوع‌هایِ گردش‌کار",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
