#!/usr/bin/env python3
"""PharmaML intelligent Skill router.

Classifies a task request (and optional changed files), selects the smallest
useful set of Skills, orders them, resolves conflicts, and prints a routing
plan. Stdlib only.

Usage:
  python3 .agents/skills/pharmaml-skill-router/scripts/route.py "task text"
  python3 .../route.py "task text" --files src/foo.py frontend/src/a.tsx
  python3 .../route.py "task text" --json
  python3 .../route.py --list
  python3 .../route.py --classify "task text"
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[4]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.skills_lib import REGISTRY_PATH, load_yaml_json, word_match  # noqa: E402


def load_registry() -> dict[str, Any]:
    return load_yaml_json(REGISTRY_PATH)


def _file_class_hints(files: list[str], registry: dict[str, Any]) -> set[str]:
    hints: set[str] = set()
    lowered = [f.replace("\\", "/").lower() for f in files]
    rules = registry.get("file_signals", {})
    for task_class, patterns in rules.items():
        for pattern in patterns:
            pat = pattern.lower()
            if any(pat in f for f in lowered):
                hints.add(task_class)
    return hints


def classify_task(task: str, files: list[str] | None = None,
                  registry: dict[str, Any] | None = None) -> dict[str, Any]:
    """Return task class scores and reasons."""
    registry = registry or load_registry()
    text = task.lower()
    # Do not let an explicitly named skill trigger a task class by itself.
    for skill in sorted(registry.get("skills", []), key=lambda x: -len(x.get("name", ""))):
        name = skill.get("name", "")
        if name:
            text = re.sub(rf"(?<![a-z0-9-]){re.escape(name)}(?![a-z0-9-])", " ", text)
    scores: dict[str, int] = {}
    reasons: dict[str, list[str]] = {}
    for name, spec in registry["task_classes"].items():
        score = 0
        why: list[str] = []
        for keyword in spec.get("keywords", []):
            if word_match(keyword, text):
                weight = int(spec.get("keyword_weights", {}).get(keyword, 1))
                score += weight
                why.append(f"keyword:{keyword}")
        for phrase in spec.get("phrases", []):
            if phrase.lower() in text:
                score += 3
                why.append(f"phrase:{phrase}")
        scores[name] = score
        reasons[name] = why
    file_hints = _file_class_hints(files or [], registry)
    for name in file_hints:
        scores[name] = scores.get(name, 0) + 4
        reasons.setdefault(name, []).append("file-path")
    matched = [n for n, s in scores.items() if s > 0]
    # A feature/bug/architecture task mentions tests as part of delivery; do not
    # expand it to the testing lane unless it explicitly asks for a QA pass.
    impl_classes = {"new-feature", "bug-fix", "refactoring", "architecture-change", "integration-debugging"}
    qa_markers = ("test matrix", "qa", "e2e", "browser qa", "browser smoke",
                  "regression test", "run tests", "run the tests", "test suite")
    if "testing" in matched and impl_classes & set(matched) and not any(m in text for m in qa_markers):
        matched.remove("testing")
    docs_only = ("documentation only" in text or "docs only" in text
                 or (bool(files) and all(
                     f.replace("\\", "/").lower().startswith(("docs/", ".agents/skills/"))
                     or f.lower().endswith(".md") for f in files)))
    if docs_only:
        if "documentation" not in matched:
            matched = ["documentation"]
            scores["documentation"] = scores.get("documentation", 0) + 1
            reasons.setdefault("documentation", []).append("docs-only override")
        else:
            matched = ["documentation"]
    matched.sort(key=lambda n: (-scores[n], registry["task_classes"][n].get("order", 99)))
    return {"scores": scores, "reasons": reasons, "matched": matched,
            "file_hints": sorted(file_hints)}


def _explicit_negative(name: str, task: str) -> bool:
    return re.search(
        rf"(?:do not use|don't use|without)\s+{re.escape(name)}(?![a-z0-9-])",
        task, flags=re.IGNORECASE,
    ) is not None


def _skill_matches(skill: dict[str, Any], task: str, files: list[str]) -> bool:
    text = task.lower()
    if _explicit_negative(skill["name"], task):
        return False
    for negative in skill.get("negative_examples", []):
        if negative.lower() and negative.lower() in text:
            return False
    for term in skill.get("trigger_keywords", []):
        if word_match(term, text):
            return True
    for pattern in skill.get("file_triggers", []):
        if any(pattern.lower() in f.replace("\\", "/").lower() for f in files):
            return True
    return False


def route(task: str, files: list[str] | None = None,
          registry: dict[str, Any] | None = None) -> dict[str, Any]:
    """Select mandatory, recommended, and optional skills in execution order."""
    registry = registry or load_registry()
    task = (task or "").strip()
    files = files or []
    classification = classify_task(task, files, registry)
    matched_classes = classification["matched"]
    explicit_skills = []
    all_names = {s["name"] for s in registry["skills"]}
    for name in sorted(all_names):
        for pattern in (rf"(?<!not )use {re.escape(name)}(?![a-z0-9-])",
                        rf"\${re.escape(name)}(?![a-z0-9-])"):
            if _explicit_negative(name, task):
                continue
            if re.search(pattern, task, flags=re.IGNORECASE):
                explicit_skills.append(name)
    if not matched_classes and not explicit_skills:
        return {
            "task": task,
            "files": files,
            "task_classes": [],
            "classification": classification,
            "skills": [],
            "suppressed": [],
            "message": "no task class matched; describe the task with concrete domain words or pass --files",
        }

    by_name = {s["name"]: s for s in registry["skills"]}
    chosen: dict[str, dict[str, Any]] = {}
    suppressed: list[dict[str, str]] = []

    def add(name: str, role: str, task_class: str, reason: str) -> None:
        skill = by_name.get(name)
        if skill is None:
            suppressed.append({"skill": name, "reason": "missing from registry",
                               "task_class": task_class})
            return
        if not skill.get("enabled", True):
            suppressed.append({"skill": name, "reason": "disabled in registry",
                               "task_class": task_class})
            return
        existing = chosen.get(name)
        role_rank = {"mandatory": 0, "recommended": 1, "optional": 2}
        if existing is None:
            chosen[name] = {
                "name": name,
                "role": role,
                "task_classes": [task_class],
                "reasons": [reason],
                "skill": skill,
            }
        else:
            if role_rank[role] < role_rank[existing["role"]]:
                existing["role"] = role
            if task_class not in existing["task_classes"]:
                existing["task_classes"].append(task_class)
            if reason not in existing["reasons"]:
                existing["reasons"].append(reason)

    for name in explicit_skills:
        add(name, "mandatory", "explicit-request", "explicitly requested by task")
    # Process matched classes in registry order; mandatory first within a class.
    ordered_classes = sorted(
        matched_classes,
        key=lambda n: registry["task_classes"][n].get("order", 99),
    )
    for cls in ordered_classes:
        spec = registry["task_classes"][cls]
        for name in spec.get("mandatory", []):
            add(name, "mandatory", cls, f"required by task class {cls}")
        # Conditional entries: only activate when positive evidence matches.
        for entry in spec.get("conditional", []):
            name = entry["skill"]
            skill = by_name.get(name)
            if skill is None:
                add(name, "recommended", cls, "missing")
                continue
            evidence = bool(_skill_matches(skill, task, files))
            evidence = evidence or any(
                word_match(k, task) for k in entry.get("requires_any", [])
            ) or any(
                p.lower() in f.replace("\\", "/").lower()
                for p in entry.get("file_patterns", [])
                for f in files
            )
            if not evidence:
                continue
            # An explicit negative example suppresses conditional activation.
            if any(n.lower() and n.lower() in task.lower()
                   for n in skill.get("negative_examples", [])):
                suppressed.append({"skill": name,
                                   "reason": "negative trigger matched",
                                   "task_class": cls})
                continue
            add(name, entry.get("role", "recommended"), cls,
                f"conditional match for {cls}")

    # Optional opportunities: only when explicitly matched and not overlapping.
    for cls in ordered_classes:
        spec = registry["task_classes"][cls]
        for entry in spec.get("optional", []):
            name = entry["skill"]
            skill = by_name.get(name)
            if skill is None or not skill.get("enabled", True):
                continue
            if _skill_matches(skill, task, files):
                add(name, "optional", cls, f"optional match for {cls}")

    # Conflict resolution: keep the lower execution priority number.
    resolved: dict[str, dict[str, Any]] = {}
    for name, item in chosen.items():
        skill = item["skill"]
        blocked_by = None
        for conflict in skill.get("conflicting_skills", []):
            other = chosen.get(conflict)
            if other is None:
                continue
            if (skill.get("priority", 50), name) > (other["skill"].get("priority", 50), conflict):
                blocked_by = conflict
                break
        if blocked_by:
            suppressed.append({"skill": name, "reason": f"conflicts with {blocked_by}",
                               "task_class": ",".join(item["task_classes"])})
        else:
            resolved[name] = item

    # Ordered plan: role first, then task class order, then skill priority/name.
    role_rank = {"mandatory": 0, "recommended": 1, "optional": 2}
    class_order = {n: registry["task_classes"][n].get("order", 99)
                   for n in registry["task_classes"]}

    def sort_key(item: dict[str, Any]) -> tuple[Any, ...]:
        skill = item["skill"]
        ranks: list[int] = []
        for cls in item["task_classes"]:
            order = registry["task_classes"].get(cls, {}).get("workflow_order", [])
            if item["name"] in order:
                ranks.append(order.index(item["name"]))
            else:
                ranks.append(500 + (registry["task_classes"].get(cls, {}).get("order", 99) * 10))
        return (min(ranks) if ranks else 999, skill.get("priority", 50),
                role_rank[item["role"]], item["name"])

    ordered: list[dict[str, Any]] = []
    for step, item in enumerate(sorted(resolved.values(), key=sort_key), start=1):
        skill = item["skill"]
        ordered.append({
            "step": step,
            "name": item["name"],
            "role": item["role"],
            "category": skill.get("category", ""),
            "path": skill.get("path", ""),
            "task_classes": item["task_classes"],
            "reasons": item["reasons"],
            "priority": skill.get("priority", 50),
            "risk_level": skill.get("risk_level", "low"),
            "verification": skill.get("verification", []),
            "read_complete": True,
        })

    return {
        "task": task,
        "files": files,
        "task_classes": ordered_classes,
        "classification": classification,
        "skills": ordered,
        "suppressed": suppressed,
        "message": "follow the selected skills in order; read each SKILL.md completely",
        "explicit_skills": explicit_skills,
    }


def render_text(plan: dict[str, Any]) -> str:
    out = [f"task: {plan['task']!r}"]
    if not plan["task_classes"]:
        out.append(plan["message"])
        out.append("MANDATORY WORKFLOW (AGENTS.md): classify, select the smallest useful "
                   "skill set, read each SKILL.md completely, verify, record skills used.")
        return "\n".join(out)
    out.append(f"task classes: {', '.join(plan['task_classes'])}")
    if plan.get("files"):
        out.append(f"files: {', '.join(plan['files'])}")
    if plan["classification"].get("file_hints"):
        out.append("file hints: " + ", ".join(plan["classification"]["file_hints"]))
    out.append("")
    for item in plan["skills"]:
        out.append(
            f"{item['step']}. [{item['role'].upper()}] {item['name']} "
            f"({item['category']}, risk={item['risk_level']})"
        )
        out.append(f"   read completely: {item['path']}/SKILL.md")
        out.append(f"   why: {'; '.join(item['reasons'])}")
        if item["verification"]:
            out.append(f"   verify: {'; '.join(item['verification'])}")
    if plan["suppressed"]:
        out.append("")
        out.append("suppressed:")
        for item in plan["suppressed"]:
            out.append(f"- {item['skill']}: {item['reason']}")
    out.append("")
    out.append("MANDATORY WORKFLOW (AGENTS.md): read each selected SKILL.md completely, "
               "follow its procedure, verify with fresh output, and record the skills "
               "used in the commit message or worklog.")
    return "\n".join(out)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("task", nargs="*", help="task description words")
    parser.add_argument("--files", nargs="*", default=[], help="changed files or paths")
    parser.add_argument("--json", action="store_true", help="machine-readable output")
    parser.add_argument("--classify", action="store_true", help="show classification only")
    parser.add_argument("--list", action="store_true", help="list registry skills")
    args = parser.parse_args(argv)
    registry = load_registry()
    if args.list:
        for skill in registry["skills"]:
            status = "enabled" if skill.get("enabled", True) else "disabled"
            print(f"{skill['name']}\t{skill.get('category', '')}\t"
                  f"{skill.get('source', '')}\t{status}\t{skill.get('path', '')}")
        return 0
    task = " ".join(args.task).strip()
    if not task and not args.files:
        parser.print_help()
        return 2
    if args.classify:
        info = classify_task(task, args.files, registry)
        print(json.dumps(info, indent=2))
        return 0
    plan = route(task, args.files, registry)
    print(json.dumps(plan, indent=2) if args.json else render_text(plan))
    return 0


if __name__ == "__main__":
    sys.exit(main())
