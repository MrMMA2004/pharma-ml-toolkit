"""PharmaML project skill packs — part29 Phase J acceptance (r724),
trued part32 §4.1.

Pins the TEN project-authored skill packs under skills/pharmaml-*/:
  (1) the validator (skills/pharmaml_skill_validator.py) runs green —
      YAML frontmatter, required sections, local references, URL links,
      and the PHARMAML_SKILLS_INDEX.md index;
  (2) every pack is discoverable through the tested command router
      (scripts/skill_router.py) from a lane-appropriate task phrase;
  (3) no pack replaced an existing ECC/superpowers recommendation.

The inventory is DERIVED from the authoritative index
(skills/PHARMAML_SKILLS_INDEX.md) — one source of truth, not a
second hand-maintained list that can drift (part32 §4.1).
"""
from __future__ import annotations

import importlib.util
import re
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
ROUTER = REPO / "scripts" / "skill_router.py"
VALIDATOR = REPO / "skills" / "pharmaml_skill_validator.py"
INDEX = REPO / "skills" / "PHARMAML_SKILLS_INDEX.md"


def _packs_from_index() -> list[str]:
    """Parse the pharmaml-* rows out of the authoritative index."""
    text = INDEX.read_text(encoding="utf-8")
    rows = re.findall(r"^\| (pharmaml-[a-z0-9-]+) \|", text, re.MULTILINE)
    assert rows, "no pharmaml packs parsed from the index"
    return rows


PACKS = _packs_from_index()

# task phrase -> (expected lane, pack that must be recommended)
ROUTING_CASES = [
    ("debug the ML classification job cancel and predict contract",
     "ml-scientific", "pharmaml-ml-debugging"),
    ("export the results table to csv tsv and xlsx with digest parity",
     "python-backend", "pharmaml-export-pipeline"),
    ("reduce the sidecar startup import time and profile the cold start",
     "python-backend", "pharmaml-performance-profiling"),
    ("fix the tauri windows installer smoke lane and the desktop sidecar",
     "tauri-rust", "pharmaml-tauri-windows-debugging"),
    ("the CPU temperature sensor shows a stale GPU reading on windows",
     "tauri-rust", "pharmaml-hardware-telemetry"),
    ("the persian fa dictionary parity gate and the rtl chart mirroring",
     "react-frontend", "pharmaml-i18n-fa-rtl"),
    ("the theme family registry card and the design tokens",
     "react-frontend", "pharmaml-design-themes"),
    ("scratch hygiene dedup duplicate twins before the round closes",
     "docs-repository", "pharmaml-scratch-hygiene"),
    ("the stage visualization dom order and the producer download section coverage",
     "react-frontend", "pharmaml-stage-visualization"),
    ("the demo data sample catalog smiles validation and the data audit",
     "ml-scientific", "pharmaml-demo-data-validation"),
]


def _run(script: Path, *args: str) -> str:
    out = subprocess.run(
        [sys.executable, str(script), *args],
        check=False, capture_output=True, text=True, cwd=REPO, timeout=120,
    )
    assert out.returncode == 0, f"{script.name} failed: {out.stderr}"
    return out.stdout


def test_all_packs_have_skill_md() -> None:
    for pack in PACKS:
        p = REPO / "skills" / pack / "SKILL.md"
        assert p.is_file(), f"missing SKILL.md for {pack}"


def test_validator_green_over_all_packs() -> None:
    out = _run(VALIDATOR)
    assert "pharmaml skills valid" in out
    for pack in PACKS:
        assert pack in out


def test_index_lists_every_pack() -> None:
    index = INDEX.read_text(encoding="utf-8")
    for pack in PACKS:
        assert pack in index, f"index missing {pack}"
        assert f"skills/{pack}/SKILL.md" in index, f"index path missing {pack}"
    # the disk inventory and the index agree — no pack exists on disk
    # that the index omits (the part32 §4.1 stale-list guard)
    on_disk = sorted(
        p.name for p in (REPO / "skills").glob("pharmaml-*") if p.is_dir()
    )
    assert on_disk == sorted(PACKS), (
        f"index/disk drift: index={sorted(PACKS)} disk={on_disk}"
    )


def test_router_recommends_every_pack() -> None:
    router = _load_router()
    seen: set[str] = set()
    for task, lane, pack in ROUTING_CASES:
        rendered = router.render(task)
        assert lane in router.select(task), (
            f"task {task!r} no longer matches lane {lane}"
        )
        assert f"project skill: {pack} — read completely: " \
               f"skills/{pack}/SKILL.md [READY]" in rendered, (
            f"lane {lane}: pack {pack} not recommended for {task!r}"
        )
        seen.add(pack)
    assert seen == set(PACKS), f"packs not covered by routing cases: {set(PACKS) - seen}"


def test_packs_ride_alongside_ecc_skills() -> None:
    """The pharmaml packs are additive — the pre-existing ECC
    recommendations for the same tasks still hold."""
    router = _load_router()
    rendered = router.render(ROUTING_CASES[0][0])
    assert ".agents/skills/mle-workflow/SKILL.md" in rendered
    rendered = router.render(ROUTING_CASES[2][0])
    assert ".agents/skills/python-patterns/SKILL.md" in rendered
    rendered = router.render(ROUTING_CASES[5][0])
    assert ".agents/skills/react-patterns/SKILL.md" in rendered


def test_validator_cli_end_to_end() -> None:
    out = _run(VALIDATOR)
    assert "10 packs" in out


def _load_router():
    spec = importlib.util.spec_from_file_location("skill_router_pharmaml", ROUTER)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module
