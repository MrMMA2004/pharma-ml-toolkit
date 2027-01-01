"""part25 Phase 4 -- the SA Score fragment database: provenance, SHA-256
pin, runtime resolution and the digest-gated unpickle.

The official RDKit ``Contrib/SA_Score/fpscores.pkl.gz`` is the ONLY input
the scorer ever unpickles, and only after its bytes match the pinned
digest.  These tests pin: the resolver's three shapes (wheel, explicit
override, a rdkit tree sitting inside a frozen bundle's private
directory -- by whatever name), the refusal to unpickle modified bytes,
the loud error on a missing file, the absence of any hardcoded
``_internal`` path, and the scorer's unchanged reference values.
"""

from __future__ import annotations

import inspect
import shutil
from pathlib import Path

import pytest

from pharmaml.chem import sa_score_data as data
from pharmaml.chem.sa_score_data import (
    FSCORES_BUNDLE_DEST,
    FSCORES_ENV,
    FSCORES_PROVENANCE,
    KNOWN_FSCORES,
    FPScoresSource,
    build_guard,
    candidate_paths,
    fpscores_provenance,
    load_fragment_table,
    locate_fpscores,
    sha256_file,
    tried_paths,
)
from pharmaml.exceptions import DependencyError

ASPIRIN = "CC(=O)Oc1ccccc1C(=O)O"
CAFFEINE = "Cn1cnc2c1c(=O)n(C)c(=O)n2C"


@pytest.fixture()
def official() -> Path:
    """The real file from this venv's rdkit wheel (skips when absent)."""
    base = data.rdkit_package_dir()
    path = (base / data.FSCORES_RELPATH) if base else None
    if path is None or not path.is_file():
        pytest.skip("rdkit wheel without Contrib/SA_Score")
    return path


@pytest.fixture()
def rdkit_tree(tmp_path: Path, official: Path) -> Path:
    """A fake ``rdkit`` package directory carrying the official file."""
    base = tmp_path / "rdkit"
    target = base / data.FSCORES_RELPATH
    target.parent.mkdir(parents=True)
    shutil.copyfile(official, target)
    return base


@pytest.fixture()
def clean_env(monkeypatch: pytest.MonkeyPatch) -> dict[str, str]:
    monkeypatch.delenv(FSCORES_ENV, raising=False)
    return {}


class TestPin:
    def test_pin_is_a_well_formed_sha256_and_size(self) -> None:
        assert len(KNOWN_FSCORES) >= 1
        for pin in KNOWN_FSCORES:
            assert len(pin.sha256) == 64
            int(pin.sha256, 16)  # hex
            assert pin.size_bytes > 1_000_000

    def test_the_installed_wheel_matches_the_pin(self, official: Path) -> None:
        assert sha256_file(official) == KNOWN_FSCORES[0].sha256
        assert official.stat().st_size == KNOWN_FSCORES[0].size_bytes

    def test_provenance_record_names_license_upstream_and_method(self) -> None:
        assert FSCORES_PROVENANCE["path"] == "Contrib/SA_Score/fpscores.pkl.gz"
        assert FSCORES_PROVENANCE["license"].startswith("BSD-3-Clause")
        assert FSCORES_PROVENANCE["upstream"].startswith(
            "https://github.com/rdkit/rdkit/"
        )
        assert "Ertl" in FSCORES_PROVENANCE["method"]
        assert FSCORES_PROVENANCE["known_sha256"] == [p.sha256 for p in KNOWN_FSCORES]


class TestResolver:
    def test_live_wheel_is_located_and_verified(self, clean_env) -> None:
        located = locate_fpscores(env=clean_env)
        assert located is not None
        assert located.verified is True
        assert located.source is FPScoresSource.RDKIT_WHEEL
        assert located.matched_pin is KNOWN_FSCORES[0]

    def test_rdkit_tree_inside_a_bundle_private_dir_resolves(
        self, rdkit_tree: Path, clean_env
    ) -> None:
        """The frozen layout: the rdkit package under ANY parent dir.

        The resolver walks from the rdkit package directory, so the
        bundle's private directory name is irrelevant -- this is the
        property that keeps ``_internal`` out of the code.
        """
        for private in ("_internal", "lib", "priv"):
            base = rdkit_tree.parent / private / "rdkit"
            if not base.exists():
                shutil.copytree(rdkit_tree, base)
            located = locate_fpscores(rdkit_dir=base, env=clean_env)
            assert located is not None
            assert located.path == base / data.FSCORES_RELPATH
            assert located.verified is True

    def test_env_override_is_first_and_still_verified(
        self, tmp_path: Path, official: Path, clean_env
    ) -> None:
        copy = tmp_path / "elsewhere" / "fpscores.pkl.gz"
        copy.parent.mkdir()
        shutil.copyfile(official, copy)
        env = {FSCORES_ENV: str(copy)}
        assert candidate_paths(env=env)[0] == (FPScoresSource.ENV_OVERRIDE, copy)
        located = locate_fpscores(env=env)
        assert located is not None
        assert located.source is FPScoresSource.ENV_OVERRIDE
        assert located.verified is True

    def test_missing_everywhere_returns_none_and_names_the_paths(
        self, tmp_path: Path, clean_env
    ) -> None:
        empty_rdkit = tmp_path / "rdkit"
        empty_rdkit.mkdir()
        assert locate_fpscores(rdkit_dir=empty_rdkit, env=clean_env) is None
        tried = tried_paths(rdkit_dir=empty_rdkit, env=clean_env)
        assert tried == [str(empty_rdkit / data.FSCORES_RELPATH)]

    def test_modified_bytes_are_located_but_not_verified(
        self, rdkit_tree: Path, clean_env
    ) -> None:
        target = rdkit_tree / data.FSCORES_RELPATH
        blob = bytearray(target.read_bytes())
        blob[-1] ^= 0xFF
        target.write_bytes(bytes(blob))
        located = locate_fpscores(rdkit_dir=rdkit_tree, env=clean_env)
        assert located is not None
        assert located.verified is False
        assert located.matched_pin is None
        assert located.size_bytes == KNOWN_FSCORES[0].size_bytes  # same size, other bytes

    def test_no_hardcoded_internal_path_in_the_resolver(self) -> None:
        for fn in (candidate_paths, locate_fpscores, data.rdkit_package_dir):
            source = inspect.getsource(fn)
            code = "\n".join(
                line for line in source.splitlines()
                if not line.strip().startswith(("#", '"', "'"))
                and '"""' not in line
            )
            assert "_internal" not in code, fn.__name__


class TestDigestGatedLoad:
    def test_official_table_loads_and_scores_reference_values(
        self, rdkit_tree: Path, clean_env
    ) -> None:
        from pharmaml.chem import sa_scoring

        sa_scoring._FRAGMENT_SCORES = None
        sa_scoring._FRAGMENT_SOURCE = None
        table = load_fragment_table(rdkit_dir=rdkit_tree, env=clean_env)
        assert len(table) > 50_000
        # the scorer still reproduces the pinned reference values
        assert sa_scoring.sa_score(ASPIRIN).score == 1.58
        assert sa_scoring.sa_score(CAFFEINE).score == 2.298
        # the cache records WHERE the official bytes were read from
        live = locate_fpscores()
        assert live is not None
        assert sa_scoring._FRAGMENT_SOURCE == str(live.path)
        sa_scoring._FRAGMENT_SCORES = None
        sa_scoring._FRAGMENT_SOURCE = None

    def test_modified_bytes_are_never_unpickled(
        self, rdkit_tree: Path, clean_env, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        target = rdkit_tree / data.FSCORES_RELPATH
        blob = bytearray(target.read_bytes())
        blob[len(blob) // 2] ^= 0x01
        target.write_bytes(bytes(blob))

        def _boom(*_args, **_kwargs):
            raise AssertionError("pickle.load must never run on unverified bytes")

        monkeypatch.setattr(data.pickle, "load", _boom)
        with pytest.raises(DependencyError, match="integrity check"):
            load_fragment_table(rdkit_dir=rdkit_tree, env=clean_env)

    def test_missing_file_raises_with_the_tried_paths(
        self, tmp_path: Path, clean_env
    ) -> None:
        empty_rdkit = tmp_path / "rdkit"
        empty_rdkit.mkdir()
        with pytest.raises(DependencyError) as excinfo:
            load_fragment_table(rdkit_dir=empty_rdkit, env=clean_env)
        message = str(excinfo.value)
        assert "fpscores.pkl.gz" in message
        assert str(empty_rdkit / data.FSCORES_RELPATH) in message
        assert FSCORES_ENV in message

    def test_provenance_payload_reports_the_live_location(self, clean_env) -> None:
        payload = fpscores_provenance(env=clean_env)
        located = payload["located"]
        assert located is not None and located["verified"] is True
        assert located["sha256"] == KNOWN_FSCORES[0].sha256
        assert payload["license"] == FSCORES_PROVENANCE["license"]
        assert payload["tried_paths"] == [located["path"]]


class TestBuildGuard:
    def test_guard_returns_the_bundle_row(self) -> None:
        rows = build_guard()
        assert len(rows) == 1
        src, dest = rows[0]
        assert dest == FSCORES_BUNDLE_DEST == "rdkit/Contrib/SA_Score"
        assert Path(src).name == "fpscores.pkl.gz"
        assert sha256_file(Path(src)) == KNOWN_FSCORES[0].sha256

    def test_guard_fails_the_build_when_rdkit_is_absent(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(data, "rdkit_package_dir", lambda: None)
        with pytest.raises(SystemExit, match="BUILD FAILED"):
            build_guard()

    def test_guard_fails_the_build_on_modified_bytes(
        self, rdkit_tree: Path, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        target = rdkit_tree / data.FSCORES_RELPATH
        blob = bytearray(target.read_bytes())
        blob[0] ^= 0x01
        target.write_bytes(bytes(blob))
        monkeypatch.setattr(data, "rdkit_package_dir", lambda: rdkit_tree)
        with pytest.raises(SystemExit, match="not the official bytes"):
            build_guard()
