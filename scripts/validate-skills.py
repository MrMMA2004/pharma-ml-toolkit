#!/usr/bin/env python3
"""Run the complete Skills Ecosystem validation suite (stdlib only)."""
from __future__ import annotations

import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "scripts"
CHECKS = [
    "validate-frontmatter.py",
    "validate-routing.py",
    "validate-licenses.py",
    "audit-skills.py",
    "check-agent-compatibility.py",
]


def main() -> int:
    failed = 0
    for name in CHECKS:
        script = SCRIPTS / name
        print(f"== {name} ==")
        result = subprocess.run([sys.executable, str(script)], cwd=ROOT)
        if result.returncode != 0:
            failed += 1
    print("== tests/test_skills_ecosystem.py ==")
    suite = unittest.defaultTestLoader.discover(
        str(ROOT / "tests"), pattern="test_skills_ecosystem.py")
    result = unittest.TextTestRunner(verbosity=1).run(suite)
    if not result.wasSuccessful():
        failed += 1
    print("")
    if failed:
        print(f"skills validation FAILED ({failed} failed stage(s))")
        return 1
    print("skills validation PASSED (all stages)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
