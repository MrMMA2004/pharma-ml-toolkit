"""The Bacteriology & AMR PDF report lane (part24 module 10).

Part24's report requirement lists: organism/isolate cohort, methods,
standard/version, AST observations, interpretations, resistance
evidence, source citations, limitations and software version.  The
session export route already built the JSON manifest + sha256 payload;
this module renders that same session payload into a real PDF through
the shared :func:`~pharmaml.viz.report.save_pdf_report` engine and
registers it in the session ``ArtifactStore`` (``kind="report"``,
``content_type="application/pdf"``), so the download inherits the common
artifact service's digest-verified contract.

Honest by construction: every table row comes from the session's own
export payload; empty sections render as an explicit "no rows in this
session" note and never invent data.  The research boundary rides the
title-page metrics, the methods table and the artifact metadata.

Bilingual (part30 Phase 8): ``locale=`` resolves every report string —
table titles, empty-state notes, metric keys, title/subtitle, the
limitations prose, the methods board — through
:mod:`pharmaml.amr.i18n`; ``"fa-IR"`` additionally switches the PDF
script lane to the bundled Vazirmatn faces (real Persian glyphs, RTL
body alignment).  The MACHINE payload is never touched: locale never
enters the exported JSON, so the route's sha256 digest stays
locale-invariant (the digest contract is documented at the route), and
the artifact ``meta.boundary`` keeps the canonical English boundary
sentence verbatim for provenance on every locale.
"""

from __future__ import annotations

import tempfile
from pathlib import Path
from typing import Any

from .i18n import DEFAULT_LOCALE, Locale, tr
from .taxonomy_sources import SOURCE_LICENSES

__all__ = ["AMR_REPORT_VERSION", "build_amr_pdf_report"]

AMR_REPORT_VERSION = "1.1.0-part30-phase8-bilingual"


def _empty_frame(columns: list[str], note: str) -> Any:
    import pandas as pd

    return pd.DataFrame({columns[0]: [note], **{c: [""] for c in columns[1:]}})


def _isolate_rows(isolates: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for iso in isolates:
        specimen = iso.get("specimen") or {}
        rows.append({
            "isolate_id": iso.get("isolate_id", ""),
            "tax_id": iso.get("tax_id", ""),
            "specimen_kind": specimen.get("kind", ""),
            "source_site": specimen.get("source_site", ""),
            "collected_at": specimen.get("collected_at") or "",
            "geography": specimen.get("geography", ""),
            "subject_label": iso.get("subject_label", ""),
            "lab_id": iso.get("lab_id", ""),
            "accession": iso.get("accession", ""),
            "genome_assembly": iso.get("genome_assembly", ""),
        })
    return rows


def _interpretation_rows(
    interpretations: dict[str, list[dict[str, Any]]],
) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for isolate_id, entries in sorted(interpretations.items()):
        for entry in entries or []:
            obs = entry.get("observation") or {}
            rows.append({
                "isolate_id": obs.get("isolate_id", isolate_id),
                "antimicrobial": obs.get("antimicrobial", ""),
                "method": obs.get("method", ""),
                "value": (
                    f"{obs.get('operator', '=')}{obs.get('value', '')} "
                    f"{obs.get('unit', '')}"
                ).strip(),
                "category": entry.get("category", ""),
                "standard": entry.get("category_system", ""),
                "table_version": entry.get("table_version", ""),
                "category_label": entry.get("category_label", ""),
                "explanation": entry.get("explanation", ""),
                "footnote": entry.get("footnote", ""),
            })
    return rows


def _gene_rows(gene_calls: dict[str, list[str]]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for isolate_id, genes in sorted(gene_calls.items()):
        names = [str(g) for g in (genes or [])]
        rows.append({
            "isolate_id": isolate_id,
            "gene_calls": ", ".join(names) if names else "(none)",
            "n_genes": len(names),
        })
    return rows


def build_amr_pdf_report(
    payload: dict[str, Any],
    artifact_store: Any,
    *,
    payload_sha256: str = "",
    workflow: str = "bacteriology-amr",
    locale: Locale = DEFAULT_LOCALE,
) -> dict[str, Any]:
    """Render the AMR session PDF and register it as an artifact.

    ``payload`` is the exact session export payload built by
    ``POST /api/v1/amr/export/report`` (report_type, generated_at,
    engine_version, boundary, manifest, sections).  ``locale`` resolves
    the report strings (the default ``"en"`` renders today's exact
    English document, byte-stable); ``"fa-IR"`` renders the Persian
    lane — same session data, same tables, Vazirmatn script.  Returns
    the registered artifact view.
    """
    import pandas as pd

    from pharmaml.viz.report import save_pdf_report

    from . import AMR_ENGINE_VERSION, MODULE_STATUS

    # the PDF script lane rides the locale: fa-IR → the bundled
    # Vazirmatn faces + RTL alignment; everything else → the classic
    # Helvetica lane (byte-stable English)
    script = "arabic" if locale == "fa-IR" else "latin"

    sections = payload.get("sections") or {}
    manifest = payload.get("manifest") or {}
    isolates = list(sections.get("isolates") or [])
    interpretations = dict(sections.get("interpretations") or {})
    gene_calls = dict(sections.get("gene_calls") or {})
    boundary = str(payload.get("boundary") or "")
    engine_version = str(payload.get("engine_version") or AMR_ENGINE_VERSION)
    generated_at = str(payload.get("generated_at") or "")
    # the research boundary the PDF prints: the canonical English
    # sentence on the en lane (the payload value, byte-exact), the
    # Persian rendering on the fa-IR lane.  The canonical English
    # sentence ALWAYS rides the artifact meta verbatim (provenance).
    boundary_display = boundary if locale == "en" else tr("boundary.research", locale)

    tables: dict[str, Any] = {}
    iso_rows = _isolate_rows(isolates)
    if iso_rows:
        tables[tr("report.table.isolates", locale)] = pd.DataFrame(iso_rows)
    else:
        tables[tr("report.table.isolates", locale)] = _empty_frame(
            ["isolate_id", "tax_id", "specimen_kind"],
            tr("report.note.no_isolates", locale),
        )

    interp_rows = _interpretation_rows(interpretations)
    if interp_rows:
        tables[tr("report.table.ast", locale)] = pd.DataFrame(interp_rows)
    else:
        tables[tr("report.table.ast", locale)] = _empty_frame(
            ["isolate_id", "antimicrobial", "category"],
            tr("report.note.no_interpretations", locale),
        )

    gene_rows = _gene_rows(gene_calls)
    if gene_rows:
        tables[tr("report.table.genes", locale)] = pd.DataFrame(gene_rows)
    else:
        tables[tr("report.table.genes", locale)] = _empty_frame(
            ["isolate_id", "gene_calls", "n_genes"],
            tr("report.note.no_gene_calls", locale),
        )

    method_rows = [{
        "component": tr("report.methods.software_version", locale),
        "value": f"PharmaML {engine_version}",
        "source": tr("report.methods.module_board", locale),
    }]
    # the module board rows: state + scope resolve through the registry
    # (en == MODULE_STATUS byte-exact — the i18n pin tests hold the two
    # in lockstep, so the classic English PDF can never drift)
    for name in sorted(MODULE_STATUS):
        method_rows.append({
            "component": name,
            "value": tr(f"module_status.{name}.state", locale),
            "source": tr(f"module_status.{name}.scope", locale),
        })
    for source, record in sorted(SOURCE_LICENSES.items()):
        method_rows.append({
            "component": tr("report.methods.taxonomy_source", locale).format(
                source=source
            ),
            "value": record.license,
            "source": record.source_url,
        })
    tables[tr("report.table.methods", locale)] = pd.DataFrame(method_rows)

    limitation_rows = [
        {"limitation": boundary_display},
        {
            "limitation": tr("report.limitation.breakpoints", locale),
        },
        {
            "limitation": tr("report.limitation.genetics", locale),
        },
        {
            "limitation": tr("report.limitation.digest", locale).format(
                digest=payload_sha256 or tr("report.digest.not_supplied", locale)
            ),
        },
    ]
    tables[tr("report.table.limitations", locale)] = pd.DataFrame(limitation_rows)

    metrics = {
        tr("report.metric.report_type", locale): str(
            payload.get("report_type") or "bacteriology-amr-session-export"
        ),
        tr("report.metric.generated_at", locale): generated_at,
        tr("report.metric.engine_version", locale): engine_version,
        tr("report.metric.isolates", locale): manifest.get(
            "n_isolates", len(isolates)
        ),
        tr("report.metric.interpretations", locale): manifest.get(
            "n_interpretations",
            sum(len(v or []) for v in interpretations.values()),
        ),
        tr("report.metric.gene_call_sets", locale): manifest.get(
            "n_gene_call_sets", len(gene_calls)
        ),
        tr("report.metric.payload_sha256", locale): payload_sha256
        or tr("report.digest.not_supplied", locale),
        tr("report.metric.boundary", locale): boundary_display,
    }

    with tempfile.TemporaryDirectory(prefix="pharmaml-amr-report-") as tmp:
        out_path = Path(tmp) / "amr-session-report.pdf"
        save_pdf_report(
            figures={},
            tables=tables,
            metrics=metrics,
            out_path=out_path,
            title=tr("report.title", locale),
            subtitle=tr("report.subtitle", locale).format(
                engine_version=engine_version
            ),
            script=script,
            contents_heading=tr("report.heading.contents", locale),
            metrics_heading=tr("report.heading.metrics", locale),
            more_rows_note=tr("report.note.more_rows", locale),
        )
        data = out_path.read_bytes()

    record = artifact_store.register(
        kind="report",
        filename="amr-session-report.pdf",
        content_type="application/pdf",
        data=data,
        meta={
            "format": "pdf",
            "report_type": payload.get("report_type"),
            "engine_version": engine_version,
            "generated_at": generated_at,
            "payload_sha256": payload_sha256,
            "n_isolates": manifest.get("n_isolates", len(isolates)),
            "n_interpretations": manifest.get(
                "n_interpretations",
                sum(len(v or []) for v in interpretations.values()),
            ),
            "n_gene_call_sets": manifest.get("n_gene_call_sets", len(gene_calls)),
            "boundary": boundary,
            "pages": 1 + len(tables),
            "report_version": AMR_REPORT_VERSION,
            "locale": locale,
        },
        provenance={"workflow": workflow},
    )
    return record.view()
