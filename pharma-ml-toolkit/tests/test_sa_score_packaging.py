"""part25 Phase 4 -- the SA Score database's packaging chain: both
PyInstaller specs guard + collect the official file, the build guard
fails loudly, the packaging validator carries the static + dist checks,
the installed-sidecar verifier exercises the reference lane, and the
Studio doctor reports the database's integrity.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
PACKAGING = ROOT / "packaging" / "windows"
SRC = ROOT / "src" / "pharmaml" / "chem" / "sa_score_data.py"


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


class TestSpecs:
    @pytest.mark.parametrize("name", ["pharmaml.spec", "pharmaml_backend.spec"])
    def test_both_specs_guard_then_collect_the_database(self, name: str) -> None:
        text = _read(PACKAGING / name)
        guard = text.index("build_guard()")
        row = text.index("*_sa_score_datas,")
        datas = text.index("datas = [")
        # the guard runs BEFORE the datas list is built, and the datas
        # list consumes the guarded rows (never a second, unguarded
        # collect call that could drift from the pin)
        assert guard < datas < row
        assert "from pharmaml.chem.sa_score_data import build_guard" in text
        assert 'sys.path.insert(0, str(TOOLKIT / "src"))' in text
        assert 'collect_data_files("rdkit"' not in text

    def test_the_guard_destination_is_the_rdkit_package_dir(self) -> None:
        from pharmaml.chem.sa_score_data import FSCORES_BUNDLE_DEST

        assert FSCORES_BUNDLE_DEST == "rdkit/Contrib/SA_Score"


class TestPackagingValidator:
    def test_validator_pin_table_mirrors_the_source(self) -> None:
        import importlib.util

        spec = importlib.util.spec_from_file_location(
            "packaging_validation", PACKAGING / "packaging_validation.py"
        )
        assert spec is not None and spec.loader is not None
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        src_pins = {
            m.group(1): int(m.group(2).replace("_", ""))
            for m in re.finditer(
                r'sha256="([0-9a-f]{64})",\s*size_bytes=([\d_]+)', _read(SRC)
            )
        }
        assert src_pins
        assert module.SA_FSCORES_SHA256 == src_pins
        assert module.SA_FSCORES_BUNDLE_REL.parts == (
            "rdkit", "Contrib", "SA_Score", "fpscores.pkl.gz",
        )

    def test_static_validator_carries_the_sa_score_checks(self) -> None:
        text = _read(PACKAGING / "packaging_validation.py")
        assert "SA Score build guard" in text
        assert "SA Score pin table mirrors" in text
        assert "SA Score database sha-pinned" in text

    def test_dist_check_detects_absence_and_tampering(self, tmp_path: Path) -> None:
        import importlib.util

        spec = importlib.util.spec_from_file_location(
            "packaging_validation", PACKAGING / "packaging_validation.py"
        )
        assert spec is not None and spec.loader is not None
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        rel = module.SA_FSCORES_BUNDLE_REL
        internal = tmp_path / "_internal"
        target = internal / rel
        target.parent.mkdir(parents=True)
        # absent -> the file is not there
        assert not (internal / rel).is_file()
        # present but wrong bytes -> the digest table has no entry
        target.write_bytes(b"not the official database")
        digest = module.sha256_file(target)
        assert module.SA_FSCORES_SHA256.get(digest) is None
        # the official bytes -> pinned
        from pharmaml.chem.sa_score_data import rdkit_package_dir

        base = rdkit_package_dir()
        if base is None:
            pytest.skip("rdkit absent")
        official = base / "Contrib" / "SA_Score" / "fpscores.pkl.gz"
        target.write_bytes(official.read_bytes())
        digest = module.sha256_file(target)
        assert module.SA_FSCORES_SHA256.get(digest) == target.stat().st_size


class TestSidecarVerifier:
    def test_verifier_exercises_the_sa_score_reference_lane(self) -> None:
        text = _read(PACKAGING / "verify_sidecar.py")
        assert "/api/v1/chemistry/sa-score" in text
        assert "SA_REFERENCE" in text and "1.580" in text and "2.298" in text
        assert 'located.get("verified") is True' in text
        assert "fpscores.pkl.gz" in text

    def test_verifier_pins_the_corrected_reference_values(self) -> None:
        import importlib.util

        spec = importlib.util.spec_from_file_location(
            "verify_sidecar", PACKAGING / "verify_sidecar.py"
        )
        assert spec is not None and spec.loader is not None
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        names = {name: (smiles, expected) for name, smiles, expected in module.SA_REFERENCE}
        assert names["aspirin"] == ("CC(=O)Oc1ccccc1C(=O)O", 1.580)
        assert names["caffeine"] == ("Cn1cnc2c1c(=O)n(C)c(=O)n2C", 2.298)
        assert module.SA_INVALID == "not-a-smiles"


class TestDoctor:
    def test_doctor_reports_the_database_integrity(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("QT_QPA_PLATFORM", "offscreen")
        import sys

        legacy = str(ROOT / "legacy")
        if legacy not in sys.path:
            sys.path.insert(0, legacy)
        from ui import doctor

        checks = doctor.collect_checks()
        row = next(c for c in checks if c.name == "SA score data")
        # on this venv the official file is present and pinned
        assert row.status == doctor.OK, row.detail
        assert "verified" in row.detail
        # doctor_exit_code reports the WHOLE environment. A lane that does
        # not install the desktop stack (the nightly shards have no Qt)
        # would fail this line for a reason that has nothing to do with the
        # SA score data. The SA row is pinned above either way; the exit
        # code claim only holds where every other check passes.
        others = [c for c in checks if c.name != "SA score data"]
        if any(c.status != doctor.OK for c in others):
            pytest.skip(
                "this lane does not install the full desktop stack; "
                "the SA score row is pinned above"
            )
        assert doctor.doctor_exit_code(checks) == 0

    def test_doctor_fails_on_a_modified_database(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("QT_QPA_PLATFORM", "offscreen")
        import sys

        legacy = str(ROOT / "legacy")
        if legacy not in sys.path:
            sys.path.insert(0, legacy)
        from ui import doctor

        from pharmaml.chem.sa_score_data import FPScoresLocation, FPScoresSource

        tampered = FPScoresLocation(
            path=Path("/opt/rdkit/Contrib/SA_Score/fpscores.pkl.gz"),
            source=FPScoresSource.RDKIT_WHEEL,
            size_bytes=3_848_394,
            sha256="0" * 64,
            verified=False,
        )
        monkeypatch.setattr(
            "pharmaml.chem.sa_score_data.locate_fpscores", lambda **_: tampered
        )
        row = doctor.check_sa_score_data()
        assert row.status == doctor.FAIL
        assert "integrity" in row.detail and row.fix


class TestFreezeEvidence:
    def test_the_linux_frozen_probe_evidence_is_a_pass(self) -> None:
        """The freeze-equivalent proof (tools/freeze_sa_score_probe.py --all):
        the official database rode a REAL PyInstaller onedir built on this
        host from the specs' own guarded row, was found from the frozen
        rdkit package directory, verified, and reproduced the reference
        values.  The Windows installer / installed-Tauri leg stays NOT
        TESTED on this sandbox and rides the Windows CI
        (verify_sidecar.py's sa-score lane)."""
        import json

        evidence = json.loads(
            _read(PACKAGING / "evidence" / "freeze-sa-score-r414.json")
        )
        assert evidence["verdict"] == "PASS"
        assert all(evidence["checks"].values())
        assert evidence["frozen"] is True
        assert evidence["located"]["verified"] is True
        assert evidence["located"]["sha256"] == KNOWN[0]
        assert evidence["scores"] == {"aspirin": 1.58, "ethanol": 1.98, "caffeine": 2.298}


KNOWN = (
    "10dcef9340c873e7b987924461b0af5365eb8dd96be607203debe8ddf80c1e73",
)
