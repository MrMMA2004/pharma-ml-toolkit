"""Safe, archive-scoped campaign file utilities.

The API never accepts a host path. Users upload a ZIP, the route validates and
extracts it into an isolated temporary directory, and all mutating operations
change only that disposable copy. Executed results are returned as a new,
registered archive artifact; the uploaded source remains untouched.
"""
from __future__ import annotations

import io
import json
import os
import re
import stat
import tempfile
import zipfile
from pathlib import Path, PurePosixPath
from typing import Any, Literal

import pandas as pd
from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile

from pharmaml.docking.campaign import (
    cleanup_tree,
    collect_files,
    delete_named_files,
    distribute_files,
    list_file_names,
    reindex_by_number,
)
from pharmaml.exceptions import DataValidationError, DockingError

router = APIRouter(prefix="/docking", tags=["docking"])

MAX_ARCHIVE_BYTES = 50 * 1024 * 1024
MAX_ARCHIVE_MEMBERS = 5_000
MAX_ARCHIVE_UNPACKED_BYTES = 250 * 1024 * 1024
MAX_ARCHIVE_MEMBER_BYTES = 100 * 1024 * 1024
MAX_ARCHIVE_OUTPUT_MEMBERS = 10_000
MAX_CAMPAIGN_COPIES = 10_000
MAX_PREVIEW_ROWS = 100
OPERATIONS = {"collect", "list", "distribute", "delete_named", "cleanup", "reindex"}


def _safe_member_name(raw: str) -> PurePosixPath:
    if not raw or "\x00" in raw or "\\" in raw or raw.startswith("/"):
        raise ValueError(f"Unsafe archive member path: {raw!r}")
    if re.match(r"^[A-Za-z]:", raw):
        raise ValueError(f"Drive-qualified archive paths are not allowed: {raw!r}")
    path = PurePosixPath(raw)
    if path.is_absolute() or any(part in {"", ".", ".."} for part in path.parts):
        raise ValueError(f"Unsafe archive member path: {raw!r}")
    if any(":" in part for part in path.parts):
        raise ValueError(f"Colon characters are not allowed in archive paths: {raw!r}")
    if any(part.endswith((" ", ".")) for part in path.parts):
        raise ValueError(f"Windows-ambiguous archive path: {raw!r}")
    devices = {"CON", "PRN", "AUX", "NUL", *(f"COM{i}" for i in range(1, 10)), *(f"LPT{i}" for i in range(1, 10))}
    if any(part.split(".", 1)[0].upper() in devices for part in path.parts):
        raise ValueError(f"Windows device names are not allowed: {raw!r}")
    return path


def _extract_validated_archive(payload: bytes, root: Path) -> int:
    try:
        archive = zipfile.ZipFile(io.BytesIO(payload))
    except (zipfile.BadZipFile, OSError) as exc:
        raise ValueError("The selected file is not a valid ZIP archive.") from exc

    with archive:
        members = archive.infolist()
        if not members:
            raise ValueError("The uploaded ZIP archive is empty.")
        if len(members) > MAX_ARCHIVE_MEMBERS:
            raise ValueError(f"ZIP archives are limited to {MAX_ARCHIVE_MEMBERS:,} entries.")
        declared_total = 0
        seen: set[str] = set()
        validated: list[tuple[zipfile.ZipInfo, Path, bool]] = []
        for info in members:
            relative = _safe_member_name(info.filename.rstrip("/") if info.is_dir() else info.filename)
            key = relative.as_posix().casefold()
            if key in seen:
                raise ValueError(f"Duplicate or case-colliding ZIP path: {info.filename!r}")
            seen.add(key)
            if info.flag_bits & 0x1:
                raise ValueError("Encrypted ZIP entries are not supported.")
            if info.file_size > MAX_ARCHIVE_MEMBER_BYTES:
                raise ValueError(f"ZIP member exceeds the {MAX_ARCHIVE_MEMBER_BYTES // (1024 * 1024)} MB per-file limit.")
            declared_total += info.file_size
            if declared_total > MAX_ARCHIVE_UNPACKED_BYTES:
                raise ValueError("The uncompressed ZIP contents exceed the 250 MB safety limit.")
            if info.file_size and info.compress_size == 0:
                raise ValueError("The ZIP archive contains an invalid compressed entry.")
            if info.compress_size and info.file_size / info.compress_size > 500:
                raise ValueError("The ZIP archive contains a suspicious compression ratio.")
            mode = (info.external_attr >> 16) & 0xFFFF
            file_type = stat.S_IFMT(mode)
            if file_type == stat.S_IFLNK or file_type not in (0, stat.S_IFREG, stat.S_IFDIR):
                raise ValueError("Symlinks and special filesystem entries are not allowed in campaign archives.")
            destination = root.joinpath(*relative.parts)
            if root.resolve() not in destination.resolve().parents and destination.resolve() != root.resolve():
                raise ValueError(f"ZIP member escapes the temporary extraction root: {info.filename!r}")
            validated.append((info, destination, info.is_dir()))

        actual_total = 0
        extracted = 0
        for info, destination, is_directory in validated:
            if is_directory:
                destination.mkdir(parents=True, exist_ok=True)
                continue
            destination.parent.mkdir(parents=True, exist_ok=True)
            written = 0
            with archive.open(info, "r") as source, destination.open("xb") as target:
                while True:
                    chunk = source.read(1024 * 1024)
                    if not chunk:
                        break
                    written += len(chunk)
                    actual_total += len(chunk)
                    if written > MAX_ARCHIVE_MEMBER_BYTES or actual_total > MAX_ARCHIVE_UNPACKED_BYTES:
                        raise ValueError("The ZIP expanded beyond its declared safety limits.")
                    target.write(chunk)
            if written != info.file_size:
                raise ValueError(f"ZIP member size mismatch for {info.filename!r}.")
            extracted += 1
    return extracted


def _inside(root: Path, value: str | None, *, label: str, must_exist: bool = True) -> Path:
    raw = (value or ".").strip()
    if raw in {"", "."}:
        candidate = root.resolve()
    else:
        relative = _safe_member_name(raw)
        candidate = root.joinpath(*relative.parts).resolve()
    # r785 heal (the Windows lane): resolve BOTH sides through os.path.realpath
    # so the containment check compares canonical long paths. On the Windows
    # runner %TEMP% carries the 8.3 short form (C:\Users\RUNNER~1\...) while
    # Path.resolve() of the joined candidate expands it (C:\Users\runneradmin\...),
    # so the parents-membership check saw two spellings of the same directory and
    # refused every in-archive source ("is not in the subpath of"). realpath
    # canonicalizes short names + case on both sides; the check stays byte-identical
    # on POSIX where realpath is the same normalisation resolve already applies.
    root_real = Path(os.path.realpath(root))
    candidate_real = Path(os.path.realpath(candidate))
    if root_real not in candidate_real.parents and candidate_real != root_real:
        raise ValueError(f"{label} must remain inside the uploaded archive.")
    if must_exist and not candidate.exists():
        raise ValueError(f"{label} does not exist in the uploaded archive: {raw}")
    return candidate_real


def _portable_frame(frame: pd.DataFrame, root: Path) -> pd.DataFrame:
    """Replace temporary absolute paths in reports with archive-relative paths."""
    result = frame.copy()
    root_resolved = root.resolve()
    for column in result.columns:
        if result[column].dtype != object:
            continue
        def _relative(value: Any) -> Any:
            if isinstance(value, Path):
                candidate = value
            elif isinstance(value, str) and Path(value).is_absolute():
                candidate = Path(value)
            else:
                return value
            try:
                return candidate.resolve().relative_to(root_resolved).as_posix()
            except (OSError, ValueError):
                return candidate.name
        result[column] = result[column].map(_relative)
    return result


def _rows(frame: pd.DataFrame, root: Path) -> tuple[list[dict[str, Any]], bool]:
    portable = _portable_frame(frame, root)
    sample = portable.head(MAX_PREVIEW_ROWS).copy()
    rows: list[dict[str, Any]] = []
    for raw in sample.to_dict(orient="records"):
        row: dict[str, Any] = {}
        for key, value in raw.items():
            if isinstance(value, Path):
                row[str(key)] = value.name
            elif pd.isna(value) if not isinstance(value, (list, dict, tuple)) else False:
                row[str(key)] = None
            elif hasattr(value, "item"):
                row[str(key)] = value.item()
            else:
                row[str(key)] = value
        rows.append(row)
    return rows, len(portable) > len(rows)


def _archive_bytes(root: Path) -> bytes:
    files = sorted(path for path in root.rglob("*") if path.is_file())
    if len(files) > MAX_ARCHIVE_OUTPUT_MEMBERS:
        raise ValueError(
            f"The generated ZIP exceeds the {MAX_ARCHIVE_OUTPUT_MEMBERS:,}-file output limit."
        )
    unpacked_bytes = sum(path.stat().st_size for path in files)
    if unpacked_bytes > MAX_ARCHIVE_UNPACKED_BYTES:
        raise ValueError("The generated ZIP exceeds the 250 MB uncompressed output limit.")
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for path in files:
            archive.write(path, path.relative_to(root).as_posix())
    payload = buffer.getvalue()
    if len(payload) > MAX_ARCHIVE_BYTES:
        raise ValueError("The generated ZIP exceeds the 50 MB download limit.")
    return payload


def _execute_campaign_operation(root: Path, operation: str, options: dict[str, Any], action: str) -> dict[str, Any]:
    execute = action == "execute"
    report_rows: list[dict[str, Any]] = []
    summary = ""
    metrics: dict[str, Any] = {}

    if operation == "collect":
        filename = options.get("filename", "r.dlg")
        pattern = options.get("pattern")
        if filename is not None and (not isinstance(filename, str) or len(filename) > 255 or "/" in filename or "\\" in filename):
            raise ValueError("Collect filename must be a single filename or null.")
        if pattern is not None and (not isinstance(pattern, str) or len(pattern) > 256):
            raise ValueError("Collect pattern must be a regular expression of at most 256 characters.")
        out_dir = root / "campaign-tools-output" / "collected"
        frame = collect_files(
            root,
            filename=filename,
            pattern=pattern,
            out_dir=out_dir,
            rename_by_folder=bool(options.get("rename_by_folder", True)),
            dry_run=not execute,
        )
        rows, truncated = _rows(frame, root)
        report_rows = rows
        summary = f"{len(frame):,} matching file(s) {'copied' if execute else 'ready to collect'}."
        metrics = {"matched_files": len(frame), "truncated": truncated}
        if execute:
            report_dir = root / "campaign-tools-output" / "reports"
            report_dir.mkdir(parents=True, exist_ok=True)
            _portable_frame(frame, root).to_csv(report_dir / "collect-report.csv", index=False)

    elif operation == "list":
        directory = _inside(root, options.get("directory", "."), label="Directory")
        if not directory.is_dir():
            raise ValueError("The selected list directory is not a folder.")
        extension = str(options.get("extension", ".csv"))
        if len(extension) > 16 or "/" in extension or "\\" in extension:
            raise ValueError("Extension must be a short file suffix.")
        names = list_file_names(directory, extension=extension)
        report_rows = [{"name": name} for name in names[:MAX_PREVIEW_ROWS]]
        summary = f"Found {len(names):,} file(s) with extension {extension!r}."
        metrics = {"files": len(names), "truncated": len(names) > len(report_rows)}
        if execute:
            report_dir = root / "campaign-tools-output" / "reports"
            report_dir.mkdir(parents=True, exist_ok=True)
            pd.DataFrame({"name": names}).to_csv(report_dir / "file-names.csv", index=False)

    elif operation == "distribute":
        source_values = options.get("files")
        if not isinstance(source_values, list) or not source_values or len(source_values) > 100:
            raise ValueError("Choose between 1 and 100 source file paths from the uploaded archive.")
        sources = [_inside(root, str(value), label="Distribution source") for value in source_values]
        if any(not source.is_file() for source in sources):
            raise ValueError("Every distribution source must be a file.")
        target = _inside(root, options.get("target_directory", "."), label="Target directory")
        if not target.is_dir():
            raise ValueError("The distribution target must be a folder.")
        subdirs = sorted(path for path in target.iterdir() if path.is_dir())
        overwrite = bool(options.get("overwrite", False))
        planned = [
            {
                "source": source.relative_to(root).as_posix(),
                "destination": (folder / source.name).relative_to(root).as_posix(),
            }
            for source in sources
            for folder in subdirs
            if (
                source.resolve() != (folder / source.name).resolve()
                and (overwrite or not (folder / source.name).exists())
            )
        ]
        if len(planned) > MAX_CAMPAIGN_COPIES:
            raise ValueError(
                f"Distribution is limited to {MAX_CAMPAIGN_COPIES:,} file copies per operation."
            )
        existing_files = [path for path in root.rglob("*") if path.is_file()]
        existing_bytes = sum(path.stat().st_size for path in existing_files)
        planned_bytes = sum(
            source.stat().st_size * sum(1 for row in planned if row["source"] == source.relative_to(root).as_posix())
            for source in sources
        )
        if len(existing_files) + len(planned) > MAX_ARCHIVE_OUTPUT_MEMBERS:
            raise ValueError(
                f"Distribution would exceed the {MAX_ARCHIVE_OUTPUT_MEMBERS:,}-file output archive limit."
            )
        if existing_bytes + planned_bytes > MAX_ARCHIVE_UNPACKED_BYTES:
            raise ValueError(
                "Distribution would exceed the 250 MB uncompressed output limit."
            )
        if execute:
            written = distribute_files(sources, target, overwrite=overwrite)
            summary = f"Distributed {len(written):,} file copy/copies into {len(subdirs):,} subfolder(s)."
            report_rows = [{"destination": path.relative_to(root).as_posix()} for path in written[:MAX_PREVIEW_ROWS]]
            metrics = {"copies": len(written), "subdirectories": len(subdirs), "truncated": len(written) > MAX_PREVIEW_ROWS}
        else:
            summary = f"{len(planned):,} file copy/copies would be written into {len(subdirs):,} subfolder(s)."
            report_rows = planned[:MAX_PREVIEW_ROWS]
            metrics = {"copies": len(planned), "subdirectories": len(subdirs), "truncated": len(planned) > MAX_PREVIEW_ROWS}

    elif operation == "delete_named":
        filename = options.get("filename")
        if not isinstance(filename, str) or not filename.strip() or len(filename) > 255 or filename in {".", ".."} or "/" in filename or "\\" in filename:
            raise ValueError("Delete requires one exact filename, not a path.")
        count = delete_named_files(root, filename.strip(), dry_run=not execute)
        summary = f"{count:,} file(s) {'deleted from the working copy' if execute else 'would be deleted'}."
        metrics = {"matched_files": count, "filename": filename.strip()}

    elif operation == "cleanup":
        keep = options.get("keep", [])
        if not isinstance(keep, list) or len(keep) > 200 or any(not isinstance(name, str) or "/" in name or "\\" in name for name in keep):
            raise ValueError("Keep list must contain at most 200 bare filenames.")
        keep_pattern = options.get("keep_pattern")
        if keep_pattern is not None and (not isinstance(keep_pattern, str) or len(keep_pattern) > 256):
            raise ValueError("Keep pattern must be a regular expression of at most 256 characters.")
        frame = cleanup_tree(
            root,
            keep=set(keep),
            keep_pattern=keep_pattern,
            remove_empty=bool(options.get("remove_empty", False)),
            dry_run=not execute,
        )
        rows, truncated = _rows(frame, root)
        report_rows = rows
        count = len(frame.loc[frame["action"] == "deleted"]) if not frame.empty else 0
        summary = f"{count:,} file(s) {'deleted from the working copy' if execute else 'would be deleted'}; {len(frame):,} action(s) in the report."
        metrics = {"files_to_delete": count, "actions": len(frame), "truncated": truncated}
        if execute:
            report_dir = root / "campaign-tools-output" / "reports"
            report_dir.mkdir(parents=True, exist_ok=True)
            _portable_frame(frame, root).to_csv(report_dir / "cleanup-report.csv", index=False)

    elif operation == "reindex":
        csv_path = _inside(root, options.get("csv_path"), label="CSV input")
        if not csv_path.is_file() or csv_path.suffix.lower() not in {".csv", ".tsv"}:
            raise ValueError("Reindex requires a CSV or TSV file inside the uploaded archive.")
        frame = pd.read_csv(csv_path, sep="\t" if csv_path.suffix.lower() == ".tsv" else ",")
        if len(frame) > 100_000 or frame.shape[0] * frame.shape[1] > 5_000_000:
            raise ValueError("Reindex input is limited to 100,000 rows and 5 million cells.")
        column = options.get("column")
        if not isinstance(column, str) or not column:
            raise ValueError("Choose the column containing ligand identifiers.")
        raw_start = options.get("start", 0)
        raw_stop = options.get("stop", 300)

        def _reindex_bound(value: Any, label: str) -> int:
            if isinstance(value, bool):
                raise TypeError(f"Reindex {label} must be an integer, not a boolean.")
            if isinstance(value, int):
                parsed = value
            elif isinstance(value, str):
                if not re.fullmatch(r"\d+", value.strip()):
                    raise ValueError(
                        f"Reindex {label} must be a non-negative integer."
                    )
                parsed = int(value.strip())
            else:
                raise TypeError(f"Reindex {label} must be an integer.")
            if parsed < 0:
                raise ValueError(f"Reindex {label} must be non-negative.")
            return parsed

        start_value = _reindex_bound(raw_start, "start")
        stop_value = _reindex_bound(raw_stop, "stop")
        position_count = stop_value - start_value + 1
        if position_count <= 0 or position_count > 100_000:
            raise ValueError("Reindex range must contain between 1 and 100,000 positions.")
        if position_count * max(1, frame.shape[1]) > 5_000_000:
            raise ValueError(
                "The reindexed output would exceed the 5-million-cell safety limit."
            )
        raw_pattern = str(options.get("pattern", r"(\d+)"))
        if len(raw_pattern) > 256:
            raise ValueError("Reindex regex is limited to 256 characters.")
        result = reindex_by_number(
            frame,
            column=column,
            start=start_value,
            stop=stop_value,
            pattern=raw_pattern,
        )
        report_rows, truncated = _rows(result.reset_index(), root)
        summary = f"Reindexed {len(frame):,} input row(s) onto {len(result):,} numbered ligand position(s)."
        metrics = {"input_rows": len(frame), "output_rows": len(result), "truncated": truncated}
        if execute:
            report_dir = root / "campaign-tools-output" / "reports"
            report_dir.mkdir(parents=True, exist_ok=True)
            suffix = ".tsv" if csv_path.suffix.lower() == ".tsv" else ".csv"
            result.to_csv(report_dir / f"{csv_path.stem}-reindexed{suffix}", sep="\t" if suffix == ".tsv" else ",")
    else:
        raise ValueError(f"Unsupported campaign file operation: {operation}")

    return {"summary": summary, "rows": report_rows, "metrics": metrics}


@router.post("/campaign-files")
async def campaign_file_tools(
    request: Request,
    file: UploadFile = File(...),
    operation: Literal["collect", "list", "distribute", "delete_named", "cleanup", "reindex"] = Form(...),
    action: Literal["preview", "execute"] = Form("preview"),
    options_json: str = Form("{}"),
) -> dict[str, Any]:
    """Preview or apply a legacy campaign file operation to an uploaded ZIP copy."""
    if operation not in OPERATIONS:
        raise HTTPException(status_code=422, detail="Unsupported campaign file operation.")
    try:
        payload = await file.read(MAX_ARCHIVE_BYTES + 1)
        if not payload:
            raise ValueError("Select a non-empty ZIP campaign archive.")
        if len(payload) > MAX_ARCHIVE_BYTES:
            raise ValueError("Campaign ZIP uploads are limited to 50 MB.")
        if len(options_json.encode("utf-8")) > 64 * 1024:
            raise ValueError("Campaign operation options are limited to 64 KiB.")
        options = json.loads(options_json)
        if not isinstance(options, dict):
            raise TypeError("Operation options must be a JSON object.")
        with tempfile.TemporaryDirectory(prefix="pharmaml-campaign-files-") as tmp:
            root = Path(tmp) / "campaign"
            root.mkdir(parents=True, exist_ok=True)
            # r785 heal #2 (the Windows lane, the RUNNER~1 class): canonicalize
            # the root ONCE through os.path.realpath at creation -- %TEMP% on
            # the Windows runner carries the 8.3 short form (C:\Users\RUNNER~1\...)
            # while Path.resolve() expands it (C:\Users\runneradmin\...), so every
            # later root-relative operation (relative_to, rglob walks, the _inside
            # containment) must see ONE spelling of the same directory.
            root = Path(os.path.realpath(root))
            extracted = _extract_validated_archive(payload, root)
            if extracted == 0:
                raise ValueError("The ZIP archive contains no files.")
            result = _execute_campaign_operation(root, operation, options, action)
            response: dict[str, Any] = {
                "operation": operation,
                "action": action,
                "source_filename": Path(file.filename or "campaign.zip").name,
                "source_bytes": len(payload),
                "extracted_files": extracted,
                **result,
            }
            if action == "execute":
                archive_bytes = _archive_bytes(root)
                record = request.app.state.artifact_store.register(
                    kind="export-bundle",
                    filename=f"campaign-tools-{operation}.zip",
                    content_type="application/zip",
                    data=archive_bytes,
                    meta={
                        "operation": operation,
                        "source_filename": response["source_filename"],
                        "source_bytes": len(payload),
                        "output_bytes": len(archive_bytes),
                        **result["metrics"],
                    },
                    provenance={
                        "workflow": "molecular-docking",
                        "utility": "campaign-file-tools",
                        "operation": operation,
                    },
                )
                response["artifact"] = record.view()
                response["output_bytes"] = len(archive_bytes)
            return response
    except (TypeError, ValueError, json.JSONDecodeError, re.error, DataValidationError, DockingError, OSError, zipfile.BadZipFile) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    finally:
        await file.close()
