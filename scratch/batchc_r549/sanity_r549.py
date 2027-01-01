#!/usr/bin/env python3
"""r549 sanity pass — verifies the staged branch, the page ride, the
twin, and the guards against each other WITHOUT importing or running
anything from the frontend."""
import ast
import re
import sys

BASE = "/home/z/my-project"
SCRATCH = f"{BASE}/scratch/batchc_r549"
PAGE = f"{BASE}/pharma-ml-toolkit/frontend/src/features/md/MDPage.tsx"
TWIN = (
    f"{BASE}/pharma-ml-toolkit/frontend/src/features/md/__tests__/"
    "MDLoadTopology.i18n.test.tsx"
)

failures = []


def check(name, ok, detail=""):
    if not ok:
        failures.append(f"{name}: {detail}")
        print(f"FAIL {name} {detail}")
    else:
        print(f"ok   {name}")


# 1. guards.py parses
guards_src = open(f"{SCRATCH}/guards.py", encoding="utf-8").read()
ast.parse(guards_src)
print("ok   guards.py ast.parse")

# 2. the three guard function names are unique vs the live test module
live = open(
    f"{BASE}/pharma-ml-toolkit/tests/test_frontend_i18n.py", encoding="utf-8"
).read()
for fn in (
    "test_the_md_load_topology_lane_consumes_the_dictionary",
    "test_the_md_load_topology_branch_is_bilingual",
    "test_the_md_load_topology_ride_is_pinned",
):
    check(
        f"guard {fn} not already in live module",
        f"def {fn}" not in live,
    )
check("MD_PAGE exists in live module", "MD_PAGE = " in live)

# 3. parse the staged branch files into {key: value}
def parse_branch(path):
    text = open(path, encoding="utf-8").read()
    body = text[text.index("mdLoadTopology: {"):]
    values = {}
    for m in re.finditer(
        r'^\s{4}(\w+): (".*?"|\'.*?\'),$', body, re.M | re.S
    ):
        key, raw = m.group(1), m.group(2)
        # the staged files use double-quoted TS strings
        raw = raw[1:-1]
        # unescape \" and \\ and \n (TS semantics)
        out = []
        i = 0
        while i < len(raw):
            if raw[i] == "\\" and i + 1 < len(raw):
                nxt = raw[i + 1]
                if nxt == "n":
                    out.append("\n")
                elif nxt == '"':
                    out.append('"')
                elif nxt == "\\":
                    out.append("\\")
                else:
                    out.append(nxt)
                i += 2
            else:
                out.append(raw[i])
                i += 1
        values[key] = "".join(out)
    return values


en_branch = parse_branch(f"{SCRATCH}/en_branch.txt")
fa_branch = parse_branch(f"{SCRATCH}/fa_branch.txt")
check("en branch key count == 32", len(en_branch) == 32, str(len(en_branch)))
check("fa branch key count == 32", len(fa_branch) == 32, str(len(fa_branch)))
check(
    "en/fa inventories key-for-key identical",
    sorted(en_branch) == sorted(fa_branch),
    str(set(en_branch) ^ set(fa_branch)),
)

# 4. the page region + the ride pins
src = open(PAGE, encoding="utf-8").read()
start = src.index('{stage === "load-topology-trajectory" && (')
end = src.index('{stage === "validate" && (', start)
region = src[start:end]
check("region slicing", 4000 < len(region) < 15000, str(len(region)))

for pin in ["useTranslation", "t.mdLoadTopology", "loadStrings"]:
    check(f"page binding pin {pin}", pin in src)

keys = [
    "title", "description", "sourceSyntheticLabel", "sourceInlineLabel",
    "sourceFileLabel", "framesLabel", "framesExplanation", "seedLabel",
    "residuesLabel", "residuesExplanation", "noiseLabel", "noiseExplanation",
    "driftLabel", "driftExplanation", "flexibleLabel", "flexiblePlaceholder",
    "fileNote", "topologyFileLabel", "topologyFileAria",
    "trajectoryFileLabel", "trajectoryFileAria", "uploadButton",
    "uploadBusyLabel", "uploadResultTemplate", "coordsPlaceholder",
    "massesLabel", "xvgLaneTitle", "windowLabel", "windowExplanation",
    "loadValidateButton", "loadSamplesButton", "loadedTemplate",
]
for key in keys:
    check(f"region lookup loadStrings.{key}", f"loadStrings.{key}" in region)
    check(f"branch carries {key}", key in en_branch and key in fa_branch)

machine_pins = [
    'accept=".pdb,.gro,.psf,.tpr"',
    'accept=".xtc,.dcd,.trr,.pdb"',
    'placeholder="12.0 12.0 14.0 14.0 …"',
    'placeholder={"# GROMACS\\n@ s0 legend \\"RMSD\\"\\n0.0 0.05\\n…"}',
    "suggestions={[80, 200, 1000]}",
    "suggestions={[10, 12, 20]}",
    "suggestions={[0, 0.25, 1]}",
    "suggestions={[0, 0.05, 0.5]}",
    "suggestions={[1, 3, 5, 11, 21]}",
    'unit="Å"',
    'unit="rad"',
    "numericFieldValue(synFrames)",
    "numericFieldValue(synResidues)",
    "numericFieldValue(synNoise)",
    "numericFieldValue(synDrift)",
    "numericFieldValue(xvgWindow)",
    "value={synSeed}",
    "value={synFlexible}",
    "loadResult.trajectory_id",
    "loadResult.meta.n_frames",
    "loadResult.meta.n_atoms",
    "SAMPLE_COORDS",
    "SAMPLE_XVG",
    "SAMPLE_ENM_COORDS",
]
for pin in machine_pins:
    check(f"region machine pin", pin in region, pin)

refusals = [
    '"Trajectory source"', "One trajectory source feeds every analysis lane",
    "pick the seeded demo to explore", "reads the seeded demo trajectory",
    "a blank line between frames", "own parsers stay the authority",
    '"Seeded demo trajectory"', '"Inline coordinate stack"',
    '"Trajectory file (MD-5)"', "Conformers the seeded generator emits",
    "alpha-helix with a flexible loop", "seed (0…2³¹−1)",
    "Chain length of the synthetic helix", "three backbone atoms per residue",
    "Per-atom Gaussian positional noise", "amplified on the flexible-loop residues",
    "Rigid-body rotation about z", "0 keeps the helix stationary",
    "flexible residues (optional", '"e.g. 4, 5, 6"',
    "decoded server-side by the OPTIONAL", "the honest 422 with the pip hint",
    "never a silent failure", "the probe rides /api/v1/system/diagnostics",
    '"loading…"', '"Load and analyze"', "session trajectory {loadResult",
    "re-analyze it via the file source", "blank line = next frame",
    "masses (optional", "The `.xvg` series lane", "stages four and six",
    "Centered moving average over the pasted series",
    "window 1 keeps the raw values", "Load & validate", "Load &amp; validate",
    "Load samples", "loaded: {loadedShape}",
    "topology file", "trajectory file", "a multi-model .pdb",
    "topology + trajectory pair",
]
for refusal in refusals:
    check("refusal gone from region", refusal not in region, refusal)

# 5. guards.py's frozen anchors == the staged en values (evaluate the
#    assert constants via ast)
tree = ast.parse(guards_src)
fn = next(
    n for n in tree.body
    if isinstance(n, ast.FunctionDef)
    and n.name == "test_the_md_load_topology_branch_is_bilingual"
)
anchor_mismatches = []
for node in ast.walk(fn):
    if (
        isinstance(node, ast.Compare)
        and isinstance(node.left, ast.Subscript)
        and isinstance(node.left.value, ast.Name)
        and node.left.value.id == "en_branch"
        and isinstance(node.left.slice, ast.Constant)
    ):
        key = node.left.slice.value
        if isinstance(node.comparators[0], ast.Constant):
            want = node.comparators[0].value
            if en_branch.get(key) != want:
                anchor_mismatches.append(key)
        elif isinstance(node.comparators[0], ast.BinOp):
            want = ast.literal_eval(node.comparators[0])
            if en_branch.get(key) != want:
                anchor_mismatches.append(key)
check(
    "guards frozen anchors match the staged en branch",
    not anchor_mismatches,
    str(anchor_mismatches),
)

# 6. the ride_is_pinned pins exist in the twin
fn2 = next(
    n for n in tree.body
    if isinstance(n, ast.FunctionDef)
    and n.name == "test_the_md_load_topology_ride_is_pinned"
)
twin = open(TWIN, encoding="utf-8").read()
pins = []
for node in ast.walk(fn2):
    if (
        isinstance(node, ast.For)
        and isinstance(node.target, ast.Name)
        and node.target.id == "pin"
        and isinstance(node.iter, ast.Tuple)
    ):
        for elt in node.iter.elts:
            if isinstance(elt, ast.Constant) and isinstance(elt.value, str):
                pins.append(elt.value)
            elif isinstance(elt, ast.BinOp):
                pins.append(ast.literal_eval(elt))
missing_pins = [p for p in pins if p not in twin]
check(
    f"twin carries every ride_is_pinned pin ({len(pins)} pins)",
    not missing_pins,
    str(missing_pins),
)

# 7. the fa anchors the twin/guards pin literally
check(
    "fa uploadBusyLabel literal",
    fa_branch["uploadBusyLabel"] == "در حالِ بارگیری…",
    fa_branch["uploadBusyLabel"],
)

# 8. every fa value is real Persian + templates carry slots
for key, value in fa_branch.items():
    if not any("\u0600" <= ch <= "\u06FF" for ch in value):
        failures.append(f"fa.{key} is not Persian")
        print(f"FAIL fa.{key} not Persian")
for key, slots in (("uploadResultTemplate", 3), ("loadedTemplate", 1)):
    for slot in range(slots):
        tok = "{" + str(slot) + "}"
        check(f"en {key} slot {tok}", tok in en_branch[key])
        check(f"fa {key} slot {tok}", tok in fa_branch[key])

print()
if failures:
    print(f"{len(failures)} FAILURES")
    sys.exit(1)
print("ALL SANITY CHECKS GREEN")
