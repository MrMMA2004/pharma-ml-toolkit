"""AMR genome-assembly file upload validation — part26 Phase 12 (R12).

The REAL file-upload lane for the Bacteriology & AMR workspace: the
validated genome-assembly formats (FASTA/FA/FNA and GenBank/GBK/GBFF),
each original hashed (sha256) and retained immutably beside its parsed
normalized representation, provenance linked to the isolate +
organism taxonomy.

The refusal discipline is the lane's core (validated input or LOUD
refusal — never a silent best-effort parse):

* **FASTQ is refused** — no validated read-processing workflow ships
  in this product (part24 §2.5; the microbiology-amr skill's own
  honest-gap list), so the lane refuses FASTQ rather than fabricating
  confidence.  Assemblies arrive as the already-assembled formats.
* **Archives are refused** — zip/gzip/bzip2/xz/7z/RAR magic bytes are
  rejected with the instruction to extract offline first: no
  untrusted extraction ever runs inside this product, so no archive
  ratio can be exploited here.
* **Binary garbage is refused** — NUL bytes or undecodable content
  never reach a parser.
* **Path-unsafe filenames are refused** — a bare filename only: no
  separators, no ``..`` traversal, no absolute paths, no drive
  letters.
* **Content must match the claimed extension** — a ``.gbk`` whose
  content is FASTA (or the reverse) is a mislabelled file and is
  refused with both the detected format and the claimed extension.

Nothing uploaded is ever executed, extracted, or passed to a shell;
the parsers are pure-Python text walks bounded by the byte/record
caps (a capped file parses in well under a second — the long-lane
progress/cancellation machinery would be theater here; the honest
bound is the cap plus the loud refusal).

This is a research / laboratory data-analysis lane — NOT a clinical
diagnosis, treatment-selection or dosing system.
"""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone

#: every provenance record names the parser that produced it
GENOME_UPLOAD_PARSER_VERSION = "pharmaml-genome-upload/1"

#: hard byte cap per uploaded file (64 MiB — an assembled bacterial
#: genome is a few MiB of text; eukaryotic multi-contig GenBank
#: assemblies stay comfortably inside this bound)
MAX_FILE_BYTES = 64 * 1024 * 1024

#: hard cap on records (contigs/chromosomes) per file
MAX_RECORDS = 100_000

#: hard cap on one record's sequence length (200 Mbp — the largest
#: public chromosome records stay inside this bound)
MAX_RECORD_BP = 200_000_000

#: hard cap on retained uploads per session (the immutable originals
#: are kept in the session store — the cap keeps the store bounded)
MAX_SESSION_UPLOADS = 64

#: the validated assembly extensions, by detected format
FASTA_EXTENSIONS = frozenset({".fasta", ".fa", ".fna"})
GENBANK_EXTENSIONS = frozenset({".gbk", ".gb", ".gbff"})

#: the strict IUPAC nucleotide alphabet (RNA U included; every other
#: letter — including the protein-only residues — is a refusal with
#: the offending character + position named)
_NUCLEOTIDE_ALPHABET = frozenset("ACGTURYSWKMBDHVN")

#: archive magic bytes — refused before any parse (no untrusted
#: extraction, ever)
_ARCHIVE_MAGICS: tuple[tuple[bytes, str], ...] = (
    (b"PK\x03\x04", "zip"),
    (b"PK\x05\x06", "zip"),
    (b"\x1f\x8b", "gzip"),
    (b"BZh", "bzip2"),
    (b"\xfd7zXZ\x00", "xz"),
    (b"7z\xbc\xaf\x27\x1c", "7z"),
    (b"Rar!\x1a\x07", "rar"),
)

_LOCUS_RE = re.compile(r"^LOCUS\s+(\S+)\s+(\d+)\s*bp", re.IGNORECASE)
_GENBANK_TAG_RES = {
    "definition": re.compile(r"^DEFINITION\s+(.*)$", re.IGNORECASE),
    "accession": re.compile(r"^ACCESSION\s+(.*)$", re.IGNORECASE),
    "version": re.compile(r"^VERSION\s+(.*)$", re.IGNORECASE),
}


class GenomeUploadError(ValueError):
    """A loud refusal — the reason rides the API error verbatim.

    ``status`` is the HTTP status the route maps the refusal to:
    415 for unsupported file KINDS (FASTQ, archives, binary,
    unrecognised/mislabelled format), 422 for content-validation
    failures, 413 for the size cap.
    """

    def __init__(self, reason: str, status: int = 422):
        super().__init__(reason)
        self.reason = reason
        self.status = status


# ---------------------------------------------------------------------------
# Filename + byte-level validation
# ---------------------------------------------------------------------------

def validate_filename(filename: str) -> str:
    """A bare, path-safe filename — or a loud 422 refusal.

    Path traversal (``../``, absolute paths, backslash-separated
    Windows paths, drive letters) is refused outright: the stored
    name is exactly what the registry shows, never a filesystem
    path this product would write to.
    """
    name = (filename or "").strip()
    if not name:
        raise GenomeUploadError("the upload needs a filename")
    if len(name) > 255:
        raise GenomeUploadError(
            f"filename longer than 255 characters ({len(name)} bytes) — "
            "rename the file before uploading"
        )
    if "/" in name or "\\" in name:
        raise GenomeUploadError(
            f"the filename must be a bare filename, not a path: "
            f"{name!r} — upload the file itself, never a path"
        )
    if ".." in name or name.startswith("."):
        raise GenomeUploadError(
            f"the filename must be path-safe: {name!r}"
        )
    if ":" in name:
        raise GenomeUploadError(
            f"the filename must not contain ':' (no drive letters, no "
            f"alternate streams): {name!r}"
        )
    return name


def _sniff_refusal(data: bytes) -> None:
    """Archive + binary magic/content refusal — before any decode."""
    for magic, kind in _ARCHIVE_MAGICS:
        if data.startswith(magic):
            raise GenomeUploadError(
                f"the file is a {kind} archive — extract it offline and "
                "upload the plain-text genome assembly file instead "
                "(no archive is ever opened inside this product)",
                status=415,
            )
    probe = data[:8192]
    if b"\x00" in probe:
        raise GenomeUploadError(
            "the file contains NUL bytes — it is binary, not a "
            "plain-text genome assembly (FASTA/FA/FNA or GenBank/GBK)",
            status=415,
        )


def _decode(data: bytes) -> str:
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise GenomeUploadError(
            "the file is not valid UTF-8 text — it is binary or a "
            "non-text encoding, not a plain-text genome assembly "
            f"(first undecodable byte at offset {exc.start})",
            status=415,
        ) from exc
    # a UTF-8 BOM is tolerated on the first line only
    text = text.removeprefix("\ufeff")
    return text.replace("\r\n", "\n").replace("\r", "\n")


# ---------------------------------------------------------------------------
# Sequence composition helpers
# ---------------------------------------------------------------------------

def _composition(sequence: str) -> dict[str, int]:
    counts = {base: 0 for base in "ACGTU"}
    ambiguous = 0
    for ch in sequence:
        upper = ch.upper()
        if upper in counts:
            counts[upper] += 1
        elif upper in _NUCLEOTIDE_ALPHABET:
            # every other IUPAC code (incl. N) is an ambiguity code
            ambiguous += 1
        # anything else was rejected by the alphabet walk already
    return {**counts, "AMBIGUOUS": ambiguous}


def _gc_percent(comp: dict[str, int]) -> float:
    """GC among UNAMBIGUOUS bases only — the honest denominator."""
    at = comp["A"] + comp["T"] + comp["U"]
    gc = comp["G"] + comp["C"]
    if at + gc == 0:
        return 0.0
    return 100.0 * gc / (at + gc)


def _n50(lengths: list[int]) -> int:
    """The classic assembly contiguity metric (0 for no contigs)."""
    if not lengths:
        return 0
    total = sum(lengths)
    cumulative = 0
    for length in sorted(lengths, reverse=True):
        cumulative += length
        if cumulative * 2 >= total:
            return length
    return lengths[-1]


def _check_alphabet(sequence: str, record_index: int, line_no: int) -> None:
    for pos, ch in enumerate(sequence):
        if ch.upper() not in _NUCLEOTIDE_ALPHABET:
            raise GenomeUploadError(
                f"record {record_index}, line {line_no}, position {pos + 1}: "
                f"non-nucleotide character {ch!r} — the validated assembly "
                "alphabet is IUPAC nucleotide (ACGTURYSWKMBDHVN); a protein "
                "FASTA (.faa) or corrupted file is not a genome assembly"
            )


# ---------------------------------------------------------------------------
# FASTA parsing
# ---------------------------------------------------------------------------

def parse_fasta_text(text: str) -> dict:
    """Parse + validate a FASTA/FA/FNA assembly.

    Every record must start with ``>`` at line start and carry a
    non-empty sequence over the strict IUPAC nucleotide alphabet;
    blank lines between records are tolerated.  Returns the parsed
    normalized representation (per-record stats + the aggregate
    assembly metrics).
    """
    records: list[dict] = []
    current_id = ""
    current_desc = ""
    current_lines: list[str] = []
    line_no = 0
    record_index = 0

    def _flush() -> None:
        nonlocal current_id, current_desc, current_lines, record_index
        if current_id == "" and not current_lines:
            return
        if current_id == "":
            raise GenomeUploadError(
                f"line {line_no}: sequence data before any '>' header — "
                "not a FASTA file"
            )
        sequence = "".join(current_lines)
        if not sequence:
            raise GenomeUploadError(
                f"record {record_index + 1} ({current_id}): empty sequence — "
                "a header with no bases is not an assembly record"
            )
        if len(sequence) > MAX_RECORD_BP:
            raise GenomeUploadError(
                f"record {record_index + 1} ({current_id}): {len(sequence):,} bp "
                f"exceeds the per-record cap ({MAX_RECORD_BP:,} bp)"
            )
        comp = _composition(sequence)
        records.append({
            "record_id": current_id,
            "description": current_desc,
            "length_bp": len(sequence),
            "gc_percent": round(_gc_percent(comp), 4),
            "ambiguous_bases": comp["AMBIGUOUS"],
        })
        record_index += 1
        current_id = ""
        current_desc = ""
        current_lines = []

    for raw_line in text.split("\n"):
        line_no += 1
        line = raw_line.strip()
        if not line:
            continue
        if line.startswith(">"):
            _flush()
            header = line[1:].strip()
            if not header:
                raise GenomeUploadError(
                    f"line {line_no}: a bare '>' header with no record id"
                )
            parts = header.split(None, 1)
            current_id = parts[0]
            current_desc = parts[1] if len(parts) > 1 else ""
            if len(records) + 1 > MAX_RECORDS:
                raise GenomeUploadError(
                    f"more than {MAX_RECORDS:,} records — the per-file "
                    "record cap refuses this upload"
                )
        else:
            if current_id == "":
                raise GenomeUploadError(
                    f"line {line_no}: content before any '>' header — "
                    "the file is not a FASTA assembly",
                    status=415,
                )
            _check_alphabet(line, max(record_index, 1), line_no)
            current_lines.append(line.upper())
    _flush()

    if not records:
        raise GenomeUploadError(
            "no FASTA records found — the file must start with a '>' "
            "header line",
            status=415,
        )
    lengths = [r["length_bp"] for r in records]
    total_bp = sum(lengths)
    ambiguous_total = sum(r["ambiguous_bases"] for r in records)
    return {
        "format": "fasta",
        "records": len(records),
        "total_bp": total_bp,
        "n50_bp": _n50(lengths),
        "gc_percent": round(_aggregate_gc(records, lengths), 4),
        "ambiguous_fraction": (
            round(ambiguous_total / total_bp, 6) if total_bp else 0.0
        ),
        "record_details": records[:50],
        "record_details_truncated": len(records) > 50,
    }


def _aggregate_gc(records: list[dict], lengths: list[int]) -> float:
    """Length-weighted GC over per-record values (unambiguous bases)."""
    if not lengths:
        return 0.0
    return sum(r["gc_percent"] * r["length_bp"] for r in records) / sum(lengths)


# ---------------------------------------------------------------------------
# GenBank parsing
# ---------------------------------------------------------------------------

def parse_genbank_text(text: str) -> dict:
    """Parse + validate a GenBank/GBK/GBFF assembly.

    The first non-blank line must be a ``LOCUS`` line; every record
    needs an ``ORIGIN`` block over the strict nucleotide alphabet and
    a closing ``//``; the LOCUS-declared bp count is cross-checked
    against the parsed sequence length (a mismatch means truncation
    or corruption and is refused with BOTH numbers).
    """
    records: list[dict] = []
    lines = text.split("\n")
    i = 0
    n = len(lines)
    # skip leading blank lines
    while i < n and not lines[i].strip():
        i += 1
    if i >= n or not lines[i].upper().startswith("LOCUS"):
        raise GenomeUploadError(
            "the file does not start with a LOCUS line — not a GenBank "
            "record",
            status=415,
        )

    while i < n:
        # find the next LOCUS (record start)
        while i < n and not lines[i].strip():
            i += 1
        if i >= n:
            break
        if not lines[i].upper().startswith("LOCUS"):
            raise GenomeUploadError(
                f"line {i + 1}: content between records — expected a "
                "LOCUS line or end of file"
            )
        if len(records) + 1 > MAX_RECORDS:
            raise GenomeUploadError(
                f"more than {MAX_RECORDS:,} records — the per-file "
                "record cap refuses this upload"
            )
        locus_match = _LOCUS_RE.match(lines[i].strip())
        if locus_match is None:
            raise GenomeUploadError(
                f"line {i + 1}: unparsable LOCUS line: "
                f"{lines[i].strip()[:80]!r}"
            )
        locus_name = locus_match.group(1)
        declared_bp = int(locus_match.group(2))
        tags: dict[str, str] = {}
        sequence_parts: list[str] = []
        in_origin = False
        closed = False
        i += 1
        while i < n:
            line = lines[i]
            stripped = line.strip()
            if stripped == "//":
                closed = True
                i += 1
                break
            if in_origin:
                if stripped:
                    pieces = stripped.split()
                    # the leading piece must be the position number
                    if not pieces[0].isdigit():
                        raise GenomeUploadError(
                            f"line {i + 1}: ORIGIN sequence line without "
                            "its leading position number"
                        )
                    bases = "".join(pieces[1:])
                    if not bases:
                        raise GenomeUploadError(
                            f"line {i + 1}: ORIGIN line carries a position "
                            "number but no sequence"
                        )
                    _check_alphabet(bases, len(records) + 1, i + 1)
                    sequence_parts.append(bases.upper())
                i += 1
                continue
            upper = line.upper()
            if upper.startswith("ORIGIN"):
                in_origin = True
                i += 1
                continue
            for tag, tag_re in _GENBANK_TAG_RES.items():
                m = tag_re.match(line)
                if m:
                    tags[tag] = m.group(1).strip().rstrip(".")
                    break
            i += 1
        if not closed:
            raise GenomeUploadError(
                f"record {len(records) + 1} ({locus_name}): missing the "
                "closing '//' — the record is truncated or corrupted"
            )
        if not in_origin:
            raise GenomeUploadError(
                f"record {len(records) + 1} ({locus_name}): no ORIGIN "
                "sequence block — not a complete GenBank record"
            )
        sequence = "".join(sequence_parts)
        if not sequence:
            raise GenomeUploadError(
                f"record {len(records) + 1} ({locus_name}): empty ORIGIN "
                "sequence"
            )
        if len(sequence) != declared_bp:
            raise GenomeUploadError(
                f"record {len(records) + 1} ({locus_name}): LOCUS declares "
                f"{declared_bp:,} bp but ORIGIN carries {len(sequence):,} bp "
                "— the file is truncated or corrupted"
            )
        if len(sequence) > MAX_RECORD_BP:
            raise GenomeUploadError(
                f"record {len(records) + 1} ({locus_name}): "
                f"{len(sequence):,} bp exceeds the per-record cap "
                f"({MAX_RECORD_BP:,} bp)"
            )
        comp = _composition(sequence)
        records.append({
            "record_id": locus_name,
            "description": tags.get("definition", ""),
            "accession": tags.get("accession", ""),
            "version": tags.get("version", ""),
            "length_bp": len(sequence),
            "gc_percent": round(_gc_percent(comp), 4),
            "ambiguous_bases": comp["AMBIGUOUS"],
        })

    if not records:
        raise GenomeUploadError(
            "no GenBank records found", status=415,
        )
    lengths = [r["length_bp"] for r in records]
    total_bp = sum(lengths)
    ambiguous_total = sum(r["ambiguous_bases"] for r in records)
    return {
        "format": "genbank",
        "records": len(records),
        "total_bp": total_bp,
        "n50_bp": _n50(lengths),
        "gc_percent": round(_aggregate_gc(records, lengths), 4),
        "ambiguous_fraction": (
            round(ambiguous_total / total_bp, 6) if total_bp else 0.0
        ),
        "record_details": records[:50],
        "record_details_truncated": len(records) > 50,
    }


# ---------------------------------------------------------------------------
# The orchestration: validate → sniff → parse → normalize
# ---------------------------------------------------------------------------

def _detect_and_parse(text: str) -> dict:
    """Detect the format from CONTENT, then parse + validate."""
    first_nonblank = ""
    for line in text.split("\n"):
        if line.strip():
            first_nonblank = line.strip()
            break
    if first_nonblank.startswith("@"):
        raise GenomeUploadError(
            "FASTQ is NOT accepted: no validated read-processing "
            "(assembly) workflow ships in this product, so raw reads are "
            "refused rather than fabricated into confidence — assemble "
            "offline first, then upload the FASTA/FA/FNA or "
            "GenBank/GBK assembly",
            status=415,
        )
    if first_nonblank.startswith(">"):
        return parse_fasta_text(text)
    if first_nonblank.upper().startswith("LOCUS"):
        return parse_genbank_text(text)
    raise GenomeUploadError(
        "unrecognised genome file: the content is neither FASTA (a '>' "
        "first line) nor GenBank (a LOCUS first line) — the validated "
        "assembly formats are FASTA/FA/FNA and GenBank/GBK/GBFF",
        status=415,
    )


def _extension_of(filename: str) -> str:
    name = filename.lower()
    if "." not in name:
        raise GenomeUploadError(
            f"the filename has no extension — the validated assembly "
            f"extensions are {', '.join(sorted(FASTA_EXTENSIONS | GENBANK_EXTENSIONS))}",
            status=415,
        )
    return name[name.rindex("."):]


def normalize_genome_upload(filename: str, data: bytes) -> dict:
    """The full validation + parse pipeline for one uploaded file.

    Returns the normalized representation (format + assembly metrics
    + per-record details); raises :class:`GenomeUploadError` on every
    refusal path.  The sha256 of the ORIGINAL bytes rides the result
    (the caller retains the immutable original beside it).
    """
    if len(data) == 0:
        raise GenomeUploadError("the uploaded file is empty")
    if len(data) > MAX_FILE_BYTES:
        raise GenomeUploadError(
            f"the file is {len(data):,} bytes — over the "
            f"{MAX_FILE_BYTES:,}-byte upload cap; split multi-contig "
            "assemblies or upload a single-record file",
            status=413,
        )
    name = validate_filename(filename)
    extension = _extension_of(name)
    _sniff_refusal(data)
    text = _decode(data)
    summary = _detect_and_parse(text)
    # content/extension consistency — a mislabelled file is refused
    detected = summary["format"]
    expected = (
        FASTA_EXTENSIONS if detected == "fasta" else GENBANK_EXTENSIONS
    )
    other = GENBANK_EXTENSIONS if detected == "fasta" else FASTA_EXTENSIONS
    if extension in other:
        raise GenomeUploadError(
            f"the extension {extension!r} claims "
            f"{'GenBank' if detected == 'fasta' else 'FASTA'} but the "
            f"content is {detected.upper()} — mislabelled files are "
            "refused; rename the file to match its actual format",
            status=415,
        )
    if extension not in expected:
        raise GenomeUploadError(
            f"the extension {extension!r} is not a validated assembly "
            "extension — the supported formats are "
            f"{', '.join(sorted(FASTA_EXTENSIONS | GENBANK_EXTENSIONS))} "
            f"(the content is {detected.upper()})",
            status=415,
        )
    summary["sha256"] = hashlib.sha256(data).hexdigest()
    summary["size_bytes"] = len(data)
    summary["filename"] = name
    summary["parser_version"] = GENOME_UPLOAD_PARSER_VERSION
    return summary


# ---------------------------------------------------------------------------
# The upload record (provenance-linked, immutable)
# ---------------------------------------------------------------------------

@dataclass(frozen=True)
class GenomeUploadRecord:
    """One accepted genome upload with its complete provenance.

    Linked to the isolate + organism taxonomy, the original's sha256,
    the parser version and the normalized summary; duplicate uploads
    are FLAGGED (``duplicate_of`` names the earlier upload id) and
    never merged — the registry keeps every record (the isolate
    registry's own duplicate discipline).
    """

    upload_id: str
    isolate_id: str
    tax_id: int
    organism_name: str
    filename: str
    file_format: str
    size_bytes: int
    sha256: str
    uploaded_at: str
    parser_version: str
    summary: dict = field(default_factory=dict)
    duplicate_of: str = ""

    def as_dict(self) -> dict:
        return {
            "upload_id": self.upload_id,
            "isolate_id": self.isolate_id,
            "tax_id": self.tax_id,
            "organism_name": self.organism_name,
            "filename": self.filename,
            "format": self.file_format,
            "size_bytes": self.size_bytes,
            "sha256": self.sha256,
            "uploaded_at": self.uploaded_at,
            "parser_version": self.parser_version,
            "summary": self.summary,
            "duplicate_flagged": bool(self.duplicate_of),
            "duplicate_of": self.duplicate_of or None,
        }


def new_upload_record(
    upload_id: str,
    isolate_id: str,
    tax_id: int,
    organism_name: str,
    normalized: dict,
    duplicate_of: str = "",
) -> GenomeUploadRecord:
    """Build the record from a successful :func:`normalize_genome_upload`
    result (the normalized dict carries filename/format/sha256/size)."""
    return GenomeUploadRecord(
        upload_id=upload_id,
        isolate_id=isolate_id,
        tax_id=tax_id,
        organism_name=organism_name,
        filename=normalized["filename"],
        file_format=normalized["format"],
        size_bytes=normalized["size_bytes"],
        sha256=normalized["sha256"],
        uploaded_at=datetime.now(timezone.utc).isoformat(),
        parser_version=normalized["parser_version"],
        summary={
            k: v for k, v in normalized.items()
            if k not in {"filename", "sha256", "size_bytes", "parser_version"}
        },
        duplicate_of=duplicate_of,
    )
