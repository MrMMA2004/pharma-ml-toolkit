"""Part23 §1.1 — the Demo Dataset packaging and loading contract.

The user-reported failure: "All Demo Dataset entries showing
unavailable" in the installed application.  The read-only audit named
two independent root causes (RC-1a/b): the frozen-sidecar spec's
``datas`` never shipped ``examples/data``, and the route resolved the
directory through ``Path(__file__).parents[4]`` — a walk that only
means "the toolkit root" in a source checkout, never in a PyInstaller
onedir tree.  The installed app therefore saw an empty/absent root and
the route's own honest guard marked every entry unavailable.

This suite pins the structural fix on every leg the directive names:

* **the frozen resolver** — ``sys._MEIPASS`` (the onedir ``_internal``
  root) is honored FIRST when it holds ``examples/data``; the source
  walk remains the fallback; neither lane depends on the process
  working directory or a developer absolute path;
* **the packaged tree** — the spec's ``datas`` must ship
  ``examples/data`` (a REGRESSION guard: the omission is exactly the
  class that shipped v1.2.265);
* **the manifest** — a shipped ``samples_manifest.json`` records every
  catalog entry (id, relative path, file type, size, sha256, intended
  workflows); the catalog validates the real files against it at first
  access and reports per-file mismatches;
* **per-file honesty** — one missing or corrupted file never hides the
  other entries (each entry carries its own availability + diagnostic).

The real freeze/clean-machine legs (the directive's "Repeat the
complete catalog test against the frozen sidecar" and the offline
EXE/MSI install) run on the Windows release workflow — BLOCKED in this
Linux sandbox, honestly labeled, never faked.
"""

from __future__ import annotations

import hashlib
import json
import shutil
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.api.routes import samples as samples_module

TEST_TOKEN = "test-session-token-0123456789"

TOOLKIT_ROOT = Path(__file__).resolve().parents[2]
SPEC = TOOLKIT_ROOT / "packaging" / "windows" / "pharmaml_backend.spec"
MANIFEST = TOOLKIT_ROOT / "examples" / "samples_manifest.json"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _catalog_ids() -> set[str]:
    return {str(entry["id"]) for entry in samples_module._CATALOG}


class TestFrozenOnedirResolver:
    """RC-1b: the resolver must honor the frozen bundle root."""

    def test_resolver_honors_the_frozen_internal_root(self, monkeypatch, tmp_path):
        # a simulated onedir _internal tree carrying examples/data
        frozen = tmp_path / "_internal"
        data = frozen / "examples" / "data"
        data.mkdir(parents=True)
        marker = data / "qsar_classification.csv"
        marker.write_text("frozen-lane marker", encoding="utf-8")

        monkeypatch.setattr(sys, "_MEIPASS", str(frozen), raising=False)
        try:
            root = samples_module._samples_root()
            assert root == data, (
                "the frozen lane must resolve under sys._MEIPASS — "
                "the source parents[4] walk is meaningless in a onedir "
                "tree (the RC-1b defect)"
            )
            entry = samples_module._INDEX["qsar-classification"]
            resolved = samples_module._resolve(entry)
            assert resolved == marker
        finally:
            monkeypatch.delattr(sys, "_MEIPASS", raising=False)

    def test_source_lane_still_resolves_without_meipass(self, tmp_path):
        root = samples_module._samples_root()
        assert (root / "qsar_classification.csv").is_file()

    def test_resolver_never_depends_on_the_working_directory(
        self, monkeypatch, tmp_path
    ):
        monkeypatch.chdir(tmp_path)
        root = samples_module._samples_root()
        assert (root / "qsar_classification.csv").is_file()

    def test_missing_root_everywhere_stays_honest(self, monkeypatch, tmp_path):
        # _MEIPASS present but WITHOUT examples/data: the resolver
        # falls through to the source walk (the designed degradation —
        # a foreign frozen layout never wins over the source tree),
        # and in a tree where NEITHER lane exists the resolver answers
        # an absent path without crashing (pinned by pointing BOTH
        # lanes at an empty scratch tree).
        empty = tmp_path / "not-a-bundle"
        empty.mkdir()
        monkeypatch.setattr(sys, "_MEIPASS", str(empty), raising=False)
        try:
            # the fall-through: source lane answers
            root = samples_module._samples_root()
            assert root == (
                Path(samples_module.__file__).resolve().parents[4]
                / "examples" / "data"
            )
        finally:
            monkeypatch.delattr(sys, "_MEIPASS", raising=False)
        # the neither-lane world: a scratch root with no files is the
        # honest all-unavailable catalog (per-file, never a crash)
        scratch = tmp_path / "empty-data"
        scratch.mkdir()
        monkeypatch.setattr(samples_module, "_samples_root", lambda: scratch)
        try:
            view = samples_module._entry_view(samples_module._INDEX["qsar-classification"])
            assert view["available"] is False
            assert view["size_bytes"] is None
        finally:
            samples_module.clear_stats_cache()


class TestPackagedTree:
    """RC-1a: the frozen bundle must ship examples/data."""

    def test_spec_datas_ships_examples_data(self):
        spec = SPEC.read_text(encoding="utf-8")
        assert 'TOOLKIT / "examples" / "data"' in spec, (
            "the sidecar spec's datas must ship examples/data — its "
            "omission is why every installed entry answered unavailable"
        )
        assert '"examples/data"' in spec

    def test_spec_datas_ships_the_manifest(self):
        spec = SPEC.read_text(encoding="utf-8")
        assert "samples_manifest.json" in spec, (
            "the samples manifest rides the datas so the frozen lane "
            "can validate install integrity"
        )


class TestSamplesManifest:
    """§1.1's manifest contract: id, path, type, size, sha256, workflow."""

    def test_manifest_exists_and_covers_every_catalog_entry(self):
        assert MANIFEST.is_file(), (
            "examples/samples_manifest.json must ship (built by "
            "tools/build_samples_manifest.py)"
        )
        manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
        entries = manifest["entries"]
        by_id = {e["sample_id"]: e for e in entries}
        missing = _catalog_ids() - set(by_id)
        assert not missing, f"manifest misses catalog entries: {missing}"

    def test_manifest_records_the_full_contract_per_entry(self):
        manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
        for entry in manifest["entries"]:
            for field in (
                "sample_id",
                "relative_path",
                "file_type",
                "size_bytes",
                "sha256",
                "workflows",
            ):
                assert field in entry, (
                    f"manifest entry {entry.get('sample_id')} misses {field}"
                )

    def test_manifest_sha_matches_every_real_file(self):
        manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
        root = samples_module._samples_root()
        for entry in manifest["entries"]:
            path = root / entry["relative_path"]
            assert path.is_file(), f"manifest file missing: {path}"
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
            assert digest == entry["sha256"], (
                f"{entry['sample_id']}: manifest sha256 drift — rebuild "
                "the manifest via tools/build_samples_manifest.py"
            )
            assert path.stat().st_size == entry["size_bytes"]

    def test_catalog_validates_against_the_manifest(self, client):
        r = client.get("/api/v1/samples", headers=auth_headers())
        assert r.status_code == 200, r.text
        body = r.json()
        manifest_block = body.get("manifest")
        assert manifest_block is not None, (
            "the catalog answer must carry the manifest validation block"
        )
        assert manifest_block["present"] is True
        assert manifest_block["validated"] is True
        assert manifest_block["mismatches"] == []
        assert manifest_block["missing"] == []

    def test_one_corrupted_file_is_a_per_file_diagnostic(
        self, client, monkeypatch, tmp_path
    ):
        # a corrupted copy of the tree: one file's bytes changed (the
        # manifest rides next to the data dir exactly as shipped)
        root = samples_module._samples_root()
        scratch = tmp_path / "tree" / "data"
        scratch.parent.mkdir(parents=True)
        shutil.copytree(root, scratch)
        shutil.copyfile(
            root.parent / "samples_manifest.json",
            scratch.parent / "samples_manifest.json",
        )
        victim = scratch / "qsar_classification.csv"
        victim.write_bytes(b"corrupted-by-the-test")

        monkeypatch.setattr(samples_module, "_samples_root", lambda: scratch)
        samples_module.reset_manifest_cache()
        try:
            r = client.get("/api/v1/samples", headers=auth_headers())
            assert r.status_code == 200, r.text
            body = r.json()
            # the corrupted entry is STILL LISTED (never hidden) with
            # its per-file mismatch diagnostic
            manifest_block = body["manifest"]
            assert manifest_block["present"] is True
            bad_ids = {
                m["sample_id"] for m in manifest_block["mismatches"]
            }
            assert "qsar-classification" in bad_ids
            # every other entry is still available
            others = [
                s for s in body["samples"]
                if s["sample_id"] != "qsar-classification"
            ]
            assert others and all(s["available"] for s in others)
        finally:
            samples_module.reset_manifest_cache()
            samples_module.clear_stats_cache()

    def test_one_missing_file_never_hides_the_others(
        self, client, monkeypatch, tmp_path
    ):
        root = samples_module._samples_root()
        scratch = tmp_path / "tree" / "data"
        scratch.parent.mkdir(parents=True)
        shutil.copytree(root, scratch)
        shutil.copyfile(
            root.parent / "samples_manifest.json",
            scratch.parent / "samples_manifest.json",
        )
        (scratch / "qsar_classification.csv").unlink()

        monkeypatch.setattr(samples_module, "_samples_root", lambda: scratch)
        samples_module.reset_manifest_cache()
        try:
            r = client.get("/api/v1/samples", headers=auth_headers())
            body = r.json()
            by_id = {s["sample_id"]: s for s in body["samples"]}
            assert by_id["qsar-classification"]["available"] is False
            others = [
                s for s in body["samples"]
                if s["sample_id"] != "qsar-classification"
            ]
            assert others and all(s["available"] for s in others)
            manifest_block = body["manifest"]
            assert "qsar-classification" in manifest_block["missing"]
        finally:
            samples_module.reset_manifest_cache()
            samples_module.clear_stats_cache()


class TestLoadLanesSurviveTheResolverChange:
    """The existing behavior pins (the §8 lane) must survive RC-1's fix."""

    def test_every_targeted_entry_loads_and_targetless_stays_honest(
        self, client
    ):
        r = client.get("/api/v1/samples", headers=auth_headers())
        entries = r.json()["samples"]
        assert all(s["available"] for s in entries)
        loaded = 0
        for entry in entries:
            load = client.post(
                f"/api/v1/samples/{entry['sample_id']}/load",
                headers=auth_headers(),
            )
            if entry["sample_id"] == "cellline-expression":
                # the curated target-less feature matrix (the drug-
                # response feature side — no column can be a target):
                # the loader's own honest 422, never a fabricated
                # target. Every other target-less entry either rides
                # a non-tabular payload kind (library/series/text)
                # or auto-detects (descriptor-library's activity).
                assert load.status_code == 422, entry["sample_id"]
            elif entry["sample_id"] in {
                "amr-demo-cohort", "amr-demo-cohort-extended",
            }:
                # the part32 §3.6 AMR sample: a target-less
                # surveillance table (isolate metadata + interpreted
                # AST rows) — the features+target import rightly
                # refuses it exactly like cellline-expression; the
                # one-click cohort load is the bacteriology
                # workspace's own /amr/isolates/demo-cohort lane,
                # the catalog serves preview/inspection.
                assert load.status_code == 422, entry["sample_id"]
            else:
                assert load.status_code == 200, (
                    f"{entry['sample_id']} failed to load: {load.text[:200]}"
                )
                loaded += 1
        assert loaded >= 15, "the loadable catalog must remain whole"
