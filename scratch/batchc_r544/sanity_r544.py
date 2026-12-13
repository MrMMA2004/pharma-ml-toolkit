"""The r544 sanity harness — simulates the three staged guards against
the live files (the exact _read/_ts_branch behavior of
tests/test_frontend_i18n.py) so the staged guards are proven green
before the merge."""
import json
import re
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit")
SRC = ROOT / "frontend" / "src"
I18N = SRC / "services" / "i18n"
SCRATCH = Path("/home/z/my-project/scratch/batchc_r544")

DOCKING_PAGE = SRC / "features" / "docking" / "DockingPage.tsx"
DOCKING_CLIENT = SRC / "services" / "docking" / "client.ts"
DOCKING_GRIDSITE = SRC / "services" / "docking" / "gridSite.ts"


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def _ts_branch(path: Path, name: str) -> "dict[str, str]":
    source = _read(path)
    m = re.search(r"\n  " + name + r": \{\n(.*?)\n  \},\n", source, re.DOTALL)
    assert m, f"no top-level {name} branch in {path.name}"
    out: dict[str, str] = {}
    for line in m.group(1).splitlines():
        entry = re.match(r'\s{4}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', line)
        if entry:
            out[entry.group(1)] = json.loads(entry.group(2))
    return out


failures: list[str] = []

# ---------------------------------------------------------------------
# 1. the staged en/fa branches: identical 48-key inventories + the
#    staged en values equal the LIVE frozen anchors the twin pins
en_staged = {}
fa_staged = {}
for label, target in (("en", en_staged), ("fa", fa_staged)):
    text = _read(SCRATCH / f"{label}_branch.txt")
    m = re.search(r"  \w+: \{\n(.*?)\n  \},\n", text, re.DOTALL)
    assert m, f"the staged {label} branch is malformed"
    for line in m.group(1).splitlines():
        entry = re.match(r'\s{4}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', line)
        if entry:
            target[entry.group(1)] = json.loads(entry.group(2))

if sorted(en_staged) != sorted(fa_staged):
    failures.append(f"key inventory mismatch: en-only={set(en_staged) ^ set(fa_staged)}")
if len(en_staged) != 48:
    failures.append(f"the staged branch carries {len(en_staged)} keys (48 expected)")

# every value carries a string
if any(not isinstance(v, str) for v in en_staged.values()):
    failures.append("the staged en branch carries a non-string leaf")

# every lookup key the page rides exists in the branch
src = _read(DOCKING_PAGE)
region = src[src.index('{stage === "binding-site-grid"') : src.index('{stage === "engine"')]
ridden = set(re.findall(r"bindingSiteStrings\.(\w+)", region))
missing = ridden - set(en_staged)
if missing:
    failures.append(f"lookups missing from the staged branch: {missing}")
print(f"the region rides {len(ridden)} distinct keys; branch carries {len(en_staged)}")
if ridden != set(en_staged):
    failures.append(f"ridden vs staged key drift: {ridden ^ set(en_staged)}")

# the fa branch is real Persian everywhere
for key, value in fa_staged.items():
    if not any("\u0600" <= ch <= "\u06FF" for ch in value):
        failures.append(f"the fa value carries no Arabic script: {key}")

# ---------------------------------------------------------------------
# 2. the refusal greps of the lane guard (the re-frozen literals must
#    be GONE from the page / the region)
page_wide_refusals = [
    '"Manual grid box"',
    "The search space the engine explores",
    "too tight and poses clip the wall",
    "its defaults, verbatim, are center",
    '"DOCKSTRING target box"',
    "The 58-target catalog",
    '"search the target catalog\u2026"',
    "the catalog failed to load",
    '"no target matches the search"',
    '"fetching the target box\u2026"',
    "the box filled the manual grid inputs",
    '"Auto grid \u2014 the four valid sources"',
    "A previewable box with a real source and a scientific basis",
    "the co-crystal ligand's experimental position",
    "documented pocket detector",
    "curated site residues",
    "Grid provenance (rides the dock run)",
    '"Center x"', '"Center y"', '"Center z"',
    '"Size x"', '"Size y"', '"Size z"',
    "search box's center along the receptor's",
    "edge length: it must enclose the ligand",
    "The symmetric margin added around",
    "The pocket detector's lattice spacing",
    "The candidate cap \u2014 pockets are ranked",
    '"Preview the box"',
    '"Detecting\u2026"',
    "candidate pockets were found \u2014 pick one to apply",
    '"Co-crystal ligand records"',
    "the reference ligand's own ATOM/HETATM records",
    "one \u201cx, y, z\u201d row per line",
    "the candidate's own notes (method",
]
region_refusals = [
    '"Apply"', '"Applied"',
    '["Target", "Center (x, y, z)", "Size (x, y, z)"]',
    "needs the receptor (stage 3)",
    "the coverage census and the",
    '"loading the target catalog\u2026"',
    "Center (\u00c5)", "Size x/y/z (\u00c5)", "Lining residues",
    "Buried cells", "Cavity volume (\u00c5\xb3)", "Atoms in box",
    "the ambiguity is yours to resolve",
]
for refusal in page_wide_refusals:
    if refusal in src:
        failures.append(f"page-wide refusal still present: {refusal!r}")
for refusal in region_refusals:
    if refusal in region:
        failures.append(f"region refusal still present: {refusal!r}")

# the machine pins of the lane guard must be PRESENT
machine_region_pins = [
    'aria-label="grid provenance"',
    'aria-label="auto grid source"',
    "GRID_SITE_METHODS.map((entry)",
    'unit="Å"',
    "{targetView.config}",
    "formatValue(row.center_x)",
    "candidate.confidence.toFixed(2)",
    "candidate.atomCoverage.receptorAtomsInBox",
    "autoPreview.honestyNotes[0]",
    'placeholder="A:972, A:976, A:992"',
    'placeholder={"1.5 2.0 3.5\\n2.5 2.0 4.0"}',
    "suggestions={[4, 6, 8]}",
    "suggestions={[0.375, 0.5, 1]}",
    "suggestions={[3, 5, 8]}",
]
for pin in machine_region_pins:
    if pin not in region:
        failures.append(f"machine pin missing from region: {pin!r}")
if region.count("markManual();") != 6:
    failures.append(f"markManual count = {region.count('markManual();')}")
if region.count("suggestions={[0]}") != 3:
    failures.append("the center suggestion lists drifted")
if region.count("suggestions={[18, 22.5, 30]}") != 3:
    failures.append("the size suggestion lists drifted")

request_pins = [
    "dockingApi.gridSitePreview({",
    "receptorPdbqt: receptorText,",
    "method: autoMethod,",
    "padding: autoPadding,",
    "scanStep: autoScanStep,",
    "maxPockets: autoMaxPockets,",
    "dockingApi.dockstringTarget(name)",
]
for pin in request_pins:
    if pin not in src:
        failures.append(f"request pin missing: {pin!r}")
client = _read(DOCKING_CLIENT)
for wire_pin in (
    "receptor_pdbqt: options.receptorPdbqt,",
    "scan_step: options.scanStep,",
    "max_pockets: options.maxPockets,",
    '"/api/v1/docking/dockstring/targets"',
    "`/api/v1/docking/dockstring/targets/${encodeURIComponent(name)}`",
    '"/api/v1/docking/grid-site/preview"',
):
    if wire_pin not in client:
        failures.append(f"wire pin missing from the client: {wire_pin!r}")
grid_site = _read(DOCKING_GRIDSITE)
for label_pin in (
    '"Co-crystal / reference ligand"',
    '"Known ligand coordinates"',
    '"Selected residues"',
    '"Pocket scan (documented detector)"',
    "never the centroid",
):
    if label_pin not in grid_site:
        failures.append(f"source vocabulary pin missing: {label_pin!r}")

# the part25 drift guard stays green: "never offered" stays in the page
if "never offered" not in src:
    failures.append("the part25 refusal wording left the page (drift guard red)")

# ---------------------------------------------------------------------
# 3. the twin pins (the ride_is_pinned guard)
twin = _read(
    SRC / "features" / "docking" / "__tests__" / "DockingBindingSiteGrid.i18n.test.tsx"
)
for pin in (
    "en.dockingBindingSiteGrid.manualBoxTitle",
    "en.dockingBindingSiteGrid.manualBoxDescription",
    "en.dockingBindingSiteGrid.dockstringTitle",
    "en.dockingBindingSiteGrid.autoGridDescription",
    "en.dockingBindingSiteGrid.previewButton",
    "en.dockingBindingSiteGrid.detectingLabel",
    "en.dockingBindingSiteGrid.needsReceptorNote",
    "en.dockingBindingSiteGrid.targetFilledTemplate",
    "en.dockingBindingSiteGrid.ambiguityNoteTemplate",
    "en.dockingBindingSiteGrid.applyAriaTemplate",
    "fa.dockingBindingSiteGrid.manualBoxTitle",
    "fa.dockingBindingSiteGrid.previewButton",
    "fa.dockingBindingSiteGrid.autoGridDescription",
    "Object.keys(fa.dockingBindingSiteGrid)",
    "receptorPdbqt: RECEPTOR_PDBQT",
    'method: "pocket_scan",',
    "scanStep: 1,",
    "maxPockets: 5,",
    "42/128",
    "pocket-1",
    "dockstring_target",
    "the DOCKSTRING target 1bra's own box",
    "Pocket scan (documented detector)",
    "never the centroid",
    "auto grid source",
    "grid provenance",
    "the auto grid needs the receptor (stage 3)",
    "\u062f\u0631 \u062d\u0627\u0644\u0650 \u062a\u0634\u062e\u06cc\u0635\u2026",
    'getSettingsStore().update({ language: "fa" })',
    "fa.stageVocabulary[\"molecular-docking\"]",
    "renderAtStage",
    "gotoStage",
    "1bra",
):
    if pin not in twin:
        failures.append(f"twin pin missing: {pin!r}")

# the frozen anchors the twin + the bilingual guard pin must equal the
# staged en values
anchor_checks = {
    "manualBoxTitle": "Manual grid box",
    "dockstringTitle": "DOCKSTRING target box",
    "autoGridTitle": "Auto grid \u2014 the four valid sources",
    "previewButton": "Preview the box",
    "detectingLabel": "Detecting\u2026",
    "applyButton": "Apply",
    "appliedButton": "Applied",
    "applyAriaTemplate": "apply {0}",
    "centerAxisLabelTemplate": "Center {0}",
    "sizeAxisLabelTemplate": "Size {0}",
    "noCandidatesTemplate": "No candidates \u2014 {0}",
    "needsReceptorNote": "needs the receptor (stage 3) \u2014 the coverage census and the pocket scan read its atoms",
    "targetFilledTemplate": "{0} \u2014 the box filled the manual grid inputs above; the six-key config text below is the target's own:",
    "siteResiduesLabel": "Site residues \u2014 <chain>:<number> ids, comma-separated",
    "ligandCoordinatesLabel": "Known ligand coordinates \u2014 one \u201cx, y, z\u201d row per line (\u00c5, the receptor's frame)",
    "candidateCavityVolumeTerm": "Cavity volume (\u00c5\xb3)",
    "autoGridDescription": "A previewable box with a real source and a scientific basis: the co-crystal ligand's experimental position, known ligand coordinates, curated site residues, or the documented pocket detector.  The protein centroid of an apo structure is never offered \u2014 it is a geometric average, not a pocket.",
    "manualBoxDescription": "The search space the engine explores: center the box on the pocket and size each edge to hold the ligand plus a few \u00c5 of padding \u2014 too tight and poses clip the wall, too loose and the search budget spreads over bulk solvent. The route declares no numeric bounds on either (any finite \u00c5 value is accepted); its defaults, verbatim, are center 0, 0, 0 and size 22.5, 22.5, 22.5.",
}
for key, value in anchor_checks.items():
    if en_staged.get(key) != value:
        failures.append(f"the staged en anchor drifted for {key}: {en_staged.get(key)!r}")
if fa_staged.get("detectingLabel") != "\u062f\u0631 \u062d\u0627\u0644\u0650 \u062a\u0634\u062e\u06cc\u0635\u2026":
    failures.append("the staged fa busy-label anchor drifted")

# the fa machine tokens stay Latin inside the Persian prose
fa_token_checks = (
    ("dockstringTitle", "DOCKSTRING"),
    ("dockstringDescription", "58"),
    ("dockstringDescription", "422"),
    ("manualBoxDescription", "22.5"),
    ("referenceLigandLabel", "PDB/PDBQT"),
    ("referenceLigandPlaceholder", "HETATM"),
    ("ligandCoordinatesLabel", "x, y, z"),
    ("ligandCoordinatesLabel", "\u00c5"),
    ("siteResiduesLabel", "<chain>:<number>"),
    ("targetCenterHeader", "x, y, z"),
    ("autoGridDescription", "apo"),
    ("scanStepExplanation", "0.375-1"),
    ("candidateCavityVolumeTerm", "\u00c5\xb3"),
    ("centerAxisLabelTemplate", "{0}"),
    ("applyAriaTemplate", "{0}"),
    ("targetFilledTemplate", "{0}"),
)
for key, token in fa_token_checks:
    if token not in fa_staged.get(key, ""):
        failures.append(f"the {token!r} token left the fa {key}")

# ---------------------------------------------------------------------
# 4. the pre-flight literals the en values must be byte-identical to
#    (entities normalized) — reconstruct from git-free evidence: the
#    twin pins the anchors; the check above covers them.

if failures:
    print("FAILURES:")
    for failure in failures:
        print(f"  - {failure}")
    sys.exit(1)
print("ALL SANITY CHECKS GREEN (48 keys, refusal greps clean, guards simulatable)")
