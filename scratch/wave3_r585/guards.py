# part27 Phase 6 (r585 — the aria-label long tail, the thirty-rounds
# firing r562-r591 continuing) — the guards for the Introduction page's
# studio database section chrome lane (the ``systemLedger.studioDatabase``
# sub-branch: sectionAria, restoreIdPlaceholder). Staged for
# tests/test_frontend_i18n.py — the module constants _read, _ts_branch,
# SRC, I18N, FRONTEND already exist there (reused, never redefined);
# INTRO_PAGE and INTRODUCTION_TAIL_TWIN are defined fresh below (grep
# confirmed neither name exists in the file yet), and the
# ``_studio_database_sub_branch`` extractor follows the r582
# ``_audit_sub_branch`` nested-append precedent (6-space keys inside
# the systemLedger cluster).

INTRO_PAGE = SRC / "features" / "introduction" / "IntroductionPage.tsx"
INTRODUCTION_TAIL_TWIN = (
    FRONTEND
    / "src"
    / "features"
    / "introduction"
    / "__tests__"
    / "IntroductionTail.i18n.test.tsx"
)


def _studio_database_sub_branch(path) -> dict:
    """Extract the nested ``studioDatabase`` sub-branch of
    ``systemLedger`` (6-space keys) — the r585 lane's own local-branch
    shape (the r582 ``_audit_sub_branch`` precedent)."""
    import json
    import re

    src = _read(path)
    m = re.search(r"\n    studioDatabase: \{\n(.*?)\n    \},\n", src, re.DOTALL)
    assert m, f"no studioDatabase sub-branch in {path.name}"
    out: dict[str, str] = {}
    for line in m.group(1).splitlines():
        entry = re.match(r'\s{6}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', line)
        if entry:
            out[entry.group(1)] = json.loads(entry.group(2))
    return out


def test_the_introduction_studio_database_aria_lane_consumes_the_dictionary() -> None:
    """The Introduction page's studio database section renders its two
    chrome literals — the section's own aria label and the restore
    input's prose placeholder — through the ``systemLedger.studioDatabase``
    sub-branch (the region bound nothing before this lane; the page's
    most-local branch judged honestly — the startup-recovery notice
    rendered inside the section already rides systemLedger) while every
    VALUE (the database path/name/schema/journal/integrity tokens, the
    table counts, the persisted job rows, the backup artifact
    id/size/sha256) stays machine — a re-frozen English aria or
    placeholder literal in the section is a red test."""
    src = _read(INTRO_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.systemLedger.studioDatabase" in src
    assert "dbStrings" in src, "the lane var left the section top"

    # the region slice: the section is the page file's LAST component
    start = src.index("function StudioDatabaseSection()")
    region = src[start:]
    for pin in (
        "dbStrings.sectionAria",
        "dbStrings.restoreIdPlaceholder",
    ):
        assert pin in region, f"the lane lookup left the section: {pin}"

    # the re-frozen-literal refusals (region-scoped — the section's own
    # pre-flight literals that moved into the dictionary)
    for refusal in (
        'aria-label="Studio database"',
        'placeholder="backup artifact id"',
    ):
        assert refusal not in region, f"the literal re-froze: {refusal}"

    # the machine VALUE pins stay machine (and the page-local prose that
    # is NOT this lane's stays page-local until its own lane lands)
    for machine_pin in (
        "backupArtifact.artifact_id",
        "backupArtifact.sha256.slice(0, 16)",
        "size_bytes.toLocaleString()",
        "status.tables[key] ?? 0",
        "job.operation",
        "job.created_at",
        '["trained_models", "Trained models"],',
        'htmlFor="restore-artifact-id"',
        "Artifact id to restore",
    ):
        assert machine_pin in region, f"the machine pin left the section: {machine_pin}"


def test_the_introduction_studio_database_aria_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``systemLedger.studioDatabase``
    sub-branch with the identical two-key inventory; the English values
    are the pre-flight literals verbatim (the frozen anchors); the
    Persian is a real translation whose section aria is the SAME phrase
    the fa stage vocabulary's own database stage label carries."""
    en_sub = _studio_database_sub_branch(I18N / "en.ts")
    fa_sub = _studio_database_sub_branch(I18N / "fa.ts")

    assert sorted(en_sub) == sorted(fa_sub) and len(en_sub) == 2
    assert en_sub["sectionAria"] == "Studio database"
    assert en_sub["restoreIdPlaceholder"] == "backup artifact id"

    # the Persian is real Persian (Arabic-script in both values)
    for key in ("sectionAria", "restoreIdPlaceholder"):
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_sub[key]), key

    # the Persian aria carries the established phrase (the ZWNJ
    # compound پایگاه‌داده + استودیو — the fa stage label's own words)
    assert "پایگاه\u200cداده" in fa_sub["sectionAria"]
    assert "استودیو" in fa_sub["sectionAria"]
    # the Persian placeholder is the established ezafe chain over the
    # transliterated artifact word and the established backup word
    assert "آرتیفکت" in fa_sub["restoreIdPlaceholder"]
    assert "پشتیبان" in fa_sub["restoreIdPlaceholder"]


def test_the_introduction_studio_database_aria_ride_is_pinned() -> None:
    """The r585 lane's vitest twin carries the dictionary-aria,
    dictionary-placeholder, machine-status, persisted-job, backup-drive,
    runtime-switch, Persian-from-start, and data-guard assertions so
    the ride cannot silently regress to page-local literals."""
    twin = _read(INTRODUCTION_TAIL_TWIN)
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.systemLedger.studioDatabase.sectionAria",
        "en.systemLedger.studioDatabase.restoreIdPlaceholder",
        "fa.systemLedger.studioDatabase.sectionAria",
        "fa.systemLedger.studioDatabase.restoreIdPlaceholder",
        "Object.keys(fa.systemLedger.studioDatabase)",
        "fa.stageVocabulary.introduction.database.label",
        "art-backup-0001",
        "pharmaml.sqlite3",
        "COMPLETED",
        "upload_dataset",
        "compute_descriptors",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
        "پایگاه\u200cدادهٔ استودیو",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
