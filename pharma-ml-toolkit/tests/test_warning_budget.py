"""part34 Phase 1.2 — the warning budget guards.

The inventory lives in ``docs/QA/PART34_WARNING_INVENTORY.md``.  These tests
make the budget real without hiding warnings:

* production code may carry only the two tracked positional ``simplefilter("ignore")``
  seams (``ml/umap.py``), never a new broad suppression;
* tests may carry the one tracked module-level DeprecationWarning filter
  (``tests/test_stress_performance.py``), never a new broad one;
* legacy FastAPI ``@app.on_event`` handlers are forbidden — the two r438
  handlers were migrated to the ``lifespan`` context manager (r766) and this
  pin fails if one returns or the lifespan hook disappears.
"""

from __future__ import annotations

import ast
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src" / "pharmaml"
TESTS = ROOT / "tests"
INVENTORY = ROOT / "docs" / "QA" / "PART34_WARNING_INVENTORY.md"

#: (path relative to src/pharmaml, enclosing function, call) — reviewed
#: exceptions.  Each is inside ``warnings.catch_warnings()`` for a third-party
#: optimizer/embedding call whose warning is noise on degenerate inputs.
ALLOWED_BROAD_SUPPRESSIONS = {
    ("ml/umap.py", "find_ab_params", "simplefilter"),
    ("ml/umap.py", "_spectral_init", "simplefilter"),
}

#: The one tracked broad test-level filter (a wall-clock stress suite).
ALLOWED_TEST_FILTERS = {"test_stress_performance.py"}

_SUPPRESS_ACTIONS = {"ignore", "default", "once", "module"}


def _broad_suppressions() -> set[tuple[str, str, str]]:
    found: set[tuple[str, str, str]] = set()

    def walk(node: ast.AST, stack: list[str], rel: str) -> None:
        for child in ast.iter_child_nodes(node):
            if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef)):
                walk(child, stack + [child.name], rel)
                continue
            if isinstance(child, ast.Call) and isinstance(child.func, ast.Attribute):
                attr = child.func.attr
                if attr in {"simplefilter", "filterwarnings"}:
                    first = child.args[0] if child.args else None
                    has_category = len(child.args) > 1 or any(
                        kw.arg == "category" for kw in child.keywords
                    )
                    if (
                        isinstance(first, ast.Constant)
                        and first.value in _SUPPRESS_ACTIONS
                        and not has_category
                    ):
                        found.add((rel, ".".join(stack), attr))
            walk(child, stack, rel)

    for path in sorted(SRC.rglob("*.py")):
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        rel = path.relative_to(SRC).as_posix()
        walk(tree, [], rel)
    return found


def test_production_has_only_the_tracked_broad_warning_suppressions() -> None:
    found = _broad_suppressions()
    assert found == ALLOWED_BROAD_SUPPRESSIONS, (
        "production warning suppression budget changed — add a reviewed row "
        f"to PART34_WARNING_INVENTORY.md and this allowlist: {sorted(found)}"
    )


def test_tests_carry_only_the_tracked_broad_warning_filter() -> None:
    found: set[str] = set()
    for path in sorted(TESTS.rglob("*.py")):
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        for node in ast.walk(tree):
            if not isinstance(node, ast.Call) or not isinstance(node.func, ast.Attribute):
                continue
            if node.func.attr != "filterwarnings":
                continue
            if any(
                isinstance(arg, ast.Constant)
                and isinstance(arg.value, str)
                and "ignore" in arg.value
                for arg in node.args
            ):
                found.add(path.relative_to(TESTS).as_posix())
    assert found == ALLOWED_TEST_FILTERS, (
        "new broad pytest warning filter — narrow it to the warning class or "
        f"add a reviewed inventory row: {sorted(found)}"
    )


def test_legacy_on_event_handlers_are_counted() -> None:
    hits: list[str] = []
    for path in sorted(SRC.rglob("*.py")):
        count = path.read_text(encoding="utf-8").count("@app.on_event(")
        if count:
            hits.append(f"{path.relative_to(SRC).as_posix()}:{count}")
    assert hits == [], (
        "legacy FastAPI on_event handlers are gone (migrated to the "
        f"lifespan context manager in r766): {hits}"
    )
    api_init = (SRC / "api" / "__init__.py").read_text(encoding="utf-8")
    assert "lifespan=_lifespan" in api_init, (
        "api/__init__.py must register the lifespan context manager"
    )


def test_the_warning_inventory_records_the_required_fields() -> None:
    assert INVENTORY.is_file(), f"missing {INVENTORY}"
    text = INVENTORY.read_text(encoding="utf-8")
    for phrase in (
        "Owner",
        "Severity",
        "Target release",
        "warning budget",
        "on_event",
        "ConvergenceWarning",
        "feature names",
        "W-01",
    ):
        assert phrase in text, f"PART34_WARNING_INVENTORY.md lacks {phrase!r}"
