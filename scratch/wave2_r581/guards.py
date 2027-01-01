# part27 Phase 6 (r581 — the shared-cards lane, the thirty-rounds
# firing r562-r591 continuing) — the shared Demo Data section's i18n
# lane guards (the new ``demoDataSection`` branch, the r581 twin, and
# the ride). Staged for tests/test_frontend_i18n.py — the module
# constants _read, _ts_branch, SRC, I18N, FRONTEND, COMPONENTS already
# exist there (reused, never redefined).

DEMO_DATA_SECTION = COMPONENTS / "demo" / "DemoDataSection.tsx"
DEMO_DATA_TWIN = (
    FRONTEND
    / "src"
    / "components"
    / "demo"
    / "__tests__"
    / "DemoDataSection.i18n.test.tsx"
)


def test_the_demo_data_section_consumes_the_dictionary() -> None:
    """The shared Demo Data section renders its chrome — the heading
    default, the split description around the machine examples/data
    code token, the refresh aria, the catalog busy/failure/empty
    lines, the per-row kind labels, the target micro-label template,
    the preview gate (the toggle, the busy label, the confirm note per
    payload kind), the text/frame preview note templates, the +N more
    header template, the per-kind load-result templates, the copy
    button and its clipboard fallback — through the
    ``demoDataSection`` branch while every machine VALUE (the
    catalog's own titles/filenames/descriptions/targets, the sample
    ids, the kind ids, the row/column counts, the SMILES payloads,
    the raw preview columns/rows/lines, the backend error strings, the
    byte units) stays machine — a re-frozen English literal in the
    component is a red test."""
    src = _read(DEMO_DATA_SECTION)
    assert "useTranslation" in src, "the component left the binding"
    assert "t.demoDataSection" in src
    assert "kindLabelFor" in src, "the locale kind-label helper left"

    # the lookup render sites — one pin per key of the branch (40)
    for pin in (
        "strings.headingDefault",
        "strings.descriptionA",
        "strings.descriptionB",
        "strings.refreshAria",
        "strings.catalogFailedTemplate",
        "strings.loadingCatalog",
        "strings.noDemoData",
        "strings.emptyWorkspace",
        "strings.previewButton",
        "strings.hidePreview",
        "strings.loadingBusy",
        "strings.confirmLoad",
        "strings.cancelAria",
        "strings.cancel",
        "strings.loadDemo",
        "strings.unavailable",
        "strings.kindTabular",
        "strings.kindSeries",
        "strings.kindLibrary",
        "strings.kindTextFile",
        "strings.targetTemplate",
        "strings.confirmTabular",
        "strings.confirmSeries",
        "strings.confirmLibrary",
        "strings.confirmTextFile",
        "strings.loadFailedTemplate",
        "strings.previewFailedTemplate",
        "strings.resultTabularTemplate",
        "strings.resultSeriesTemplate",
        "strings.resultLibraryTemplate",
        "strings.resultTextFileTemplate",
        "strings.copied",
        "strings.copyContent",
        "strings.clipboardUnavailable",
        "strings.loadingPreview",
        "strings.textPreviewTemplate",
        "strings.textPreviewTruncatedTemplate",
        "strings.framePreviewTemplate",
        "strings.framePreviewTruncatedTemplate",
        "strings.moreColumnsTemplate",
    ):
        assert pin in src, f"the lane lookup left the component: {pin}"

    # the machine VALUE stays machine — the catalog fields ride the
    # backend's own shapes verbatim, the byte formatting and the raw
    # preview payloads are the component's own machine lanes
    for machine_pin in (
        "{sample.title}",
        "{sample.filename}",
        "{sample.description}",
        "formatBytes(sample.size_bytes)",
        'formatBytes(result.size_bytes)',
        "preview.columns.length",
        "(preview.lines ?? []).join",
        "preview.returned",
        "(preview.rows ?? []).slice(0, 8)",
        "describeError(err)",
    ):
        assert machine_pin in src, f"the machine pin left: {machine_pin}"

    # the re-frozen-literal refusals — the distinctive pre-flight
    # literals that moved into the dictionary
    for refusal in (
        'heading = "Demo data"',
        "Sample data shipped with the application",
        "refresh the demo catalog",
        "loading the demo catalog…",
        "no demo data",
        "no sample data applies to this workspace yet",
        "Hide preview",
        "Confirm load",
        "cancel the demo load",
        "Load demo",
        '"Unavailable"',
        '"table → dataset"',
        '"series → PK/PD arrays"',
        '"library → SMILES list"',
        '"file → content"',
        "` · target ${sample.target}`",
        "Imports this file as a NEW dataset record",
        "Delivers the file's two numeric columns",
        "Delivers the file's name + SMILES columns",
        "Delivers the file's content verbatim",
        "clipboard unavailable — select the text manually",
        "copy content to clipboard",
        "loading the raw preview…",
        "lines total; first ",
        "raw head",
        "+{preview.columns.length - 6} more",
        "registered dataset ${(result.dataset",
        "time/concentration points",
        "compounds (name + SMILES)",
        "content (${result.n_lines} lines)",
        "catalog failed: ",
        "load failed: ",
        "preview failed: ",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"


def test_the_demo_data_section_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``demoDataSection`` branch with the
    identical flat key inventory (40 keys); the English values are the
    component's pre-flight literals verbatim (the frozen anchors); the
    Persian is a real translation with the machine tokens (PK/PD,
    SMILES, sha256) kept Latin inside the Persian prose — every
    Persian value carries Arabic-script characters."""
    en_branch = _ts_branch(I18N / "en.ts", "demoDataSection")
    fa_branch = _ts_branch(I18N / "fa.ts", "demoDataSection")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 40

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["headingDefault"] == "Demo data"
    assert en_branch["descriptionA"] == (
        "Sample data shipped with the application (the backend's own "
    )
    assert en_branch["descriptionB"] == (
        " files) — preview first, then load one into this workflow."
        " Nothing user-owned is ever replaced."
    )
    assert en_branch["refreshAria"] == "refresh the demo catalog"
    assert en_branch["catalogFailedTemplate"] == "catalog failed: {0}"
    assert en_branch["loadingCatalog"] == "loading the demo catalog…"
    assert en_branch["noDemoData"] == "no demo data"
    assert en_branch["emptyWorkspace"] == (
        "no sample data applies to this workspace yet"
    )
    assert en_branch["previewButton"] == "Preview"
    assert en_branch["hidePreview"] == "Hide preview"
    assert en_branch["loadingBusy"] == "loading…"
    assert en_branch["confirmLoad"] == "Confirm load"
    assert en_branch["cancelAria"] == "cancel the demo load"
    assert en_branch["cancel"] == "Cancel"
    assert en_branch["loadDemo"] == "Load demo"
    assert en_branch["unavailable"] == "Unavailable"
    assert en_branch["kindTabular"] == "table → dataset"
    assert en_branch["kindSeries"] == "series → PK/PD arrays"
    assert en_branch["kindLibrary"] == "library → SMILES list"
    assert en_branch["kindTextFile"] == "file → content"
    assert en_branch["targetTemplate"] == " · target {0}"
    assert en_branch["confirmTabular"] == (
        "Imports this file as a NEW dataset record through the"
        " backend's own import engine — nothing you own is replaced;"
        " loaded demo datasets are removable in the Datasets workspace."
    )
    assert en_branch["confirmSeries"] == (
        "Delivers the file's two numeric columns as the"
        " times/concentration arrays this workflow's forms take —"
        " nothing is registered or replaced."
    )
    assert en_branch["confirmLibrary"] == (
        "Delivers the file's name + SMILES columns as the list this"
        " workflow's inputs take — nothing is registered or replaced."
    )
    assert en_branch["confirmTextFile"] == (
        "Delivers the file's content verbatim (sha256-pinned) for this"
        " workflow's paste lanes — nothing is registered or replaced."
    )
    assert en_branch["loadFailedTemplate"] == "load failed: {0}"
    assert en_branch["previewFailedTemplate"] == "preview failed: {0}"
    assert en_branch["resultTabularTemplate"] == "registered dataset {0}"
    assert en_branch["resultSeriesTemplate"] == (
        "delivered {0} time/concentration points"
    )
    assert en_branch["resultLibraryTemplate"] == (
        "delivered {0} compounds (name + SMILES)"
    )
    assert en_branch["resultTextFileTemplate"] == (
        "delivered {0} of {1} content ({2} lines)"
    )
    assert en_branch["copied"] == "copied"
    assert en_branch["copyContent"] == "copy content to clipboard"
    assert en_branch["clipboardUnavailable"] == (
        "clipboard unavailable — select the text manually"
    )
    assert en_branch["loadingPreview"] == "loading the raw preview…"
    assert en_branch["textPreviewTemplate"] == "{0} lines total; first {1}:"
    assert en_branch["textPreviewTruncatedTemplate"] == (
        "{0} lines total; first {1} (truncated):"
    )
    assert en_branch["framePreviewTemplate"] == (
        "{0} rows × {1} columns — raw head:"
    )
    assert en_branch["framePreviewTruncatedTemplate"] == (
        "{0} rows × {1} columns — raw head (first {2}):"
    )
    assert en_branch["moreColumnsTemplate"] == "+{0} more"

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "PK/PD" in fa_branch["kindSeries"]
    assert "SMILES" in fa_branch["kindLibrary"]
    assert "sha256" in fa_branch["confirmTextFile"]
    assert "SMILES" in fa_branch["resultLibraryTemplate"]

    # every template keeps its positional slots in both locales
    for key in (
        "catalogFailedTemplate",
        "loadFailedTemplate",
        "previewFailedTemplate",
        "resultTabularTemplate",
        "resultSeriesTemplate",
        "resultLibraryTemplate",
        "resultTextFileTemplate",
        "targetTemplate",
        "moreColumnsTemplate",
        "textPreviewTemplate",
        "textPreviewTruncatedTemplate",
        "framePreviewTemplate",
        "framePreviewTruncatedTemplate",
    ):
        assert "{0}" in en_branch[key], key
        assert "{0}" in fa_branch[key], key
    for key in ("resultTextFileTemplate", "framePreviewTruncatedTemplate"):
        assert "{2}" in en_branch[key] and "{2}" in fa_branch[key], key
    assert "{1}" in en_branch["textPreviewTemplate"]
    assert "{1}" in fa_branch["textPreviewTemplate"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_demo_data_section_ride_is_pinned() -> None:
    """The r581 vitest twin carries the frozen-anchor, preview-drive,
    confirm-gate, text-file/copy/clipboard drives, catalog-failure
    drive, empty-state, machine-values, runtime-switch,
    Persian-confirm-gate, and data-guard assertions so the ride cannot
    silently regress to component-local literals."""
    twin = _read(DEMO_DATA_TWIN)
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # composed templates, the machine catalog fixtures, the request
    # pins, the runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.demoDataSection.headingDefault",
        "en.demoDataSection.descriptionA",
        "en.demoDataSection.descriptionB",
        "en.demoDataSection.refreshAria",
        "en.demoDataSection.loadingCatalog",
        "en.demoDataSection.noDemoData",
        "en.demoDataSection.emptyWorkspace",
        "en.demoDataSection.previewButton",
        "en.demoDataSection.hidePreview",
        "en.demoDataSection.loadingBusy",
        "en.demoDataSection.confirmLoad",
        "en.demoDataSection.loadDemo",
        "en.demoDataSection.unavailable",
        "en.demoDataSection.kindTabular",
        "en.demoDataSection.kindTextFile",
        "en.demoDataSection.targetTemplate",
        "en.demoDataSection.confirmTabular",
        "en.demoDataSection.resultTabularTemplate",
        "en.demoDataSection.resultTextFileTemplate",
        "en.demoDataSection.framePreviewTruncatedTemplate",
        "en.demoDataSection.textPreviewTruncatedTemplate",
        "en.demoDataSection.moreColumnsTemplate",
        "en.demoDataSection.catalogFailedTemplate",
        "en.demoDataSection.clipboardUnavailable",
        "en.demoDataSection.copyContent",
        "fa.demoDataSection.headingDefault",
        "fa.demoDataSection.descriptionA",
        "fa.demoDataSection.descriptionB",
        "fa.demoDataSection.kindTabular",
        "fa.demoDataSection.unavailable",
        "fa.demoDataSection.loadDemo",
        "fa.demoDataSection.confirmTabular",
        "fa.demoDataSection.confirmLoad",
        "fa.demoDataSection.resultTabularTemplate",
        "Object.keys(fa.demoDataSection)",
        "Object.keys(en.demoDataSection)",
        "fmtN",
        "fmt(",
        "qsar_classification.csv",
        "42\\.9 KiB",
        "QSAR classification set",
        "ds-demo123",
        "512 B",
        "dock line 1",
        "getSettingsStore().update({ language: \"fa\" })",
        "getSettingsStore().reset()",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
