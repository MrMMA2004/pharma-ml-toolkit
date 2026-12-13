"""r555 pre-merge sanity (the authoring agent's own check — NOT landed):

1. the staged en/fa branch inventories are key-for-key identical and
   carry 45 keys;
2. every fitStrings lookup key ridden in the page's Fit/Simulate
   region exists in the staged branch (and vice versa — every branch
   key is ridden);
3. the machine pins + request pins the guard asserts are present in
   the page source;
4. every page-wide refusal is gone from the page, every region-scoped
   refusal is gone from the Fit/Simulate region;
5. every en.pkpdFit / fa.pkpdFit key the twin pins exists in the
   staged branch.
"""

import re
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit")
PAGE = ROOT / "frontend/src/features/pkpd/PKPDPage.tsx"
TWIN = ROOT / "frontend/src/features/pkpd/__tests__/PkpFit.i18n.test.tsx"
EN_BRANCH = Path("/home/z/my-project/scratch/batchc_r555/en_branch.txt")
FA_BRANCH = Path("/home/z/my-project/scratch/batchc_r555/fa_branch.txt")

src = PAGE.read_text()
region = src[src.index('{stage === "fit"') : src.index('{stage === "diagnostics"')]
twin = TWIN.read_text()

KEY_LINE = re.compile(r'^    ([A-Za-z][A-Za-z0-9_]*): "')


def branch_keys(path: Path) -> list[str]:
    keys = []
    for line in path.read_text().splitlines():
        m = KEY_LINE.match(line)
        if m:
            keys.append(m.group(1))
    return keys


en_keys = branch_keys(EN_BRANCH)
fa_keys = branch_keys(FA_BRANCH)

assert sorted(en_keys) == sorted(fa_keys), (
    f"en/fa inventories differ: {set(en_keys) ^ set(fa_keys)}"
)
assert len(en_keys) == 45, f"the branch carries {len(en_keys)} keys, not 45"
assert len(set(en_keys)) == len(en_keys), "duplicate keys in the branch"

ridden = set(re.findall(r"fitStrings\.([A-Za-z][A-Za-z0-9_]*)", region))
assert ridden == set(en_keys), (
    f"ridden vs branch keys differ: ridden-not-branch={ridden - set(en_keys)}"
    f" branch-not-ridden={set(en_keys) - ridden}"
)

machine_pins = [
    'name: "mean",',
    'name: "p5",',
    'name: "p95",',
    "{c}</th>",
    'placeholder="C2"',
    'row["C_plasma"]',
    "pbResult.compartments.join(\" \")",
    "odeResult.states.join(\" · \")",
    "Object.keys(odeResult.outputs).join(\" · \")",
    "`${k} ${typeof v === \"number\" ? formatValue(v) : v}`",
]
for pin in machine_pins:
    assert pin in region, f"machine pin left the region: {pin}"

request_pins = [
    "setIvResult(await pkpdApi.ivBolus({ c0, ke, times: grid }));",
    "await pkpdApi.bateman({ dosePerVolume: dose, ka, ke, times: grid }),",
    "await pkpdApi.superposition({",
    "nDoses: doses,",
    "await pkpdApi.pbpk({",
    "route: pbRoute,",
    "await pkpdApi.pd({",
    "hill: pdHill,",
    "await pkpdApi.population({",
    "omegaDiag: [omega],",
    "nSubjects: subjects,",
    "mode: popMode,",
    "await pkpdApi.ode({",
    'ncaColumn: odeNcaColumn.trim() === "" ? null : odeNcaColumn.trim(),',
]
for pin in request_pins:
    assert pin in src, f"request pin left the page: {pin}"

page_refusals = [
    '"Run the model"',
    "the seeded simulate_population with IIV on ka",
    "the sigmoid Emax effect_table (the response curve is the"
    " engine's own verdict).",
    "the analytical model curve over the configured grid",
    '"Simulate"',
    '"the population body relay"',
    "job.progress envelopes · last:",
    "the backend's own progress callback drives one",
    "the backend&apos;s own progress callback drives one",
    "one-compartment IV bolus",
    "one-compartment oral (bateman)",
    "oral superposition · τ",
    "minimal PBPK (",
    "sigmoid Emax · e0",
    "population simulation · ",
    "subject profiles (",
    "the p5/p95 envelope (the first/last third of the grid)",
    '"Custom compartmental model"',
    "the REAL `ODEModel`",
    "`solve_ode` engines",
    "the model source (the engine's own grammar)",
    "the model source (the engine&apos;s own grammar)",
    "the dosing event list (one record per line: time amt",
    '"NCA column (blank = none)"',
    '"the ODE model source"',
    '"the ODE dosing event list"',
    '"the ODE NCA column"',
    '"Simulate ODE"',
    "the grid rides the stage-4 time grid",
    "NCA over {odeResult.nca.column}",
    "` · outputs ${Object.keys(odeResult.outputs)",
    ">C_plasma</th>",
    ">p5</th>",
    ">mean</th>",
    ">p95</th>",
]
for refusal in page_refusals:
    assert refusal not in src, f"the literal re-froze: {refusal}"

region_refusals = [
    '"running\u2026"',
    '"simulating\u2026"',
    'xLabel="time (h)"',
    'yLabel="concentration (mg/L)"',
    'yLabel="C_plasma (mg/L)"',
    'xLabel="concentration (mg/L)"',
    'yLabel="effect (model units)"',
    'yLabel="subject 1 concentration (mg/L)"',
    "time (h) \u2192 concentration (mg/L)",
    "time (h) \u2192 C_plasma (mg/L)",
    "concentration (mg/L) \u2192 effect (model units)",
    ">time</th>",
    "POST /api/v1/pkpd/",
    "RK4",
    "· outputs",
]
for refusal in region_refusals:
    assert refusal not in region, (
        f"the literal re-froze into the Fit/Simulate region: {refusal}"
    )

# every en/fa pin key the twin references exists in the staged branch
twin_en_keys = set(re.findall(r"en\.pkpdFit\.([A-Za-z][A-Za-z0-9_]*)", twin))
twin_fa_keys = set(re.findall(r"fa\.pkpdFit\.([A-Za-z][A-Za-z0-9_]*)", twin))
assert twin_en_keys <= set(en_keys), (
    f"twin pins unknown en keys: {twin_en_keys - set(en_keys)}"
)
assert twin_fa_keys <= set(fa_keys), (
    f"twin pins unknown fa keys: {twin_fa_keys - set(fa_keys)}"
)

print("r555 sanity green: 45 keys, en==fa, region rides all of them,")
print(f"machine/request pins present, refusals clean, twin pins {len(twin_en_keys)} en + {len(twin_fa_keys)} fa keys valid")
