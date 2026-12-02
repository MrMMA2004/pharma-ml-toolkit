"""The AMR genomics adapter tests — part24 Stage 7.

Pins:

* the AMRFinderPlus TSV adapter reads the documented column subset,
  captures tool/database versions from the provenance header and
  separates acquired genes from point mutations;
* the ResFinder JSON adapter reads the seq_regions shape and treats the
  tool's susceptibility block as CONTEXT ONLY (never a laboratory AST);
* the NOT_ASSESSED scope gate: out-of-scope organisms get zero gene
  calls + the honest reason — absence of a detected gene is never
  susceptibility;
* the discordance report shows BOTH sides and never auto-resolves;
* malformed inputs fail with honest 422-grade errors, never silently.
"""

from __future__ import annotations

import json

import pytest

from pharmaml.amr.breakpoints import default_registry, interpret
from pharmaml.amr.genomics import (
    GenomicsImportError,
    assess_scope,
    discordance_report,
    parse_amrfinder_tsv,
    parse_resfinder_json,
)
from pharmaml.amr.models import ASTMethod, ASTObservation, ASTValueUnit

AMRFINDER_SAMPLE = """## AMRFinderPlus version 4.0.3, database 2024-01-31.1
Protein identifier\tContig id\tStart\tStop\tStrand\tGene symbol\tSequence name\tElement type\tElement symbol\tClass\tSubclass\tMethod\tTarget length\tReference length\tCoverage\tIdentity
WP_000000001.1\tcontig_1\t1041\t1931\t+\tTEM-1\tTEM-1\tAMR\tblaTEM-1\tBETA-LACTAM\tBETA-LACTAM\tEXACTX\t296\t296\t100.0\t100.0
WP_000000002.1\tcontig_2\t500\t1200\t-\tOXA-1\tOXA-1\tAMR\tblaOXA-1\tBETA-LACTAM\tBETA-LACTAM\tBLASTX\t234\t234\t98.5\t99.1
-\t-\t-\t-\t-\trpoB S450L\trpoB S450L\tPOINTX\trpoB S450L\tRIFAMPICIN\tRIFAMPICIN\tPOINTX\t-\t-\t-\t-
"""


def test_amrfinder_tsv_parses_genes_and_point_mutations():
    result = parse_amrfinder_tsv(AMRFINDER_SAMPLE)
    assert result.tool == "AMRFinderPlus 4.0.3"
    assert result.database_version == "2024-01-31.1"
    assert result.provenance is not None
    assert result.provenance.provider == "NCBI AMRFinderPlus"
    symbols = [g.gene_symbol for g in result.gene_calls]
    assert symbols == ["blaTEM-1", "blaOXA-1"]
    assert result.gene_calls[0].coverage_percent == 100.0
    assert result.gene_calls[1].identity_percent == 99.1
    assert result.gene_calls[0].class_of_resistance == "BETA-LACTAM"
    assert len(result.variant_calls) == 1
    assert result.variant_calls[0].gene == "rpoB"
    assert "S450L" in result.variant_calls[0].position


def test_amrfinder_tsv_missing_columns_fail_honestly():
    with pytest.raises(GenomicsImportError, match="missing required"):
        parse_amrfinder_tsv("## AMRFinderPlus version 4.0.3, database X\nbad\theader\n")


def test_resfinder_json_parses_and_flags_susceptibility_context():
    payload = {
        "software_version": "4.5.0",
        "database_version": "2023-11-27",
        "seq_regions": {
            "blaCTX-M-15": {
                "key": "blaCTX-M-15", "ref_id": "AY044083",
                "class": ["beta-lactam"], "coverage": 100.0,
                "identity": 99.8, "contig_name": "contig_3",
                "ref_start_pos": 10, "ref_end_pos": 976,
            }
        },
        "susceptibility": {
            "ceftriaxone": {"susceptible": "no"},
        },
    }
    result = parse_resfinder_json(json.dumps(payload))
    assert result.tool == "ResFinder 4.5.0"
    assert result.database_version == "2023-11-27"
    assert [g.gene_symbol for g in result.gene_calls] == ["blaCTX-M-15"]
    assert result.gene_calls[0].identity_percent == 99.8
    assert any("never a laboratory AST result" in n for n in result.notes)


def test_resfinder_json_rejects_non_json():
    with pytest.raises(GenomicsImportError, match="not valid JSON"):
        parse_resfinder_json("{not json")
    with pytest.raises(GenomicsImportError, match="root must be an object"):
        parse_resfinder_json("[1,2,3]")


# ---------------------------------------------------------------------------
# The scope gate
# ---------------------------------------------------------------------------


def test_scope_gate_not_assessed_outside_documented_scope():
    result = parse_amrfinder_tsv(AMRFINDER_SAMPLE)
    gated = assess_scope(result, "Mycobacterium tuberculosis")
    assert gated.gene_calls == ()
    assert gated.not_assessed_reason
    assert "NOT ASSESSED" in gated.not_assessed_reason
    assert "susceptibility" in gated.not_assessed_reason


def test_scope_gate_passes_in_scope_organisms():
    result = parse_amrfinder_tsv(AMRFINDER_SAMPLE)
    gated = assess_scope(result, "Escherichia coli")
    assert len(gated.gene_calls) == 2
    assert gated.not_assessed_reason == ""


# ---------------------------------------------------------------------------
# The discordance report
# ---------------------------------------------------------------------------


def test_discordance_reports_both_sides_without_resolving():
    result = parse_amrfinder_tsv(AMRFINDER_SAMPLE)
    reg = default_registry()

    def _interp(agent, value):
        return interpret(
            ASTObservation(
                isolate_id="ISO-1", antimicrobial=agent,
                method=ASTMethod.BROTH_MICRODILUTION, value=value,
                unit=ASTValueUnit.MG_L,
            ),
            "Escherichia coli;Enterobacterales", reg,
        )

    # leg 1: ceftriaxone S phenotype WITH blaTEM-1 (a beta-lactamase)
    # present — the susceptible-with-gene discordance side
    rows_s = discordance_report(result.gene_calls, [_interp("ceftriaxone", 0.25)])
    assert rows_s, "susceptible phenotype with a matching gene call must discord"
    row_s = rows_s[0]
    assert row_s["antimicrobial"] == "ceftriaxone"
    assert "blaTEM-1" in row_s["genotype"]
    assert "expert review" in row_s["discordance"]
    assert row_s["resolution"] == "OPEN — no auto-resolution (part24 Stage 7)"

    # leg 2: meropenem R phenotype WITHOUT any gene call — the
    # resistant-without-gene discordance side (chromosomal/efflux hint)
    rows_r = discordance_report((), [_interp("meropenem", 16.0)])
    assert rows_r and rows_r[0]["antimicrobial"] == "meropenem"
    assert rows_r[0]["genotype"] == "none detected"
    assert "chromosomal" in rows_r[0]["discordance"]

    # concordant combinations produce NO rows (ceftriaxone R + blaTEM-1)
    rows_c = discordance_report(result.gene_calls, [_interp("ceftriaxone", 64.0)])
    assert rows_c == []
