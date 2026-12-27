"""Runtime probe: one real HTTP request per OpenAPI operation.

Starts the real backend (`python -m pharmaml.api`) on a loopback socket,
reads the PHARMAML-READY handshake, seeds a dataset (and a trained model
through the sync training lane), then sends one request per operation
from contracts/openapi.json and records:

* the status code and the error detail,
* the response's top-level keys vs the contract's 200 schema,
* the fields the frontend service clients read that the response lacks.

Destructive (DELETE) operations run last. Rows that answered 404 for an
unknown id are retried once with ids harvested from earlier responses.

Run: python3 tools/runtime_probe.py            (writes the JSON + Markdown
                                                reports into scratch/)
     python3 tools/runtime_probe.py --fail-on-5xx   (exit 1 on any 500)

The Markdown report is GENERATED from the same run's JSON (the
hand-maintained copy drifted from the probe once already); the JSON is
the single source.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
SPEC = json.loads((ROOT / "contracts" / "openapi.json").read_text())
SCHEMAS = SPEC["components"]["schemas"]
EXAMPLES = ROOT / "examples" / "data"
SERVICES = ROOT / "frontend" / "src" / "services"
CALL_TIMEOUT = 90.0

SMILE_POOL = ["CCO", "c1ccccc1", "CC(=O)O", "CCO", "c1ccccc1O", "CCN(CC)CC"]

IDS = {
    "dataset_id": "unknown-dataset",
    "model_id": "unknown-model",
    "job_id": "unknown-job",
    "run_id": "unknown-run",
    "artifact_id": "unknown-artifact",
    "prior_id": "unknown-prior",
    "isolate_id": "unknown-isolate",
    "campaign_id": "unknown-campaign",
    "sample_id": "unknown-sample",
    "key": "probe.key",
    "column": "pIC50",
    "tax_id": "562",
    "capability_id": "health",
    "target": "pIC50",
}

NAMED = {
    "smiles": "CCO",
    "smiles_column": "SMILES",
    "smiles_col": "SMILES",
    "column": "pIC50",
    "value_column": "pIC50",
    "target": "pIC50",
    "target_column": "pIC50",
    "pdb_path": str(EXAMPLES / "lysozyme_1aki.pdb"),
    "receptor_path": str(EXAMPLES / "lysozyme_1aki.pdb"),
    "receptor": str(EXAMPLES / "lysozyme_1aki.pdb"),
    "ligand_path": str(EXAMPLES / "contacts_demo_ligand.pdbqt"),
    "path": str(EXAMPLES / "qsar_regression.csv"),
    "file_path": str(EXAMPLES / "qsar_regression.csv"),
    "file": str(EXAMPLES / "qsar_smiles.csv"),
    "model": "ridge",
    "model_name": "ridge",
    "algorithm": "ridge",
    "estimator": "ridge",
    "task": "regression",
    "mode": "sync",
    "method": "morgan",
    "fingerprint": "morgan",
    "name": "ridge",
    "distribution": "normal",
    "dist": "normal",
    "domain": "physicochemical",
    "unit": "nM",
    "family": "ast-heatmap",
    "kind": "scatter",
    "color": "tab:blue",
}

# Operations that would destroy the shared seed run in the last phase.
DEFERRED_TOKENS = ("bulk-delete", "bulk-restore")


# ---------------------------------------------------------------- schema ---
def deref(node):
    seen = 0
    while isinstance(node, dict) and "$ref" in node and seen < 20:
        node = SCHEMAS[node["$ref"].rsplit("/", 1)[-1]]
        seen += 1
    return node


def props_of(schema):
    schema = deref(schema) or {}
    props = dict(schema.get("properties") or {})
    for part in schema.get("allOf") or []:
        props.update(props_of(part))
    return props


def response_schema(op):
    for code in ("200", "201", "202"):
        node = (op.get("responses") or {}).get(code)
        if not node:
            continue
        for media, body in ((deref(node) or {}).get("content") or {}).items():
            if media.startswith("application/json"):
                return deref(body.get("schema"))
    return None


def expected_keys(schema, depth=0):
    schema = deref(schema) or {}
    if depth < 3 and (schema.get("type") == "array" or "items" in schema):
        return expected_keys(schema.get("items") or {}, depth + 1)
    return set(props_of(schema))


def first_alternative(pattern: str) -> str | None:
    match = re.match(r"^\^?\(([^)]*)\)", pattern or "")
    if match:
        return match.group(1).split("|")[0]
    match = re.match(r"^\^([A-Za-z0-9_.+-]+)\$", pattern or "")
    return match.group(1) if match else None


# ------------------------------------------------------------- payloads ---
def sample(schema, name="", depth=0):
    schema = deref(schema) or {}
    if not schema or depth > 10:
        return None
    if "allOf" in schema:
        merged = {"type": "object", "properties": {}, "required": []}
        for part in schema["allOf"]:
            part = deref(part) or {}
            merged["properties"].update(part.get("properties") or {})
            merged["required"].extend(part.get("required") or [])
        return sample(merged, name, depth + 1)
    for combinator in ("oneOf", "anyOf"):
        if combinator in schema:
            options = [
                o for o in schema[combinator]
                if (deref(o) or {}).get("type") != "null"
            ]
            if not options:
                return None
            return sample(options[0], name, depth + 1)
    if "const" in schema:
        return schema["const"]
    if schema.get("enum"):
        options = schema["enum"]
        if "mode" in name.lower() and "sync" in options:
            return "sync"
        return options[0]
    if schema.get("default") is not None:
        return schema["default"]
    if "example" in schema:
        return schema["example"]

    stype = schema.get("type")
    lowered = name.lower()
    if stype is None:
        stype = "object" if "properties" in schema else "string"

    if stype == "array":
        count = max(int(schema.get("minItems") or 1), 1)
        if any(token in lowered for token in ("smiles", "molecule", "corpus", "sequence")):
            return SMILE_POOL * 2 if count > 5 else SMILE_POOL[: max(count, 3)]
        item = sample(schema.get("items") or {}, name, depth + 1)
        if isinstance(item, (int, float)) and not isinstance(item, bool):
            numberish = ("time", "conc", "value", "x", "y", "pred", "obs", "eta", "iwres", "count")
            if any(token in lowered for token in numberish):
                count = max(count, 3)
                return [round(0.5 + 0.25 * i, 3) for i in range(count)]
        return [item for _ in range(count)]

    if stype == "object":
        props = props_of(schema)
        required = list(schema.get("required") or [])
        out = {}
        for prop_name, prop_schema in props.items():
            prop_deref = deref(prop_schema) or {}
            if prop_name not in required:
                if prop_name.endswith("_id") or prop_name in (
                    "config", "params", "task",
                ):
                    continue
                if prop_deref.get("type") == "null":
                    continue
            value = sample(prop_schema, prop_name, depth + 1)
            if value is not None:
                out[prop_name] = value
        # exactly-one lanes: keep the first source, never both
        if "t_half" in out and "ke" in out:
            out.pop("ke")
        if "traces" in out and "dataset_id" in out:
            out.pop("dataset_id")
        min_props = int(schema.get("minProperties") or 0)
        while len(out) < min_props:
            out[f"probe_{len(out)}"] = 1
        return out

    if lowered in NAMED:
        return NAMED[lowered]
    if lowered in IDS:
        return IDS[lowered]

    if stype == "string":
        pattern = schema.get("pattern")
        if pattern:
            alternative = first_alternative(pattern)
            if alternative:
                return alternative
        if "smiles" in lowered:
            return "CCO"
        fmt = schema.get("format")
        if fmt == "date-time":
            return "2024-01-01T00:00:00Z"
        if fmt == "date":
            return "2024-01-01"
        if lowered.endswith("_id") or lowered == "id":
            return IDS.get(lowered, "unknown-id")
        if "label" in lowered or "title" in lowered:
            return "probe"
        if "sequence" in lowered or "peptide" in lowered:
            return "MKTAYIAKQRQISFVKSHFSRQDILDLWIYHTQGYFP"
        return "probe"
    if stype in ("integer", "number"):
        return int(schema.get("minimum") or 1) if isinstance(schema.get("minimum"), (int, float)) else 1
    if stype == "boolean":
        return False
    return None


def build_request(method, path, op):
    url = path
    query = {}
    for param in op.get("parameters") or []:
        param = deref(param) or {}
        where = param.get("in")
        pname = param.get("name", "")
        if where == "path":
            url = url.replace("{" + pname + "}", str(sample(param.get("schema") or {}, pname)))
        elif where == "query" and param.get("required"):
            query[pname] = sample(param.get("schema") or {}, pname)

    content = ((op.get("requestBody") or {}).get("content") or {})
    if not content:
        return url, query, None, None, None
    media, spec = next(iter(content.items()))
    payload = sample(deref(spec.get("schema")) or {})
    if media.startswith("multipart/form-data"):
        data, files = {}, {}
        for key, value in (payload or {}).items():
            if value is None:
                files[key] = (
                    "qsar_regression.csv",
                    (EXAMPLES / "qsar_regression.csv").read_bytes(),
                    "text/csv",
                )
            else:
                data[key] = str(value)
        if "file" not in files:
            files["file"] = (
                "qsar_regression.csv",
                (EXAMPLES / "qsar_regression.csv").read_bytes(),
                "text/csv",
            )
        return url, query, None, files, data
    if method == "POST" and path == "/api/v1/ml/train" and isinstance(payload, dict):
        payload["mode"] = "sync"
        payload["tune"] = False
        payload["cv"] = 2
    return url, query, payload, None, None


# ------------------------------------------------------- frontend fields ---
METHOD_RE = re.compile(r"async\s+([A-Za-z0-9_]+)\s*\([^)]*\)\s*:\s*Promise", re.DOTALL)
FUNCTION_RE = re.compile(r"(?:export\s+)?function\s+([A-Za-z0-9_]+)\s*\(")
PATH_RE = re.compile(r'"((?:/api/v1/)[^"`$]*?)(?:\$\{|\?|")')
READ_RE = re.compile(
    r'\b(?:r|raw|data|payload|response|result|view)\["([A-Za-z_][A-Za-z0-9_]*)"\]'
)


def block(text: str, start: int) -> str:
    """The brace-balanced body that starts at or after ``start``."""
    index = text.find("{", start)
    if index < 0:
        return ""
    depth = 0
    for position in range(index, len(text)):
        if text[position] == "{":
            depth += 1
        elif text[position] == "}":
            depth -= 1
            if depth == 0:
                return text[index + 1:position]
    return text[index + 1:]


def frontend_reads():
    """Normalised API path -> raw response keys the client reads.

    Each client method's body names the path it requests and reads keys
    off the response (``raw["dataset_id"]``); module-level ``parse*``
    helpers the method calls contribute their reads too.  Interface
    fields are not used: the clients transform snake_case payloads into
    camelCase view models, so only the raw key reads describe the wire
    shape (the contract's success schemas are open objects).
    """
    reads: dict[str, set[str]] = {}
    for file in SERVICES.rglob("*.ts"):
        text = file.read_text(encoding="utf-8", errors="ignore")
        helpers = {
            m.group(1): set(READ_RE.findall(block(text, m.end() - 1)))
            for m in FUNCTION_RE.finditer(text)
        }
        spans = list(METHOD_RE.finditer(text))
        for i, match in enumerate(spans):
            end = spans[i + 1].start() if i + 1 < len(spans) else len(text)
            body = text[match.start():end]
            fields = set(READ_RE.findall(body))
            for helper, helper_fields in helpers.items():
                if re.search(r"\b" + helper + r"\(", body):
                    fields |= helper_fields
            if not fields:
                continue
            for raw in PATH_RE.findall(body):
                reads.setdefault(raw.rstrip("/") or "/", set()).update(fields)
    return reads


def response_keys(payload, depth=0):
    """Every object key in the payload tree (bounded depth).

    The clients read through envelopes (``raw["designs"][name][...]``,
    ``raw["dataset"]["dataset_id"]``), so a key counts as present when
    the payload carries it at any nesting level.
    """
    keys: set[str] = set()
    if depth > 6:
        return keys
    if isinstance(payload, dict):
        keys |= set(payload)
        for value in payload.values():
            keys |= response_keys(value, depth + 1)
    elif isinstance(payload, list):
        for item in payload[:3]:
            keys |= response_keys(item, depth + 1)
    return keys


def normalise(path: str) -> str:
    return re.sub(r"\{[^}]+\}", "*", path).rstrip("/") or "/"


# ---------------------------------------------------------------- server ---
def start_server(sidecar_executable: Path | None = None):
    """Start the source backend or an exact frozen Windows sidecar."""
    env = dict(os.environ, PYTHONPATH=str(ROOT / "src"), PYTHONDONTWRITEBYTECODE="1")
    env["PHARMAML_STUDIO_DATA"] = tempfile.mkdtemp(prefix="pmprobe-")
    log_path = Path(tempfile.gettempdir()) / f"pharmaml-runtime-probe-{os.getpid()}.err"
    log = log_path.open("wb")
    if sidecar_executable is None:
        command = [sys.executable, "-m", "pharmaml.api"]
        working_directory = ROOT
    else:
        sidecar_executable = sidecar_executable.resolve()
        if not sidecar_executable.is_file():
            log.close()
            raise FileNotFoundError(f"frozen sidecar not found: {sidecar_executable}")
        command = [str(sidecar_executable)]
        working_directory = sidecar_executable.parent
    try:
        proc = subprocess.Popen(
            command,
            cwd=str(working_directory), env=env,
            stdout=subprocess.PIPE, stderr=log,
        )
        line = proc.stdout.readline().decode("utf-8", "replace").strip()
        if not line.startswith("PHARMAML-READY"):
            proc.kill()
            proc.wait(timeout=10)
            log.close()
            raise SystemExit(
                "no handshake: " + line[:300] + f"\\nsee {log_path}"
            )
        return proc, json.loads(line.split(" ", 1)[1]), log
    except Exception:
        log.close()
        raise


def harvest(payload, into):
    if isinstance(payload, dict):
        for key, value in payload.items():
            if isinstance(value, str) and value and (key.endswith("_id") or key == "id"):
                into.setdefault(key, value)
            else:
                harvest(value, into)
    elif isinstance(payload, list):
        for item in payload[:3]:
            harvest(item, into)


def main(fail_on_5xx: bool = False, sidecar_executable: Path | None = None):
    proc, hs, log = start_server(sidecar_executable)
    base = f"http://127.0.0.1:{hs['port']}"
    headers = {"X-Session-Token": hs["token"]}
    reads = frontend_reads()
    rows: list[dict] = []
    ids: dict[str, str] = {}
    weak_ids: dict[str, str] = {}

    def call(method, path, op):
        url, query, body, files, data = build_request(method, path, op)
        started = time.perf_counter()
        try:
            response = client.request(
                method, url, params=query, json=body, files=files, data=data
            )
            ms = round((time.perf_counter() - started) * 1000)
        except Exception as exc:  # noqa: BLE001
            return {
                "method": method, "path": url, "operationId": op.get("operationId"),
                "status": None, "ms": None, "error": str(exc)[:300],
            }, None

        parsed, raw = None, None
        if response.status_code < 400:
            try:
                raw = response.json()
                parsed = raw
            except Exception:  # noqa: BLE001
                parsed = None
        keys = response_keys(parsed)
        expect = expected_keys(response_schema(op)) if parsed is not None else set()
        front = reads.get(normalise(path), set())
        row = {
            "method": method, "path": url, "operationId": op.get("operationId"),
            "status": response.status_code, "ms": ms,
            "json": parsed is not None,
            "expected": len(expect),
            "missing": sorted(expect - keys),
            "front_missing": sorted(front - keys),
            "front_fields": len(front),
            "content_type": response.headers.get("content-type", ""),
        }
        if response.status_code >= 400:
            row["error"] = response.text[:400].replace("\n", " ")
        if raw is not None:
            harvest(raw, ids if method in ("POST", "PUT") else weak_ids)
        return row, raw

    try:
        with httpx.Client(base_url=base, headers=headers, timeout=CALL_TIMEOUT) as client:
            # seed: two real datasets through the real multipart route --
            doomed_id = "unknown-dataset"
            # one is the shared working set, one is the deletion subject
            for label in ("main", "doomed"):
                with (EXAMPLES / "qsar_regression.csv").open("rb") as fh:
                    seeded = client.post(
                        "/api/v1/datasets",
                        files={"file": ("qsar_regression.csv", fh, "text/csv")},
                        data={"target": "pIC50", "task": "regression", "mode": "sync"},
                    )
                if seeded.status_code < 300:
                    dataset = seeded.json().get("dataset") or {}
                    print(f"seeded {label} dataset", dataset.get("dataset_id"),
                          dataset.get("shape"))
                    if label == "main" and dataset.get("dataset_id"):
                        ids["dataset_id"] = dataset["dataset_id"]
                        IDS["dataset_id"] = dataset["dataset_id"]
                    if label == "doomed" and dataset.get("dataset_id"):
                        doomed_id = dataset["dataset_id"]
                else:
                    print(f"seed {label} failed", seeded.status_code, seeded.text[:200])

            # The shutdown operation is verified separately by verify_sidecar.py.
            # Calling it inside this session would stop the server before later routes run.
            operations = [
                (method.upper(), path, op)
                for path, methods in SPEC["paths"].items()
                for method, op in methods.items()
                if method.lower() != "delete"
                and path != "/api/v1/system/shutdown"
                and not any(token in path for token in DEFERRED_TOKENS)
            ]
            deletes = [
                (method.upper(), path, op)
                for path, methods in SPEC["paths"].items()
                for method, op in methods.items()
                if method.lower() == "delete"
            ]

            for method, path, op in operations:
                row, _ = call(method, path, op)
                rows.append(row)
                IDS.update({k: v for k, v in ids.items() if k in IDS})
                print(f"{row.get('status')} {method:6} {path}"[:160])

            # retry the unknown-id 404s now that real ids are harvested
            retry = [r for r in rows if r.get("status") == 404]
            for row in retry:
                match = next(
                    (o for m, p, o in operations
                     if o.get("operationId") == row["operationId"]), None
                )
                if match is None:
                    continue
                fresh, _ = call(row["method"], row["path"], match)
                if fresh.get("status") not in (404, None):
                    rows[rows.index(row)] = fresh
                    print(f"retry {fresh.get('status')} {row['method']} {row['path']}"[:160])

            # destructive phase: the shared dataset must stay alive for
            # the reads above, so the deletions target the doomed copy
            kept = IDS.get("dataset_id")
            IDS["dataset_id"] = doomed_id
            destructive = [
                (method, path, op)
                for path, methods in SPEC["paths"].items()
                for method, op in methods.items()
                if any(token in path for token in DEFERRED_TOKENS)
            ] + deletes
            for method, path, op in destructive:
                row, _ = call(method.upper(), path, op)
                rows.append(row)
                print(f"{row.get('status')} {method} {path}"[:160])
            if kept:
                IDS["dataset_id"] = kept
    finally:
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=10)
        log.close()

    safe_handshake = {key: value for key, value in hs.items() if key != "token"}
    safe_handshake["token"] = "<redacted>"
    report = {"handshake": safe_handshake, "ids": ids, "rows": rows}
    out_dir = ROOT / "scratch"
    out_dir.mkdir(exist_ok=True)
    out = out_dir / "runtime_probe_report.json"
    out.write_text(json.dumps(report, indent=1))
    md = out_dir / "runtime_probe_report.md"
    md.write_text(render_markdown(report), encoding="utf-8")

    counts: dict[str, int] = {}
    for row in rows:
        key = str(row.get("status")) if row.get("status") else "EXC"
        counts[key] = counts.get(key, 0) + 1
    print("\nstatus counts:", dict(sorted(counts.items())))
    print("rows:", len(rows), "->", out, "+", md)

    server_errors = [row for row in rows if (row.get("status") or 0) >= 500]
    request_errors = [row for row in rows if row.get("status") is None]
    if server_errors:
        print(f"\n{len(server_errors)} route(s) answered 5xx:")
        for row in server_errors:
            print(f"  {row['status']} {row['method']} {row['path']}")
    if request_errors:
        print(f"\n{len(request_errors)} route(s) did not return an HTTP response:")
        for row in request_errors:
            print(f"  EXC {row['method']} {row['path']}: {row.get('error', '')}")
    if fail_on_5xx and (server_errors or request_errors):
        raise SystemExit(1)


# ------------------------------------------------------------- reporting ---
def _table(rows: list[dict]) -> str:
    lines = [
        "| # | method | route | status | missing contract keys | frontend reads missing |",
        "|---|---|---|---|---|---|",
    ]
    for position, row in enumerate(rows, 1):
        status = row.get("status") if row.get("status") else "EXC"
        missing = ", ".join(row.get("missing") or []) or "—"
        front = ", ".join(row.get("front_missing") or []) or "—"
        lines.append(
            f"| {position} | {row.get('method')} | `{row.get('path')}` | "
            f"{status} | {missing} | {front} |"
        )
    return "\n".join(lines)


def render_markdown(report: dict) -> str:
    """Summarise the JSON rows as Markdown (counts first, then tables)."""
    rows = report["rows"]
    counts: dict[str, int] = {}
    for row in rows:
        key = str(row.get("status")) if row.get("status") else "EXC"
        counts[key] = counts.get(key, 0) + 1
    ordered = dict(sorted(counts.items(), key=lambda item: item[0]))

    out = [
        "# Runtime probe report",
        "",
        "Generated by `tools/runtime_probe.py` from",
        "`scratch/runtime_probe_report.json`; do not edit by hand.",
        "",
        f"Operations probed: **{len(rows)}**",
        "",
        "## Status counts",
        "",
        "| status | routes |",
        "|---|---|",
    ]
    out += [f"| {status} | {count} |" for status, count in ordered.items()]

    sections = [
        ("5xx server errors", lambda r: (r.get("status") or 0) >= 500),
        ("Exceptions raised before a response", lambda r: not r.get("status")),
        ("4xx answers", lambda r: 400 <= (r.get("status") or 0) < 500),
        ("2xx answers", lambda r: 200 <= (r.get("status") or 0) < 300),
    ]
    used: set[int] = set()
    for title, predicate in sections:
        chosen = [
            (position, row) for position, row in enumerate(rows)
            if position not in used and predicate(row)
        ]
        if not chosen:
            out += ["", f"## {title}", "", "None."]
            continue
        used.update(position for position, _ in chosen)
        out += ["", f"## {title}", "", _table([row for _, row in chosen])]

    rest = [row for position, row in enumerate(rows) if position not in used]
    if rest:
        out += ["", "## Other answers", "", _table(rest)]
    return "\n".join(out) + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--fail-on-5xx",
        action="store_true",
        help="exit 1 when any route answers 5xx or fails to return an HTTP response (CI gate)",
    )
    parser.add_argument(
        "--sidecar",
        type=Path,
        help="probe this frozen pharmaml-backend executable instead of python -m pharmaml.api",
    )
    args = parser.parse_args()
    main(args.fail_on_5xx, args.sidecar)
