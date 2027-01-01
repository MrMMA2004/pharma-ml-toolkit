"""Pre-flight verification for the r545 staged guards — checks every
candidate pin/refusal against the LIVE tree so the staged guards are
guaranteed green when integrated (read-only; touches nothing)."""
from __future__ import annotations

import re
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit")
FRONTEND = ROOT / "frontend"
SRC = FRONTEND / "src"
I18N = SRC / "services" / "i18n"
DOCKING_PAGE = SRC / "features" / "docking" / "DockingPage.tsx"
DOCKING_CLIENT = SRC / "services" / "docking" / "client.ts"
TWIN_LIGANDS = (
    FRONTEND / "src" / "features" / "docking" / "__tests__"
    / "DockingLigands.i18n.test.tsx"
)
TWIN_RECEPTOR = (
    FRONTEND / "src" / "features" / "docking" / "__tests__"
    / "DockingReceptorGrid.i18n.test.tsx"
)


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def _ts_branch(path: Path, name: str) -> dict[str, str]:
    import json

    source = _read(path)
    m = re.search(r"\n  " + name + r": \{\n(.*?)\n  \},\n", source, re.DOTALL)
    assert m, f"no top-level {name} branch in {path.name}"
    out: dict[str, str] = {}
    for line in m.group(1).splitlines():
        entry = re.match(r'\s{4}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', line)
        if entry:
            out[entry.group(1)] = json.loads(entry.group(2))
    return out


src = _read(DOCKING_PAGE)
client = _read(DOCKING_CLIENT)
twin_ligands = _read(TWIN_LIGANDS)
twin_receptor = _read(TWIN_RECEPTOR)

failures: list[str] = []


def check(condition: bool, label: str) -> None:
    if not condition:
        failures.append(label)


# ---------------------------------------------------------------- regions
def _ligands_region(src: str) -> str:
    start = src.index('{stage === "ligands"')
    end = src.index('{stage === "receptor"')
    return src[start:end]


def _receptor_region(src: str) -> str:
    start = src.index('{stage === "receptor"')
    end = src.index('{stage === "binding-site-grid"')
    return src[start:end]


ligands_region = _ligands_region(src)
receptor_region = _receptor_region(src)

# ================================================================ LANE 1
# dockingLigands — the branch
en_lig = _ts_branch(I18N / "en.ts", "dockingLigands")
fa_lig = _ts_branch(I18N / "fa.ts", "dockingLigands")
check(sorted(en_lig) == sorted(fa_lig), "ligands key parity")
check(len(en_lig) == 20, f"ligands key count {len(en_lig)}")
check("ligandListTitle" in en_lig and "ligandArtifactDescription" in en_lig,
      "ligands branch endpoints")

# consumes: binding + lane var + render sites + machine pins
check("useTranslation" in src, "ligands: useTranslation")
check("t.dockingLigands" in src, "ligands: t.dockingLigands")
check("ligandStrings" in src, "ligands: lane var")
LIG_LOOKUP_PINS = [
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
]
for pin in LIG_LOOKUP_PINS:
    check(pin in ligands_region, f"ligands lookup pin missing: {pin}")

LIG_MACHINE_PINS = [
    'placeholder="ethanol"',
    'placeholder="0"',
    "min={0}",
    "value={ligandText}",
    "value={smiles}",
    "disabled={ligandBusy || selectedSmiles === \"\"}",
    "ligandResult.artifact.filename",
    "ligandResult.smiles} \u00b7 {ligandResult.size_bytes} B",
    "sha256.slice(0, 16)",
    "ligandResult.artifact.artifact_id",
    "{ligandDigest}",
]
for pin in LIG_MACHINE_PINS:
    check(pin in ligands_region, f"ligands machine pin missing: {pin}")

LIG_REQUEST_PINS = [
    "dockingApi.ligandPdbqt({",
    "smiles: selectedSmiles,",
    "name: ligName.trim() === \"\" ? null : ligName.trim(),",
    "charge: chargeValue,",
    "seed: ligSeed,",
]
for pin in LIG_REQUEST_PINS:
    check(pin in src, f"ligands request pin missing: {pin}")

LIG_WIRE_PINS = [
    "smiles: options.smiles,",
    "name: options.name,",
    "charge: options.charge,",
    "seed: options.seed,",
    '"/api/v1/docking/ligand/pdbqt",',
]
for pin in LIG_WIRE_PINS:
    check(pin in client, f"ligands wire pin missing: {pin}")

# refusals — page-wide (distinctive forms)
LIG_REFUSALS_PAGE = [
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
]
for refusal in LIG_REFUSALS_PAGE:
    check(refusal not in src, f"ligands page refusal PRESENT: {refusal!r}")

# refusals — region-scoped (shared-looking forms)
LIG_REFUSALS_REGION = [
    '"Download"',
    '"seed"',
]
for refusal in LIG_REFUSALS_REGION:
    check(refusal not in ligands_region,
          f"ligands region refusal PRESENT: {refusal!r}")

# bilingual — exact LIVE en anchors
LIG_ANCHORS = {
    "ligandListTitle": "Ligand list",
    "ligandListAria": "the ligand SMILES list",
    "rowsBadgeTemplate": "{0} rows",
    "ligandPdbqtDescription": (
        "The `LigandPdbqtRequest` bounds, verbatim from the route "
        "(name \u2264 80 chars, charge \u221210\u202610, seed 0\u20262\u00b3\u00b9\u22121)."
    ),
    "prepareLigandButton": "Prepare ligand PDBQT",
    "capNote": "\u2014 the route caps the request at 2000 SMILES, its own bound.",
    "pasteFirstOption": "paste ligands above first\u2026",
    "ligandArtifactTitle": "The ligand artifact",
}
for key, anchor in LIG_ANCHORS.items():
    check(en_lig[key] == anchor, f"ligands en anchor drift: {key}")

# bilingual — Latin machine tokens inside the LIVE Persian prose
check("SMILES" in fa_lig["capNote"], "fa ligands capNote SMILES")
check("POST /api/v1/docking/ligand/pdbqt" in fa_lig["ligandRouteNote"],
      "fa ligands route note token")
check("LigandPdbqtRequest" in fa_lig["ligandPdbqtDescription"],
      "fa ligands request type token")
check("sha256" in fa_lig["ligandArtifactDescription"], "fa ligands sha256")
check("\u2264 80" in fa_lig["ligandPdbqtDescription"], "fa ligands bound")
check("2\u00b3\u00b9\u22121" in fa_lig["ligandPdbqtDescription"], "fa ligands seed bound")
for key in ("rowsBadgeTemplate", "uniqueBadgeTemplate",
            "duplicatesBadgeTemplate"):
    check("{0}" in en_lig[key], f"ligands en slot {key}")
    check("{0}" in fa_lig[key], f"ligands fa slot {key}")
for key, value in fa_lig.items():
    check(any("\u0600" <= ch <= "\u06FF" for ch in value),
          f"ligands fa not Persian: {key}")
check(fa_lig["embeddingLabel"] == "\u062f\u0631 \u062d\u0627\u0644\u0650 "
      "\u0647\u0645\u200c\u06af\u0630\u0627\u0631\u06cc\u2026",
      "fa ligands embeddingLabel anchor")

# ride_is_pinned — twin pins PRESENT
LIG_TWIN_PINS = [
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
    "smiles: \"CCO\",",
    "seed: 0,",
    "ethanol.pdbqt",
    "POST /api/v1/docking/ligand/pdbqt",
    'getSettingsStore().update({ language: "fa" })',
    'fa.stageVocabulary["molecular-docking"]',
    "renderAtStage",
    "gotoStage",
    "\u062f\u0631 \u062d\u0627\u0644\u0650 \u0647\u0645\u200c\u06af\u0630\u0627\u0631\u06cc\u2026",
]
for pin in LIG_TWIN_PINS:
    check(pin in twin_ligands, f"ligands twin pin missing: {pin}")

# ================================================================ LANE 2
# dockingReceptor — the branch
en_rec = _ts_branch(I18N / "en.ts", "dockingReceptor")
fa_rec = _ts_branch(I18N / "fa.ts", "dockingReceptor")
check(sorted(en_rec) == sorted(fa_rec), "receptor key parity")
check(len(en_rec) == 38, f"receptor key count {len(en_rec)}")

check("useTranslation" in src, "receptor: useTranslation")
check("t.dockingReceptor" in src, "receptor: t.dockingReceptor")
check("receptorStrings" in src, "receptor: lane var")
REC_LOOKUP_PINS = [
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
]
for pin in REC_LOOKUP_PINS:
    check(pin in receptor_region, f"receptor lookup pin missing: {pin}")

REC_MACHINE_PINS = [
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
]
for pin in REC_MACHINE_PINS:
    check(pin in receptor_region, f"receptor machine pin missing: {pin}")

REC_HANDLER_PINS = [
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
]
for pin in REC_HANDLER_PINS:
    check(pin in src, f"receptor handler pin missing: {pin}")

REC_WIRE_PINS = [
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
]
for pin in REC_WIRE_PINS:
    check(pin in client, f"receptor wire pin missing: {pin}")

REC_REFUSALS_PAGE = [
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
]
for refusal in REC_REFUSALS_PAGE:
    check(refusal not in src, f"receptor page refusal PRESENT: {refusal!r}")

REC_REFUSALS_REGION = [
    '"Import files"',
    '"Cancel"',
    '"Download"',
    '"Show"',
    '"Hide"',
    '"row"',
    '"filename"',
    '"format"',
]
for refusal in REC_REFUSALS_REGION:
    check(refusal not in receptor_region,
          f"receptor region refusal PRESENT: {refusal!r}")

REC_ANCHORS = {
    "importFilesTitle": "Import files",
    "importStructuresButton": "Import structures",
    "receptorTextAria": "the pasted receptor text",
    "rejectedRowsTemplate": "the {0} rejected {1}",
    "rejectedRowNoun": "row",
    "formatOptionPdbqt": "pdbqt \u2014 passthrough re-filter",
    "badResiduesCheck": "auto-remove bad residues (audited)",
    "badResConfirmTitle": "Confirm removal near the binding site",
    "badResConfirmButton": "Confirm removal and prepare",
    "cancelButton": "Cancel",
    "downloadButton": "Download",
    "receptorArtifactTitle": "The receptor report + artifact",
    "badResConfirmBodyTemplate": (
        "The bad-residue fallback would remove residues whose centroid "
        "falls inside the stage-4 grid box ({0}). Deleting structure "
        "inside the docking site changes the physics of every pose "
        "scored there."
    ),
    "badResiduesTooltipOther": (
        "Only the pdb (Meeko) lane can hit broken residue templates."
    ),
}
for key, anchor in REC_ANCHORS.items():
    check(en_rec[key] == anchor, f"receptor en anchor drift: {key}")

check("POST /api/v1/docking/import" in fa_rec["importRouteNote"],
      "fa receptor import route token")
check("prepare_protein" in fa_rec["importFilesDescription"],
      "fa receptor prepare_protein token")
check("RDKit" in fa_rec["importFilesDescription"], "fa receptor RDKit token")
check("Meeko" in fa_rec["formatOptionPdb"], "fa receptor Meeko token")
check("Meeko" in fa_rec["badResiduesTooltipPdb"], "fa receptor tooltip Meeko")
check("part25" in fa_rec["badResiduesTooltipPdb"], "fa receptor part25")
check("HETATM" in fa_rec["keepHetatmCheck"], "fa receptor HETATM")
check("ReceptorPrepareRequest" in fa_rec["receptorRouteNote"],
      "fa receptor request type token")
check("POST /api/v1/docking/receptor/prepare" in fa_rec["receptorRouteNote"],
      "fa receptor prepare route token")
check("Gasteiger" in fa_rec["receptorRouteNote"], "fa receptor Gasteiger")
check("{0}" in en_rec["rejectedRowsTemplate"], "receptor en rows slot")
check("{1}" in en_rec["rejectedRowsTemplate"], "receptor en noun slot")
check("{0}" in fa_rec["rejectedRowsTemplate"], "receptor fa rows slot")
check("{1}" in fa_rec["rejectedRowsTemplate"], "receptor fa noun slot")
check("{0}" in en_rec["badResConfirmBodyTemplate"], "receptor en confirm slot")
check("{0}" in fa_rec["badResConfirmBodyTemplate"], "receptor fa confirm slot")
for key, value in fa_rec.items():
    check(any("\u0600" <= ch <= "\u06FF" for ch in value),
          f"receptor fa not Persian: {key}")
check(fa_rec["preparingLabel"] == "\u062f\u0631 \u062d\u0627\u0644\u0650 "
      "\u0622\u0645\u0627\u062f\u0647\u200c\u0633\u0627\u0632\u06cc\u2026",
      "fa receptor preparingLabel anchor")

REC_TWIN_PINS = [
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
]
for pin in REC_TWIN_PINS:
    check(pin in twin_receptor, f"receptor twin pin missing: {pin}")

# the receptor twin must NOT carry the unused gotoStage import (the
# TS6133 repair)
check(
    'import { renderAtStage } from "./dockStageNav";' in twin_receptor,
    "receptor twin: the gotoStage-less import",
)
check("gotoStage(" not in twin_receptor,
      "receptor twin: no gotoStage call remains")

print("=" * 70)
if failures:
    print(f"{len(failures)} FAILURES:")
    for failure in failures:
        print(f"  - {failure}")
else:
    print("ALL CHECKS PASS — the candidate pins are green on the live tree")
