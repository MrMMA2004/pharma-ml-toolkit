#!/usr/bin/env python3
"""R460 surgery: chemistry.py register-lane facades (line-range splice)."""
from pathlib import Path

P = Path("/home/z/my-project/pharma-ml-toolkit/src/pharmaml/api/routes/chemistry.py")
lines = P.read_text(encoding="utf-8").splitlines(keepends=True)

# ---- 1. import-block edits (content-based, exact lines) -------------------
out = []
in_std_block = False  # inside the `from pharmaml.chem.standardize import (...)` block
for line in lines:
    s = line.rstrip("\n")
    if in_std_block:
        if s == ")":
            in_std_block = False
        continue  # every member + the close collapses away
    if s == "import tempfile":
        continue  # removed with the three bodies
    if s == "from pathlib import Path":
        continue  # removed with the three bodies
    if s == "from typing import Annotated, Literal, cast":
        out.append("from typing import Annotated, Literal\n")
        continue
    if s == "from pharmaml.chem import descriptors as chem_descriptors":
        continue  # removed with the three bodies
    if s == "from pharmaml.chem.standardize import (":
        in_std_block = True
        continue
    if s == "from pharmaml.data import load_dataset":
        continue  # removed with the three bodies
    out.append(line)
assert not in_std_block
lines = out

# insert the registration import block after the descriptors import block
new_imports = (
    "from pharmaml.application.registration import (\n"
    "    register_family_feature_frame,\n"
    "    register_feature_frame,\n"
    "    standardize_dataset,\n"
    ")\n"
)
joined = "".join(lines)
marker = ")\nfrom pharmaml.chem.csv_standardize import detect_smiles_column\n"
assert marker in joined, "import anchor not found"
joined = joined.replace(marker, ")\n" + new_imports + "from pharmaml.chem.csv_standardize import detect_smiles_column\n", 1)
lines = joined.splitlines(keepends=True)

# ---- 2. locate the three bodies -------------------------------------------
def find(prefix: str) -> int:
    for i, line in enumerate(lines):
        if line.startswith(prefix):
            return i
    raise AssertionError(f"not found: {prefix}")

i_std_one = find("def _standardize_one(")
i_std_body = find("def _standardize_body(")
i_frames = find("def _frames_register_body(")
i_feat = find("def _feature_frames_body(")
assert i_std_one < i_std_body < i_frames < i_feat

# the register-lane block runs from _standardize_one to just before the
# @router.get("/descriptor-catalog") marker
i_after_frames = find('@router.get("/descriptor-catalog")')

# the feature-frames body runs to just before its route marker
i_after_feat = find('@router.post("/feature-frames/register")')

HEADER = '''# ---------------------------------------------------------------------------
# part27 Phase 4 (R460) — the register-lane use cases (standardize,
# frames/register, feature-frames/register) moved to
# ``pharmaml.application.registration`` (the Application layer; ADR:
# docs/ARCHITECTURE/ADR_MODULAR_MONOLITH.md).  The names below are the
# **compatibility facades**: the job-body signatures, the JobManager
# wiring and the public API contract are unchanged.  This adapter layer
# translates the use cases' ``UseCaseCancelled`` into the Job
# Manager's ``CancelledJob`` and builds the progress port that carries
# ``descriptor.progress`` events; auth, validation and DTO policy stay
# at this boundary.
# ---------------------------------------------------------------------------

'''

STD_FACADE = '''def _standardize_body(
    frame: pd.DataFrame,
    dataset_id: str,
    name: str,
    target: str,
    task: str,
    column: str,
    ops: Sequence[str],
    neutralize: bool,
    store: DatasetStore,
    cancel_event=None,
) -> dict:
    """Compatibility facade →
    :func:`pharmaml.application.registration.standardize_dataset`.

    Job body: the real engine per row + the derived registration —
    the orchestration lives in the application layer now.
    """
    try:
        return standardize_dataset(
            frame,
            dataset_id,
            name,
            target,
            task,
            column,
            ops,
            neutralize,
            store,
            cancel_event=cancel_event,
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc


'''

FRAMES_FACADE = '''def _frames_register_body(
    frame: pd.DataFrame,
    dataset_id: str,
    name: str,
    column: str,
    featurization: str,
    descriptor_set: str,
    kind: str,
    radius: int,
    n_bits: int,
    as_counts: bool,
    include_chirality: bool,
    target: str | None,
    task: str | None,
    store: DatasetStore,
    cancel_event=None,
) -> dict:
    """Compatibility facade →
    :func:`pharmaml.application.registration.register_feature_frame`.

    Job body: the real featurization engines + the derived
    registration (DS-3) — the orchestration lives in the application
    layer now.
    """
    try:
        return register_feature_frame(
            frame,
            dataset_id,
            name,
            column,
            featurization,
            descriptor_set,
            kind,
            radius,
            n_bits,
            as_counts,
            include_chirality,
            target,
            task,
            store,
            cancel_event=cancel_event,
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc


'''

FEAT_FACADE = '''def _feature_frames_body(
    frame: pd.DataFrame,
    dataset_id: str,
    name: str,
    column: str,
    families: list[str],
    morgan_radius: int,
    morgan_bits: int,
    as_counts: bool,
    include_chirality: bool,
    n_conformers: int,
    n_jobs: int,
    target: str | None,
    task: str | None,
    store: DatasetStore,
    cancel_event=None,
    job_id: str | None = None,
    manager: JobManager | None = None,
) -> dict:
    """Compatibility facade →
    :func:`pharmaml.application.registration.register_family_feature_frame`.

    Job body: the REAL 20-family engine + the derived registration
    (R433) — the orchestration lives in the application layer now.
    The adapter builds the progress port from the manager/job_id pair
    (the exact condition the pre-migration body checked).
    """
    try:
        return register_family_feature_frame(
            frame,
            dataset_id,
            name,
            column,
            families,
            morgan_radius,
            morgan_bits,
            as_counts,
            include_chirality,
            n_conformers,
            n_jobs,
            target,
            task,
            store,
            cancel_event=cancel_event,
            report_progress=_progress_port(manager, job_id),
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc


'''

# ---- 3. splice the register-lane block (std_one .. before descriptor-catalog)
new_lines = (
    lines[:i_std_one]
    + [HEADER, STD_FACADE, FRAMES_FACADE]
    + lines[i_after_frames:]
)

# ---- 4. splice the feature-frames facade (recompute indices post-splice) ---
joined = "".join(new_lines)
lines = joined.splitlines(keepends=True)

def find2(prefix: str) -> int:
    for i, line in enumerate(lines):
        if line.startswith(prefix):
            return i
    raise AssertionError(f"not found: {prefix}")

i_feat2 = find2("def _feature_frames_body(")
i_after_feat2 = find2('@router.post("/feature-frames/register")')
assert i_feat2 < i_after_feat2
lines = lines[:i_feat2] + [FEAT_FACADE] + lines[i_after_feat2:]

P.write_text("".join(lines), encoding="utf-8")
print("surgery done; new line count:", len(lines))
