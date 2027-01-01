# part27 Phase 6 (r563 — the aria-label long tail, the thirty-rounds
# firing continuing) — the guards for the ML page's two dataset-free
# specialist lanes' batch-textarea aria rides (``mlAdmet``:
# smilesBatchAria; ``mlDta``: pairsBatchAria).
#
# PURE APPEND to tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND and ML_PAGE already exist there
# (defined near its top); nothing below redefines any of them.


def test_the_ml_admet_dta_aria_lane_consumes_the_dictionary() -> None:
    """The ML page's ADMET scorecard and drug–target interaction stages
    ride their batch textareas' aria-label chrome through the
    ``mlAdmet`` and ``mlDta`` branches while every machine VALUE (the
    seeded SMILES and SMILES,PROTEIN[,AFFINITY] textarea payloads, the
    registry counts and category names) stays machine — a re-frozen
    English aria literal in the page is a red test."""
    src = _read(ML_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlAdmet" in src
    assert "admetStrings" in src, "the admet lane var left the page top"
    assert "t.mlDta" in src
    assert "dtaStrings" in src, "the dta lane var left the page top"

    # the lookup render sites — one pin per new key of the lane
    for pin in (
        "admetStrings.smilesBatchAria",
        "dtaStrings.pairsBatchAria",
    ):
        assert pin in src, f"the aria lookup left the page: {pin}"

    # the re-frozen-literal refusals (the pre-flight aria literals that
    # moved into the dictionary — each was unique to its stage region)
    for refusal in (
        'aria-label="ADMET SMILES batch"',
        'aria-label="DTA pairs batch"',
    ):
        assert refusal not in src, f"the aria literal re-froze: {refusal}"

    # the machine VALUE stays machine — the seeded textarea payloads
    # stand verbatim (page-local, never dictionary chrome)
    for machine_pin in (
        '"CC(=O)Oc1ccccc1C(=O)O\\nCN1C=NC2=C1C(=O)N(C)C(=O)N2C"',
        '"CCO,MKTAYIAKQRQISFVKSHFSRQ,5.0\\nCCN,GAVLILKKGGSSHHTRPFSL,5.5\\nCCC,ACDEFGHIKLMNPQRSTVWY,6.0"',
    ):
        assert machine_pin in src, f"the machine payload left: {machine_pin}"


def test_the_ml_admet_dta_aria_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlAdmet`` and ``mlDta`` branches
    with the identical flat key inventories (7 and 12 keys after the
    r563 appends); the two new English values are the pre-flight aria
    literals verbatim; the Persian is a real translation with the
    machine tokens ADMET / SMILES / DTA kept Latin inside the Persian
    prose."""
    en_admet = _ts_branch(I18N / "en.ts", "mlAdmet")
    fa_admet = _ts_branch(I18N / "fa.ts", "mlAdmet")
    en_dta = _ts_branch(I18N / "en.ts", "mlDta")
    fa_dta = _ts_branch(I18N / "fa.ts", "mlDta")

    assert sorted(en_admet) == sorted(fa_admet) and len(en_admet) == 7
    assert sorted(en_dta) == sorted(fa_dta) and len(en_dta) == 12

    # the frozen English aria anchors (the pre-flight literals verbatim)
    assert en_admet["smilesBatchAria"] == "ADMET SMILES batch"
    assert en_dta["pairsBatchAria"] == "DTA pairs batch"

    # the machine tokens stay Latin inside the Persian arias
    assert "ADMET" in fa_admet["smilesBatchAria"]
    assert "SMILES" in fa_admet["smilesBatchAria"]
    assert "DTA" in fa_dta["pairsBatchAria"]

    # the Persian is real Persian (the new values carry Arabic-script
    # characters)
    assert any("\u0600" <= ch <= "\u06FF" for ch in fa_admet["smilesBatchAria"])
    assert any("\u0600" <= ch <= "\u06FF" for ch in fa_dta["pairsBatchAria"])


def test_the_ml_admet_dta_aria_ride_is_pinned() -> None:
    """The r563 aria lane's vitest twin carries the dictionary-aria,
    machine-payload, runtime-switch, and data-guard assertions so the
    ride cannot silently regress to page-local aria literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "ml"
        / "__tests__"
        / "MLAdmetDtaAria.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlAdmet.smilesBatchAria",
        "en.mlDta.pairsBatchAria",
        "fa.mlAdmet.smilesBatchAria",
        "fa.mlDta.pairsBatchAria",
        "Object.keys(fa.mlAdmet)",
        "Object.keys(fa.mlDta)",
        "CC(=O)Oc1ccccc1C(=O)O",
        "CCO,MKTAYIAKQRQISFVKSHFSRQ,5.0",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
