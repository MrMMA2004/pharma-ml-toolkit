#!/usr/bin/env python3
"""r781 fix-up — re-execute ONLY complete_ml_workflow at 1.2.314 with
PYTHONWARNINGS=ignore (the venv's sklearn ConvergenceWarning/FutureWarning
stderr lines embed the /home/z/.venv site-packages path, which the archive's
leak scan honestly rejects; the shipped 1.2.313 notebook carried no warning
outputs either — outputs stay execution-real, warnings simply not routed
into stderr streams)."""
from __future__ import annotations

import os
import shutil
import time
from pathlib import Path

import nbformat
from nbclient import NotebookClient

EXAMPLES = Path("/home/z/my-project/pharma-ml-toolkit/examples")
WORK = Path("/tmp/nbwork_r781fix")
NAME = "complete_ml_workflow"

os.environ["PYTHONWARNINGS"] = "ignore"

WORK.mkdir(parents=True, exist_ok=True)
src = EXAMPLES / f"{NAME}.ipynb"
work_nb = WORK / f"{NAME}.ipynb"
shutil.copy2(src, work_nb)
shutil.copytree(EXAMPLES / "data", WORK / "data", dirs_exist_ok=True)
nb = nbformat.read(work_nb, as_version=4)
started = time.monotonic()
client = NotebookClient(
    nb, timeout=600, kernel_name="python3", allow_errors=False,
    resources={"metadata": {"path": str(WORK)}},
)
client.execute()
nbformat.write(nb, src)
seconds = time.monotonic() - started
leak = False
prints_version = False
for cell in nb.cells:
    for out in cell.get("outputs", []):
        text = ""
        if out.output_type == "stream":
            text = out.get("text", "")
        elif out.output_type in ("execute_result", "display_data"):
            text = out.get("data", {}).get("text/plain", "")
        if "/home/z/" in text:
            leak = True
        if "1.2.314" in text:
            prints_version = True
print(f"[{'OK' if not leak else 'LEAK'}] {NAME}: {seconds:.0f}s, "
      f"prints_1.2.314={prints_version}, home_leak={leak}")
