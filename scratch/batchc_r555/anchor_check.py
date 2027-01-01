"""r555 anchor cross-check: every ``en_branch["key"] == "value"`` frozen
anchor the staged guard asserts matches the staged en_branch.txt value
verbatim (post-merge the guard reads the LIVE en.ts — the values must
be the ones staged now)."""

import ast
import re
from pathlib import Path

EN_BRANCH = Path("/home/z/my-project/scratch/batchc_r555/en_branch.txt")
GUARDS = Path("/home/z/my-project/scratch/batchc_r555/guards.py")

# parse the staged en branch into {key: value}
text = EN_BRANCH.read_text()
body = text[text.index("pkpdFit: {") + len("pkpdFit: {") :]
en_values: dict[str, str] = {}
for m in re.finditer(r'^    ([A-Za-z][A-Za-z0-9_]*): "((?:[^"\\])*)",$', body, re.M):
    en_values[m.group(1)] = m.group(2)

tree = ast.parse(GUARDS.read_text())
checked = 0
for node in ast.walk(tree):
    if not isinstance(node, ast.Assert):
        continue
    # assert en_branch["key"] == "value"  (implicit concatenation -> one Constant)
    test = node.test
    if (
        isinstance(test, ast.Compare)
        and isinstance(test.left, ast.Subscript)
        and isinstance(test.left.value, ast.Name)
        and test.left.value.id == "en_branch"
        and isinstance(test.left.slice, ast.Constant)
        and len(test.comparators) == 1
        and isinstance(test.comparators[0], ast.Constant)
    ):
        key = test.left.slice.value
        expected = test.comparators[0].value
        assert key in en_values, f"guard anchors an unknown key: {key}"
        assert en_values[key] == expected, (
            f"anchor mismatch for {key}:\n  branch: {en_values[key]!r}\n  guard: {expected!r}"
        )
        checked += 1

print(f"anchor cross-check green: {checked} guard anchors match the staged en branch values")
