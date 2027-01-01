"""Run bundled Windows engines and tiny synthetic Vina + AutoDock4 calculations.

Windows only. No external tools or network access. The toy geometry is not a
biological receptor or meaningful scientific benchmark. The AutoDock4 smoke
executes AutoGrid4 and AutoDock4 on a valid, typed receptor and separately
proves that a raw oxygen type (O) is rejected before the engine is launched.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import re
import subprocess
import tempfile
from pathlib import Path

from pharmaml.docking.preparation import GridBox, write_dpf, write_gpf
from pharmaml.docking.workflow import run_autodock4

ROOT = Path(__file__).resolve().parents[1]
EXPECTED = {
    "vina.exe": "e0c4b2715e0c1a74f6e92d0f3be0328ac97542eafbc111e6b1efad897a73cce5",
    "autogrid4.exe": "797efce687d1ae82df59726461e0e1966b3d8edb0f8b187f982fa1ab0c12da9e",
    "autodock4.exe": "36c0b16c04d7df8e6225737bae65bb04058d1f4c90accfaf2d230dbc913954bf",
}


def atom(serial: int, x: float, y: float, z: float) -> str:
    """One neutral carbon, formatted as an AutoDock PDBQT atom record."""
    return (f"ATOM  {serial:5d}  C   TOY A   1    {x:8.3f}{y:8.3f}{z:8.3f}"
            f"{1.0:6.2f}{0.0:6.2f}    {0.0:6.3f} C\n")


def ad4_atom(
    serial: int,
    x: float,
    y: float,
    z: float,
    atom_type: str = "C",
    charge: float = 0.0,
) -> str:
    """One fixed-width PDBQT atom with an explicit AutoDock4 atom type."""
    element = atom_type[:1]
    atom_name = f" {element:<3s}"
    return (
        f"ATOM  {serial:5d} {atom_name} TOY A   1    "
        f"{x:8.3f}{y:8.3f}{z:8.3f}"
        f"{1.0:6.2f}{0.0:6.2f}    {charge:6.3f} {atom_type}\n"
    )


def run_autodock4_smoke(engines: Path, root: Path) -> None:
    """Run both classic engines and assert the exact raw-'O' guard."""
    valid = root / "autodock4-valid"
    valid.mkdir()
    receptor = valid / "r.pdbqt"
    ligand = valid / "l.pdbqt"
    receptor.write_text(
        "".join(
            ad4_atom(i + 1, *point, atom_type="C")
            for i, point in enumerate(
                [(2, 0, 0), (-2, 0, 0), (0, 2, 0), (0, -2, 0), (0, 0, 2), (0, 0, -2)]
            )
        )
        + ad4_atom(7, 0, 0, 1.5, atom_type="OA", charge=-0.3)
        + "TER\nEND\n",
        encoding="ascii",
    )
    ligand.write_text(
        "ROOT\n"
        + ad4_atom(1, 0, 0, 0, atom_type="C")
        + "ENDROOT\nTORSDOF 0\n",
        encoding="ascii",
    )
    box = GridBox(0.0, 0.0, 0.0, npts=(20, 20, 20), spacing=0.375)
    write_gpf(
        ligand,
        receptor_file=receptor.name,
        box=box,
        output_path=valid / "r.gpf",
    )
    write_dpf(
        ligand,
        receptor_file=receptor.name,
        output_path=valid / "r.dpf",
        ga_run=1,
        ga_pop_size=20,
        ga_num_evals=10000,
        ga_num_generations=100,
        sw_max_its=100,
    )
    result = run_autodock4(
        valid,
        skip_existing=False,
        timeout_s=120,
        engine_dir=engines,
    )
    required_outputs = [
        valid / "r.glg",
        valid / "r.maps.fld",
        valid / "r.C.map",
        valid / "r.e.map",
        valid / "r.d.map",
        valid / "r.dlg",
    ]
    missing = [
        path.name
        for path in required_outputs
        if not path.is_file() or path.stat().st_size == 0
    ]
    dlg_path = valid / "r.dlg"
    dlg_text = (
        dlg_path.read_text(encoding="utf-8", errors="replace")
        if dlg_path.is_file()
        else ""
    )
    if not result.ok or missing or "Successful Completion" not in dlg_text:
        raise SystemExit(
            "AutoGrid4/AutoDock4 synthetic workflow failed: "
            + json.dumps(
                {
                    "ok": result.ok,
                    "error": result.error,
                    "missing_outputs": missing,
                    "dlg_tail": dlg_text[-2000:],
                }
            )
        )
    print(
        json.dumps(
            {
                "engine": "autogrid4.exe + autodock4.exe",
                "operation": "synthetic typed-receptor docking",
                "ok": result.ok,
                "outputs": {path.name: path.stat().st_size for path in required_outputs},
                "note": "toy geometry only; not a biological or scientific benchmark",
            }
        ),
        flush=True,
    )

    # Reproduce the user's exact failure class. A raw element symbol O is
    # not an AutoDock4 atom type; the preflight must refuse it before
    # invoking AutoGrid4 rather than allowing the opaque engine error.
    invalid = root / "autodock4-invalid-oxygen-type"
    invalid.mkdir()
    invalid_receptor = invalid / "r.pdbqt"
    invalid_ligand = invalid / "l.pdbqt"
    invalid_receptor.write_text(
        ad4_atom(1, 0, 0, 0, atom_type="O", charge=-0.3) + "TER\nEND\n",
        encoding="ascii",
    )
    invalid_ligand.write_text(
        "ROOT\n" + ad4_atom(1, 0, 0, 0) + "ENDROOT\nTORSDOF 0\n",
        encoding="ascii",
    )
    write_gpf(
        invalid_ligand,
        receptor_file=invalid_receptor.name,
        box=box,
        output_path=invalid / "r.gpf",
    )
    write_dpf(
        invalid_ligand,
        receptor_file=invalid_receptor.name,
        output_path=invalid / "r.dpf",
        ga_run=1,
        ga_pop_size=20,
        ga_num_evals=10000,
        ga_num_generations=100,
        sw_max_its=100,
    )
    refused = run_autodock4(
        invalid,
        skip_existing=False,
        timeout_s=30,
        engine_dir=engines,
    )
    if refused.ok or "O" not in (refused.error or ""):
        raise SystemExit(
            "AutoDock4 did not refuse the raw receptor atom type O before engine execution: "
            + str(refused.error)
        )
    if (invalid / "r.glg").exists():
        raise SystemExit("AutoGrid4 ran despite the raw-O receptor preflight refusal")
    print(
        json.dumps(
            {
                "engine": "autogrid4.exe",
                "operation": "raw-O receptor preflight",
                "refused_before_engine": True,
                "error": refused.error,
            }
        ),
        flush=True,
    )


def main() -> int:
    if os.name != "nt":
        raise SystemExit("Windows is required; no engine was executed")
    engines = ROOT / "engines"
    for name, expected in EXPECTED.items():
        actual = hashlib.sha256((engines / name).read_bytes()).hexdigest()
        if actual != expected:
            raise SystemExit(f"refusing unexpected binary {name}: {actual}")
    with tempfile.TemporaryDirectory(prefix="pharmaml-engine-smoke-") as folder:
        work = Path(folder)
        for name in ("autogrid4.exe", "autodock4.exe"):
            # Historical engines vary in help exit codes. Record them, don't
            # mistake an invocation or a zero exit for a working docking run.
            run = subprocess.run([str(engines / name), "-h"], cwd=work,
                                 capture_output=True, text=True, timeout=30, check=False,
                                 errors="replace")
            print(json.dumps({"engine": name, "operation": "help only, not docking",
                              "exit_code": run.returncode, "stdout": run.stdout[:4000],
                              "stderr": run.stderr[:4000]}), flush=True)
        receptor = work / "receptor.pdbqt"
        ligand = work / "ligand.pdbqt"
        output = work / "out.pdbqt"
        receptor.write_text("".join(atom(i + 1, *point) for i, point in enumerate([
            (4, 0, 0), (-4, 0, 0), (0, 4, 0), (0, -4, 0), (0, 0, 4), (0, 0, -4)
        ])), encoding="ascii")
        ligand.write_text("ROOT\n" + atom(1, 0, 0, 0) + "ENDROOT\nTORSDOF 0\n", encoding="ascii")
        command = [str(engines / "vina.exe"), "--receptor", str(receptor),
                   "--ligand", str(ligand), "--center_x", "0", "--center_y", "0",
                   "--center_z", "0", "--size_x", "12", "--size_y", "12",
                   "--size_z", "12", "--exhaustiveness", "1", "--cpu", "1",
                   "--seed", "42", "--out", str(output)]
        run = subprocess.run(command, cwd=work, capture_output=True, text=True, timeout=120,
                             check=False, errors="replace")
        print(json.dumps({"engine": "vina.exe", "operation": "synthetic toy docking",
                          "exit_code": run.returncode, "stdout": run.stdout,
                          "stderr": run.stderr}), flush=True)
        if run.returncode != 0 or not output.is_file():
            raise SystemExit("Vina did not produce an output pose")
        text = output.read_text(encoding="utf-8", errors="replace")
        scores = re.findall(r"^REMARK VINA RESULT:\s+([-+0-9.eE]+)", text, re.MULTILINE)
        if not scores or not all(math.isfinite(float(score)) for score in scores) or "ATOM " not in text:
            raise SystemExit("Vina output missing finite result or atom record")
        print("Vina toy output contains a finite score and pose; not a scientific validation.")
        run_autodock4_smoke(engines, work)
        print("AutoGrid4 + AutoDock4 produced maps and a completed DLG; not a scientific validation.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
