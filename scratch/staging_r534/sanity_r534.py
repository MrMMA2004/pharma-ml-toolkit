"""r534 sanity checks (the batch-A brief's checklist) — verifies the four
deliverables against each other without touching the repo's merged files."""

import ast
import json
import re
import sys
from pathlib import Path

SCRATCH = Path("/home/z/my-project/scratch/staging_r534")
LANE = Path(
    "/home/z/my-project/pharma-ml-toolkit/frontend/src/features/ml/"
    "AlgorithmCatalogLane.tsx"
)
TWIN = Path(
    "/home/z/my-project/pharma-ml-toolkit/frontend/src/features/ml/"
    "__tests__/MLAlgorithmCatalog.i18n.test.tsx"
)
PAGE = Path(
    "/home/z/my-project/pharma-ml-toolkit/frontend/src/features/ml/MLPage.tsx"
)

src = LANE.read_text(encoding="utf-8")
twin = TWIN.read_text(encoding="utf-8")
page = PAGE.read_text(encoding="utf-8")
guards = (SCRATCH / "guards.py").read_text(encoding="utf-8")
en_block = (SCRATCH / "en_branch.txt").read_text(encoding="utf-8")
fa_block = (SCRATCH / "fa_branch.txt").read_text(encoding="utf-8")

failures = []


def check(label, ok):
    print(("PASS  " if ok else "FAIL  ") + label)
    if not ok:
        failures.append(label)


# 1. guards.py parses as Python
try:
    ast.parse(guards)
    check("guards.py parses (ast)", True)
except SyntaxError as exc:
    check(f"guards.py parses (ast): {exc}", False)


# 2. simulate the main file's _ts_branch on the staged blocks
def ts_branch_from_block(text: str) -> dict:
    m = re.search(r"\n  mlAlgorithmCatalog: \{\n(.*?)\n  \},\n", "\n" + text, re.DOTALL)
    if not m:
        return {}
    out = {}
    for line in m.group(1).splitlines():
        entry = re.match(r'\s{4}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', line)
        if entry:
            out[entry.group(1)] = json.loads(entry.group(2))
    return out


def ts_branch_from_file(path: Path) -> dict:
    return ts_branch_from_block(path.read_text(encoding="utf-8"))


en_branch = ts_branch_from_block(en_block)
fa_branch = ts_branch_from_block(fa_block)
check(f"en block parses via _ts_branch shape ({len(en_branch)} keys)", len(en_branch) == 26)
check(f"fa block parses via _ts_branch shape ({len(fa_branch)} keys)", len(fa_branch) == 26)
check("key inventories match key-for-key (en vs fa)", sorted(en_branch) == sorted(fa_branch))

# 3. every lookup key ridden in the component exists in the branches
ridden = sorted(set(re.findall(r"algorithmCatalogStrings\.([a-zA-Z]+)", src)))
check(
    f"every ridden lookup exists in en ({len(ridden)} ridden)",
    ridden == sorted(en_branch),
)
check("every ridden lookup exists in fa", ridden == sorted(fa_branch))

# 4. the re-frozen-literal refusals are all GONE from the edited component
refusals = [
    "Algorithm catalog ({nEntries} cards)",
    "Every requested algorithm categorised and carded",
    '"catalog failed: "',
    "Supervised classification",
    "Clustering (unsupervised)",
    "Neural architectures",
    '"Frameworks"',
    "search name, task, engine, limitations",
    "the search query must not be empty",
    '"searching…"',
    '"Search"',
    '"Clear"',
    '"loading the category…"',
    '"Task:"',
    '"Schema:"',
    '"Hyperparameters"',
    '"Validation:"',
    '"Resources:"',
    '"Limitations:"',
    '"Persistence:"',
    '"Engine:"',
]
for refusal in refusals:
    check(f"refusal gone from the component: {refusal!r}", refusal not in src)

# 5. the machine pins still stand in the component / page
for pin in (
    'aria-label="Algorithm catalog (part25 Phase 15)"',
    'aria-label="Search algorithms"',
    "supervised_classification",
    "dimensionality_reduction",
    'busy === "search"',
    'busy === "category"',
    "{card.task}",
    "{card.schema}",
    "{card.name}",
    "{card.engine}",
    "{card.status}",
    "{card.tags.map(",
    "{entry.category}",
    "{entry.nAlgorithms}",
    "describeError",
    "algorithmsApi",
    ".catalog(name)",
    ".search(trimmed)",
    "fmtN(algorithmCatalogStrings.titleTemplate",
    "fmtN(algorithmCatalogStrings.catalogFailedTemplate",
    "<AlgorithmCatalogLane />",
    'stage === "algorithm-catalog"',
):
    where = "component" if pin in src else ("page" if pin in page else None)
    check(f"machine/ride pin stands: {pin!r} ({where})", where is not None)

# 6. the frozen anchors are byte-identical to the pre-flight literals
preflight = {
    "titleTemplate": "Algorithm catalog ({0} cards)",
    "headerNote": "Every requested algorithm categorised and carded — the "
    "seven model-card fields plus the engine audit (native / external / "
    "reference: a reference card ships no engine and says so).",
    "catalogFailedTemplate": "catalog failed: {0}",
    "categorySupervisedClassification": "Supervised classification",
    "categorySupervisedRegression": "Supervised regression",
    "categoryClustering": "Clustering (unsupervised)",
    "categoryDimensionalityReduction": "Dimensionality reduction",
    "categoryAnomalyDetection": "Anomaly detection",
    "categoryReinforcementLearning": "Reinforcement learning",
    "categoryEvolutionaryOptimization": "Evolutionary optimization",
    "categoryNeuralArchitecture": "Neural architectures",
    "categoryFramework": "Frameworks",
    "searchPlaceholder": "search name, task, engine, limitations — e.g. "
    "visualization, mode collapse",
    "searchButton": "Search",
    "searchingLabel": "searching…",
    "clearButton": "Clear",
    "needQuery": "the search query must not be empty",
    "loadingCategoryLabel": "loading the category…",
    "fieldTask": "Task:",
    "fieldSchema": "Schema:",
    "fieldHyperparameters": "Hyperparameters",
    "fieldValidation": "Validation:",
    "fieldResources": "Resources:",
    "fieldLimitations": "Limitations:",
    "fieldPersistence": "Persistence:",
    "fieldEngine": "Engine:",
}
for key, value in preflight.items():
    check(f"frozen anchor byte-identical: {key}", en_branch.get(key) == value)

# 7. the Persian branch is real Persian with the machine tokens Latin
for key, value in fa_branch.items():
    check(f"fa value carries Arabic script: {key}", bool(re.search(r"[\u0600-\u06FF]", value)))
check(
    "fa headerNote keeps native / external / reference Latin",
    "native / external / reference" in fa_branch.get("headerNote", ""),
)
for token in ("name", "task", "engine", "limitations", "visualization", "mode collapse"):
    check(
        f"fa searchPlaceholder keeps {token} Latin",
        token in fa_branch.get("searchPlaceholder", ""),
    )
check("ZWNJ present in the Persian prose", "\u200c" in fa_branch.get("categoryClustering", ""))

# 8. the twin's Persian anchors match the fa branch values byte-for-byte
#    (the anchors the twin carries literally; the other chrome rides the
#    fa.mlAlgorithmCatalog lookups, pinned below)
rendered_title = fa_branch.get("titleTemplate", "").replace("{0}", "13")
check(
    "twin Persian title literal matches the fa titleTemplate",
    rendered_title in twin,
)
check(
    "twin English title literal stands",
    "Algorithm catalog (13 cards)" in twin,
)
for anchor in (
    fa_branch.get("categoryFramework", ""),
    "خوشه‌بندی \\(بدون‌نظارت\\)",
):
    check(f"twin carries the Persian anchor: {anchor[:18]}…", anchor in twin)
check(
    "twin carries the fa failure lead",
    "کاتالوگ شکست خورد" in twin,
)
check(
    "twin carries the fa lookup render sites",
    all(
        pin in twin
        for pin in (
            "fa.mlAlgorithmCatalog.searchButton",
            "fa.mlAlgorithmCatalog.loadingCategoryLabel",
            "fa.mlAlgorithmCatalog.fieldTask",
            "fa.mlAlgorithmCatalog.searchPlaceholder",
            "fa.mlAlgorithmCatalog.searchingLabel",
        )
    ),
)
check(
    "twin carries the en frozen anchors",
    en_branch["headerNote"] in twin or "mlAlgorithmCatalog.headerNote" in twin,
)

# 9. the ride_is_pinned guard's pins all exist in the twin
ride_pins = [
    "en.mlAlgorithmCatalog.titleTemplate",
    "en.mlAlgorithmCatalog.headerNote",
    "en.mlAlgorithmCatalog.needQuery",
    "fa.mlAlgorithmCatalog.searchButton",
    "fa.mlAlgorithmCatalog.loadingCategoryLabel",
    "Object.keys(fa.mlAlgorithmCatalog)",
    "Algorithm catalog (13 cards)",
    "DBSCAN",
    "none (reference entry — ships no engine)",
    "visualization",
    "framework",
    "کاتالوگ شکست خورد",
    'getSettingsStore().update({ language: "fa" })',
]
for pin in ride_pins:
    check(f"ride pin stands in the twin: {pin!r}", pin in twin)

# 10. guard-name collisions against the merged guards file
merged = Path(
    "/home/z/my-project/pharma-ml-toolkit/tests/test_frontend_i18n.py"
).read_text(encoding="utf-8")
for name in (
    "test_the_ml_algorithm_catalog_lane_consumes_the_dictionary",
    "test_the_ml_algorithm_catalog_branch_is_bilingual",
    "test_the_ml_algorithm_catalog_ride_is_pinned",
    "ALGORITHM_CATALOG_LANE",
):
    check(f"no guard-name collision: {name}", name not in merged)

# 11. repo reality — the main session merged the ``mlAlgorithmCatalog``
#     branch into en.ts/fa.ts WHILE this round was authoring (the
#     English values byte-identical to the frozen anchors; the Persian
#     a variant translation). The lane, the twin, and the staged guards
#     must all hold against the MERGED dictionaries.
I18N_DIR = Path("/home/z/my-project/pharma-ml-toolkit/frontend/src/services/i18n")
merged_en = ts_branch_from_file(I18N_DIR / "en.ts")
merged_fa = ts_branch_from_file(I18N_DIR / "fa.ts")
check("the merged dictionaries carry the branch (en)", len(merged_en) == 26)
check("the merged dictionaries carry the branch (fa)", len(merged_fa) == 26)
check(
    "the merged en values are byte-identical to the frozen anchors",
    {k: v for k, v in merged_en.items()} == preflight,
)
check(
    "the twin's Persian literals match the MERGED fa values",
    all(
        lit in twin
        for lit in (
            merged_fa["titleTemplate"].replace("{0}", "13"),
            merged_fa["categoryClustering"].split(" (")[0],
            merged_fa["categoryFramework"],
            merged_fa["catalogFailedTemplate"].split(": {0}")[0],
        )
    ),
)
check(
    "the staged guards' fa token pins hold against the MERGED fa",
    "native / external / reference" in merged_fa["headerNote"]
    and "visualization" in merged_fa["searchPlaceholder"]
    and "mode collapse" in merged_fa["searchPlaceholder"]
    and "{0}" in merged_fa["titleTemplate"]
    and "{0}" in merged_fa["catalogFailedTemplate"]
    and all(
        any("\u0600" <= ch <= "\u06FF" for ch in v) for v in merged_fa.values()
    ),
)
diff_fa = sorted(k for k in preflight if merged_fa.get(k) != fa_branch.get(k))
print(f"NOTE  the merged Persian differs from the staged Persian in "
      f"{len(diff_fa)} keys (both real translations): {diff_fa}")

print()
if failures:
    print(f"{len(failures)} FAILURES:")
    for item in failures:
        print("  - " + item)
    sys.exit(1)
print("ALL CHECKS PASSED")
