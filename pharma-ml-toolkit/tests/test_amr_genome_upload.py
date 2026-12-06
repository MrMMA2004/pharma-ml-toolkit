"""The AMR genome-assembly upload tests — part26 Phase 12 (R12).

Pins (every expected value independently stated in the test, never
computed by the code under test):

* the FASTA lane: record count / total bp / N50 / GC% / ambiguous
  fraction known answers, the per-record detail, sha256 of the
  ORIGINAL bytes;
* the GenBank lane: LOCUS/DEFINITION/ACCESSION/VERSION extraction,
  the LOCUS-vs-ORIGIN length cross-check (truncation refused);
* the refusal discipline: FASTQ (no validated read-processing
  workflow — the honest reason), archives (every magic), binary, bad
  alphabet with position, path-unsafe filenames, mislabelled
  extensions, unknown extensions, the empty file, the size cap;
* the upload record: provenance completeness (isolate, taxonomy,
  parser version, timestamp), duplicate detection FLAGGED with the
  earlier id and never merged.

This is a research / laboratory data-analysis lane — the boundary
statement rides every record.
"""

from __future__ import annotations

import hashlib

import pytest

from pharmaml.amr.genome_upload import (
    GENOME_UPLOAD_PARSER_VERSION,
    MAX_FILE_BYTES,
    GenomeUploadError,
    new_upload_record,
    normalize_genome_upload,
    parse_fasta_text,
    parse_genbank_text,
)

# ---------------------------------------------------------------------------
# Fixtures — the expected values are stated independently below
# ---------------------------------------------------------------------------

#: five contigs 500k/400k/300k/200k/100k = 1,500,000 bp total.
#: N50: sorted desc, cumulative crosses 50% (750,000) at the 400k
#: contig (500k < 750k; 900k >= 750k) -> N50 = 400,000.
_CONTIG_LENGTHS = [500_000, 400_000, 300_000, 200_000, 100_000]


def _seq_of_length(n: int, pattern: str = "ACGT") -> str:
    return (pattern * (n // len(pattern) + 1))[:n]


def _five_contig_fasta() -> str:
    return "".join(
        f">contig{i + 1} length={n} cov=42.0\n{_seq_of_length(n)}\n"
        for i, n in enumerate(_CONTIG_LENGTHS)
    )


_GENBANK_TEXT = (
    "LOCUS       NC_000913            16 bp    DNA     circular BCT "
    "06-SEP-2019\n"
    "DEFINITION  Escherichia coli str. K-12 substr. MG1655, test "
    "genome.\n"
    "ACCESSION   NC_000913\n"
    "VERSION     NC_000913.3\n"
    "ORIGIN\n"
    "        1 acgtacgt acgtacgt\n"
    "//\n"
)


# ---------------------------------------------------------------------------
# FASTA lane
# ---------------------------------------------------------------------------


def test_fasta_known_answers() -> None:
    summary = parse_fasta_text(_five_contig_fasta())
    assert summary["format"] == "fasta"
    assert summary["records"] == 5
    assert summary["total_bp"] == 1_500_000
    assert summary["n50_bp"] == 400_000
    # every contig is ACGT-periodic -> GC = 50.0 exactly
    assert summary["gc_percent"] == 50.0
    assert summary["ambiguous_fraction"] == 0.0
    assert summary["record_details"][0]["record_id"] == "contig1"
    assert summary["record_details"][0]["description"] == "length=500000 cov=42.0"
    assert summary["record_details"][0]["length_bp"] == 500_000
    # five records -> no truncation of the detail table
    assert summary["record_details_truncated"] is False


def test_fasta_ambiguous_bases_and_weighted_gc() -> None:
    # record 1: "ACGTNN" -> GC among UNAMBIGUOUS bases only:
    #   2/4 = 50.0%; 2/6 bases ambiguous
    # record 2: "GGCC"   -> GC 100% of unambiguous, 0 ambiguous
    # length-weighted GC = (50.0*6 + 100*4) / 10 = 70.0
    summary = parse_fasta_text(">r1 first\nACGTNN\n>r2 second\nGGCC\n")
    assert summary["records"] == 2
    assert summary["total_bp"] == 10
    assert summary["gc_percent"] == pytest.approx(70.0, abs=1e-3)
    # ambiguous fraction counts BOTH records' N bases: 2/10
    assert summary["ambiguous_fraction"] == pytest.approx(0.2)
    assert summary["record_details"][0]["ambiguous_bases"] == 2
    assert summary["record_details"][0]["gc_percent"] == pytest.approx(50.0, abs=1e-3)


def test_fasta_lower_case_alphabet_accepted() -> None:
    summary = parse_fasta_text(">r1\nacgtnn\n")
    assert summary["total_bp"] == 6
    # GC among unambiguous (acgt) = 2/4 = 50.0
    assert summary["gc_percent"] == pytest.approx(50.0, abs=1e-3)


def test_fasta_refuses_protein_letters_with_position() -> None:
    with pytest.raises(GenomeUploadError) as exc:
        parse_fasta_text(">r1\nACGTLEM\n")
    assert "non-nucleotide character 'L'" in exc.value.reason
    assert "record 1" in exc.value.reason
    assert "line 2" in exc.value.reason


def test_fasta_refuses_sequence_before_header() -> None:
    with pytest.raises(GenomeUploadError) as exc:
        parse_fasta_text("ACGT\n>r1\nACGT\n")
    assert "before any '>' header" in exc.value.reason


def test_fasta_refuses_empty_record() -> None:
    with pytest.raises(GenomeUploadError) as exc:
        parse_fasta_text(">r1\n>r2\nACGT\n")
    assert "empty sequence" in exc.value.reason
    assert "r1" in exc.value.reason


def test_fasta_refuses_no_records() -> None:
    with pytest.raises(GenomeUploadError) as exc:
        parse_fasta_text("nothing here at all\n")
    assert exc.value.status == 415
    assert "not a FASTA assembly" in exc.value.reason


# ---------------------------------------------------------------------------
# GenBank lane
# ---------------------------------------------------------------------------


def test_genbank_known_answers() -> None:
    summary = parse_genbank_text(_GENBANK_TEXT)
    assert summary["format"] == "genbank"
    assert summary["records"] == 1
    assert summary["total_bp"] == 16
    assert summary["n50_bp"] == 16
    assert summary["gc_percent"] == 50.0
    detail = summary["record_details"][0]
    assert detail["record_id"] == "NC_000913"
    assert detail["accession"] == "NC_000913"
    assert detail["version"] == "NC_000913.3"
    assert "MG1655" in detail["description"]
    assert detail["length_bp"] == 16


def test_genbank_refuses_locus_orign_length_mismatch() -> None:
    bad = _GENBANK_TEXT.replace("16 bp", "18 bp")
    with pytest.raises(GenomeUploadError) as exc:
        parse_genbank_text(bad)
    assert "declares 18 bp but ORIGIN carries 16 bp" in exc.value.reason


def test_genbank_refuses_missing_origin() -> None:
    bad = (
        "LOCUS       NC_1                 4 bp    DNA     circular BCT\n"
        "ORIGIN\n        1 acgt\n//\n"
    ).replace("ORIGIN\n        1 acgt\n", "")
    with pytest.raises(GenomeUploadError) as exc:
        parse_genbank_text(bad)
    assert "no ORIGIN" in exc.value.reason


def test_genbank_refuses_truncated_record() -> None:
    bad = _GENBANK_TEXT.replace("//\n", "")
    with pytest.raises(GenomeUploadError) as exc:
        parse_genbank_text(bad)
    assert "closing '//'" in exc.value.reason


def test_genbank_refuses_origin_line_without_position() -> None:
    bad = _GENBANK_TEXT.replace(
        "        1 acgtacgt acgtacgt\n", "        acgtacgtacgtacgt\n"
    )
    with pytest.raises(GenomeUploadError) as exc:
        parse_genbank_text(bad)
    assert "leading position number" in exc.value.reason


def test_genbank_multi_record_parses_both() -> None:
    two = _GENBANK_TEXT + _GENBANK_TEXT.replace("NC_000913", "NC_000914")
    summary = parse_genbank_text(two)
    assert summary["records"] == 2
    assert summary["total_bp"] == 32
    ids = [r["record_id"] for r in summary["record_details"]]
    assert ids == ["NC_000913", "NC_000914"]


# ---------------------------------------------------------------------------
# The refusal discipline at the orchestration level
# ---------------------------------------------------------------------------


def test_fastq_refused_with_the_honest_reason() -> None:
    fastq = b"@read1\nACGTACGT\n+\nIIIIIIII\n"
    with pytest.raises(GenomeUploadError) as exc:
        normalize_genome_upload("reads.fastq", fastq)
    assert exc.value.status == 415
    assert "FASTQ is NOT accepted" in exc.value.reason
    assert "no validated read-processing" in exc.value.reason


def test_every_archive_magic_refused() -> None:
    magics = {
        "assembly.zip": b"PK\x03\x04" + b"\x00" * 10,
        "assembly.gz": b"\x1f\x8b" + b"\x00" * 10,
        "assembly.bz2": b"BZh9" + b"\x00" * 10,
        "assembly.xz": b"\xfd7zXZ\x00" + b"\x00" * 10,
        "assembly.7z": b"7z\xbc\xaf\x27\x1c" + b"\x00" * 10,
        "assembly.rar": b"Rar!\x1a\x07\x00" + b"\x00" * 10,
    }
    for name, data in magics.items():
        with pytest.raises(GenomeUploadError) as exc:
            normalize_genome_upload(name, data)
        assert exc.value.status == 415, name
        assert "extract it offline" in exc.value.reason, name


def test_binary_content_refused() -> None:
    with pytest.raises(GenomeUploadError) as exc:
        normalize_genome_upload("assembly.fa", b"\x00\x01\x02\x03binary")
    assert exc.value.status == 415
    assert "NUL bytes" in exc.value.reason


def test_non_utf8_refused() -> None:
    with pytest.raises(GenomeUploadError) as exc:
        normalize_genome_upload("assembly.fa", b">r1\nACG\xffT\n")
    assert exc.value.status == 415
    assert "not valid UTF-8" in exc.value.reason


def test_path_traversal_filenames_refused() -> None:
    for name in (
        "../evil.fasta",
        "..\\evil.fasta",
        "/etc/passwd.fa",
        "C:\\genomes\\ecoli.fa",
        "genomes/../ecoli.fa",
        ".hidden.fa",
    ):
        with pytest.raises(GenomeUploadError) as exc:
            normalize_genome_upload(name, b">r1\nACGT\n")
        assert "path-safe" in exc.value.reason or "bare filename" in exc.value.reason, name


def test_mislabelled_extension_refused() -> None:
    # GenBank content behind a FASTA extension
    with pytest.raises(GenomeUploadError) as exc:
        normalize_genome_upload("assembly.fasta", _GENBANK_TEXT.encode())
    assert exc.value.status == 415
    assert "mislabelled" in exc.value.reason
    # FASTA content behind a GenBank extension
    with pytest.raises(GenomeUploadError) as exc:
        normalize_genome_upload("assembly.gbk", b">r1\nACGT\n")
    assert "mislabelled" in exc.value.reason


def test_unknown_extension_refused() -> None:
    with pytest.raises(GenomeUploadError) as exc:
        normalize_genome_upload("assembly.txt", b">r1\nACGT\n")
    assert exc.value.status == 415
    assert "not a validated assembly extension" in exc.value.reason


def test_no_extension_refused() -> None:
    with pytest.raises(GenomeUploadError) as exc:
        normalize_genome_upload("assembly", b">r1\nACGT\n")
    assert exc.value.status == 415
    assert "no extension" in exc.value.reason


def test_empty_file_refused() -> None:
    with pytest.raises(GenomeUploadError) as exc:
        normalize_genome_upload("assembly.fa", b"")
    assert "empty" in exc.value.reason


def test_size_cap_refused_with_413() -> None:
    big = b">r1\n" + b"A" * (MAX_FILE_BYTES + 1)
    with pytest.raises(GenomeUploadError) as exc:
        normalize_genome_upload("assembly.fa", big)
    assert exc.value.status == 413
    assert "upload cap" in exc.value.reason


def test_unrecognised_content_refused() -> None:
    with pytest.raises(GenomeUploadError) as exc:
        normalize_genome_upload("assembly.fa", b"neither fasta nor genbank\n")
    assert exc.value.status == 415
    assert "unrecognised genome file" in exc.value.reason


# ---------------------------------------------------------------------------
# The normalized result + the upload record
# ---------------------------------------------------------------------------


def test_normalize_carries_sha256_and_parser_version() -> None:
    fasta_text = _five_contig_fasta()
    summary = normalize_genome_upload("assembly.fna", fasta_text.encode())
    assert summary["sha256"] == hashlib.sha256(fasta_text.encode()).hexdigest()
    assert summary["size_bytes"] == len(fasta_text.encode())
    assert summary["parser_version"] == GENOME_UPLOAD_PARSER_VERSION
    assert summary["filename"] == "assembly.fna"
    assert summary["format"] == "fasta"


def test_upload_record_provenance_completeness() -> None:
    fasta_text = _five_contig_fasta()
    normalized = normalize_genome_upload("ecoli.fna", fasta_text.encode())
    record = new_upload_record(
        upload_id="GU-000001",
        isolate_id="ISO-000001",
        tax_id=562,
        organism_name="Escherichia coli",
        normalized=normalized,
    )
    d = record.as_dict()
    assert d["upload_id"] == "GU-000001"
    assert d["isolate_id"] == "ISO-000001"
    assert d["tax_id"] == 562
    assert d["organism_name"] == "Escherichia coli"
    assert d["filename"] == "ecoli.fna"
    assert d["format"] == "fasta"
    assert d["sha256"] == normalized["sha256"]
    assert d["parser_version"] == GENOME_UPLOAD_PARSER_VERSION
    assert d["uploaded_at"]  # ISO timestamp present
    assert d["duplicate_flagged"] is False
    assert d["duplicate_of"] is None
    # the parsed normalized representation rides the record, separate
    # from the retained original
    assert d["summary"]["n50_bp"] == 400_000
    assert d["summary"]["total_bp"] == 1_500_000


def test_duplicate_record_flagged_never_merged() -> None:
    normalized = normalize_genome_upload("dup.fa", b">r1\nACGT\n")
    first = new_upload_record(
        upload_id="GU-000001", isolate_id="ISO-000001", tax_id=562,
        organism_name="Escherichia coli", normalized=normalized,
    )
    second = new_upload_record(
        upload_id="GU-000002", isolate_id="ISO-000001", tax_id=562,
        organism_name="Escherichia coli", normalized=normalized,
        duplicate_of=first.upload_id,
    )
    assert second.duplicate_of == "GU-000001"
    assert second.as_dict()["duplicate_flagged"] is True
    # both records exist independently — nothing was merged
    assert first.duplicate_of == ""
    assert first.as_dict()["duplicate_flagged"] is False
