"""The Bacteriology & AMR figure API tests — part26 R20+R22 (API layer).

The eight R20+R22 figure families over the session store, served through
the shared artifact lane.  Every meta assertion restates the
hand-checkable demo-panel known answers (6 S / 0 I / 6 R /
4 NO_BREAKPOINT over 16 cells; 8 exact MIC / 4 censored / 4 zone
excluded; 12 called cells in the stacked antibiogram), the digest
contract round-trips the registered artifact bytes, and the ML lane
pins the figure/reported-AUROC consistency.
"""

from __future__ import annotations

import hashlib

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"

GENOME_FASTA = ">contig1 synthetic demo assembly\n" + "ACGT" * 250 + "\n"

SURVEILLANCE_CSV = (
    "source,region,period,organism,antimicrobial,n_isolates_tested,"
    "n_nonsusceptible,proportion_nonsusceptible,denominator_note,"
    "aggregation_level\n"
    "GLASS,CountryA,2023,Escherichia coli,meropenem,1000,250,0.25,"
    "national reference laboratory,country-year\n"
    "GLASS,CountryA,2024,Escherichia coli,meropenem,1200,540,0.45,"
    "national reference laboratory,country-year\n"
)


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        tc.headers.update({"X-Session-Token": TEST_TOKEN})
        yield tc


def _figure(client: TestClient, family: str, **payload) -> dict:
    r = client.post(f"/api/v1/amr/figures/{family}", json=payload)
    assert r.status_code == 200, r.text
    return r.json()


def _assert_digest_contract(client: TestClient, artifact: dict) -> None:
    """The registered artifact round-trips: digest-verified PNG bytes."""
    dl = client.get(artifact["download_url"])
    assert dl.status_code == 200
    assert dl.content[:8] == b"\x89PNG\r\n\x1a\n"
    assert len(dl.content) == artifact["size_bytes"]
    assert hashlib.sha256(dl.content).hexdigest() == artifact["sha256"]


def _load_demo_session(client: TestClient) -> None:
    assert client.post("/api/v1/amr/isolates/demo-cohort").status_code == 200


# ---------------------------------------------------------------------------
# Auth + vocabulary
# ---------------------------------------------------------------------------


def test_figure_lanes_require_the_session_token():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        r = tc.post("/api/v1/amr/figures/ast-heatmap", json={})
        assert r.status_code == 401


def test_unknown_family_is_an_honest_422(client):
    r = client.post("/api/v1/amr/figures/not-a-family", json={})
    assert r.status_code == 422
    assert "unknown AMR figure family" in r.json()["detail"]
    assert "ast-heatmap" in r.json()["detail"]


# ---------------------------------------------------------------------------
# The interpretation-derived families (demo panel known answers)
# ---------------------------------------------------------------------------


def test_ast_heatmap_over_the_demo_panel(client):
    _load_demo_session(client)
    body = _figure(client, "ast-heatmap")
    artifact = body["artifact"]
    assert artifact["filename"] == "amr-ast-heatmap.png"
    assert artifact["meta"]["family"] == "ast-heatmap"
    # the hand-checkable demo-panel known answers ride the meta
    assert artifact["meta"]["n_cells_observed"] == 16
    assert artifact["meta"]["n_cells_absent"] == 48
    assert (artifact["meta"]["n_s"], artifact["meta"]["n_i"],
            artifact["meta"]["n_r"], artifact["meta"]["n_no_breakpoint"]) == (
        6, 0, 6, 4,
    )
    assert artifact["meta"]["table_versions"] == ["16.1"]
    assert artifact["provenance"] == {"workflow": "bacteriology-amr"}
    _assert_digest_contract(client, artifact)


def test_mic_distribution_meta_pins(client):
    _load_demo_session(client)
    body = _figure(client, "mic-distribution")
    meta = body["artifact"]["meta"]
    assert meta["n_mic_exact"] == 8
    assert meta["n_mic_censored"] == 4
    assert meta["n_zone_excluded"] == 4
    assert meta["n_panels"] == 6
    censored = {
        p["antimicrobial"]: p["censored"]
        for p in meta["panels"] if p["censored"]
    }
    assert censored["ceftriaxone"] == [{"operator": ">", "value": 64.0, "n": 1}]
    assert censored["ciprofloxacin"] == [{"operator": "≤", "value": 0.25, "n": 1}]
    _assert_digest_contract(client, body["artifact"])


def test_antibiogram_stacked_meta_pins(client):
    _load_demo_session(client)
    body = _figure(client, "antibiogram-stacked")
    meta = body["artifact"]["meta"]
    assert meta["n_tested_total"] == 12
    assert meta["n_cells_excluded"] == 4
    bars = {b["antimicrobial"]: b for b in meta["bars"]}
    assert (bars["meropenem"]["n_s"], bars["meropenem"]["n_r"]) == (1, 2)
    assert bars["oxacillin"]["n_tested"] == 0
    assert bars["oxacillin"]["n_excluded"] == 1
    _assert_digest_contract(client, body["artifact"])


def test_resistance_prevalence_meta_pins(client):
    _load_demo_session(client)
    body = _figure(client, "resistance-prevalence")
    meta = body["artifact"]["meta"]
    rows = {r["antimicrobial"]: r for r in meta["rows"]}
    assert (rows["meropenem"]["n_r"], rows["meropenem"]["n_tested"]) == (2, 3)
    assert rows["meropenem"]["percent_r"] == pytest.approx(66.6667, abs=1e-3)
    assert rows["meropenem"]["ci_low"] == pytest.approx(20.77, abs=0.1)
    assert rows["cefoxitin"]["percent_r"] == 100.0
    _assert_digest_contract(client, body["artifact"])


def test_interpretation_families_refuse_an_empty_session(client):
    expected = {
        "ast-heatmap": "no AST interpretations",
        "mic-distribution": "no AST observations",
        "antibiogram-stacked": "no AST interpretations",
        "resistance-prevalence": "no AST interpretations",
    }
    for family, message in expected.items():
        r = client.post(f"/api/v1/amr/figures/{family}", json={})
        assert r.status_code == 422, family
        assert message in r.json()["detail"], family


# ---------------------------------------------------------------------------
# surveillance-trend — the import lane's records passed back
# ---------------------------------------------------------------------------


def test_surveillance_tend_round_trip_from_the_import_lane(client):
    imported = client.post(
        "/api/v1/amr/surveillance/import", json={"csv_text": SURVEILLANCE_CSV},
    )
    assert imported.status_code == 200
    records = imported.json()["records"]
    body = _figure(client, "surveillance-trend", surveillance_rows=records)
    meta = body["artifact"]["meta"]
    assert meta["n_series"] == 1
    assert meta["periods"] == ["2023", "2024"]
    assert meta["series"][0]["delta_pp"] == pytest.approx(20.0)
    _assert_digest_contract(client, body["artifact"])


def test_surveillance_trend_without_rows_refused(client):
    r = client.post("/api/v1/amr/figures/surveillance-trend", json={})
    assert r.status_code == 422
    assert "surveillance_rows" in r.json()["detail"]


def test_surveillance_trend_malformed_row_refused(client):
    r = client.post(
        "/api/v1/amr/figures/surveillance-trend",
        json={"surveillance_rows": [{"period": "2023"}]},
    )
    assert r.status_code == 422
    assert "malformed" in r.json()["detail"]


# ---------------------------------------------------------------------------
# genome-qc — the validated uploads
# ---------------------------------------------------------------------------


def test_genome_qc_over_an_uploaded_assembly(client):
    _load_demo_session(client)
    isolates = client.get("/api/v1/amr/isolates").json()["isolates"]
    iso_id = isolates[0]["isolate_id"]
    up = client.post(
        f"/api/v1/amr/isolates/{iso_id}/genomes/upload",
        files={"file": ("assembly.fna", GENOME_FASTA.encode(), "text/plain")},
    )
    assert up.status_code == 200
    body = _figure(client, "genome-qc")
    meta = body["artifact"]["meta"]
    assert meta["n_uploads"] == 1
    point = meta["points"][0]
    assert point["isolate_id"] == iso_id
    assert point["filename"] == "assembly.fna"
    assert point["total_bp"] == 1000
    assert point["gc_percent"] == 50.0
    _assert_digest_contract(client, body["artifact"])


def test_genome_qc_refused_without_uploads(client):
    _load_demo_session(client)   # isolates exist; no uploads yet
    r = client.post("/api/v1/amr/figures/genome-qc", json={})
    assert r.status_code == 422
    assert "no genome uploads" in r.json()["detail"]


# ---------------------------------------------------------------------------
# amr-ml-roc — the latest run's real per-row scores
# ---------------------------------------------------------------------------


def _train_demo_model(client: TestClient) -> dict:
    cohort = client.post("/api/v1/amr/ml/cohort", json={
        "tax_id": 562, "antimicrobial": "ceftriaxone", "n_subjects": 40,
    })
    assert cohort.status_code == 200
    task = cohort.json()["task"]
    train = client.post("/api/v1/amr/ml/train", json={
        "organism": task.split(" + ")[0], "antimicrobial": "ceftriaxone",
    })
    assert train.status_code == 200
    return train.json()


def test_amr_ml_roc_consistency_with_the_reported_metrics(client):
    trained = _train_demo_model(client)
    body = _figure(client, "amr-ml-roc")
    meta = body["artifact"]["meta"]
    by_split = {s["split"]: s for s in meta["splits"]}
    assert set(by_split) == {"holdout", "external-site-B"}
    # THE consistency pin: the figure's recomputed AUROC equals the
    # trainer's reported AUROC for both evaluation splits
    for metric in trained["metrics"]:
        if metric["split"] == "train":
            continue
        split = by_split[metric["split"]]
        assert split["n"] == metric["n_isolates"]
        assert round(split["auroc"], 4) == metric["auroc"]
    _assert_digest_contract(client, body["artifact"])


def test_amr_ml_roc_refused_without_a_run(client):
    r = client.post("/api/v1/amr/figures/amr-ml-roc", json={})
    assert r.status_code == 422
    assert "no ML run" in r.json()["detail"]


# ---------------------------------------------------------------------------
# The R22 gene-phenotype-concordance family (the genomics x AST joint)
# ---------------------------------------------------------------------------

AMRFINDER_TSV = (
    "## AMRFinderPlus version 4.0.3, database 2024-01-31.1\n"
    "Protein identifier\tContig id\tStart\tStop\tStrand\tGene symbol\t"
    "Sequence name\tElement type\tElement symbol\tClass\tSubclass\t"
    "Method\tTarget length\tReference length\tCoverage\tIdentity\n"
    "WP_000000001.1\tcontig_1\t1041\t1931\t+\tTEM-1\tTEM-1\tAMR\t"
    "blaTEM-1\tBETA-LACTAM\tBETA-LACTAM\tEXACTX\t296\t296\t100.0\t100.0\n"
)


def test_concordance_refused_without_gene_calls(client):
    _load_demo_session(client)
    r = client.post("/api/v1/amr/figures/gene-phenotype-concordance", json={})
    assert r.status_code == 422
    assert "BOTH" in r.json()["detail"]


def test_concordance_refused_on_the_empty_session(client):
    r = client.post("/api/v1/amr/figures/gene-phenotype-concordance", json={})
    assert r.status_code == 422


def test_concordance_known_answers_over_the_demo_cohort(client):
    _load_demo_session(client)
    imp = client.post("/api/v1/amr/genomics/import", json={
        "isolate_id": "ISO-000001",
        "format": "amrfinder_tsv",
        "text": AMRFINDER_TSV,
    })
    assert imp.status_code == 200, imp.text
    body = _figure(client, "gene-phenotype-concordance")
    artifact = body["artifact"]
    assert artifact["filename"] == "amr-gene-phenotype-concordance.png"
    assert artifact["meta"]["family"] == "gene-phenotype-concordance"
    assert artifact["provenance"] == {"workflow": "bacteriology-amr"}
    # the hand-checkable known answers: ISO-000001's demo cells are
    # ciprofloxacin S (fluoroquinolone — no matching gene) and
    # ceftriaxone S (third-generation cephalosporin beta-lactam — the
    # imported BETA-LACTAM class matches), so exactly one
    # gene-present/susceptible discordance and one
    # concordant-susceptible pair
    meta = artifact["meta"]
    assert meta["n_pairs"] == 2
    assert meta["n_concordant"] == 1
    assert meta["concordance_percent"] == 50.0
    row = meta["rows"][0]
    assert row["isolate_id"] == "ISO-000001"
    assert (
        row["n_concordant_resistant"], row["n_phenotype_r_no_gene"],
        row["n_gene_present_susceptible"],
        row["n_concordant_susceptible"],
    ) == (0, 0, 1, 1)
    # the other seven demo isolates carry interpretations but no gene
    # calls — stated, never dropped
    assert meta["n_phenotype_only"] == 7
    assert meta["phenotype_only_isolates"][0] == "ISO-000002"
    assert meta["call_sets_without_class"] == []
    assert meta["ci_low"] <= 50.0 <= meta["ci_high"]
    _assert_digest_contract(client, artifact)


def test_concordance_family_in_the_served_vocabulary(client):
    r = client.post("/api/v1/amr/figures/not-a-family", json={})
    assert r.status_code == 422
    assert "gene-phenotype-concordance" in r.json()["detail"]


# ---------------------------------------------------------------------------
# Format lane
# ---------------------------------------------------------------------------


def test_svg_format_answers_svg_bytes(client):
    _load_demo_session(client)
    body = _figure(client, "ast-heatmap", format="SVG")
    artifact = body["artifact"]
    assert artifact["filename"] == "amr-ast-heatmap.svg"
    assert artifact["content_type"] == "image/svg+xml"
    dl = client.get(artifact["download_url"])
    assert dl.status_code == 200
    assert dl.content.startswith(b"<?xml") or b"<svg" in dl.content[:600]
    assert hashlib.sha256(dl.content).hexdigest() == artifact["sha256"]


def test_bad_format_is_a_422(client):
    # the literal vocabulary is enforced by the request model
    r = client.post(
        "/api/v1/amr/figures/ast-heatmap", json={"format": "BMP"},
    )
    assert r.status_code == 422
