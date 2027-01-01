# ---------------------------------------------------------------------------
# part27 Phase 6 (r543 — the Datasets page-body's Export stage lane, the
# thirty-rounds firing continuing, the workspace closing): the format
# label, the export pair with its busy label, the download template, and
# the artifact line's three-slot template (the ``datasetsExport`` branch)
# — the sibling of the ML page's own ``mlExport`` lane (flight 65; the
# names here stay the datasets_export family, never the ml_export one)
#
# Staged for tests/test_frontend_i18n.py — the module constants _read,
# _ts_branch, SRC, I18N, FRONTEND, DATASETS_PAGE already exist there.


def test_the_datasets_export_lane_consumes_the_dictionary() -> None:
    """The Datasets page renders its Export stage — the format label,
    the export action with its busy label, the download button
    template, and the registered artifact's identity line — through
    the ``datasetsExport`` branch while every machine VALUE (the CSV/
    TSV/XLSX format vocabulary, the artifact id, the byte count, the
    sha256 digest prefix, the filename, the handler-composed digest
    statuses) stays machine — a re-frozen English literal in the stage
    is a red test."""
    src = _read(DATASETS_PAGE)
    # the export stage region slice (the page's LAST stage — from its
    # gate to the page end): the refusals for phrases that legitimately
    # live in OTHER stages' regions ("Exporting…" — the descriptor
    # stage's computed-frame pair — and the artifact line's "bytes ·
    # sha256" fragment — the computed lane's own rendering) are scoped
    # to this slice so they refuse only this stage's re-freezes
    gate = 'stage === "export"'
    assert gate in src, "the export stage gate left the page"
    region = src[src.index(gate):]

    assert "useTranslation" in src, "the page left the binding"
    assert "t.datasetsExport" in src
    assert "exportStrings" in src
    # the lookup render sites (one per key of the branch)
    for pin in (
        "exportStrings.formatLabel",
        "exportStrings.exportButton",
        "exportStrings.exportingLabel",
        "exportStrings.downloadButtonTemplate",
        "exportStrings.artifactLineTemplate",
    ):
        assert pin in region, f"the lane lookup left the export stage: {pin}"

    # the re-frozen-literal refusals (the pre-flight literals that
    # moved) — the distinctive ones page-wide
    assert '"Export the dataset"' not in src, "the export button re-froze"
    assert '"Download {0}"' not in src, "the download template re-froze"
    assert (
        "artifact {0} · {1} bytes · sha256 {2}…" not in src
    ), "the artifact line template re-froze"
    assert (
        "the download rides the token-header lane and verifies the served digest"
        not in src
    ), "the artifact line tail re-froze"
    # the shared ones scoped to the stage region ("Exporting…" also
    # lives in the descriptor stage's computed-frame pair)
    assert '"Exporting…"' not in region, (
        "the busy label re-froze in the export stage"
    )
    assert '"format"' not in region, "the format label re-froze in the export stage"

    # the machine VALUE stays machine: the route + payload vocabulary
    # and the format union ride the backend's own engine verbatim
    assert '"/api/v1/artifacts/table"' in src, "the table-export route left the lane"
    assert "format: exportFormat," in src, "the request payload lost the machine format"
    assert 'useState<"csv" | "tsv" | "xlsx">("csv")' in src, (
        "the format union vocabulary left the state"
    )
    # the select options stay machine (never localized)
    assert '<option value="csv">CSV</option>' in region
    assert '<option value="tsv">TSV</option>' in region
    assert '<option value="xlsx">XLSX</option>' in region
    # the artifact line's template slots feed the machine values
    assert "String(exportArtifact.size_bytes)" in region
    assert "exportArtifact.sha256.slice(0, 16)" in region
    assert "exportArtifact.filename" in region
    # the verified download rides the artifact registry lane with the
    # handler-composed machine statuses
    assert "artifactsApi.download(exportArtifact.artifact_id)" in src
    assert "digest verified: ${download.actual_sha256?.slice(0, 16)}…" in src
    assert (
        "downloaded; local digest unavailable (insecure context) — the route's"
        " X-Artifact-SHA256 was received" in src
    )
    assert (
        "DIGEST MISMATCH — the downloaded bytes differ from the route's promise"
        in src
    )


def test_the_datasets_export_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``datasetsExport`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (sha256, digest) kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "datasetsExport")
    fa_branch = _ts_branch(I18N / "fa.ts", "datasetsExport")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 5

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["formatLabel"] == "format"
    assert en_branch["exportButton"] == "Export the dataset"
    assert en_branch["exportingLabel"] == "Exporting…"
    assert en_branch["downloadButtonTemplate"] == "Download {0}"
    assert en_branch["artifactLineTemplate"] == (
        "artifact {0} · {1} bytes · sha256 {2}… — the download rides the "
        "token-header lane and verifies the served digest."
    )

    # the Latin machine tokens stay Latin inside the Persian prose
    assert "{0}" in fa_branch["downloadButtonTemplate"], (
        "the positional placeholder left the Persian download template"
    )
    for token in ("{0}", "{1}", "{2}", "sha256", "digest"):
        assert token in fa_branch["artifactLineTemplate"], (
            f"the {token} machine token left the Persian artifact line"
        )

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_datasets_export_ride_is_pinned() -> None:
    """The Datasets Export stage lane's vitest twin carries the
    frozen-anchor, disabled-idle, request-payload, machine-artifact,
    digest-status, busy-label, error-path, runtime-switch,
    Persian-from-start, and data-guard assertions so the ride cannot
    silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "datasets"
        / "__tests__"
        / "DatasetsExport.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine request payload, the artifact identity, the digest
    # statuses, the runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.datasetsExport.formatLabel",
        "en.datasetsExport.exportButton",
        "en.datasetsExport.exportingLabel",
        "en.datasetsExport.downloadButtonTemplate",
        "en.datasetsExport.artifactLineTemplate",
        "fa.datasetsExport.formatLabel",
        "fa.datasetsExport.exportButton",
        "fa.datasetsExport.exportingLabel",
        "Object.keys(fa.datasetsExport)",
        '"/api/v1/artifacts/table"',
        'dataset_id: "ds-1"',
        "artifact art-1 · 96 bytes · sha256",
        "digest verified: aaaaaaaaaaaaaaaa…",
        "X-Artifact-SHA256 was received",
        "table export failed: registry offline",
        "آرتیفکت art-1",
        "در حالِ برون‌بری…",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
