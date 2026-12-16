"""Skill routing verification (part23 Stage E, §8.2 acceptance).

Exercises the tested command router `scripts/skill_router.py` (the
hook-enforced half of the skill system; the workflow itself is
instruction-enforced via AGENTS.md) for the directive's named lanes:
Python, ML, React, Tauri, testing, security, and release — plus the
docs/repository and content lanes. part27 Phase 3 additionally pins the
Superpowers process skills recommended ALONGSIDE the ECC/project skills
per lane (never replacing them).
"""
from __future__ import annotations

import importlib.util
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
ROUTER = REPO / "scripts" / "skill_router.py"


def _load_router():
    spec = importlib.util.spec_from_file_location("skill_router_under_test", ROUTER)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


def _run_cli(task: str) -> str:
    out = subprocess.run(
        [sys.executable, str(ROUTER), task],
        check=False, capture_output=True, text=True, cwd=REPO, timeout=60,
    )
    assert out.returncode == 0, f"router CLI failed: {out.stderr}"
    return out.stdout


CASES = {
    "python": ("add a FastAPI route with pydantic schema and pytest coverage",
               ["python-patterns", "python-testing", "fastapi-patterns", "api-design"]),
    "ml": ("train a pytorch model on the qsar dataset and benchmark it",
           ["mle-workflow", "pytorch-patterns", "ai-regression-testing",
            "benchmark-methodology"]),
    "react": ("fix the react chart component and its vitest lane",
              ["react-patterns", "react-testing", "frontend-a11y"]),
    # part28 Phase 2 — the design route: a design/visual task must select
    # the design-system guidance alongside the react implementation skills
    "design": ("design system delta audit and visual token integration",
               ["design-system", "frontend-design-direction", "react-patterns",
                "frontend-a11y"]),
    "tauri": ("update the tauri rust window and the windows installer",
              ["rust-patterns", "rust-testing", "windows-desktop-e2e"]),
    "testing": ("run the end-to-end verification gate and browser qa",
                ["tdd-workflow", "verification-loop", "e2e-testing", "browser-qa"]),
    "security": ("review the CSP CORS headers for token leaks",
                 ["security-review"]),
    "release": ("ship the release zip with checksums and sbom packaging",
                ["deployment-patterns", "generating-python-installer",
                 "windows-desktop-e2e"]),
    "docs": ("repository census audit and living documentation traceability",
             ["repo-scan", "codebase-onboarding", "living-docs-governance",
              "architecture-decision-records"]),
    "bacteriology-amr": (
        "interpret the MIC AST breakpoint for an E. coli isolate and rule MDR/XDR/PDR with an antibiogram",
        ["python-patterns", "python-testing", "fastapi-patterns", "api-design",
         "mle-workflow", "ai-regression-testing", "benchmark-methodology",
         "react-patterns", "react-testing", "frontend-a11y",
         "security-review", "verification-loop", "repo-scan",
         "living-docs-governance"],
    ),
}

# part27 Phase 3: the Superpowers process skills each lane must recommend
# ALONGSIDE its ECC/project skills (task phrasing reuses the CASES tasks
# where the lane match is already pinned, with lane-specific tasks where
# the CASES task would match several lanes at once).
SUPERPOWERS_CASES = {
    "python-backend": ("add a FastAPI route with pydantic schema and pytest coverage",
                       ["brainstorming", "writing-plans", "executing-plans",
                        "test-driven-development", "systematic-debugging"]),
    "ml-scientific": ("train a pytorch model on the qsar dataset and benchmark it",
                      ["brainstorming", "writing-plans",
                       "subagent-driven-development",
                       "test-driven-development", "systematic-debugging",
                       "verification-before-completion"]),
    "react-frontend": ("fix the react chart component and its vitest lane",
                       ["brainstorming", "writing-plans", "executing-plans",
                        "test-driven-development", "systematic-debugging"]),
    "tauri-rust": ("update the tauri rust window and the windows installer",
                   ["brainstorming", "writing-plans", "executing-plans",
                    "test-driven-development", "systematic-debugging"]),
    "testing-qa": ("run the end-to-end verification gate and browser qa",
                   ["test-driven-development", "systematic-debugging",
                    "verification-before-completion", "receiving-code-review",
                    "dispatching-parallel-agents"]),
    "security": ("review the CSP CORS headers for token leaks",
                 ["systematic-debugging"]),
    "release-packaging": ("ship the release zip with checksums and sbom packaging",
                          ["verification-before-completion",
                           "requesting-code-review",
                           "finishing-a-development-branch",
                           "using-git-worktrees"]),
    "docs-repository": ("repository census audit and living documentation traceability",
                        ["writing-skills", "using-superpowers",
                         "diagnosing-superpowers"]),
    "bacteriology-amr": (
        "interpret the MIC AST breakpoint for an E. coli isolate and rule MDR/XDR/PDR with an antibiogram",
        ["brainstorming", "test-driven-development", "systematic-debugging",
         "verification-before-completion"],
    ),
}


def test_router_module_lanes_cover_named_lanes() -> None:
    router = _load_router()
    expected = {"python-backend", "ml-scientific", "react-frontend", "tauri-rust",
                "testing-qa", "security", "release-packaging", "docs-repository",
                "content", "bacteriology-amr"}
    assert expected == set(router.LANES), "routing table lanes drifted"


def test_bacteriology_amr_lane_selects_the_project_skill() -> None:
    """part24 Stage 14: the AMR lane must route to the project skill
    skills/microbiology-amr/SKILL.md (the mandatory scientific skill)."""
    router = _load_router()
    rendered = router.render(CASES["bacteriology-amr"][0])
    assert "microbiology-amr" in rendered
    assert "skills/microbiology-amr/SKILL.md" in rendered
    assert "READY" in rendered
    # the word-scoped short forms must NOT fire on lookalike words
    assert "bacteriology-amr" not in router.render("the dynamic forecast model")
    assert "bacteriology-amr" not in router.render("the last round of testing")


def test_router_selects_expected_skills_per_lane() -> None:
    router = _load_router()
    for lane, (task, skills) in CASES.items():
        rendered = router.render(task)
        for skill in skills:
            assert skill in rendered, f"lane {lane}: skill {skill} not selected for {task!r}"


def test_router_selects_superpowers_skills_per_lane() -> None:
    """part27 Phase 3: each relevant lane recommends its Superpowers
    process skills ALONGSIDE the ECC/project set, pointing at the
    verbatim import tree skills/superpowers/<name>/SKILL.md."""
    router = _load_router()
    for lane, (task, skills) in SUPERPOWERS_CASES.items():
        assert lane in router.select(task), (
            f"lane {lane} no longer matches its task {task!r}"
        )
        rendered = router.render(task)
        for skill in skills:
            assert f"superpowers skill: {skill} — read completely: " \
                   f"skills/superpowers/{skill}/SKILL.md" in rendered, (
                f"lane {lane}: superpowers skill {skill} not recommended "
                f"for {task!r}"
            )
        assert "[READY]" in rendered


def test_router_superpowers_never_replace_ecc_or_project_skills() -> None:
    """The Superpowers recommendations ride ALONGSIDE the pre-existing
    ECC/project recommendations — every pre-Phase-3 expectation still
    holds, and the content lane stays process-skill free."""
    router = _load_router()
    # a lane with ECC skills keeps them and gains superpowers
    rendered = router.render(CASES["python"][0])
    assert ".agents/skills/python-patterns/SKILL.md" in rendered
    assert "skills/superpowers/test-driven-development/SKILL.md" in rendered
    # the content lane (documents/media) gets no process skills — the
    # task is phrased to match ONLY the content lane
    content_task = "transcribe the voice memo and summarize the speech"
    assert router.select(content_task) == ["content"], (
        f"content-lane task matched extra lanes: {router.select(content_task)}"
    )
    content_rendered = router.render(content_task)
    assert "superpowers skill:" not in content_rendered
    assert "project skill: TTS" in content_rendered
    assert "project skill: ASR" in content_rendered


def test_router_cli_ready_paths_exist() -> None:
    # Every ECC skill the router can name must point at an existing,
    # complete SKILL.md (the "read completely" step must be possible).
    router = _load_router()
    for spec in router.LANES.values():
        for name in spec["ecc"]:
            p = REPO / ".agents" / "skills" / name / "SKILL.md"
            assert p.is_file(), f"routed ECC skill missing its SKILL.md: {p}"
        for name in spec.get("superpowers", []):
            p = REPO / "skills" / "superpowers" / name / "SKILL.md"
            assert p.is_file(), f"routed superpowers skill missing its SKILL.md: {p}"
        for name in spec["project"]:
            p = REPO / "skills" / name / "SKILL.md"
            assert p.is_file(), f"routed project skill missing its SKILL.md: {p}"


def test_router_cli_end_to_end() -> None:
    out = _run_cli(CASES["python"][0])
    assert "python-patterns" in out
    assert ".agents/skills/python-patterns/SKILL.md" in out
    assert "test-driven-development" in out
    assert "skills/superpowers/test-driven-development/SKILL.md" in out
    assert "READY" in out
    assert "RECORD which skills were used" in out, "workflow reminder missing"


def test_router_cli_list_flag() -> None:
    out = subprocess.run(
        [sys.executable, str(ROUTER), "--list"],
        check=False, capture_output=True, text=True, cwd=REPO, timeout=60,
    )
    assert out.returncode == 0
    assert "python-backend" in out.stdout
    assert "release-packaging" in out.stdout
    assert "superpowers:" in out.stdout, "--list must show the superpowers lane sets"


def test_router_no_lane_is_honest() -> None:
    router = _load_router()
    rendered = router.render("zzz qqq vvv")
    assert "no lane matched" in rendered
