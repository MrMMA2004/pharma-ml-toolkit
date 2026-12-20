"""The AMR Persian localization lane (master prompt part30, Phase 8).

Two contract families are pinned here:

* the **registry** — :mod:`pharmaml.amr.i18n`: every key present in
  BOTH locales, non-empty, placeholders parity, the fa strings really
  Persian (fa != en except for pure canonical Latin tokens), and the en
  values still pinned byte-exact to the engine's own source strings
  (MODULE_STATUS / CATEGORY_LABELS / RESEARCH_BOUNDARY) so the English
  PDF lane can never drift from the machine strings it renders today;
* the **fa-IR PDF lane** — ``POST /api/v1/amr/export/report`` with
  ``{"locale": "fa-IR"}`` renders the same session payload through the
  bundled Vazirmatn fonts (real glyphs, no ``?`` degradation), the
  machine payload + sha256 digest stay LOCALE-INVARIANT, and the
  classic no-body call still defaults to English.
"""

from __future__ import annotations

import re
from datetime import datetime, timezone

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from pharmaml.amr import MODULE_STATUS
from pharmaml.amr.breakpoints import CATEGORY_LABELS
from pharmaml.amr.i18n import (
    LOCALE_STRINGS,
    amr_locale_strings,
    breakpoint_category_labels,
    module_status_strings,
    normalize_locale,
    resistance_explanations_when_yes,
    tr,
)
from pharmaml.api import create_app
from pharmaml.api.routes.amr import RESEARCH_BOUNDARY

TEST_TOKEN = "test-session-token-amr-i18n-0123456789"

#: A run of five or more literal ``?`` is the latin-1 degradation the
#: built-in Helvetica lane falls back to — the Vazirmatn lane must never
#: emit one in the written bytes.
_QUESTION_RUN = b"?????"
_PERSIAN = re.compile(r"[\u0600-\u06FF]")
#: ``{name}`` placeholders a template string carries.
_PLACEHOLDER = re.compile(r"\{([a-z_]+)\}")
#: A pure single Latin token (no spaces) — the only strings whose fa
#: translation may legitimately equal the en value (a canonical token
#: like ``AST`` is preserved verbatim, so fa == en is correct there).
_PURE_TOKEN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9./+_-]*$")


def _client() -> TestClient:
    app = create_app(token=TEST_TOKEN)
    tc = TestClient(app, base_url="http://127.0.0.1")
    tc.headers.update({"X-Session-Token": TEST_TOKEN})
    return tc


def _session_payload(**overrides: object) -> dict:
    """A fixed export payload (the route's shape) for unit-level builds."""
    payload: dict = {
        "report_type": "bacteriology-amr-session-export",
        "schema_version": "1",
        "generated_at": "2026-12-20T12:00:00+00:00",
        "engine_version": "1.1.0-part25-phase16",
        "boundary": RESEARCH_BOUNDARY,
        "manifest": {
            "n_isolates": 0,
            "n_interpretations": 0,
            "n_gene_call_sets": 0,
        },
        "sections": {"isolates": [], "interpretations": {}, "gene_calls": {}},
    }
    payload.update(overrides)
    return payload


# ---------------------------------------------------------------------------
# 1 + 2. The registry gates
# ---------------------------------------------------------------------------


def test_registry_carries_every_key_in_both_locales_nonempty_and_real():
    assert LOCALE_STRINGS, "the bilingual registry must not be empty"
    for key, entry in LOCALE_STRINGS.items():
        assert set(entry) == {"en", "fa-IR"}, f"{key}: both locales required"
        for locale in ("en", "fa-IR"):
            assert entry[locale].strip(), f"{key}/{locale}: empty translation"
        en, fa = entry["en"], entry["fa-IR"]
        if en == fa:
            # Only a PURE canonical Latin token may stay identical across
            # locales (e.g. a bare "AST"); any prose must really differ.
            assert _PURE_TOKEN.match(en), (
                f"{key}: fa == en only allowed for pure canonical tokens, "
                f"got {en!r}"
            )
        # placeholder parity: a fa template must fill the SAME holes the
        # en template declares (multiset — order legitimately moves in a
        # translation; a dropped or duplicated hole is the real bug)
        assert sorted(_PLACEHOLDER.findall(en)) == sorted(_PLACEHOLDER.findall(fa)), (
            f"{key}: placeholder mismatch between en and fa"
        )


def test_registry_en_values_stay_pinned_to_the_engine_source_strings():
    # the English PDF lane renders registry strings — they must stay
    # byte-exact to the engine constants so the classic output never drifts
    for module_name, status in MODULE_STATUS.items():
        assert tr(f"module_status.{module_name}.state", "en") == status["state"]
        assert tr(f"module_status.{module_name}.scope", "en") == status["scope"]
    for provider, labels in CATEGORY_LABELS.items():
        for category, label in labels.items():
            assert tr(f"breakpoints.label.{provider.lower()}.{category.value.lower()}", "en") == label
    assert tr("boundary.research", "en") == RESEARCH_BOUNDARY


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("en", "en"),
        ("en-US", "en"),
        ("EN", "en"),
        ("fa", "fa-IR"),
        ("fa-IR", "fa-IR"),
        ("fa_IR", "fa-IR"),
        ("FA", "fa-IR"),
    ],
)
def test_normalize_locale_acceptance_table(raw: str, expected: str) -> None:
    assert normalize_locale(raw) == expected


@pytest.mark.parametrize("raw", ["fr", "german", "", "fa-EN", "ar"])
def test_normalize_locale_rejects_unknown_tokens(raw: str) -> None:
    with pytest.raises(ValueError) as excinfo:
        normalize_locale(raw)
    # the error must name both accepted tokens — actionable, not cryptic
    assert '"en"' in str(excinfo.value) and '"fa-IR"' in str(excinfo.value)


def test_amr_locale_strings_resolves_the_flat_dictionary():
    flat = amr_locale_strings("fa-IR")
    assert flat == {key: entry["fa-IR"] for key, entry in LOCALE_STRINGS.items()}
    assert flat["report.title"] == tr("report.title", "fa-IR")


# ---------------------------------------------------------------------------
# 3 + 4 + 5. The route lane (fa-IR PDF, optional body, digest invariance)
# ---------------------------------------------------------------------------


def test_route_fa_ir_export_renders_a_vazirmatn_pdf():
    client = _client()
    assert client.post("/api/v1/amr/isolates/demo-cohort").status_code == 200
    r = client.post("/api/v1/amr/export/report", json={"locale": "fa-IR"})
    assert r.status_code == 200
    body = r.json()
    assert body["locale"] == "fa-IR"
    assert _PERSIAN.search(body["note"]), "the route note must be Persian"
    artifact = body["artifact"]
    assert artifact["kind"] == "report"
    assert artifact["filename"] == "amr-session-report.pdf"
    assert artifact["meta"]["locale"] == "fa-IR"
    assert artifact["meta"]["report_version"] == "1.1.0-part30-phase8-bilingual"
    # the canonical English boundary sentence stays in the artifact meta
    # verbatim (provenance) even on the Persian lane
    assert "NOT a clinical diagnosis" in artifact["meta"]["boundary"]
    dl = client.get(artifact["download_url"])
    assert dl.status_code == 200
    data = dl.content
    assert data.startswith(b"%PDF")
    assert len(data) == artifact["size_bytes"]
    assert _QUESTION_RUN not in data, "the fa PDF must not degrade to '?'"
    assert b"Vazirmatn" in data, "the embedded Persian font must be Vazirmatn"


def test_route_body_is_optional_and_locale_is_validated():
    client = _client()
    # no body at all → the classic English default
    r = client.post("/api/v1/amr/export/report")
    assert r.status_code == 200
    assert r.json()["locale"] == "en"
    # an empty JSON body → the default still applies
    r_empty = client.post("/api/v1/amr/export/report", json={})
    assert r_empty.status_code == 200
    assert r_empty.json()["locale"] == "en"
    # unknown locale token → 422 validation error
    r_bad = client.post("/api/v1/amr/export/report", json={"locale": "fr"})
    assert r_bad.status_code == 422


def test_locale_never_touches_the_machine_payload_or_digest(monkeypatch):
    import pharmaml.api.routes.amr as amr_routes

    class _FrozenNow(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime(2026, 12, 20, 12, 0, 0, tzinfo=timezone.utc)

    # freeze the export timestamp so the ONLY difference between the two
    # calls can be the locale
    monkeypatch.setattr(amr_routes, "datetime", _FrozenNow)
    client = _client()
    assert client.post("/api/v1/amr/isolates/demo-cohort").status_code == 200
    en = client.post("/api/v1/amr/export/report").json()
    fa = client.post("/api/v1/amr/export/report", json={"locale": "fa-IR"}).json()
    assert en["sha256"] == fa["sha256"], "locale must not change the digest"
    assert en["payload"] == fa["payload"], "the machine payload is locale-invariant"
    assert en["locale"] == "en" and fa["locale"] == "fa-IR"
    # only the human note + the PDF bytes + the artifact meta locale differ
    assert en["note"] != fa["note"]


# ---------------------------------------------------------------------------
# 6. The unit-level build call
# ---------------------------------------------------------------------------


def test_build_amr_pdf_report_fa_ir_direct_call():
    from pharmaml.amr.report import AMR_REPORT_VERSION, build_amr_pdf_report
    from pharmaml.runtime.stores import ArtifactStore

    store = ArtifactStore()
    view = build_amr_pdf_report(
        _session_payload(),
        store,
        payload_sha256="a" * 64,
        locale="fa-IR",
    )
    assert view["meta"]["locale"] == "fa-IR"
    assert view["meta"]["report_version"] == AMR_REPORT_VERSION
    assert AMR_REPORT_VERSION == "1.1.0-part30-phase8-bilingual"
    assert view["meta"]["payload_sha256"] == "a" * 64
    record = store.get(view["artifact_id"])
    assert record is not None
    assert record.data.startswith(b"%PDF")
    assert b"Vazirmatn" in record.data
    assert _QUESTION_RUN not in record.data


# ---------------------------------------------------------------------------
# 7. save_pdf_report's script lane
# ---------------------------------------------------------------------------


def test_save_pdf_report_arabic_script_and_token_validation(tmp_path):
    from pharmaml.viz.report import save_pdf_report

    out = tmp_path / "fa.pdf"
    save_pdf_report(
        figures={},
        tables={
            "مشاهدات و تفسیرهای AST": pd.DataFrame(
                {"ایزوله": ["ایزوله-۱", "ایزوله-۲"], "MIC (mg/L)": ["=0.5", "≥4"]}
            ),
        },
        metrics={"نوع گزارش": "bacteriology-amr-session-export"},
        out_path=out,
        title="گزارش مقاومت آنتی‌بیوتیکی — MIC (mg/L)",
        subtitle="استفادهٔ پژوهشی — research use only",
        script="arabic",
    )
    data = out.read_bytes()
    assert data.startswith(b"%PDF")
    assert b"Vazirmatn" in data
    assert _QUESTION_RUN not in data

    with pytest.raises(ValueError, match="script"):
        save_pdf_report({}, out_path=tmp_path / "x.pdf", script="turkish")


def test_save_pdf_report_latin_script_stays_the_default(tmp_path):
    from pharmaml.viz.report import save_pdf_report

    out = tmp_path / "en.pdf"
    save_pdf_report(
        figures={},
        tables={"board": pd.DataFrame({"a": [1]})},
        out_path=out,
        title="PharmaML AMR session report",
    )
    data = out.read_bytes()
    assert data.startswith(b"%PDF")
    assert b"Vazirmatn" not in data  # the latin lane uses Helvetica only


# ---------------------------------------------------------------------------
# 8. The breakpoints / resistance translation functions
# ---------------------------------------------------------------------------


def test_breakpoint_labels_translate_and_pin_the_canonical_english():
    from pharmaml.amr.models import ASTCategory

    en = breakpoint_category_labels("en")
    fa = breakpoint_category_labels("fa-IR")
    # exact pin against the engine's own table (en lane)
    for provider, labels in CATEGORY_LABELS.items():
        for category, label in labels.items():
            assert en[provider][category.value] == label
            assert _PERSIAN.search(fa[provider][category.value]), (
                f"{provider}.{category.value}: fa label must be Persian"
            )
    assert set(en) == set(fa) == {"EUCAST", "CLSI", "FDA"}
    # EUCAST I semantics must survive translation (increased exposure,
    # never CLSI's "Intermediate")
    assert "increased exposure" in en["EUCAST"][ASTCategory.I.value]
    assert "میانی" not in fa["EUCAST"][ASTCategory.I.value]
    # the honest no-breakpoint statuses ride the registry too
    assert _PERSIAN.search(tr("breakpoints.label.no_breakpoint", "fa-IR"))
    assert _PERSIAN.search(tr("breakpoints.marker.synthetic_demo", "fa-IR"))
    assert "SYNTHETIC" in tr("breakpoints.marker.synthetic_demo", "fa-IR")


def test_resistance_translations_preserve_the_canonical_tokens():
    fa = resistance_explanations_when_yes("fa-IR")
    assert _PERSIAN.search(fa["MRSA"]) and "AST" in fa["MRSA"]
    assert _PERSIAN.search(fa["ESBL"]) and "ESBL" in fa["ESBL"]
    assert _PERSIAN.search(fa["AmpC"]) and "AmpC" in fa["AmpC"]
    assert _PERSIAN.search(fa["CRE"]) and "Enterobacterales" in fa["CRE"]
    for phenotype in ("MDR", "XDR", "PDR"):
        assert phenotype in fa[phenotype], f"{phenotype} stays verbatim in fa"
        assert _PERSIAN.search(fa[phenotype])
    # the honest PDR guard rides the fa lane too
    modules = module_status_strings("fa-IR")
    assert _PERSIAN.search(modules["antibiotic_catalog"]["scope"])
    assert "AWaRe" in modules["antibiotic_catalog"]["scope"]
    assert "EUCAST" in modules["breakpoint_engine"]["scope"]
    assert "NCBI" in modules["organism_taxonomy"]["scope"]
    assert _PERSIAN.search(modules["breakpoint_engine"]["state"])


# ---------------------------------------------------------------------------
# 9. The empty-session Persian notes
# ---------------------------------------------------------------------------


def test_empty_session_fa_ir_export_and_persian_notes():
    client = _client()
    r = client.post("/api/v1/amr/export/report", json={"locale": "fa-IR"})
    assert r.status_code == 200
    artifact = r.json()["artifact"]
    assert artifact["meta"]["n_isolates"] == 0
    assert artifact["meta"]["locale"] == "fa-IR"
    assert client.get(artifact["download_url"]).content.startswith(b"%PDF")

    # the resolved report strings the fa lane renders: titles + the three
    # empty-state notes + the limitations prose are Persian
    strings = amr_locale_strings("fa-IR")
    for key in (
        "report.table.isolates",
        "report.table.ast",
        "report.table.genes",
        "report.table.methods",
        "report.table.limitations",
        "report.note.no_isolates",
        "report.note.no_interpretations",
        "report.note.no_gene_calls",
        "report.limitation.breakpoints",
        "report.limitation.genetics",
        "report.limitation.digest",
        "route.note",
    ):
        assert _PERSIAN.search(strings[key]), f"{key}: expected Persian prose"
    # while the en lane keeps today's exact English notes
    assert amr_locale_strings("en")["report.note.no_isolates"] == (
        "No isolates registered in this session."
    )
