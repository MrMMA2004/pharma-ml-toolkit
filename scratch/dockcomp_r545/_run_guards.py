"""Run the six staged guards against the LIVE tree by injecting the
main test module's namespace (read-only; never edits the repo file)."""
from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit")

spec = importlib.util.spec_from_file_location(
    "test_frontend_i18n_live", ROOT / "tests" / "test_frontend_i18n.py"
)
mod = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = mod
spec.loader.exec_module(mod)

# seed the staging namespace with the main module's names (exactly the
# integration contract: the staging file reuses, never redefines)
ns = {
    name: getattr(mod, name)
    for name in (
        "_read", "_ts_branch", "SRC", "I18N", "FRONTEND",
        "DOCKING_PAGE", "DOCKING_CLIENT",
    )
}
source = Path("/home/z/my-project/scratch/dockcomp_r545/guards.py").read_text(
    encoding="utf-8"
)
exec(compile(source, "guards.py", "exec"), ns)

guards = [
    name for name in (
        "test_the_docking_ligands_lane_consumes_the_dictionary",
        "test_the_docking_ligands_branch_is_bilingual",
        "test_the_docking_ligands_ride_is_pinned",
        "test_the_docking_receptor_lane_consumes_the_dictionary",
        "test_the_docking_receptor_branch_is_bilingual",
        "test_the_docking_receptor_ride_is_pinned",
    )
]
assert guards == [
    name for name in guards if name in ns
], "a staged guard failed to define"
failed = []
for name in guards:
    try:
        ns[name]()
        print(f"PASS {name}")
    except AssertionError as exc:
        failed.append((name, exc))
        print(f"FAIL {name}: {exc}")
print("=" * 70)
if failed:
    print(f"{len(failed)} guard(s) failed")
    sys.exit(1)
print("ALL SIX GUARDS GREEN against the live tree")
