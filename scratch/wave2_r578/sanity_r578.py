"""Sanity harness for the wave2_r578 staging (NOT a repo file).

Uses the AST to evaluate the guards' literal tuples exactly (quotes
preserved), then runs the three guards' assertion sets against the real
component, the real twin, and the staged branch files.
"""

from __future__ import annotations

import ast
import json
import re
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit")
STAGE = Path("/home/z/my-project/scratch/wave2_r578")
COMPONENT = ROOT / "frontend/src/components/registry/ModelRegistry.tsx"
TWIN = ROOT / "frontend/src/components/registry/__tests__/ModelRegistry.i18n.test.tsx"
GUARDS_MAIN = ROOT / "tests/test_frontend_i18n.py"

src = COMPONENT.read_text(encoding="utf-8")
twin = TWIN.read_text(encoding="utf-8")
guards = (STAGE / "guards.py").read_text(encoding="utf-8")
en_branch_txt = (STAGE / "en_branch.txt").read_text(encoding="utf-8")
fa_branch_txt = (STAGE / "fa_branch.txt").read_text(encoding="utf-8")
main_guards = GUARDS_MAIN.read_text(encoding="utf-8")

failures: list[str] = []


def check(cond: bool, label: str) -> None:
    if not cond:
        failures.append(label)


# 1. ast.parse
tree = ast.parse(guards)
print("guards.py parses (ast) OK")

# extract the four literal tuples by walking the AST
lookup_pins: list[str] = []
machine_pins: list[str] = []
refusals: list[str] = []
ride_pins: list[str] = []
bilingual_anchors: list[str] = []

for node in ast.walk(tree):
    if not isinstance(node, ast.For):
        continue
    if not isinstance(node.target, ast.Name):
        continue
    name = node.target.id
    if not isinstance(node.iter, ast.Tuple):
        continue
    values = [ast.literal_eval(e) for e in node.iter.elts]
    if not all(isinstance(v, str) for v in values) or not values:
        continue
    if name == "pin" and values[0].startswith("strings."):
        lookup_pins = values
    elif name == "machine_pin":
        machine_pins = values
    elif name == "refusal":
        refusals = values
    elif name == "pin":
        ride_pins = values

# the bilingual guard's direct equality anchors (assert en_branch[...] == "...")
for node in ast.walk(tree):
    if isinstance(node, ast.Assign) and isinstance(node.value, ast.Constant) and isinstance(node.value.value, str):
        bilingual_anchors.append(node.value.value)

print(
    f"extracted: {len(lookup_pins)} lookups, {len(machine_pins)} machine pins, "
    f"{len(refusals)} refusals, {len(ride_pins)} ride pins, "
    f"{len(bilingual_anchors)} bilingual anchors"
)

# 2. staged inventories
entry_re = re.compile(r'^\s{4}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', re.M)
en_keys = entry_re.findall(en_branch_txt)
fa_keys = entry_re.findall(fa_branch_txt)
en_names = [k for k, _ in en_keys]
fa_names = [k for k, _ in fa_keys]
check(len(en_names) == 70, f"en key count {len(en_names)} != 70")
check(len(fa_names) == 70, f"fa key count {len(fa_names)} != 70")
check(sorted(en_names) == sorted(fa_names), "en/fa key inventories differ")
print(f"staged inventories OK ({len(en_names)} en / {len(fa_names)} fa keys)")

for name, raw in en_keys + fa_keys:
    json.loads(raw)
print("all staged values are well-formed JSON strings OK")

en_map = {name: json.loads(raw) for name, raw in en_keys}
fa_map = {name: json.loads(raw) for name, raw in fa_keys}

# 3. refusals gone from the component
for refusal in refusals:
    check(refusal not in src, f"REFUSAL SURVIVED in component: {refusal!r}")
print(f"{len(refusals)} refusals all gone from the component OK")

# 4. lookup + machine pins present in the component
for pin in lookup_pins:
    check(pin in src, f"LOOKUP PIN MISSING in component: {pin}")
for pin in machine_pins:
    check(pin in src, f"MACHINE PIN MISSING in component: {pin!r}")
for direct in (
    "useTranslation",
    "t.modelRegistry",
    "const strings = t.modelRegistry",
    "t.modelRegistry.requestFailedPrefix",
):
    check(direct in src, f"direct assertion missing: {direct}")
print(
    f"{len(lookup_pins)} lookup pins + {len(machine_pins)} machine pins present OK"
)

# 5. ride pins present in the twin
for pin in ride_pins:
    check(pin in twin, f"RIDE PIN MISSING in twin: {pin!r}")
print(f"{len(ride_pins)} ride pins all present in the twin OK")

# 6. the bilingual anchors equal the staged en values
for anchor in bilingual_anchors:
    if anchor in en_map.values():
        continue
    check(anchor in en_map.values(), f"bilingual anchor drift: {anchor!r}")
print(f"{len(bilingual_anchors)} bilingual anchors all equal a staged en value OK")

# the twin's data-guard spot anchors match the staged en values
for key, expected in (
    ("title", "Model registry"),
    ("requestFailedPrefix", "Request failed:"),
    ("catalogTableAria", "Model registry catalog"),
    ("trainedTableAria", "Trained models"),
    ("headerCvMeanStd", "CV mean ± std"),
    ("exportStatusTemplate", "exported {0} ({1} B) — {2}"),
    ("digestVerifiedTemplate", "digest verified: {0}…"),
):
    check(en_map.get(key) == expected, f"staged en value drift: {key}")
print("twin/staged frozen anchors agree OK")

# the machine tokens stay Latin inside the staged fa values
for key, token in (
    ("catalogFootnote", "GET /api/v1/ml/models"),
    ("configurationHeading", "best_params"),
    ("exportAriaTemplate", "joblib"),
    ("headerCvMeanStd", "CV"),
    ("headerCvMeanStd", "std"),
    ("reportAriaTemplate", "PDF"),
    ("digestLocalUnavailable", "X-Artifact-SHA256"),
    ("digestVerifiedTemplate", "digest"),
    ("versionCellTemplate", "v"),
    ("reportQueuedTemplate", "{1}"),
):
    check(token in fa_map.get(key, ""), f"fa token drift: {key} lost {token!r}")
# every fa value carries Arabic script
for key, value in fa_map.items():
    check(any("\u0600" <= ch <= "\u06FF" for ch in value), f"fa not Persian: {key}")
print("fa machine tokens + real Persian OK")

# 7. no name collisions with the main guard file
for name in (
    "test_the_model_registry_component_consumes_the_dictionary",
    "test_the_model_registry_branch_is_bilingual",
    "test_the_model_registry_ride_is_pinned",
    "MODEL_REGISTRY_COMPONENT",
):
    check(name not in main_guards, f"NAME COLLISION with the main file: {name}")
print("no guard-name collisions OK")

# 8. every key the component rides exists in the staged inventory
ridden = set(re.findall(r"strings\.([a-zA-Z]+)", src)) | {"requestFailedPrefix"}
staged = set(en_names)
missing = ridden - staged
check(not missing, f"ridden keys missing from the staged branch: {missing}")
print(f"all {len(ridden)} ridden keys exist in the staged branch OK")

# 9. the guard count pin (70) matches the staged inventory
check("len(en_branch) == 70" in guards, "the bilingual guard lost the 70-key pin")
print("the 70-key bilingual pin OK")

if failures:
    print("\nFAILURES:")
    for failure in failures:
        print(f"  - {failure}")
    raise SystemExit(1)
print("\nwave2_r578 sanity: ALL GREEN")
