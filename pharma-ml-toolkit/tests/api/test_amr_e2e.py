"""P10-E2E — the full Bacteriology & AMR scientific/UI E2E walk (MASTER_PROMPT part30, Phase 10).

ONE ordered walk class runs the complete scientific chain in a single
session (one app, one token, one session-scoped store) — module board →
taxonomy → demo cohort + own isolate → AWaRe catalog → AST/MIC
interpretation → MDR/XDR/PDR → genomics + genome upload → antibiogram +
surveillance → ML cohort/train → the bilingual report export with the
DIGEST-INVARIANCE receipt → the workspace audit.  A second class walks
the malformed-cohort matrix: every case expects the route's own typed
honest answer (422/404/the documented empty-state 200s), read from
``src/pharmaml/api/routes/amr.py`` before this file was written — never
a guessed status.

The UI-parity lane is the honest source-level substitute for browser
E2E: no browser exists in this sandbox, so the walk's stages are pinned
against the frontend's OWN bilingual i18n source (``en.ts`` + ``fa.ts``
— the stage-branch keys both locales must carry).  The GUI's real
browser E2E stays the owner's standing Windows/WebView acceptance item
(see the audit doc ``docs/audits/AMR_E2E_2026-12-20.md``).

Nothing here duplicates the per-lane coverage of ``test_amr.py`` /
``test_amr_figures.py`` / ``test_amr_report_pdf.py`` /
``test_amr_i18n.py`` — this suite is the full-chain walk plus the
malformed-cohort honesty matrix.
"""

from __future__ import annotations

import re
from datetime import datetime, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

#: a NEW unique token — no cross-test cache interference with the other
#: AMR suites' tokens.
E2E_TOKEN = "e2e-amr-walk-p10-20261220"

REPO = Path(__file__).resolve().parents[2]
I18N_DIR = REPO / "frontend" / "src" / "services" / "i18n"

#: the walk's AMRFinderPlus TSV (the same documented shape test_amr.py pins)
AMRFINDER_TEXT = (
    "## AMRFinderPlus version 4.0.3, database 2024-01-31.1\n"
    "Protein identifier\tContig id\tStart\tStop\tStrand\tGene symbol\t"
    "Sequence name\tElement type\tElement symbol\tClass\tSubclass\tMethod\t"
    "Target length\tReference length\tCoverage\tIdentity\n"
    "WP_1\tc1\t100\t200\t+\tTEM-1\tTEM-1\tAMR\tblaTEM-1\tBETA-LACTAM\t"
    "BETA-LACTAM\tEXACTX\t296\t296\t100.0\t100.0\n"
)

#: a small validated FASTA assembly (642 bytes; 2 records / 600 bp / N50 500)
GENOME_FASTA = (
    ">contig1 length=500\n" + "ACGT" * 125 + "\n"
    ">contig2 length=100\n" + "GGCC" * 25 + "\n"
)

#: one GLASS-shaped aggregate surveillance row (the documented CSV contract)
SURVEILLANCE_CSV = (
    "source,region,period,organism,antimicrobial,n_isolates_tested,"
    "n_nonsusceptible,proportion_nonsusceptible,denominator_note,"
    "aggregation_level\n"
    "GLASS,CountryA,2024,Escherichia coli,ciprofloxacin,1200,540,0.45,"
    "national reference laboratory,country-year\n"
)

OWN_ISOLATE_PAYLOAD = {
    "tax_id": 562,
    "specimen": {
        "kind": "urine",
        "source_site": "catheter",
        "collected_at": "2026-12-01",
        "geography": "region E2E-walk",
    },
    "subject_label": "SUBJ-E2E-OWN",
    "lab_id": "LAB-E2E-1",
}

_PERSIAN = re.compile(r"[\u0600-\u06FF]")
_LATIN = re.compile(r"[A-Za-z]")


@pytest.fixture(scope="class")
def walk_client():
    """The single session-scoped client the whole ordered walk shares."""
    app = create_app(token=E2E_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        tc.headers.update({"X-Session-Token": E2E_TOKEN})
        yield tc


def _fresh_client(token: str) -> TestClient:
    """A fresh app+client for the malformed-cohort class (no shared state)."""
    app = create_app(token=token)
    tc = TestClient(app, base_url="http://127.0.0.1")
    tc.headers.update({"X-Session-Token": token})
    return tc


# ---------------------------------------------------------------------------
# The full-chain E2E walk — ordered, single client, session-scoped state
# ---------------------------------------------------------------------------


class TestAmrFullScientificWalk:
    """Steps 01–11 in definition order over ONE session (pytest runs the
    methods of a class in file order; the numbered names make the walk
    legible in every report).  Session state (the picked organism, the
    own isolate id, the walk's own manifest counts) rides class
    attributes set by the earlier steps and re-asserted by the later
    ones — the export manifest must match THIS walk, not a hard-coded
    constant."""

    #: the organism the walk picked from the live catalog (step 01)
    tax_id: int = 0
    #: the walk's own registered isolate (step 02)
    own_isolate_id: str = ""
    #: the session counts the export manifest must reproduce (steps 02/04/06)
    n_isolates: int = 0
    n_interpretations: int = 0

    # -- 01. module board + taxonomy -------------------------------------

    def test_01_module_board_and_organism_catalog(self, walk_client):
        r = walk_client.get("/api/v1/amr")
        assert r.status_code == 200
        board = r.json()
        assert board["engine_version"].startswith("1.1.0")
        assert len(board["modules"]) == 10
        assert board["modules"]["breakpoint_engine"]["state"].startswith("implemented")
        assert board["modules"]["amr_machine_learning"]["state"].startswith("implemented")
        assert "NOT a clinical diagnosis" in board["boundary"]

        r = walk_client.get("/api/v1/amr/organisms")
        assert r.status_code == 200
        body = r.json()
        assert body["total"] >= 1
        first = body["organisms"][0]
        assert first["provenance"]["synthetic_demo"] is True
        assert "never an isolate susceptibility result" in body["bppl_note"]

        # pick the walk's organism — E. coli, the demo cohort's spine
        r = walk_client.get("/api/v1/amr/organisms/562")
        assert r.status_code == 200
        assert r.json()["scientific_name"] == "Escherichia coli"
        type(self).tax_id = 562

    # -- 02. isolates: demo cohort persists + own isolate registers ------

    def test_02_demo_cohort_and_own_isolate(self, walk_client):
        r = walk_client.post("/api/v1/amr/isolates/demo-cohort")
        assert r.status_code == 200
        demo = r.json()
        assert demo["synthetic"] is True
        assert demo["loaded"] == 12
        assert demo["ast_panel_loaded"] == 16
        assert demo["warnings"] == []
        assert "SYNTHETIC" in demo["note"]
        assert "SYNTHETIC DEMO" in demo["provider_used"]

        # the cohort persists in the session
        listing = walk_client.get("/api/v1/amr/isolates").json()
        assert listing["total"] == 12
        demo_taxa = {i["tax_id"] for i in listing["isolates"]}
        assert 562 in demo_taxa  # the E. coli spine the walk builds on

        # one own isolate registers (mirrors test_amr.py's shapes)
        r = walk_client.post("/api/v1/amr/isolates", json=OWN_ISOLATE_PAYLOAD)
        assert r.status_code == 200
        own = r.json()
        assert own["duplicate_flagged"] is False
        assert own["isolate"]["tax_id"] == self.tax_id
        type(self).own_isolate_id = own["isolate"]["isolate_id"]

        listing = walk_client.get("/api/v1/amr/isolates").json()
        assert listing["total"] == 13
        assert self.own_isolate_id in {i["isolate_id"] for i in listing["isolates"]}
        type(self).n_isolates = listing["total"]
        type(self).n_interpretations = demo["ast_panel_loaded"]

    # -- 03. antibiotics / AWaRe ------------------------------------------

    def test_03_antibiotic_catalog_aware(self, walk_client):
        r = walk_client.get("/api/v1/amr/antibiotics")
        assert r.status_code == 200
        body = r.json()
        assert body["total"] >= 3
        groups = {a["aware_group"] for a in body["antimicrobials"]}
        assert groups == {"Access", "Watch", "Reserve"}
        for a in body["antimicrobials"]:
            assert a["aware_group"] in ("Access", "Watch", "Reserve")
            assert a["generic_name"]

        r = walk_client.get("/api/v1/amr/antibiotics", params={"aware": "Reserve"})
        assert r.status_code == 200
        reserve = r.json()
        assert reserve["total"] >= 1
        for a in reserve["antimicrobials"]:
            assert a["aware_group"] == "Reserve"

    # -- 04. AST/MIC interpretation + the breakpoint provider surface ----

    def test_04_ast_interpret_and_breakpoints(self, walk_client):
        r = walk_client.post("/api/v1/amr/ast/interpret", json={
            "observations": [
                {
                    "isolate_id": self.own_isolate_id,
                    "antimicrobial": "ciprofloxacin",
                    "method": "broth_microdilution",
                    "value": 0.06,
                    "unit": "mg/L",
                },
            ],
            "provider": "EUCAST",
        })
        assert r.status_code == 200
        body = r.json()
        assert body["total"] == 1
        assert body["warnings"] == []
        interp = body["interpretations"][0]
        assert interp["category"] == "S"
        assert "Susceptible" in interp["category_label"]
        assert interp["explanation"]
        assert "[SYNTHETIC DEMO ROW]" in interp["footnote"]
        audit = interp["audit"]
        assert audit["standard"] == "EUCAST"
        assert audit["standard_version"] == "16.1"
        assert audit["row_synthetic_demo"] is True
        assert audit["software_version"].startswith("pharmaml-amr-engine")
        assert "NOT a clinical diagnosis" in body["boundary"]
        type(self).n_interpretations += 1

        r = walk_client.get("/api/v1/amr/breakpoints/providers")
        assert r.status_code == 200
        providers = r.json()
        names = {t["provider"] for t in providers["tables"]}
        assert names == {"EUCAST", "CLSI", "FDA"}
        for t in providers["tables"]:
            # every shipped row is a labelled synthetic demo row
            assert t["synthetic_demo_rows"] == t["rows"]
            assert t["provenance"]["synthetic_demo"] is True
        assert "no licensed content" in providers["license_note"]

    # -- 05. resistance classification (MDR/XDR/PDR) ---------------------

    def test_05_resistance_classify_mdr_xdr_pdr(self, walk_client):
        # ISO-000003 — the demo cohort's carbapenem-R E. coli
        r = walk_client.post(
            "/api/v1/amr/resistance/classify", json={"isolate_id": "ISO-000003"},
        )
        assert r.status_code == 200
        body = r.json()
        assert body["organism"] == "Escherichia coli"
        calls = {c["phenotype"]: c for c in body["calls"]}
        assert {"MDR", "XDR", "PDR"} <= set(calls)
        assert calls["CRE"]["status"] == "yes"
        assert calls["XDR"]["status"] == "yes"
        assert calls["MDR"]["status"] == "insufficient_coverage"
        assert calls["PDR"]["status"] == "insufficient_coverage"
        # the when-yes prose rides every YES call
        assert "carbapenem-resistant Enterobacterales" in calls["CRE"]["explanation"]
        assert "extensively drug-resistant" in calls["XDR"]["explanation"]
        for c in body["calls"]:
            if c["status"] == "yes":
                assert c["explanation"]
        # the PDR guard states the part24 §2.4 prohibition verbatim
        assert "FORBIDDEN on incomplete coverage" in calls["PDR"]["explanation"]

        # the walk's OWN isolate (one S interpretation) — honest no-calls
        r = walk_client.post(
            "/api/v1/amr/resistance/classify",
            json={"isolate_id": self.own_isolate_id},
        )
        assert r.status_code == 200
        own_calls = {c["phenotype"]: c["status"] for c in r.json()["calls"]}
        assert own_calls["CRE"] == "no"
        assert own_calls["MDR"] == "insufficient_coverage"
        assert own_calls["PDR"] == "insufficient_coverage"

    # -- 06. genomics: gene-call import + genome-assembly upload ----------

    def test_06_genomics_import_and_upload_listing(self, walk_client):
        r = walk_client.post("/api/v1/amr/genomics/import", json={
            "format": "amrfinder_tsv",
            "text": AMRFINDER_TEXT,
            "isolate_id": "ISO-000002",
        })
        assert r.status_code == 200
        body = r.json()
        assert body["organism"] == "Escherichia coli"
        assert body["import"]["tool"] == "AMRFinderPlus 4.0.3"
        assert [g["gene_symbol"] for g in body["import"]["gene_calls"]] == ["blaTEM-1"]
        assert body["discordance"]  # the joined evidence, both sides stated
        for d in body["discordance"]:
            assert d["resolution"].startswith("OPEN")

        # a real validated genome-assembly upload for one demo isolate
        r = walk_client.post(
            "/api/v1/amr/isolates/ISO-000001/genomes/upload",
            files={"file": ("assembly.fna", GENOME_FASTA.encode(), "text/plain")},
        )
        assert r.status_code == 200
        upload = r.json()
        assert upload["upload_id"] == "GU-000001"
        assert upload["format"] == "fasta"
        assert upload["isolate_id"] == "ISO-000001"
        assert upload["duplicate_flagged"] is False
        assert upload["raw_retained"] is True
        assert upload["summary"]["records"] == 2
        assert upload["summary"]["total_bp"] == 600
        assert upload["summary"]["n50_bp"] == 500

        # the listing carries the import with its provenance
        r = walk_client.get("/api/v1/amr/genomes/uploads")
        assert r.status_code == 200
        listing = r.json()
        assert listing["total"] == 1
        assert listing["uploads"][0]["upload_id"] == "GU-000001"
        assert listing["uploads"][0]["parser_version"] == "pharmaml-genome-upload/1"
        assert listing["retained_bytes"] == len(GENOME_FASTA.encode())
        assert listing["max_session_uploads"] == 64

    # -- 07. epidemiology: antibiogram + surveillance import -------------

    def test_07_antibiogram_and_surveillance(self, walk_client):
        r = walk_client.post("/api/v1/amr/antibiogram", json={"min_denominator": 1})
        assert r.status_code == 200
        body = r.json()
        assert len(body["rows"]) >= 5
        methodology = body["methodology"]
        assert methodology["confidence_interval"].startswith("Wilson")
        assert methodology["first_isolate_policy"]
        assert methodology["metrics_note"]
        # the manifest census the walk built: demo cohort + own isolate
        assert body["n_isolates_total"] == self.n_isolates
        assert body["n_isolates_first_policy"] <= body["n_isolates_total"]
        for row in body["rows"]:
            assert 0.0 <= row["proportion_susceptible"] <= 1.0
            assert row["ci_low"] <= row["ci_high"]

        r = walk_client.post(
            "/api/v1/amr/surveillance/import", json={"csv_text": SURVEILLANCE_CSV},
        )
        assert r.status_code == 200
        imported = r.json()
        assert len(imported["records"]) == 1
        assert imported["records"][0]["region"] == "CountryA"
        assert imported["records"][0]["source"] == "GLASS"
        assert imported["summary"]["regions"] == ["CountryA"]

    # -- 08. AMR ML: task registry + cohort + train -----------------------

    def test_08_ml_cohort_train_and_task_registry(self, walk_client):
        r = walk_client.get("/api/v1/amr/ml/tasks")
        assert r.status_code == 200
        tasks = r.json()
        assert tasks["total"] == 6
        pairs = {(t["tax_id"], t["antimicrobial"]) for t in tasks["tasks"]}
        assert (562, "ceftriaxone") in pairs
        assert "SYNTHETIC" in tasks["note"]

        r = walk_client.post("/api/v1/amr/ml/cohort", json={
            "tax_id": 562,
            "antimicrobial": "ceftriaxone",
            "n_subjects": 40,
            "seed": 20261202,
        })
        assert r.status_code == 200
        cohort = r.json()
        assert cohort["cohort_loaded"] is True
        assert cohort["synthetic"] is True
        assert cohort["n_rows"] > cohort["n_subjects"]
        assert "no clinical claim" in cohort["note"]

        r = walk_client.post("/api/v1/amr/ml/train", json={
            "organism": "Escherichia coli",
            "antimicrobial": "ceftriaxone",
        })
        assert r.status_code == 200
        trained = r.json()
        by_split = {m["split"]: m for m in trained["metrics"]}
        assert set(by_split) == {"train", "holdout", "external-site-B"}
        for metric in trained["metrics"]:
            assert 0.0 <= metric["accuracy"] <= 1.0
            assert 0.0 <= metric["balanced_accuracy"] <= 1.0
            assert 0.0 <= metric["auroc"] <= 1.0
        leakage = trained["leakage_report"]
        assert leakage["subject_overlap_empty"] is True
        assert leakage["external_in_train"] is False
        assert leakage["repeat_isolates_grouped"] is True
        assert trained["run_index"] == 1
        assert trained["score_rows"]  # the real per-row evaluation scores
        assert "no clinical claim" in trained["caveat"]
        assert "NOT a clinical diagnosis" in trained["boundary"]

    # -- 09. the bilingual report export (digest invariance) --------------

    def test_09_report_export_both_locales_digest_invariant(
        self, walk_client, monkeypatch,
    ):
        # freeze the export clock so the ONLY difference between the two
        # calls can be the locale (the phase-8 contract's own technique)
        import pharmaml.api.routes.amr as amr_routes

        class _FrozenNow(datetime):
            @classmethod
            def now(cls, tz=None):
                return datetime(2026, 12, 20, 12, 0, 0, tzinfo=timezone.utc)

        monkeypatch.setattr(amr_routes, "datetime", _FrozenNow)

        en = walk_client.post("/api/v1/amr/export/report")
        assert en.status_code == 200
        en_body = en.json()
        assert len(en_body["sha256"]) == 64
        assert en_body["locale"] == "en"
        payload = en_body["payload"]
        assert payload["report_type"] == "bacteriology-amr-session-export"
        # the manifest matches THIS walk's own census
        manifest = payload["manifest"]
        assert manifest["n_isolates"] == self.n_isolates
        assert manifest["n_interpretations"] == self.n_interpretations
        assert manifest["n_gene_call_sets"] == 1
        assert manifest["n_interpretations"] >= 1
        assert "NOT a clinical diagnosis" in payload["boundary"]
        en_artifact = en_body["artifact"]
        assert en_artifact["kind"] == "report"
        assert en_artifact["meta"]["locale"] == "en"
        assert en_artifact["meta"]["payload_sha256"] == en_body["sha256"]
        assert en_artifact["meta"]["n_isolates"] == self.n_isolates

        fa = walk_client.post(
            "/api/v1/amr/export/report", json={"locale": "fa-IR"},
        )
        assert fa.status_code == 200
        fa_body = fa.json()
        # THE digest-invariance receipt: the locale never enters the payload
        assert fa_body["sha256"] == en_body["sha256"]
        assert fa_body["payload"] == en_body["payload"]
        assert fa_body["locale"] == "fa-IR"
        assert _PERSIAN.search(fa_body["note"])
        fa_artifact = fa_body["artifact"]
        assert fa_artifact["meta"]["locale"] == "fa-IR"
        assert fa_artifact["meta"]["payload_sha256"] == fa_body["sha256"]

        # the PDF bytes: en Helvetica, fa the bundled Vazirmatn lane
        en_pdf = walk_client.get(en_artifact["download_url"])
        assert en_pdf.status_code == 200
        assert en_pdf.content.startswith(b"%PDF")
        assert len(en_pdf.content) == en_artifact["size_bytes"]
        assert b"Vazirmatn" not in en_pdf.content
        fa_pdf = walk_client.get(fa_artifact["download_url"])
        assert fa_pdf.status_code == 200
        assert fa_pdf.content.startswith(b"%PDF")
        assert b"Vazirmatn" in fa_pdf.content
        assert len(fa_pdf.content) == fa_artifact["size_bytes"]
        assert b"?????" not in fa_pdf.content  # no latin-1 degradation

    # -- 10. the workspace audit ------------------------------------------

    def test_10_workspace_audit(self, walk_client):
        r = walk_client.get("/api/v1/amr/workspace-audit")
        assert r.status_code == 200
        body = r.json()
        assert body["phase"].startswith("part25 Phase 16")
        items = [f["item"] for f in body["findings"]]
        assert items == [str(i) for i in range(93, 103)]
        verdicts = body["summary"]["verdicts"]
        assert verdicts["gap"] == 0
        assert verdicts["pass"] + verdicts["pass_with_notes"] == 10
        gaps = " | ".join(body["summary"]["honest_gaps"])
        assert "SYNTHETIC" in gaps  # the demo-table boundary stays surfaced
        assert "CARD/RGI" in gaps
        assert "FASTQ" in gaps
        assert "NOT a clinical diagnosis" in body["boundary"]
        # HONEST NOTE (asserted, not papered over): this lane is the
        # engine-level items-93..102 audit — the live SESSION census is
        # the export manifest this walk already pinned in step 09
        # (n_isolates == 13, n_interpretations == 17, n_gene_call_sets == 1).

    # -- 11. the UI-parity lane (source-level) ----------------------------

    def test_11_ui_parity_i18n_source_level(self):
        """The walk's stages against the frontend's own bilingual i18n
        source — the honest browser-E2E substitute (no browser ships in
        this sandbox; the GUI's real browser E2E stays the owner's
        Windows/WebView acceptance item).

        Both ``en.ts`` and ``fa.ts`` must carry the stage branches and
        a representative key set per stage; the fa values must really be
        Persian while the en values stay Latin.
        """
        en = (I18N_DIR / "en.ts").read_text(encoding="utf-8")
        fa = (I18N_DIR / "fa.ts").read_text(encoding="utf-8")

        stage_branches = (
            "amrIsolates:", "amrGenomics:", "amrEpidemiology:", "amrMl:",
            '"bacteriology-amr":',
        )
        stage_keys = {
            "isolates": (
                "isolatesCaptionTemplate", "isolatesEmpty", "runDemoPanelButton",
            ),
            "antibiotics/AST": (
                "antibioticsCaptionTemplate", "awareHeader", "interpretedCaption",
                "categoryHeader", "standardHeader",
            ),
            "resistance": ("phenotypeCallsCaption", "coverageHeader", "evidenceHeader"),
            "genomics": (
                "importTitle", "uploadTitle", "geneCallsEmpty", "discordanceCaption",
            ),
            "epidemiology": (
                "antibiogramCaption", "surveillanceCsvLabel", "providerTablesCaption",
            ),
            "AMR ML": ("generateCohortButton", "metricsCaption", "rocTitle"),
            "report/export": ('"reports": { label:'),
        }
        for source, label in ((en, "en.ts"), (fa, "fa.ts")):
            for branch in stage_branches:
                assert branch in source, f"{label}: missing branch {branch!r}"
            for stage, keys in stage_keys.items():
                for key in keys:
                    assert key in source, f"{label}: stage {stage!r} missing {key!r}"

        # the report/export stage rides the workflow stage vocabulary in
        # both locales (the reports label + the manifest-export purpose)
        assert '"reports": { label: "Reports"' in en
        assert "manifest exports" in en
        assert '"reports": { label: "گزارش‌ها"' in fa
        assert "برون‌ریزی‌های مانیفست" in fa

        # value-level spot checks: the fa values carry real Persian while
        # the en values stay Latin prose
        def _value(source: str, key: str) -> str:
            m = re.search(rf'{re.escape(key)}: "([^"]+)"', source)
            assert m, f"no literal value found for {key!r}"
            return m.group(1)

        for key in ("runDemoPanelButton", "importTitle", "antibiogramCaption",
                    "isolatesEmpty"):
            assert _LATIN.search(_value(en, key))
            assert _PERSIAN.search(_value(fa, key)), f"fa value of {key} not Persian"


# ---------------------------------------------------------------------------
# The malformed-cohort matrix — independent tests, typed honest errors
# ---------------------------------------------------------------------------


class TestAmrMalformedCohort:
    """Each case stands alone (fresh app/client) and asserts the route's
    OWN documented answer, read from ``src/pharmaml/api/routes/amr.py``:

    * unknown isolate in AST interpret → **422** (the route's typed
      refusal — ``register the isolate first``);
    * an invalid organism tax_id → the honest registration refusal is a
      **422** (``register only catalog organisms``); the ``GET
      /organisms/{tax_id}`` lookup for the same unknown tax_id is the
      **404**-class lane;
    * duplicate isolate registration → **200 + ``duplicate_flagged``**
      (flagged, NEVER merged — the documented dedup behavior);
    * missing/invalid MIC value in AST interpret → **422** (pydantic's
      ``gt=0`` gate / the engine's validator);
    * malformed genomics payload → **422** (the parser's stated reason);
    * empty session antibiogram/export → **200 with the honest empty
      states** (empty rows block + manifest zeros — the documented
      contract, not a refusal);
    * ML train with no cohort → **404**; a too-small cohort → the
      engine's honest 422 (``regenerate a larger cohort``).
    """

    def test_ast_interpret_unknown_isolate_is_422(self):
        tc = _fresh_client("malformed-amr-ast-unknown")
        r = tc.post("/api/v1/amr/ast/interpret", json={
            "observations": [
                {"isolate_id": "ISO-999999", "antimicrobial": "ciprofloxacin",
                 "method": "broth_microdilution", "value": 1, "unit": "mg/L"},
            ],
        })
        assert r.status_code == 422
        assert "unknown isolate" in r.json()["detail"]

    def test_invalid_organism_tax_id_is_refused_at_the_door(self):
        tc = _fresh_client("malformed-amr-bad-taxid")
        # registration refuses the unknown organism up front (honest 422)
        r = tc.post("/api/v1/amr/isolates", json={
            "tax_id": 999999,
            "specimen": {"kind": "urine", "collected_at": "2026-12-01"},
            "subject_label": "SUBJ-BAD-TAXID",
        })
        assert r.status_code == 422
        assert "unknown tax_id" in r.json()["detail"]
        assert "register only catalog organisms" in r.json()["detail"]
        # nothing was registered by the refusal
        assert tc.get("/api/v1/amr/isolates").json()["total"] == 0
        # the organisms lane's own 404-class for the same unknown tax_id
        assert tc.get("/api/v1/amr/organisms/999999").status_code == 404

    def test_duplicate_isolate_registration_flagged_never_merged(self):
        tc = _fresh_client("malformed-amr-duplicate")
        payload = {
            "tax_id": 562,
            "specimen": {"kind": "urine", "source_site": "catheter",
                         "collected_at": "2026-03-02", "geography": "region X"},
            "subject_label": "SUBJ-DUP",
        }
        first = tc.post("/api/v1/amr/isolates", json=payload)
        second = tc.post("/api/v1/amr/isolates", json=payload)
        assert first.status_code == 200 and second.status_code == 200
        assert first.json()["duplicate_flagged"] is False
        assert second.json()["duplicate_flagged"] is True
        assert "NEVER silently merged" in second.json()["duplicate_note"]
        ids = {first.json()["isolate"]["isolate_id"],
               second.json()["isolate"]["isolate_id"]}
        assert len(ids) == 2  # both records kept — nothing merged
        assert tc.get("/api/v1/amr/isolates").json()["total"] == 2

    def test_ast_interpret_missing_or_invalid_mic_is_422(self):
        tc = _fresh_client("malformed-amr-bad-mic")
        tc.post("/api/v1/amr/isolates/demo-cohort")
        good = {
            "isolate_id": "ISO-000001",
            "antimicrobial": "ciprofloxacin",
            "method": "broth_microdilution",
            "unit": "mg/L",
        }
        # the MIC value missing entirely → pydantic 422
        r = tc.post("/api/v1/amr/ast/interpret", json={"observations": [good]})
        assert r.status_code == 422
        # a non-positive MIC → the gt=0 gate refuses it
        r = tc.post("/api/v1/amr/ast/interpret",
                    json={"observations": [dict(good, value=0)]})
        assert r.status_code == 422
        # a non-numeric MIC → 422, never silently coerced
        r = tc.post("/api/v1/amr/ast/interpret",
                    json={"observations": [dict(good, value="half")]})
        assert r.status_code == 422
        # a negative MIC → 422
        r = tc.post("/api/v1/amr/ast/interpret",
                    json={"observations": [dict(good, value=-2)]})
        assert r.status_code == 422
        # nothing from the refused batch reached the session
        export = tc.post("/api/v1/amr/export/report").json()
        assert export["payload"]["manifest"]["n_interpretations"] == 16  # demo only

    def test_genomics_malformed_payload_is_422(self):
        tc = _fresh_client("malformed-amr-bad-genomics")
        tc.post("/api/v1/amr/isolates/demo-cohort")
        r = tc.post("/api/v1/amr/genomics/import", json={
            "format": "amrfinder_tsv",
            "text": "not\ta\tvalid\ttable\n",
            "isolate_id": "ISO-000001",
        })
        assert r.status_code == 422
        # the wrong-format literal never passes the pattern gate
        r = tc.post("/api/v1/amr/genomics/import", json={
            "format": "card_json", "text": "{}", "isolate_id": "ISO-000001",
        })
        assert r.status_code == 422
        # an unknown isolate is the genomics lane's 404-class
        r = tc.post("/api/v1/amr/genomics/import", json={
            "format": "amrfinder_tsv", "text": AMRFINDER_TEXT,
            "isolate_id": "ISO-999999",
        })
        assert r.status_code == 404

    def test_empty_session_antibiogram_and_export_answer_honest_empty_states(self):
        tc = _fresh_client("malformed-amr-empty-session")
        r = tc.post("/api/v1/amr/antibiogram", json={"min_denominator": 1})
        assert r.status_code == 200  # the documented empty-state 200, no refusal
        body = r.json()
        assert body["rows"] == []
        assert body["n_isolates_total"] == 0
        assert body["n_isolates_first_policy"] == 0
        assert body["methodology"]["confidence_interval"].startswith("Wilson")

        r = tc.post("/api/v1/amr/export/report")
        assert r.status_code == 200  # the empty session exports honestly
        export = r.json()
        manifest = export["payload"]["manifest"]
        assert manifest["n_isolates"] == 0
        assert manifest["n_interpretations"] == 0
        assert manifest["n_gene_call_sets"] == 0
        assert export["artifact"]["meta"]["n_isolates"] == 0
        dl = tc.get(export["artifact"]["download_url"])
        assert dl.status_code == 200
        assert dl.content.startswith(b"%PDF")

    def test_ml_train_on_empty_or_insufficient_cohort_is_typed(self):
        # empty: no cohort in the session at all → the honest 404
        tc = _fresh_client("malformed-amr-ml-empty")
        r = tc.post("/api/v1/amr/ml/train", json={
            "organism": "Escherichia coli", "antimicrobial": "ceftriaxone",
        })
        assert r.status_code == 404
        assert "no ML cohort" in r.json()["detail"]

        # insufficient: the smallest legal cohort (8 subjects) generates
        # fine but cannot carry both classes per split side → the
        # engine's own typed 422 with the stated reason
        tc2 = _fresh_client("malformed-amr-ml-small")
        r = tc2.post("/api/v1/amr/ml/cohort", json={
            "tax_id": 562, "antimicrobial": "ceftriaxone", "n_subjects": 8,
        })
        assert r.status_code == 200  # the cohort itself is legal
        r = tc2.post("/api/v1/amr/ml/train", json={
            "organism": "Escherichia coli", "antimicrobial": "ceftriaxone",
        })
        assert r.status_code == 422
        assert "regenerate a larger cohort" in r.json()["detail"]
        # no run was recorded by the refusal: regenerating a valid cohort
        # and training answers run_index == 1 (a recorded refused run
        # would have made this 2)
        assert tc2.post("/api/v1/amr/ml/cohort", json={
            "tax_id": 562, "antimicrobial": "ceftriaxone", "n_subjects": 40,
        }).status_code == 200
        trained = tc2.post("/api/v1/amr/ml/train", json={
            "organism": "Escherichia coli", "antimicrobial": "ceftriaxone",
        })
        assert trained.status_code == 200
        assert trained.json()["run_index"] == 1
