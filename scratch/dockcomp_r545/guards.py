# r545 (the thirty-rounds firing continuing — the docking completion
# pass; the ``dockingLigands`` + ``dockingReceptor`` branch + page ride
# landed by the concurrent authoring session, THIS is the verification
# layer) — the Docking page-body's two opening lanes' guards: the
# Select Ligands + Prepare Ligands stages lane (the ``dockingLigands``
# branch, the DockingLigands twin, and the ride) and the Prepare
# Receptor stage lane (the ``dockingReceptor`` branch, the
# DockingReceptorGrid twin, and the ride). Staged for
# tests/test_frontend_i18n.py — the module constants _read, _ts_branch,
# SRC, I18N, FRONTEND, DOCKING_PAGE and DOCKING_CLIENT already exist
# there (reused, never redefined). The lanes' own constants are defined
# fresh here (no other guard has claimed them yet).

DOCKING_LIGANDS_TWIN = (
    FRONTEND
    / "src"
    / "features"
    / "docking"
    / "__tests__"
    / "DockingLigands.i18n.test.tsx"
)
DOCKING_RECEPTOR_TWIN = (
    FRONTEND
    / "src"
    / "features"
    / "docking"
    / "__tests__"
    / "DockingReceptorGrid.i18n.test.tsx"
)


def _ligands_region(src: str) -> str:
    """The Select Ligands + Prepare Ligands stages' region — the lane's
    two opening stages, from the ligand stage's gate to the receptor
    stage's gate; region-scoped refusals fail exactly when a literal
    returns to THIS lane's stages (the neighboring stages' own copies
    are theirs until their own lanes land)."""
    start = src.index('{stage === "ligands"')
    end = src.index('{stage === "receptor"')
    return src[start:end]


def _receptor_region(src: str) -> str:
    """The Prepare Receptor stage's region — from its stage gate to the
    binding-site-grid stage's gate; region-scoped refusals fail exactly
    when a literal returns to THIS stage (the neighboring stages' own
    copies are theirs until their own lanes land)."""
    start = src.index('{stage === "receptor"')
    end = src.index('{stage === "binding-site-grid"')
    return src[start:end]


def test_the_docking_ligands_lane_consumes_the_dictionary() -> None:
    """The Docking page renders its two opening stages — the ligand
    list card (title, description, the textarea's aria label, the three
    count badges' templates, the request-cap note) and the ligand PDBQT
    card (title with its route-bounds description, the ligand picker
    with its empty option, the name/charge/seed labels, the prepare pair
    with its busy label, the route note, and the artifact card's
    empty-state pair with the download action) — through the
    ``dockingLigands`` branch while every machine VALUE (the SMILES
    lines and the parsed counts inside the badge slots, the artifact
    identity line, the ethanol/0 example placeholders, the digest span,
    the request keys) stays machine — a re-frozen English literal in
    the ligands lane's stage region is a red test."""
    src = _read(DOCKING_PAGE)
    region = _ligands_region(src)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.dockingLigands" in src
    assert "ligandStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per key of the branch (20)
    for pin in (
        "ligandStrings.ligandListTitle",
        "ligandStrings.ligandListDescription",
        "ligandStrings.ligandListAria",
        "ligandStrings.rowsBadgeTemplate",
        "ligandStrings.uniqueBadgeTemplate",
        "ligandStrings.duplicatesBadgeTemplate",
        "ligandStrings.capNote",
        "ligandStrings.ligandPdbqtTitle",
        "ligandStrings.ligandPdbqtDescription",
        "ligandStrings.ligandToPrepareLabel",
        "ligandStrings.pasteFirstOption",
        "ligandStrings.nameLabel",
        "ligandStrings.chargeLabel",
        "ligandStrings.seedLabel",
        "ligandStrings.embeddingLabel",
        "ligandStrings.prepareLigandButton",
        "ligandStrings.ligandRouteNote",
        "ligandStrings.downloadButton",
        "ligandStrings.ligandArtifactTitle",
        "ligandStrings.ligandArtifactDescription",
    ):
        assert pin in region, f"the lane lookup left the ligands stage: {pin}"

    # the machine VALUE stays machine — the SMILES textarea, the
    # picker's own SMILES options, the ethanol/0 example placeholders,
    # the artifact identity line + digest span, and the prepare
    # disarm all ride the machine state
    for machine_pin in (
        'placeholder="ethanol"',
        'placeholder="0"',
        "min={0}",
        "value={ligandText}",
        "value={smiles}",
        'disabled={ligandBusy || selectedSmiles === ""}',
        "ligandResult.artifact.filename",
        "ligandResult.smiles} \u00b7 {ligandResult.size_bytes} B",
        "sha256.slice(0, 16)",
        "ligandResult.artifact.artifact_id",
        "{ligandDigest}",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the request the service receives rides the backend's own
    # LigandPdbqtRequest field names (the page's handler lane
    # serializes the machine option names)
    for request_pin in (
        "dockingApi.ligandPdbqt({",
        "smiles: selectedSmiles,",
        'name: ligName.trim() === "" ? null : ligName.trim(),',
        "charge: chargeValue,",
        "seed: ligSeed,",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"
    client = _read(DOCKING_CLIENT)
    for wire_pin in (
        "smiles: options.smiles,",
        "name: options.name,",
        "charge: options.charge,",
        "seed: options.seed,",
        '"/api/v1/docking/ligand/pdbqt",',
    ):
        assert wire_pin in client, f"the wire pin left: {wire_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (the distinctive forms page-wide)
    for refusal in (
        '"Ligand list"',
        "One SMILES per row. Duplicates collapse",
        '"the ligand SMILES list"',
        "the route caps the request at 2000 SMILES",
        "The `LigandPdbqtRequest` bounds, verbatim from the route",
        "paste ligands above first\u2026",
        "name (blank = route default)",
        "charge (blank = auto)",
        '"Prepare ligand PDBQT"',
        "an invalid SMILES is the route's own honest 422",
        "The prepared ligand PDBQT registers here",
        "The ligand artifact",
        "the ligand to prepare",
        '"embedding\u2026"',
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # the shared-looking ones scoped to the lane's stage region (the
    # download action may ride the neighboring lanes' own branches;
    # "seed"/"Download" as bare quoted literals only re-freeze inside
    # this lane's stages)
    for refusal in (
        '"Download"',
        '"seed"',
    ):
        assert refusal not in region, (
            f"the literal re-froze into the ligands stage region: {refusal}"
        )


def test_the_docking_ligands_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dockingLigands`` branch with the
    identical flat key inventory (20 keys); the English values are the
    ride's pre-flight literals verbatim (the frozen anchors); the
    Persian is a real translation with the machine tokens (SMILES,
    PDBQT, LigandPdbqtRequest, sha256, POST
    /api/v1/docking/ligand/pdbqt, \u2264 80, \u221210\u202610,
    0\u20262\u00b3\u00b9\u22121) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dockingLigands")
    fa_branch = _ts_branch(I18N / "fa.ts", "dockingLigands")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 20

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["ligandListTitle"] == "Ligand list"
    assert en_branch["ligandListAria"] == "the ligand SMILES list"
    assert en_branch["rowsBadgeTemplate"] == "{0} rows"
    assert en_branch["pasteFirstOption"] == "paste ligands above first\u2026"
    assert en_branch["ligandArtifactTitle"] == "The ligand artifact"
    assert en_branch["prepareLigandButton"] == "Prepare ligand PDBQT"
    assert en_branch["capNote"] == (
        "\u2014 the route caps the request at 2000 SMILES, its own bound."
    )
    assert en_branch["ligandPdbqtDescription"] == (
        "The `LigandPdbqtRequest` bounds, verbatim from the route "
        "(name \u2264 80 chars, charge \u221210\u202610, seed "
        "0\u20262\u00b3\u00b9\u22121)."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "SMILES" in fa_branch["capNote"]
    assert "POST /api/v1/docking/ligand/pdbqt" in fa_branch["ligandRouteNote"]
    assert "LigandPdbqtRequest" in fa_branch["ligandPdbqtDescription"]
    assert "\u2264 80" in fa_branch["ligandPdbqtDescription"]
    assert "2\u00b3\u00b9\u22121" in fa_branch["ligandPdbqtDescription"]
    assert "sha256" in fa_branch["ligandArtifactDescription"]
    # identical slot sets both locales (the three badge templates)
    for key in (
        "rowsBadgeTemplate",
        "uniqueBadgeTemplate",
        "duplicatesBadgeTemplate",
    ):
        assert "{0}" in en_branch[key]
        assert "{0}" in fa_branch[key]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key

    # one Persian anchor pinned literally (the busy label)
    assert fa_branch["embeddingLabel"] == (
        "\u062f\u0631 \u062d\u0627\u0644\u0650 \u0647\u0645\u200c\u06af\u0630\u0627\u0631\u06cc\u2026"
    )


def test_the_docking_ligands_ride_is_pinned() -> None:
    """The Select Ligands + Prepare Ligands stages lane's vitest twin
    carries the frozen-anchor, badge-machine, prepare-click,
    request-payload, machine-artifact, busy-label, error-path,
    runtime-switch, Persian-from-start, and data-guard assertions so
    the ride cannot silently regress to page-local literals."""
    twin = _read(DOCKING_LIGANDS_TWIN)
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the machine
    # badges, the machine request payload, the machine artifact, the
    # runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.dockingLigands.ligandListTitle",
        "en.dockingLigands.ligandListDescription",
        "en.dockingLigands.ligandListAria",
        "en.dockingLigands.prepareLigandButton",
        "en.dockingLigands.ligandArtifactTitle",
        "en.dockingLigands.embeddingLabel",
        "fa.dockingLigands.ligandRouteNote",
        "fa.dockingLigands.ligandPdbqtTitle",
        "fa.dockingLigands.prepareLigandButton",
        "fa.dockingLigands.ligandListTitle",
        "fa.dockingLigands.ligandArtifactDescription",
        "Object.keys(fa.dockingLigands)",
        '"Select Ligands"',
        "5 rows",
        "4 unique",
        "1 duplicates",
        "5 \u0631\u062f\u06cc\u0641",
        'smiles: "CCO",',
        "seed: 0,",
        "ethanol.pdbqt",
        "POST /api/v1/docking/ligand/pdbqt",
        'getSettingsStore().update({ language: "fa" })',
        'fa.stageVocabulary["molecular-docking"]',
        "renderAtStage",
        "gotoStage",
        "\u062f\u0631 \u062d\u0627\u0644\u0650 \u0647\u0645\u200c\u06af\u0630\u0627\u0631\u06cc\u2026",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_docking_receptor_lane_consumes_the_dictionary() -> None:
    """The Docking page renders its Prepare Receptor stage — the Import
    files card (title, description, the two drop-zone labels, the
    import pair with its busy label, the route note, the two note aria
    labels, the rejected-rows toggle's lead/noun/template composed
    through countedNoun), the receptor paste card (title,
    description, the textarea's aria label, the filename/format/chain
    labels, the pdbqt/pdb format options, the three cleanup
    checkboxes, the audited bad-residue checkbox with its two
    conditional tooltips, the prepare pair with its busy label, the
    route note), the near-site confirmation block (title, the {0}-slot
    body, the confirm/cancel pair), and the report card's empty-state
    pair — through the ``dockingReceptor`` branch while every machine
    VALUE (the PDBQT/PDB example text, the chain example, the report
    lines, the bad-residue records and their NEAR-the-site verdicts,
    the staged-file line, the digest span, the request keys) stays
    machine — a re-frozen English literal in the receptor stage region
    is a red test."""
    src = _read(DOCKING_PAGE)
    region = _receptor_region(src)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.dockingReceptor" in src
    assert "receptorStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per key of the branch (38)
    for pin in (
        "receptorStrings.importFilesTitle",
        "receptorStrings.importFilesDescription",
        "receptorStrings.receptorStructureLabel",
        "receptorStrings.ligandStructuresLabel",
        "receptorStrings.importingLabel",
        "receptorStrings.importStructuresButton",
        "receptorStrings.importRouteNote",
        "receptorStrings.receptorImportNoteAria",
        "receptorStrings.ligandImportNoteAria",
        "receptorStrings.rejectedShowLead",
        "receptorStrings.rejectedHideLead",
        "receptorStrings.rejectedRowNoun",
        "receptorStrings.rejectedRowsTemplate",
        "receptorStrings.receptorPdbqtTitle",
        "receptorStrings.receptorPdbqtDescription",
        "receptorStrings.receptorTextAria",
        "receptorStrings.filenameLabel",
        "receptorStrings.formatLabel",
        "receptorStrings.receptorFormatAria",
        "receptorStrings.formatOptionPdbqt",
        "receptorStrings.formatOptionPdb",
        "receptorStrings.chainLabel",
        "receptorStrings.removeWatersCheck",
        "receptorStrings.keepHetatmCheck",
        "receptorStrings.stripHydrogensCheck",
        "receptorStrings.badResiduesCheck",
        "receptorStrings.badResiduesTooltipPdb",
        "receptorStrings.badResiduesTooltipOther",
        "receptorStrings.preparingLabel",
        "receptorStrings.prepareReceptorButton",
        "receptorStrings.receptorRouteNote",
        "receptorStrings.badResConfirmTitle",
        "receptorStrings.badResConfirmBodyTemplate",
        "receptorStrings.badResConfirmButton",
        "receptorStrings.cancelButton",
        "receptorStrings.downloadButton",
        "receptorStrings.receptorArtifactTitle",
        "receptorStrings.receptorArtifactDescription",
    ):
        assert pin in region, f"the lane lookup left the receptor stage: {pin}"

    # the machine VALUE stays machine — the import suffix whitelists,
    # the PDBQT example text, the chain example, the reject rows, the
    # report lines with their NEAR-the-site verdicts, the countedNoun
    # composition, and the pdbqt/pdb option values
    for machine_pin in (
        'accept=".pdb,.pdbqt,.cif,.mmcif"',
        'accept=".sdf,.mol,.smi,.smiles"',
        'placeholder="REMARK  Name = receptor&#10;ATOM      1  CA  ALA A   1 ..."',
        'placeholder="A"',
        "value={receptorText}",
        "row {row.row}",
        "\u2014 {row.input}: {row.reason}",
        'value="pdbqt"',
        'value="pdb"',
        "mode {receptorResult.report.mode}",
        "input_atoms} input atoms",
        "output_atoms} output atoms",
        "waters removed",
        "hydrogens_removed} hydrogens",
        "\u2014 NEAR the binding site",
        "bad_residue_atoms[rid]",
        "bad_residues_near_site.includes(rid)",
        "countedNoun(",
        "bad_residues_removed} bad",
        'chains.join(", ") || "\u2014"',
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the requests the services receive ride the backend's own
    # ReceptorPrepareRequest field names + the multipart import parts
    # (the page's handler lanes serialize the machine option names; the
    # near-site confirmation gate rides the route's own 422 shape)
    for request_pin in (
        "dockingApi.receptorPrepare({",
        "pdbqtText: receptorText,",
        "format: receptorFormat,",
        'filename: receptorFilename.trim() === "" ? "receptor.pdbqt" : receptorFilename.trim(),',
        "removeWaters,",
        "keepHetatm,",
        'chain: receptorChain.trim() === "" ? null : receptorChain.trim(),',
        "stripHydrogens,",
        'allowBadRes: receptorFormat === "pdb" && allowBadRes,',
        "bindingSite: {",
        "confirmBadRes,",
        "badResConfirmation(error)",
        "dockingApi.importStructures({",
        "receptor: receptorImport !== null ? receptorImport.file : null,",
        "ligand: ligandImport !== null ? ligandImport.file : null,",
        "unsupported file type",
        "imported from file:",
        "the mmCIF lane the paste toggle does not carry",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"
    client = _read(DOCKING_CLIENT)
    for wire_pin in (
        "pdbqt_text: options.pdbqtText,",
        "remove_waters: options.removeWaters,",
        "keep_hetatm: options.keepHetatm,",
        "strip_hydrogens: options.stripHydrogens,",
        "allow_bad_res: options.allowBadRes,",
        "confirm_bad_res: options.confirmBadRes === true,",
        '"/api/v1/docking/receptor/prepare",',
        'form.append("receptor", options.receptor, options.receptor.name);',
        'form.append("ligand", options.ligand, options.ligand.name);',
        '"/api/v1/docking/import",',
    ):
        assert wire_pin in client, f"the wire pin left: {wire_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (the distinctive forms page-wide)
    for refusal in (
        "and ligand (.sdf / .mol / .smi) files, uploaded and validated server-side",
        '"receptor structure"',
        '"ligand structures"',
        '"importing\u2026"',
        '"Import structures"',
        "sync by design; a wrong suffix is the route's own 415",
        "an unparseable molecule its 422",
        '"Receptor PDBQT text"',
        "Paste the receptor PDBQT; the preparation runs server-side",
        '"the pasted receptor text"',
        '"pdbqt \u2014 passthrough re-filter"',
        '"pdb \u2014 the Meeko lane"',
        "chain (blank = all)",
        '"remove waters"',
        '"keep HETATM"',
        '"strip hydrogens"',
        '"auto-remove bad residues (audited)"',
        "residues Meeko's templates cannot match",
        "every removal is named and atom-counted in the report",
        "removals near the stage-4 grid center require an explicit confirmation",
        '"Only the pdb (Meeko) lane can hit broken residue templates"',
        '"preparing\u2026"',
        '"Prepare receptor"',
        "the request fields are the route's own `ReceptorPrepareRequest` fields",
        '"Confirm removal near the binding site"',
        "The bad-residue fallback would remove residues",
        "Deleting structure inside the docking site changes the physics",
        '"Confirm removal and prepare"',
        '"The receptor report + artifact"',
        "The preparation audit (input/output atoms, removed waters/hydrogens, chains)",
        "the cleaned receptor artifact register here",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # the shared-looking ones scoped to the stage region (the page's
    # own top comment carries an "Import files" mention, and the
    # download/cancel/toggle nouns may ride the neighboring lanes' own
    # branches — a quoted literal only re-freezes inside this stage)
    for refusal in (
        '"Import files"',
        '"Cancel"',
        '"Download"',
        '"Show"',
        '"Hide"',
        '"row"',
        '"filename"',
        '"format"',
    ):
        assert refusal not in region, (
            f"the literal re-froze into the receptor stage region: {refusal}"
        )


def test_the_docking_receptor_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dockingReceptor`` branch with the
    identical flat key inventory (38 keys); the English values are the
    ride's pre-flight literals verbatim (the frozen anchors, the JSX
    entities normalized to the rendered characters); the Persian is a
    real translation with the machine tokens (pdbqt, pdb, Meeko,
    HETATM, AD4, Gasteiger, prepare_protein, RDKit, SMILES, POST
    /api/v1/docking/import, POST /api/v1/docking/receptor/prepare,
    part25, ReceptorPrepareRequest) kept Latin inside the Persian
    prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dockingReceptor")
    fa_branch = _ts_branch(I18N / "fa.ts", "dockingReceptor")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 38

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["importFilesTitle"] == "Import files"
    assert en_branch["importStructuresButton"] == "Import structures"
    assert en_branch["receptorTextAria"] == "the pasted receptor text"
    assert en_branch["rejectedRowsTemplate"] == "the {0} rejected {1}"
    assert en_branch["rejectedRowNoun"] == "row"
    assert en_branch["formatOptionPdbqt"] == "pdbqt \u2014 passthrough re-filter"
    assert en_branch["badResiduesCheck"] == "auto-remove bad residues (audited)"
    assert en_branch["badResConfirmTitle"] == (
        "Confirm removal near the binding site"
    )
    assert en_branch["badResConfirmButton"] == "Confirm removal and prepare"
    assert en_branch["cancelButton"] == "Cancel"
    assert en_branch["downloadButton"] == "Download"
    assert en_branch["receptorArtifactTitle"] == "The receptor report + artifact"
    assert en_branch["badResiduesTooltipOther"] == (
        "Only the pdb (Meeko) lane can hit broken residue templates."
    )
    assert en_branch["badResConfirmBodyTemplate"] == (
        "The bad-residue fallback would remove residues whose centroid "
        "falls inside the stage-4 grid box ({0}). Deleting structure "
        "inside the docking site changes the physics of every pose "
        "scored there."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "POST /api/v1/docking/import" in fa_branch["importRouteNote"]
    assert "prepare_protein" in fa_branch["importFilesDescription"]
    assert "RDKit" in fa_branch["importFilesDescription"]
    assert "Meeko" in fa_branch["formatOptionPdb"]
    assert "Meeko" in fa_branch["badResiduesTooltipPdb"]
    assert "part25" in fa_branch["badResiduesTooltipPdb"]
    assert "HETATM" in fa_branch["keepHetatmCheck"]
    assert "ReceptorPrepareRequest" in fa_branch["receptorRouteNote"]
    assert "POST /api/v1/docking/receptor/prepare" in fa_branch["receptorRouteNote"]
    assert "Gasteiger" in fa_branch["receptorRouteNote"]
    # identical slot sets both locales (the toggle + confirmation
    # templates — the counted noun fills the {1} slot)
    assert "{0}" in en_branch["rejectedRowsTemplate"]
    assert "{1}" in en_branch["rejectedRowsTemplate"]
    assert "{0}" in fa_branch["rejectedRowsTemplate"]
    assert "{1}" in fa_branch["rejectedRowsTemplate"]
    assert "{0}" in en_branch["badResConfirmBodyTemplate"]
    assert "{0}" in fa_branch["badResConfirmBodyTemplate"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key

    # one Persian anchor pinned literally (the busy label)
    assert fa_branch["preparingLabel"] == (
        "\u062f\u0631 \u062d\u0627\u0644\u0650 \u0622\u0645\u0627\u062f\u0647\u200c\u0633\u0627\u0632\u06cc\u2026"
    )


def test_the_docking_receptor_ride_is_pinned() -> None:
    """The Prepare Receptor stage lane's vitest twin (named
    DockingReceptorGrid — it also carries the absorbed binding-site
    grid stage's dictionary-ride assertions) carries the
    frozen-anchor, import-drive, rejected-rows-toggle, runtime-switch,
    Persian-from-start, near-site-template, and data-guard assertions
    so the ride cannot silently regress to page-local literals."""
    twin = _read(DOCKING_RECEPTOR_TWIN)
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine import + reject rows, the countedNoun composition, the
    # runtime switch, the Persian drive, the grid stage's absorbed
    # assertions, the data guards)
    for pin in (
        "en.dockingReceptor.importFilesTitle",
        "en.dockingReceptor.importFilesDescription",
        "en.dockingReceptor.receptorStructureLabel",
        "en.dockingReceptor.ligandStructuresLabel",
        "en.dockingReceptor.importStructuresButton",
        "en.dockingReceptor.importRouteNote",
        "en.dockingReceptor.receptorPdbqtTitle",
        "en.dockingReceptor.receptorTextAria",
        "en.dockingReceptor.formatOptionPdbqt",
        "en.dockingReceptor.badResiduesCheck",
        "en.dockingReceptor.receptorArtifactTitle",
        "en.dockingReceptor.badResConfirmBodyTemplate",
        "fa.dockingReceptor.importFilesTitle",
        "fa.dockingReceptor.receptorPdbqtTitle",
        "fa.dockingReceptor.badResiduesCheck",
        "fa.dockingReceptor.receptorRouteNote",
        "fa.dockingReceptor.rejectedRowsTemplate",
        "fa.dockingReceptor.rejectedRowNoun",
        '"Prepare Receptor"',
        '"Define Binding Site/Grid"',
        "Show the 2 rejected rows",
        "row 3",
        "broken_record",
        "ligand structures file",
        "receptor.pdbqt",
        "POST /api/v1/docking/import",
        "countedNoun",
        "grid provenance",
        "auto grid source",
        "en.dockingBindingSiteGrid.manualBoxTitle",
        "Object.keys(fa[branch])",
        'getSettingsStore().update({ language: "fa" })',
        'fa.stageVocabulary["molecular-docking"]',
        "renderAtStage",
        "\u062f\u0631 \u062d\u0627\u0644\u0650 \u0622\u0645\u0627\u062f\u0647\u200c\u0633\u0627\u0632\u06cc\u2026",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
