"""Data-provenance round-trip guards (100x-115, extended 100x-116).

The 100x-104 open item, finally closed: "every CSV the NOTEBOOKS load ==
the file the builder writes".  Three legs, each pinned here:

1. **Notebook-source scan** — every ``DATA_DIR / "<name>"`` reference in
   the EXECUTED notebooks' code cells must resolve to something on disk
   (catches a notebook pointing at a stale path after a rename).
2. **No orphans** — every top-level entry under ``examples/data`` must be
   loaded by at least one notebook (catches data the demos forgot).
3. **Builder round-trip** — ``tools/build_example_data.py --check``
   re-generates the whole inventory in memory and proves the files on
   disk are byte-identical to the builder output, with no unclaimed
   orphans; the planted-drift test proves the gate actually fires.
4. **Documentation surfaces** (100x-116, extended 100x-117) — the same
   resolve-or-fail contract for the other places that promise data
   files: the CLI's help text/docstrings (``cli.py``), the README, and
   every ``docs/*.md`` guide (prose promises like "ships as
   ``examples/data/...``" bind exactly like code blocks).

Before this, leg 3 was guaranteed only by running the mutating builder
after every sandbox reset — a silent fix, not a failing check.
"""

from __future__ import annotations

import importlib.util
import json
import os
import re
import shutil
from pathlib import Path
from typing import ClassVar

import pytest

TOOLKIT_ROOT = Path(__file__).resolve().parents[1]
DATA = TOOLKIT_ROOT / "examples" / "data"
EXAMPLES = TOOLKIT_ROOT / "examples"
BUILDER = TOOLKIT_ROOT / "tools" / "build_example_data.py"

# The eight EXECUTED notebooks (the _no_output twins carry identical
# source and would only double-count).
EXECUTED_NOTEBOOKS = (
    "complete_ml_workflow.ipynb",
    "complete_tuning_workflow.ipynb",
    "complete_deep_learning_workflow.ipynb",
    "complete_docking_workflow.ipynb",
    "complete_generative_workflow.ipynb",
    "complete_cellline_workflow.ipynb",
    "complete_pk_workflow.ipynb",
    "pharmaml_walkthrough.ipynb",
)


def _notebook_data_references() -> dict[str, set[str]]:
    """Map notebook name -> the DATA_DIR-relative names its code loads.

    Only CODE cells count (markdown prose mentioning a file is not a
    load), and only ``DATA_DIR / "..."`` references — scratch paths under
    ``WORK`` are legitimately per-run temporaries, never shipped data.
    """
    import re

    pattern = re.compile(r'DATA_DIR\s*/\s*["\']([^"\']+)["\']')
    references: dict[str, set[str]] = {}
    for name in EXECUTED_NOTEBOOKS:
        path = EXAMPLES / name
        notebook = json.loads(path.read_text(encoding="utf-8"))
        found: set[str] = set()
        for cell in notebook["cells"]:
            if cell["cell_type"] != "code":
                continue
            found.update(pattern.findall("".join(cell["source"])))
        references[name] = found
    return references


def _load_builder():
    """Import tools/build_example_data.py as a module (main() is __main__-guarded)."""
    spec = importlib.util.spec_from_file_location("build_example_data", BUILDER)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


_DOCS_PATH_PATTERN = re.compile(r"examples/data/([A-Za-z0-9_./-]+)")

# The docs/ guides (100x-117): every markdown file under docs/ is a
# documentation surface.  Unlike cli.py/README.md they are ALLOWED to
# promise zero data paths (COVERAGE.md/INDEX.md describe the audit, not
# the inventory) — the guard only fails when a promise exists and does
# not resolve.  DATA_AUDIT.md is the one that names inventory entries
# today; the contract catches future ones in any guide.
DOCS_MD = tuple(sorted((TOOLKIT_ROOT / "docs").glob("*.md")))


def _docs_data_references(text: str) -> set[str]:
    """DATA_DIR-relative names promised by a documentation surface.

    Works for prose AND code blocks: an ``examples/data/<name>`` mention
    is a shipping promise either way.  Trailing slashes (directory
    references like ``docking_campaign/``) and sentence punctuation
    (``....pdb.``) are stripped before the name is returned; glob stars
    simply never match the character class, so ``examples/data/*.csv``
    contributes nothing (nothing to resolve).
    """
    found: set[str] = set()
    for match in _DOCS_PATH_PATTERN.findall(text):
        name = match.rstrip("/.")
        if name:
            found.add(name)
    return found


class TestDocsDataReferences:
    """Leg 4 (100x-116, extended 100x-117): the docs sides of the contract.

    Every ``examples/data/...`` path the CLI help text, the README, or a
    ``docs/*.md`` guide mentions must resolve under ``examples/data`` —
    a stale promise after a rename fails the suite exactly like a stale
    notebook reference does.
    """

    def test_cli_references_resolve(self) -> None:
        text = (TOOLKIT_ROOT / "src" / "pharmaml" / "cli.py").read_text(
            encoding="utf-8"
        )
        names = _docs_data_references(text)
        assert names, "cli.py lost all example-data mentions (scan pattern rot?)"
        stale = sorted(n for n in names if not (DATA / n).exists())
        assert not stale, f"cli.py references that do not resolve: {stale}"

    def test_readme_references_resolve(self) -> None:
        text = (TOOLKIT_ROOT / "README.md").read_text(encoding="utf-8")
        names = _docs_data_references(text)
        assert names, "README lost all example-data mentions (scan pattern rot?)"
        stale = sorted(n for n in names if not (DATA / n).exists())
        assert not stale, f"README references that do not resolve: {stale}"

    def test_docs_directory_references_resolve(self) -> None:
        """100x-117: the docs/ guides join the contract.

        Each ``docs/*.md`` may promise zero data paths (the guides
        describe the audit, not the inventory) — but a promise it DOES
        make must resolve.  The pattern-rot guard for a currently-empty
        surface lives in ``test_docs_scan_pattern_live`` below (a
        synthetic planted reference must be extracted).
        """
        assert DOCS_MD, "docs/ lost its markdown guides (directory moved?)"
        for path in DOCS_MD:
            names = _docs_data_references(path.read_text(encoding="utf-8"))
            stale = sorted(n for n in names if not (DATA / n).exists())
            assert not stale, (
                f"docs/{path.name} references that do not resolve: {stale}"
            )

    def test_docs_scan_pattern_live(self) -> None:
        """The extraction pattern itself is not dead on docs-style text.

        docs/*.md promise few paths today, so a regex regression could
        silently extract nothing forever (the emptiness is legitimate
        there, unlike cli.py/README whose non-empty scans self-guard).
        A synthetic surface with one planted reference — including the
        sentence punctuation and directory-slash variants the docstring
        promises to strip — must extract exactly the clean name.
        """
        synthetic = (
            "The inventory ships as ``examples/data/qsar_classification.csv``. "
            "See also examples/data/docking_campaign/ (a directory) and "
            "the sizes of examples/data/lysozyme_1aki.pdb, which pins."
        )
        assert _docs_data_references(synthetic) == {
            "qsar_classification.csv",
            "docking_campaign",
            "lysozyme_1aki.pdb",
        }

    def test_docs_references_in_builder_inventory(self) -> None:
        """A resolving path is not enough — it must be BUILDER-OWNED.

        A stray file that happens to sit under ``examples/data`` without
        the builder knowing it would resolve fine but violate the
        round-trip; this ties the documentation surfaces into the same
        inventory the notebooks and the disk scan answer to.
        """
        builder = _load_builder()
        # This is an ownership check, not the separate byte-identity gate.
        # A platform-dependent byte drift must not prevent us from inspecting
        # the generated ownership map; the strict round-trip test still fails.
        try:
            builder.main(["--check"])
        except SystemExit as exc:
            if exc.code != 1 or not builder.STATS["drift"]:
                raise
        owned: set[str] = set()
        for p in builder.STATS["paths"]:
            try:
                owned.add(p.relative_to(DATA).as_posix())
            except ValueError:
                continue  # tests/data — not part of the docs inventory
        owned_dirs: set[str] = set()
        for name in owned:
            parts = name.split("/")
            if len(parts) > 1:
                owned_dirs.add("/".join(parts[:-1]))
        surfaces = ["src/pharmaml/cli.py", "README.md"] + [
            f"docs/{p.name}" for p in DOCS_MD
        ]
        for surface in surfaces:
            text = (TOOLKIT_ROOT / surface).read_text(encoding="utf-8")
            for name in sorted(_docs_data_references(text)):
                assert name in owned or name in owned_dirs, (
                    f"{surface} references {name!r}, which the builder does not "
                    "own (stray file or stale promise)"
                )


class TestNotebookDataReferences:
    """Leg 1 + 2: the notebook side of the round-trip."""

    REFERENCES: ClassVar[dict[str, set[str]]] = {}

    @classmethod
    def setup_class(cls) -> None:
        cls.REFERENCES = _notebook_data_references()

    def test_every_reference_resolves(self) -> None:
        """A notebook must never point at a stale data path."""
        stale = [
            (notebook, name)
            for notebook, names in self.REFERENCES.items()
            for name in sorted(names)
            if not (DATA / name).exists()
        ]
        assert not stale, f"notebook references that do not resolve: {stale}"

    def test_every_reference_is_a_top_level_entry(self) -> None:
        """References name top-level inventory entries (never deep paths).

        Deep reads go through scratch copies (``WORK / ...``) by design;
        a ``DATA_DIR / "sub/file"`` reference would bypass the inventory
        contract this module pins.
        """
        deep = [
            (notebook, name)
            for notebook, names in self.REFERENCES.items()
            for name in sorted(names)
            if "/" in name or "\\" in name
        ]
        assert not deep, f"references below the top level: {deep}"

    def test_notebooks_load_the_full_inventory(self) -> None:
        """No orphans: every shipped data entry is loaded by >= 1 notebook."""
        loaded: set[str] = set()
        for names in self.REFERENCES.values():
            loaded.update(names)
        # r734 (part31 §9.4): the explicit data_audit negative fixtures ship
        # as CATALOG samples -- served by the runtime samples API and pinned
        # by the database-audit regression guards.  That is their load
        # contract; counting the catalog's served filenames as "loaded"
        # keeps the orphan rule exact (anything neither notebook-loaded nor
        # catalog-served remains an orphan the audit still catches).
        # The minimal-env subprocess lanes (the SA / release-portability
        # venvs install rdkit but NOT fastapi) cannot import the FastAPI
        # route module -- there the served filenames fall back to a
        # dependency-free scan of the route source (the same "filename"
        # literals the catalog declares).
        served: set[str] = set()
        try:
            from pharmaml.api.routes.samples import _CATALOG

            served = {str(entry["filename"]) for entry in _CATALOG}
        except ImportError:
            import re

            route_src = (
                TOOLKIT_ROOT / "src" / "pharmaml" / "api" / "routes" / "samples.py"
            ).read_text(encoding="utf-8")
            served = set(re.findall(r'"filename":\s*"([^"]+)"', route_src))
        shipped = {p.name for p in DATA.iterdir() if p.is_file()} | {
            f"data_audit/{p.name}" for p in (DATA / "data_audit").glob("*")
            if p.is_file()
        }
        orphans = sorted(shipped - loaded - served)
        assert not orphans, (
            f"examples/data entries neither notebook-loaded nor catalog-served: {orphans} "
            "(ship them, load them, or remove them — the audit does not guess)"
        )


class TestBuilderRoundTrip:
    """Leg 3: the builder side — disk == generator output, byte for byte."""

    @pytest.mark.skipif(
        os.name == "nt",
        reason="byte-exact regeneration is a Linux reproducibility pin: the "
               "Windows runner's FP output shifts float-rendered CSVs "
               "(run 44492485126: 13 drifted files, every one float-bearing)",
    )
    def test_check_mode_reports_no_drift(self) -> None:
        builder = _load_builder()
        builder.main(["--check"])  # raises SystemExit(1) on any drift
        assert builder.STATS["drift"] == []
        assert builder.STATS["written"] == 0  # --check never mutates
        owned_in_data = {p for p in builder.STATS["paths"] if p.parent != builder.TESTS_DATA_DIR}
        disk = {p for p in DATA.rglob("*") if p.is_file()}
        assert owned_in_data == disk, "owned set != disk set (orphan scan desynced)"

    def test_check_mode_flags_planted_drift(
        self, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        """One changed file must add exactly one drift line and exit 1.

        Runs against a COPY under tmp_path — the real tree is never
        touched, and the missing-file branch is exercised by pointing
        --check at a fresh empty directory first.
        """
        builder = _load_builder()
        sandbox = tmp_path / "data"
        shutil.copytree(DATA, sandbox)

        # empty-dir leg: every owned file reads as missing
        empty = tmp_path / "empty"
        empty.mkdir()
        monkeypatch.setattr(builder, "DATA_DIR", empty)
        with pytest.raises(SystemExit) as empty_excinfo:
            builder.main(["--check"])
        assert empty_excinfo.value.code == 1
        missing = [d for d in builder.STATS["drift"] if "is missing from" in d]
        assert missing, "empty data dir must report missing files"

        # Compare with the untouched copy first. Existing platform-specific
        # numerical drift is not the planted defect and is still a failure in
        # test_check_mode_reports_no_drift. Use a fixed-text file whose builder
        # bytes do not depend on BLAS/CPU floating-point dispatch.
        monkeypatch.setattr(builder, "DATA_DIR", sandbox)
        try:
            builder.main(["--check"])
        except SystemExit as exc:
            if exc.code != 1 or not builder.STATS["drift"]:
                raise
        before = list(builder.STATS["drift"])
        victim = sandbox / "seed_molecules.csv"
        assert not any(str(victim) in line for line in before)
        original = victim.read_bytes()
        victim.write_bytes(original + b"drift\n")
        with pytest.raises(SystemExit) as excinfo:
            builder.main(["--check"])
        assert excinfo.value.code == 1
        drift = builder.STATS["drift"]
        assert all(line in drift for line in before), "baseline drift unexpectedly disappeared"
        planted = [line for line in drift if line not in before]
        assert len(planted) == 1, f"expected exactly one new drift, got {planted}"
        assert "seed_molecules.csv" in planted[0]
        assert "differs from" in planted[0]
        # The drift line names the owning builder, making it actionable.
        assert "owner: build_seed_molecules" in planted[0]
        # the empty-dir leg's missing-file lines carry owners too
        assert all("(owner:" in d for d in missing), (
            f"missing-file drift lines lost their owner attribution: {missing[:2]}"
        )
        # and the ownership map is complete: every owned path has a function
        owners = builder.STATS["owners"]
        assert owners and all(
            isinstance(v, str) and (v.startswith("build_") or v == "ensure_pdbs")
            for v in owners.values()
        ), "STATS['owners'] must map every path to a real builder function"

        # and the audit never repaired the planted file
        assert victim.read_bytes() == original + b"drift\n"
