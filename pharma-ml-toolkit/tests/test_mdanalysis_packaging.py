"""part33 MD-01 -- the MDAnalysis frozen-packaging drift guards.

The user-reported symptom: "MDAnalysis is missing: MD trajectory file
loading" on the installed Windows application. Source-level root cause
(confirmed at Phase 0): ``src/pharmaml/md/readers.py`` lazily imports the
optional ``MDAnalysis`` wheel and raises the honest ``DependencyError``
when absent -- while ``packaging/windows/installer-requirements.txt``
carried NO MDAnalysis entry and ``pharmaml_backend.spec`` carried no
hidden-import/collection rows for it. The frozen sidecar therefore could
never import the wheel: every real trajectory load (.xtc/.dcd/.trr/
multi-model .pdb) degraded to the typed 422 on the installed app even
though the source lane and its API tests were green.

These guards keep the packaging contract honest (a future regression of
the installer set turns this suite red before the claim drifts):
* the installer dependency set pins MDAnalysis + exactly the runtime
  extras the trajectory lane needs (never MDAnalysisTests, never
  unrelated extras);
* the sidecar spec collects the MDAnalysis submodules, package data and
  dynamic libs (the XDR trajectory readers ship as package binaries);
* the pyproject optional extra and the runtime probe vocabulary stay
  aligned with the packaged reality.
"""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PACKAGING = ROOT / "packaging" / "windows"


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def _installer_entries() -> dict[str, str]:
    """Parse the installer requirement lines (comments stripped)."""
    entries: dict[str, str] = {}
    for raw in _read(PACKAGING / "installer-requirements.txt").splitlines():
        line = raw.split("#", 1)[0].strip()
        if not line:
            continue
        name, _, version = line.partition("==")
        entries[name.strip().lower()] = version.strip()
    return entries


def test_installer_pins_mdanalysis_and_its_runtime_extras() -> None:
    entries = _installer_entries()
    assert entries.get("mdanalysis"), (
        "MDAnalysis is missing from installer-requirements.txt -- the "
        "frozen sidecar cannot import it and the real trajectory lane "
        "degrades to the typed DependencyError (the MD-01 symptom)"
    )
    # the resolver-verified runtime set under the numpy 1.26.4 pin:
    # every transitive wheel the .xtc/.dcd lane actually imports
    for runtime_dep in (
        "griddataformats",
        "mda-xdrlib",
        "mmtf-python",
        "mrcfile",
    ):
        assert entries.get(runtime_dep), (
            f"MDAnalysis runtime dependency {runtime_dep} is unpinned in "
            "the installer set -- the frozen tree resolves it only if the "
            "build host happens to carry it (the disk-only installed-app "
            "class)"
        )


def test_installer_never_ships_the_test_extras() -> None:
    entries = _installer_entries()
    assert "mdanalysistests" not in entries, (
        "MDAnalysisTests is the upstream test battery -- the end-user "
        "installer must never package it (part33 Phase 1.2's no-"
        "unrelated-extras rule)"
    )


def test_sidecar_spec_collects_mdanalysis() -> None:
    spec = _read(PACKAGING / "pharmaml_backend.spec")
    # the hidden-import row for the package root (readers.py imports it
    # lazily -- exactly the class the static scan misses)
    assert '"MDAnalysis",' in spec or "collect_submodules(\"MDAnalysis\")" in spec, (
        "the sidecar spec has no MDAnalysis hidden-import entry -- the "
        "lazy import dies with ImportError in the frozen tree (the "
        "MD-01 frozen variant)"
    )
    # the package data + native trajectory readers (the XDR libs ship as
    # package binaries; MDAnalysis ships no PyInstaller hook)
    assert "collect_data_files(\"MDAnalysis\")" in spec, (
        "MDAnalysis package data (topology tables etc.) is not collected"
    )
    assert "collect_dynamic_libs(\"MDAnalysis\")" in spec, (
        "MDAnalysis native XDR readers (.dll/.so inside the package) are "
        "not collected -- .xtc/.trr decoding dies in the frozen tree"
    )
    # ...and the Qt exclusion class stays intact (MDAnalysis is
    # Qt-free; the sidecar must stay Qt-free)
    assert '"PySide6"' in spec.split("excludes = [", 1)[1]


def test_pyproject_extra_matches_the_pinned_installer_major() -> None:
    pyproject = _read(ROOT / "pyproject.toml")
    assert '"MDAnalysis>=2.0,<3"' in pyproject, (
        "the pyproject mdanalysis optional-extra pin drifted -- the "
        "source lane and the installer set must describe the same "
        "supported MDAnalysis major"
    )
    entries = _installer_entries()
    pinned = entries.get("mdanalysis", "")
    assert pinned.startswith("2."), (
        f"the installer pin {pinned!r} must be a supported 2.x release"
    )
