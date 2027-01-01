# part27 Phase 6 (r583 — the thirty-rounds firing continuing, the
# wave-3 page-tails lane over PK/PD + MD + Generative) — the three
# pages' residual page-local tails' i18n lane guards: the PK/PD Import
# stage's registered-dataset-bridge arias (the ``pkpdDiagnostics``
# key-append), the PK/PD Export stage's artifacts-card title (the
# ``pkpdFit`` key-append), the MD Validate stage's Molecule3D
# trajectory-playback title (the ``mdLoadTopology`` key-append), the MD
# Export stage's artifacts-card title (the ``mdInspect`` key-append),
# and the Generative feature-space sample card's artifacts title (the
# ``generativeGenerate`` key-append) — the r583 rides and the
# PkpdMdGenTails twin. Staged for tests/test_frontend_i18n.py — the
# module constants _read, _ts_branch, SRC, I18N, FRONTEND and the
# page constants PKPD_PAGE, MD_PAGE, GENERATIVE_PAGE already exist
# there (reused, never redefined; the page constants match the r553 /
# r547 / r550 lanes' own values — a re-assignment is a no-op).

PKPD_MD_GEN_TAILS_TWIN = (
    FRONTEND
    / "src"
    / "features"
    / "pkpd"
    / "__tests__"
    / "PkpdMdGenTails.i18n.test.tsx"
)


def test_the_pkpd_md_gen_tails_lane_consumes_the_dictionary() -> None:
    """The three pages' residual page-local tails ride the live locale
    — the PK/PD Import stage's registered-dataset bridge through the
    ``pkpdDiagnostics`` extension (the page's first-bound entry lane:
    the bridge imports the series whose NCA verdicts that branch
    owns), the PK/PD Export stage's artifacts-card title through the
    ``pkpdFit`` extension (the export lane exports the fit stage's
    curve rows / PBPK frame / PD table), the MD Validate stage's
    Molecule3D playback title through the ``mdLoadTopology`` extension
    (the stage-one lane whose loaded stack the view plays back), the
    MD Export stage's artifacts-card title through the ``mdInspect``
    extension (the export exports the Inspect stage's analysis rows),
    and the Generative feature-space sample card's artifacts title
    through the ``generativeGenerate`` extension — while every
    machine VALUE stays machine (the registry's own rows, the
    dataset's own column names, the ODE NCA column's C2 placeholder,
    the export format tokens, the sampled numbers, the parity
    report, the engine's own note) — a re-frozen English literal in
    any of these tails is a red test."""
    pkpd = _read(PKPD_PAGE)

    # the lookup render sites — the three bridge arias + the export
    # artifacts title (the page-level bindings carry both regions)
    for pin in (
        "diagnosticsStrings.bridgeDatasetAria",
        "diagnosticsStrings.bridgeTimeColumnAria",
        "diagnosticsStrings.bridgeConcColumnAria",
        "fitStrings.artifactsCardTitle",
    ):
        assert pin in pkpd, f"the lane lookup left the PK/PD page: {pin}"

    # the re-frozen-literal refusals — the pre-flight aria/title
    # literals that moved into the dictionary
    for refusal in (
        'aria-label="the registered dataset"',
        'aria-label="the times column"',
        'aria-label="the concentration column"',
        'title="PK/PD workflow artifacts"',
    ):
        assert refusal not in pkpd, f"the literal re-froze: {refusal}"

    # the machine VALUES stay machine: the ODE NCA column's C2
    # placeholder, the registry's own option rows, the column names
    for machine_pin in (
        'placeholder="C2"',
        "{entry.name} · {entry.shape[0]} rows · {entry.columns.length} columns",
        "{bridgeDataset.columns.map((column) => (",
    ):
        assert machine_pin in pkpd, f"the machine pin left: {machine_pin}"

    md = _read(MD_PAGE)
    for pin in (
        "loadStrings.trajectory3dTitle",
        "inspectStrings.artifactsCardTitle",
    ):
        assert pin in md, f"the lane lookup left the MD page: {pin}"
    for refusal in (
        'title="Trajectory playback (3D)"',
        'title="Molecular-dynamics workflow artifacts"',
    ):
        assert refusal not in md, f"the literal re-froze: {refusal}"
    # the machine VALUES stay machine: the caller-owned bond-note
    # constant, the pinned display height, the Molecule3D mount's own
    # frames/atoms plumbing
    for machine_pin in (
        "bondNote={MD_3D_BOND_NOTE}",
        "height={320}",
        "atoms={trajectory3d.atoms}",
        "frames={trajectory3d.frames}",
    ):
        assert machine_pin in md, f"the machine pin left: {machine_pin}"

    gen = _read(GENERATIVE_PAGE)
    assert "t.generativeGenerate.artifactsCardTitle" in gen, (
        "the FeatureSampleCard title lookup left the Generative page"
    )
    # the nested result-card component binds its own hook (the r573
    # CnnModelCard precedent)
    for pin in (
        "function FeatureSampleCard(",
        "const { t } = useTranslation();",
    ):
        assert pin in gen, f"the nested-component binding left: {pin}"
    assert 'title="Generative workflow artifacts"' not in gen, (
        "the artifacts title re-froze"
    )
    # the machine rows stay machine: the sampled numbers, the parity
    # report, the engine's own note
    for machine_pin in (
        "{result.nSampled} synthetic rows",
        "{result.quality.nRef} reference rows",
        "{result.note}",
    ):
        assert machine_pin in gen, f"the machine pin left: {machine_pin}"


def test_the_pkpd_md_gen_tails_branch_is_bilingual() -> None:
    """Both dictionaries carry the five extended branches with the
    identical flat key inventories — ``pkpdDiagnostics`` 106 (103 +
    this lane's three bridge arias), ``pkpdFit`` 44 letter-only (43 +
    the artifactsCardTitle; the branch's two digit-keyed entries ride
    outside the flat extractor, 46 keys in total), ``mdLoadTopology``
    32 under the flat extractor (the digit-carrying
    trajectory3dTitle rides outside it — the docking lane's
    ligand3dTitle precedent — pinned directly below, 33 keys in
    total), ``mdInspect`` 45 (44 + this lane's artifactsCardTitle),
    and ``generativeGenerate`` 65 (64 + this lane's
    artifactsCardTitle — the r575 lane's five-key append already trued
    the old r550 guard's assert to 64); the English values are the
    pages' pre-flight literals verbatim (the frozen anchors); the
    Persian is a real
    translation with the machine tokens (PK/PD, 3D) kept Latin inside
    the Persian prose — every new Persian value carries Arabic-script
    characters."""
    for branch_name, expected_len in (
        ("pkpdDiagnostics", 106),
        ("pkpdFit", 44),
        ("mdLoadTopology", 32),
        ("mdInspect", 45),
        ("generativeGenerate", 65),
    ):
        en_branch = _ts_branch(I18N / "en.ts", branch_name)
        fa_branch = _ts_branch(I18N / "fa.ts", branch_name)
        assert sorted(en_branch) == sorted(fa_branch), branch_name
        assert len(en_branch) == expected_len, branch_name

    en_diag = _ts_branch(I18N / "en.ts", "pkpdDiagnostics")
    fa_diag = _ts_branch(I18N / "fa.ts", "pkpdDiagnostics")
    en_fit = _ts_branch(I18N / "en.ts", "pkpdFit")
    fa_fit = _ts_branch(I18N / "fa.ts", "pkpdFit")
    en_inspect = _ts_branch(I18N / "en.ts", "mdInspect")
    fa_inspect = _ts_branch(I18N / "fa.ts", "mdInspect")
    en_generate = _ts_branch(I18N / "en.ts", "generativeGenerate")
    fa_generate = _ts_branch(I18N / "fa.ts", "generativeGenerate")

    # the English frozen anchors — the pre-flight literals verbatim
    assert en_diag["bridgeDatasetAria"] == "the registered dataset"
    assert en_diag["bridgeTimeColumnAria"] == "the times column"
    assert en_diag["bridgeConcColumnAria"] == "the concentration column"
    assert en_fit["artifactsCardTitle"] == "PK/PD workflow artifacts"
    assert en_inspect["artifactsCardTitle"] == (
        "Molecular-dynamics workflow artifacts"
    )
    assert en_generate["artifactsCardTitle"] == "Generative workflow artifacts"

    # the digit-carrying trajectory3dTitle rides outside the flat
    # extractor — the direct source-line pins (the docking lane's own
    # 3D-key form, both locales' exact LIVE lines)
    en_src = _read(I18N / "en.ts")
    fa_src = _read(I18N / "fa.ts")
    assert 'trajectory3dTitle: "Trajectory playback (3D)",' in en_src, (
        "the trajectory3dTitle en line pin failed"
    )
    assert 'trajectory3dTitle: "بازپخشِ مسیر (3D)",' in fa_src, (
        "the trajectory3dTitle fa line pin failed"
    )

    # the Persian frozen anchors (the viz bridgeDatasetAriaLabel voice
    # byte-identical for the shared aria; the docking
    # «مصنوع‌هایِ گردش‌کارِ …» artifacts-title form)
    assert fa_diag["bridgeDatasetAria"] == "مجموعه‌دادهٔ ثبت‌شده"
    assert fa_diag["bridgeTimeColumnAria"] == "ستونِ زمان‌ها"
    assert fa_diag["bridgeConcColumnAria"] == "ستونِ غلظت"
    assert fa_fit["artifactsCardTitle"] == "مصنوع‌هایِ گردش‌کارِ PK/PD"
    assert fa_inspect["artifactsCardTitle"] == (
        "مصنوع‌هایِ گردش‌کارِ پویایی‌شناسیِ مولکولی"
    )
    assert fa_generate["artifactsCardTitle"] == "مصنوع‌هایِ گردش‌کارِ مولد"

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "PK/PD" in fa_fit["artifactsCardTitle"]
    assert "3D" in fa_src.split("trajectory3dTitle:", 1)[1].split("\n", 1)[0]

    # the new Persian values are real Persian (Arabic-script characters)
    for value in (
        fa_diag["bridgeDatasetAria"],
        fa_diag["bridgeTimeColumnAria"],
        fa_diag["bridgeConcColumnAria"],
        fa_fit["artifactsCardTitle"],
        fa_inspect["artifactsCardTitle"],
        fa_generate["artifactsCardTitle"],
    ):
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), value


def test_the_pkpd_md_gen_tails_ride_is_pinned() -> None:
    """The r583 vitest twin (PkpdMdGenTails.i18n.test.tsx) carries the
    frozen-anchor, bridge-drive, machine-values, runtime-switch,
    Persian-drive, and data-guard assertions for all three pages'
    tails so the rides cannot silently regress to page-local
    literals."""
    twin = _read(PKPD_MD_GEN_TAILS_TWIN)
    for pin in (
        # the PK/PD tail — the bridge arias + the artifacts title
        "en.pkpdDiagnostics.bridgeDatasetAria",
        "en.pkpdDiagnostics.bridgeTimeColumnAria",
        "en.pkpdDiagnostics.bridgeConcColumnAria",
        "fa.pkpdDiagnostics.bridgeDatasetAria",
        "fa.pkpdDiagnostics.bridgeTimeColumnAria",
        "fa.pkpdDiagnostics.bridgeConcColumnAria",
        "en.pkpdFit.artifactsCardTitle",
        "fa.pkpdFit.artifactsCardTitle",
        "demo · 5 rows · 3 columns",
        'getByPlaceholderText("C2")',
        '"1 · Import Data"',
        # the MD tail — the playback title + the artifacts title
        "en.mdLoadTopology.trajectory3dTitle",
        "fa.mdLoadTopology.trajectory3dTitle",
        "en.mdLoadTopology.sourceInlineLabel",
        "en.mdLoadTopology.loadValidateButton",
        "en.mdInspect.artifactsCardTitle",
        "fa.mdInspect.artifactsCardTitle",
        'fa.stageVocabulary["molecular-dynamics"].export.label',
        # the Generative tail — the sample card's artifacts title
        "en.generativeGenerate.artifactsCardTitle",
        "fa.generativeGenerate.artifactsCardTitle",
        "Train the feature GAN",
        "Sample rows",
        "24 synthetic rows · 60 reference rows",
        "corr L1 0\\.120",
        # the runtime locale switch + the data guards
        'getSettingsStore().update({ language: "fa" })',
        "Object.keys(fa.pkpdDiagnostics)",
        "Object.keys(fa.pkpdFit)",
        "Object.keys(fa.mdLoadTopology)",
        "Object.keys(fa.mdInspect)",
        "Object.keys(fa.generativeGenerate)",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
