"""The Bacteriology & AMR API tests — part24 Stage 13 (API layer).

The full REST surface over the session store: auth guard, catalog
projections, isolate registration + duplicate flagging, the demo
cohort, interpretation with honest 422s, resistance classification,
genomics import, antibiogram, surveillance import, the manifest
export — and the boundary statement riding the status lane.
"""

from __future__ import annotations

import hashlib

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        tc.headers.update({"X-Session-Token": TEST_TOKEN})
        yield tc


AMRFINDER_TEXT = (
    "## AMRFinderPlus version 4.0.3, database 2024-01-31.1\n"
    "Protein identifier\tContig id\tStart\tStop\tStrand\tGene symbol\t"
    "Sequence name\tElement type\tElement symbol\tClass\tSubclass\tMethod\t"
    "Target length\tReference length\tCoverage\tIdentity\n"
    "WP_1\tc1\t100\t200\t+\tTEM-1\tTEM-1\tAMR\tblaTEM-1\tBETA-LACTAM\t"
    "BETA-LACTAM\tEXACTX\t296\t296\t100.0\t100.0\n"
)


# ---------------------------------------------------------------------------
# Auth + status
# ---------------------------------------------------------------------------


def test_amr_lanes_require_the_session_token():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        for path in ("/api/v1/amr", "/api/v1/amr/organisms",
                     "/api/v1/amr/antibiotics", "/api/v1/amr/isolates",
                     "/api/v1/amr/breakpoints/providers"):
            assert tc.get(path).status_code == 401, path


def test_status_lane_carries_the_module_board_and_boundary(client):
    r = client.get("/api/v1/amr")
    assert r.status_code == 200
    body = r.json()
    assert body["engine_version"].startswith("1.1.0")
    assert len(body["modules"]) == 10
    assert body["modules"]["breakpoint_engine"]["state"].startswith("implemented")
    assert body["modules"]["amr_machine_learning"]["state"].startswith("implemented")
    assert "NOT a clinical diagnosis" in body["boundary"]


# ---------------------------------------------------------------------------
# Catalogs
# ---------------------------------------------------------------------------


def test_organism_search_and_single_lookup(client):
    r = client.get("/api/v1/amr/organisms", params={"query": "aureus"})
    assert r.status_code == 200
    body = r.json()
    assert body["total"] == 1
    assert body["organisms"][0]["scientific_name"] == "Staphylococcus aureus"
    assert body["organisms"][0]["provenance"]["synthetic_demo"] is True
    assert "never an isolate susceptibility result" in body["bppl_note"]

    r = client.get("/api/v1/amr/organisms/562")
    assert r.status_code == 200
    assert r.json()["scientific_name"] == "Escherichia coli"

    assert client.get("/api/v1/amr/organisms/999999").status_code == 404


def test_antibiotic_catalog_with_aware_filter(client):
    r = client.get("/api/v1/amr/antibiotics", params={"aware": "Reserve"})
    assert r.status_code == 200
    names = {a["generic_name"] for a in r.json()["antimicrobials"]}
    assert "linezolid" in names or "colistin" in names
    for a in r.json()["antimicrobials"]:
        assert a["aware_group"] == "Reserve"


# ---------------------------------------------------------------------------
# Isolate registry + demo cohort
# ---------------------------------------------------------------------------


def test_isolate_registration_flags_duplicates_without_merging(client):
    payload = {
        "tax_id": 562,
        "specimen": {"kind": "urine", "source_site": "catheter",
                     "collected_at": "2026-03-02", "geography": "region X"},
        "subject_label": "SUBJ-1",
    }
    r1 = client.post("/api/v1/amr/isolates", json=payload)
    assert r1.status_code == 200
    assert r1.json()["duplicate_flagged"] is False
    r2 = client.post("/api/v1/amr/isolates", json=payload)
    assert r2.status_code == 200
    assert r2.json()["duplicate_flagged"] is True
    assert "NEVER silently merged" in r2.json()["duplicate_note"]
    ids = {r1.json()["isolate"]["isolate_id"], r2.json()["isolate"]["isolate_id"]}
    assert len(ids) == 2
    # the unknown organism is an honest 422
    bad = dict(payload, tax_id=999999)
    assert client.post("/api/v1/amr/isolates", json=bad).status_code == 422


def test_demo_cohort_loads_isolates_and_ast_panel(client):
    r = client.post("/api/v1/amr/isolates/demo-cohort")
    assert r.status_code == 200
    body = r.json()
    assert body["loaded"] == 12
    assert body["ast_panel_loaded"] == 16
    assert body["synthetic"] is True

    listing = client.get("/api/v1/amr/isolates").json()
    assert listing["total"] == 12


# ---------------------------------------------------------------------------
# Interpretation + resistance
# ---------------------------------------------------------------------------


def test_interpret_route_end_to_end_with_audit_trail(client):
    client.post("/api/v1/amr/isolates/demo-cohort")
    r = client.post("/api/v1/amr/ast/interpret", json={
        "observations": [
            {"isolate_id": "ISO-000001", "antimicrobial": "ciprofloxacin",
             "method": "broth_microdilution", "value": 0.06, "unit": "mg/L"},
            {"isolate_id": "ISO-000002", "antimicrobial": "ceftriaxone",
             "method": "broth_microdilution", "value": 64, "unit": "mg/L",
             "operator": ">"},
        ],
        "provider": "EUCAST",
    })
    assert r.status_code == 200
    body = r.json()
    assert body["total"] == 2
    cats = [i["category"] for i in body["interpretations"]]
    assert cats == ["S", "R"]
    audit = body["interpretations"][0]["audit"]
    assert audit["standard"] == "EUCAST"
    assert audit["standard_version"] == "16.1"
    assert audit["software_version"].startswith("pharmaml-amr-engine")


def test_interpret_route_honest_422s(client):
    client.post("/api/v1/amr/isolates/demo-cohort")
    # unknown isolate
    r = client.post("/api/v1/amr/ast/interpret", json={
        "observations": [
            {"isolate_id": "ISO-999999", "antimicrobial": "ciprofloxacin",
             "method": "broth_microdilution", "value": 1, "unit": "mg/L"},
        ],
    })
    assert r.status_code == 422 and "unknown isolate" in r.json()["detail"]
    # censored zone — MIC-only semantics
    r = client.post("/api/v1/amr/ast/interpret", json={
        "observations": [
            {"isolate_id": "ISO-000001", "antimicrobial": "cefoxitin",
             "method": "disk_diffusion", "value": 20, "unit": "mm",
             "operator": ">"},
        ],
    })
    assert r.status_code == 422 and "MIC-only" in r.json()["detail"]
    # unit/method mismatch
    r = client.post("/api/v1/amr/ast/interpret", json={
        "observations": [
            {"isolate_id": "ISO-000001", "antimicrobial": "ciprofloxacin",
             "method": "disk_diffusion", "value": 20, "unit": "mg/L"},
        ],
    })
    assert r.status_code == 422


def test_resistance_route_with_coverage_honesty(client):
    client.post("/api/v1/amr/isolates/demo-cohort")
    # ISO-000003 = E. coli with meropenem 16 -> R (CRE yes, PDR honest)
    r = client.post("/api/v1/amr/resistance/classify", json={
        "isolate_id": "ISO-000003",
    })
    assert r.status_code == 200
    calls = {c["phenotype"]: c["status"] for c in r.json()["calls"]}
    assert calls["CRE"] == "yes"
    assert calls["PDR"] == "insufficient_coverage"
    assert calls["MDR"] in ("insufficient_coverage", "no")
    assert client.post("/api/v1/amr/resistance/classify",
                       json={"isolate_id": "ISO-999999"}).status_code == 404


# ---------------------------------------------------------------------------
# Genomics + discordance
# ---------------------------------------------------------------------------


def test_genomics_import_with_discordance(client):
    client.post("/api/v1/amr/isolates/demo-cohort")
    # ISO-000001: ciprofloxacin S (0.06) — importing blaTEM-1
    # (beta-lactam class) should NOT discord on ciprofloxacin; ISO-2
    # ceftriaxone > 64 R WITH blaTEM-1 is the concordant side. Use
    # ISO-000002 (ceftriaxone R) for the concordance check.
    r = client.post("/api/v1/amr/genomics/import", json={
        "format": "amrfinder_tsv", "text": AMRFINDER_TEXT,
        "isolate_id": "ISO-000002",
    })
    assert r.status_code == 200
    body = r.json()
    assert body["import"]["tool"] == "AMRFinderPlus 4.0.3"
    assert [g["gene_symbol"] for g in body["import"]["gene_calls"]] == ["blaTEM-1"]
    # out-of-scope organism (M. tuberculosis isolate) → NOT_ASSESSED
    reg_payload = {
        "tax_id": 1773,
        "specimen": {"kind": "sputum", "collected_at": "2026-03-05"},
        "subject_label": "SUBJ-TB",
    }
    iso = client.post("/api/v1/amr/isolates", json=reg_payload).json()["isolate"]
    r2 = client.post("/api/v1/amr/genomics/import", json={
        "format": "amrfinder_tsv", "text": AMRFINDER_TEXT,
        "isolate_id": iso["isolate_id"],
    })
    assert r2.status_code == 200
    assert r2.json()["import"]["not_assessed_reason"]
    assert r2.json()["import"]["gene_calls"] == []


def test_genomics_bad_format_is_422(client):
    client.post("/api/v1/amr/isolates/demo-cohort")
    r = client.post("/api/v1/amr/genomics/import", json={
        "format": "amrfinder_tsv", "text": "not\ta\tvalid\ttable\n",
        "isolate_id": "ISO-000001",
    })
    assert r.status_code == 422


# ---------------------------------------------------------------------------
# Antibiogram + surveillance + export
# ---------------------------------------------------------------------------


def test_antibiogram_route_with_methodology_block(client):
    client.post("/api/v1/amr/isolates/demo-cohort")
    r = client.post("/api/v1/amr/antibiogram", json={"min_denominator": 1})
    assert r.status_code == 200
    body = r.json()
    assert len(body["rows"]) >= 5
    assert body["methodology"]["confidence_interval"].startswith("Wilson")
    assert body["n_isolates_first_policy"] <= body["n_isolates_total"]
    # bad policy is an honest 422
    assert client.post("/api/v1/amr/antibiogram",
                       json={"min_denominator": 0}).status_code == 422


def test_surveillance_import_route(client):
    csv_text = (
        "source,region,period,organism,antimicrobial,n_isolates_tested,"
        "n_nonsusceptible,proportion_nonsusceptible,denominator_note,"
        "aggregation_level\n"
        "GLASS,CountryA,2024,Escherichia coli,ciprofloxacin,1200,540,0.45,"
        "national reference laboratory,country-year\n"
    )
    r = client.post("/api/v1/amr/surveillance/import", json={"csv_text": csv_text})
    assert r.status_code == 200
    assert r.json()["records"][0]["region"] == "CountryA"
    bad = csv_text.replace("540", "99999")
    assert client.post("/api/v1/amr/surveillance/import",
                       json={"csv_text": bad}).status_code == 422


def test_export_report_carries_manifest_and_digest(client):
    client.post("/api/v1/amr/isolates/demo-cohort")
    r = client.post("/api/v1/amr/export/report")
    assert r.status_code == 200
    body = r.json()
    assert len(body["sha256"]) == 64
    payload = body["payload"]
    assert payload["report_type"] == "bacteriology-amr-session-export"
    assert payload["manifest"]["n_isolates"] == 12
    assert payload["manifest"]["n_interpretations"] >= 16
    assert "NOT a clinical diagnosis" in payload["boundary"]
    # digest verifiability: the same session re-exported is deterministic
    # up to the timestamp; the digest lane documents canonical JSON
    assert body["note"].startswith("the digest is over the canonical JSON")


# ---------------------------------------------------------------------------
# Machine learning (module 9 — the part24 Batch 5 training lane)
# ---------------------------------------------------------------------------


def test_ml_tasks_lane_lists_the_supported_tasks(client):
    r = client.get("/api/v1/amr/ml/tasks")
    assert r.status_code == 200
    body = r.json()
    assert body["total"] == 6
    pairs = {(t["tax_id"], t["antimicrobial"]) for t in body["tasks"]}
    assert (1280, "oxacillin") in pairs
    assert (562, "ceftriaxone") in pairs
    assert "SYNTHETIC" in body["note"]


def test_ml_cohort_and_train_end_to_end(client):
    r = client.post("/api/v1/amr/ml/cohort",
                    json={"tax_id": 1280, "antimicrobial": "oxacillin",
                          "n_subjects": 40, "seed": 20261202})
    assert r.status_code == 200
    cohort = r.json()
    assert cohort["cohort_loaded"] is True
    assert cohort["synthetic"] is True
    assert cohort["n_rows"] > cohort["n_subjects"]  # repeat isolates exist

    r = client.post("/api/v1/amr/ml/train", json={
        "organism": "Staphylococcus aureus",
        "antimicrobial": "oxacillin",
        "feature_set": "mecA/mecC presence",
        "split_policy": "subject-grouped; site-B external, never trained",
        "label_source": "deterministic synthetic rule (demo)",
    })
    assert r.status_code == 200
    body = r.json()
    by_split = {m["split"]: m for m in body["metrics"]}
    assert set(by_split) == {"train", "holdout", "external-site-B"}
    assert by_split["holdout"]["accuracy"] >= 0.75
    assert by_split["external-site-B"]["balanced_accuracy"] >= 0.70
    report = body["leakage_report"]
    assert report["subject_overlap_empty"] is True
    assert report["external_in_train"] is False
    assert report["repeat_isolates_grouped"] is True
    assert body["run_index"] == 1
    assert "no clinical claim" in body["caveat"]
    assert "NOT a clinical diagnosis" in body["boundary"]

    # a second run increments the honest run history
    r = client.post("/api/v1/amr/ml/train", json={
        "organism": "Staphylococcus aureus", "antimicrobial": "oxacillin"})
    assert r.json()["run_index"] == 2


def test_ml_train_honest_404_and_422s(client):
    # no cohort in this session yet
    r = client.post("/api/v1/amr/ml/train", json={
        "organism": "Staphylococcus aureus", "antimicrobial": "oxacillin"})
    assert r.status_code == 404
    assert "no ML cohort" in r.json()["detail"]

    # unsupported task
    r = client.post("/api/v1/amr/ml/cohort",
                    json={"tax_id": 562, "antimicrobial": "oxacillin"})
    assert r.status_code == 422
    assert "no supported ML task" in r.json()["detail"]

    # spec/cohort organism mismatch
    client.post("/api/v1/amr/ml/cohort",
                json={"tax_id": 1280, "antimicrobial": "oxacillin"})
    r = client.post("/api/v1/amr/ml/train", json={
        "organism": "Klebsiella pneumoniae", "antimicrobial": "oxacillin"})
    assert r.status_code == 422
    assert "does not match the cohort" in r.json()["detail"]


# ---------------------------------------------------------------------------
# The part25 Phase-16 lanes: the workspace audit + taxonomy import
# ---------------------------------------------------------------------------


def test_workspace_audit_requires_the_session_token():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        for path in ("/api/v1/amr/workspace-audit",
                     "/api/v1/amr/taxonomy/imports"):
            assert tc.get(path).status_code == 401, path
        r = tc.post("/api/v1/amr/taxonomy/import", json={"source": "bacdive_json"})
        assert r.status_code == 401


def test_workspace_audit_lane_carries_all_ten_items(client):
    r = client.get("/api/v1/amr/workspace-audit")
    assert r.status_code == 200
    body = r.json()
    assert body["phase"].startswith("part25 Phase 16")
    items = [f["item"] for f in body["findings"]]
    assert items == ["93", "94", "95", "96", "97", "98", "99", "100", "101", "102"]
    assert body["summary"]["verdicts"]["gap"] == 0
    assert body["summary"]["verdicts"]["pass"] >= 9
    assert "NOT a clinical diagnosis" in body["boundary"]


def test_workspace_audit_lane_surfaces_the_honest_gaps(client):
    r = client.get("/api/v1/amr/workspace-audit")
    body = r.json()
    gaps = " | ".join(body["summary"]["honest_gaps"])
    assert "CARD/RGI" in gaps
    assert "FASTQ" in gaps


NAMES_DMP = (
    "632\t|\tEscherichia coli\t|\t\t|\tscientific name\t|\n"
    "632\t|\tE. coli\t|\t\t|\tsynonym\t|\n"
)
NODES_DMP = "632\t|\t561\t|\tspecies\t|\n"


def test_taxonomy_import_ncbi_taxdump_lane(client):
    r = client.post("/api/v1/amr/taxonomy/import", json={
        "source": "ncbi_taxdump", "names_dmp": NAMES_DMP, "nodes_dmp": NODES_DMP,
    })
    assert r.status_code == 200
    body = r.json()
    assert body["source"] == "ncbi_taxdump"
    assert body["rows_imported"] == 1
    assert body["conflicts"] == []
    assert body["license"]["license"] == "U.S. Government work — public domain"
    assert body["import_index"] == 1
    assert body["caps"]["max_records"] > 0
    assert "never a live fetch" in body["caps"]["note"]


def test_taxonomy_import_bacdive_lane_with_rejects_and_conflict(client):
    payload = (
        '[{"tax_id": 562, "scientific_name": "Conflictius maximus",'
        ' "gram_stain": "negative", "oxygen_requirement": "aerobic"},'
        '{"tax_id": 4242, "scientific_name": "Goodus organisimus",'
        ' "gram_stain": "positive", "oxygen_requirement": "aerobic"},'
        '{"tax_id": 5, "scientific_name": "Badus recordus",'
        ' "gram_stain": "sparkly"}]'
    )
    r = client.post("/api/v1/amr/taxonomy/import", json={
        "source": "bacdive_json", "content": payload,
    })
    assert r.status_code == 200
    body = r.json()
    assert body["rows_rejected"] == 1
    assert "not recognized" in body["rejects"][0]["reason"]
    assert body["conflicts"] and body["conflicts"][0]["tax_id"] == 562
    assert body["conflicts"][0]["seed_name"] == "Escherichia coli"
    assert "BPPL-free" in " ".join(body["notes"])
    assert body["license"]["license"] == "CC BY 4.0"


def test_taxonomy_import_history_lane(client):
    client.post("/api/v1/amr/taxonomy/import", json={
        "source": "ncbi_taxdump", "names_dmp": NAMES_DMP, "nodes_dmp": NODES_DMP,
    })
    r = client.get("/api/v1/amr/taxonomy/imports")
    assert r.status_code == 200
    body = r.json()
    assert body["n_imports"] == 1
    assert body["imports"][0]["source"] == "ncbi_taxdump"
    assert sorted(body["sources"]) == ["bacdive_json", "ncbi_taxdump"]
    assert "CC BY 4.0" in body["sources"]["bacdive_json"]["attribution"]


def test_taxonomy_import_honest_422s(client):
    # missing pair member
    r = client.post("/api/v1/amr/taxonomy/import", json={
        "source": "ncbi_taxdump", "names_dmp": NAMES_DMP,
    })
    assert r.status_code == 422
    # missing content
    r = client.post("/api/v1/amr/taxonomy/import", json={"source": "bacdive_json"})
    assert r.status_code == 422
    # malformed payload refused with the stated reason
    r = client.post("/api/v1/amr/taxonomy/import", json={
        "source": "bacdive_json", "content": "{not json",
    })
    assert r.status_code == 422
    assert "not valid JSON" in r.json()["detail"]
    # malformed dmp line
    r = client.post("/api/v1/amr/taxonomy/import", json={
        "source": "ncbi_taxdump", "names_dmp": "garbage\n",
        "nodes_dmp": NODES_DMP,
    })
    assert r.status_code == 422
    # unknown source rejected by the pattern guard
    r = client.post("/api/v1/amr/taxonomy/import", json={
        "source": "green_genes", "content": "[]",
    })
    assert r.status_code == 422


# ---------------------------------------------------------------------------
# Genome-assembly upload (part26 Phase 12) — the real multipart lane
# ---------------------------------------------------------------------------

GENOME_FASTA = (
    ">contig1 length=500\n" + "ACGT" * 125 + "\n"
    ">contig2 length=100\n" + "GGCC" * 25 + "\n"
)
#: known answers stated independently: 600 bp total, GC 66.6667%
#: (record 1: 50% of 500; record 2: 100% of 100 -> weighted
#: (50*500 + 100*100)/600 = 58.3333%), N50 = 500


def _demo_isolate_id(client):
    client.post("/api/v1/amr/isolates/demo-cohort")
    isolates = client.get("/api/v1/amr/isolates").json()["isolates"]
    return isolates[0]["isolate_id"]


def test_genome_upload_requires_the_session_token():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        r = tc.post(
            "/api/v1/amr/isolates/ISO-000001/genomes/upload",
            files={"file": ("a.fa", b">r1\nACGT\n", "text/plain")},
        )
        assert r.status_code == 401


def test_genome_upload_fasta_round_trip(client):
    iso_id = _demo_isolate_id(client)
    r = client.post(
        f"/api/v1/amr/isolates/{iso_id}/genomes/upload",
        files={"file": ("assembly.fna", GENOME_FASTA.encode(), "text/plain")},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["upload_id"] == "GU-000001"
    assert body["isolate_id"] == iso_id
    assert body["format"] == "fasta"
    assert body["filename"] == "assembly.fna"
    assert body["size_bytes"] == len(GENOME_FASTA.encode())
    assert body["sha256"] == hashlib.sha256(GENOME_FASTA.encode()).hexdigest()
    assert body["raw_retained"] is True
    assert body["duplicate_flagged"] is False
    # the independently-stated known answers
    assert body["summary"]["records"] == 2
    assert body["summary"]["total_bp"] == 600
    assert body["summary"]["n50_bp"] == 500
    assert abs(body["summary"]["gc_percent"] - 58.3333) < 0.001
    # provenance + boundary
    assert body["organism_name"]
    assert body["tax_id"]
    assert body["parser_version"] == "pharmaml-genome-upload/1"
    assert "NOT a clinical diagnosis" in body["boundary"]


def test_genome_upload_unknown_isolate_404(client):
    r = client.post(
        "/api/v1/amr/isolates/ISO-999999/genomes/upload",
        files={"file": ("a.fa", b">r1\nACGT\n", "text/plain")},
    )
    assert r.status_code == 404


def test_genome_upload_fastq_refused_415(client):
    iso_id = _demo_isolate_id(client)
    r = client.post(
        f"/api/v1/amr/isolates/{iso_id}/genomes/upload",
        files={"file": (
            "reads.fastq", b"@read1\nACGT\n+\nIIII\n", "text/plain",
        )},
    )
    assert r.status_code == 415
    assert "FASTQ is NOT accepted" in r.json()["detail"]
    # nothing was retained by the refusal
    assert client.get("/api/v1/amr/genomes/uploads").json()["total"] == 0


def test_genome_upload_archive_refused_415(client):
    iso_id = _demo_isolate_id(client)
    r = client.post(
        f"/api/v1/amr/isolates/{iso_id}/genomes/upload",
        files={"file": (
            "assembly.zip", b"PK\x03\x04" + b"\x00" * 32, "application/zip",
        )},
    )
    assert r.status_code == 415
    assert "extract it offline" in r.json()["detail"]


def test_genome_upload_validation_refused_422(client):
    iso_id = _demo_isolate_id(client)
    r = client.post(
        f"/api/v1/amr/isolates/{iso_id}/genomes/upload",
        files={"file": (
            "assembly.fa", b">r1\nACGTLX\n", "text/plain",
        )},
    )
    assert r.status_code == 422
    assert "non-nucleotide character 'L'" in r.json()["detail"]


def test_genome_upload_duplicate_flagged_never_merged(client):
    iso_id = _demo_isolate_id(client)
    files = {"file": ("assembly.fna", GENOME_FASTA.encode(), "text/plain")}
    first = client.post(
        f"/api/v1/amr/isolates/{iso_id}/genomes/upload", files=files
    ).json()
    second = client.post(
        f"/api/v1/amr/isolates/{iso_id}/genomes/upload", files=files
    ).json()
    assert first["duplicate_flagged"] is False
    assert second["duplicate_flagged"] is True
    assert second["duplicate_of"] == first["upload_id"]
    # both retained — nothing merged
    listing = client.get("/api/v1/amr/genomes/uploads").json()
    assert listing["total"] == 2
    assert listing["retained_bytes"] == 2 * len(GENOME_FASTA.encode())


def test_genome_uploads_listing_carries_provenance(client):
    iso_id = _demo_isolate_id(client)
    client.post(
        f"/api/v1/amr/isolates/{iso_id}/genomes/upload",
        files={"file": ("assembly.fna", GENOME_FASTA.encode(), "text/plain")},
    )
    listing = client.get("/api/v1/amr/genomes/uploads").json()
    assert listing["total"] == 1
    record = listing["uploads"][0]
    assert record["upload_id"] == "GU-000001"
    assert record["isolate_id"] == iso_id
    assert record["sha256"]
    assert record["parser_version"] == "pharmaml-genome-upload/1"
    assert listing["max_session_uploads"] == 64
    assert "NOT a clinical diagnosis" in listing["boundary"]


def test_genome_upload_genbank_round_trip(client):
    iso_id = _demo_isolate_id(client)
    gbk = (
        "LOCUS       NC_TEST             16 bp    DNA     circular BCT\n"
        "DEFINITION  Test assembly.\n"
        "ACCESSION   NCTEST\n"
        "VERSION     NCTEST.1\n"
        "ORIGIN\n"
        "        1 acgtacgtacgtacgt\n"
        "//\n"
    )
    r = client.post(
        f"/api/v1/amr/isolates/{iso_id}/genomes/upload",
        files={"file": ("genome.gbk", gbk.encode(), "text/plain")},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["format"] == "genbank"
    assert body["summary"]["total_bp"] == 16
    detail = body["summary"]["record_details"][0]
    assert detail["accession"] == "NCTEST"
    assert detail["version"] == "NCTEST.1"
