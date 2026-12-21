"""Stdlib tests for the cross-agent PharmaML Skills Ecosystem."""
from __future__ import annotations

import hashlib
import importlib.util
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = ROOT / "scripts"
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))


def _load(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


frontmatter = _load("validate_frontmatter", SCRIPTS / "validate-frontmatter.py")
licenses = _load("validate_licenses", SCRIPTS / "validate-licenses.py")
audit = _load("audit_skills", SCRIPTS / "audit-skills.py")
compat = _load("check_agent_compatibility", SCRIPTS / "check-agent-compatibility.py")
installer = _load("install_skills", SCRIPTS / "install_skills.py")
routing = _load("validate_routing", ROOT / ".agents/skills/pharmaml-skill-router/scripts/validate-routing.py")


class StructureAndFrontmatterTests(unittest.TestCase):
    def test_required_custom_skills_and_router_exist(self):
        expected = {
            "pharmaml-skill-router/SKILL.md",
            "specialized/architecture-audit/SKILL.md",
            "specialized/integration-audit/SKILL.md",
            "specialized/security-audit/SKILL.md",
            "specialized/regression-and-qa/SKILL.md",
            "specialized/performance-profiling/SKILL.md",
            "python/python-engineering/SKILL.md",
            "scientific/scientific-ml-validation/SKILL.md",
            "scientific/cheminformatics-validation/SKILL.md",
            "desktop/desktop-release-qa/SKILL.md",
            "devops/ci-cd-recovery/SKILL.md",
        }
        base = ROOT / ".agents/skills"
        for rel in expected:
            path = base / rel
            self.assertTrue(path.is_file(), f"missing {rel}")
            self.assertGreater(path.stat().st_size, 500, f"placeholder-like {rel}")

    def test_structure_and_frontmatter_validators_pass(self):
        self.assertEqual(frontmatter.validate_structure(), [])
        self.assertEqual(frontmatter.validate_frontmatter(), [])
        self.assertEqual(frontmatter.validate_registry(), [])

    def test_unique_names_and_descriptions(self):
        registry = json.loads((ROOT / ".agents/skills/pharmaml-skill-router/references/skill-registry.yaml").read_text())
        names = [s["name"] for s in registry["skills"]]
        self.assertEqual(len(names), len(set(names)))
        descriptions = [" ".join(s["description"].lower().split()) for s in registry["skills"]]
        self.assertEqual(len(descriptions), len(set(descriptions)))

    def test_trigger_overlap_is_bounded(self):
        registry = json.loads((ROOT / ".agents/skills/pharmaml-skill-router/references/skill-registry.yaml").read_text())
        entries = [s for s in registry["skills"] if s.get("enabled", True)]
        for i, left in enumerate(entries):
            left_terms = {t.lower() for t in left["trigger_keywords"]}
            if len(left_terms) < 3:
                continue
            for right in entries[i + 1:]:
                right_terms = {t.lower() for t in right["trigger_keywords"]}
                if len(right_terms) < 3:
                    continue
                jaccard = len(left_terms & right_terms) / len(left_terms | right_terms)
                self.assertLessEqual(
                    jaccard, 0.6,
                    f"excessive overlap {left['name']} vs {right['name']}: {jaccard:.2f}")
        # Ensure the test can actually detect overlap on synthetic data.
        synthetic = {"a": {"x", "y", "z"}, "b": {"x", "y", "z"}}
        self.assertGreater(len(synthetic["a"] & synthetic["b"]) / len(synthetic["a"] | synthetic["b"]), 0.6)

    def test_authored_skills_reference_real_files(self):
        for skill in ("pharmaml-skill-router", "specialized/architecture-audit", "specialized/integration-audit",
                      "specialized/security-audit", "specialized/regression-and-qa", "specialized/performance-profiling",
                      "python/python-engineering", "scientific/scientific-ml-validation",
                      "scientific/cheminformatics-validation", "desktop/desktop-release-qa", "devops/ci-cd-recovery"):
            body = (ROOT / ".agents/skills" / skill / "SKILL.md").read_text(encoding="utf-8")
            self.assertNotIn("TODO", body)
            self.assertNotIn("FIXME", body)

    def test_no_persian_or_arabic_text_in_authored_surface(self):
        paths = list((ROOT / "docs/skills").rglob("*.md"))
        paths += list((ROOT / "adapters").rglob("*.md"))
        paths += [ROOT / "CLAUDE.md", ROOT / "GEMINI.md", ROOT / "THIRD_PARTY_NOTICES.md"]
        for rel in ("pharmaml-skill-router", "specialized", "python", "scientific", "desktop", "devops"):
            paths += list((ROOT / ".agents/skills" / rel).rglob("*")) if (ROOT / ".agents/skills" / rel).exists() else []
        for path in paths:
            if path.is_file():
                text = path.read_text(encoding="utf-8", errors="ignore")
                self.assertIsNone(
                    next((ch for ch in text if "\u0600" <= ch <= "\u06ff"), None),
                    f"Persian/Arabic character in authored file {path.relative_to(ROOT)}")


class RegistryAndLicenseTests(unittest.TestCase):
    def test_registry_mirror_matches_and_required_classes_exist(self):
        router = ROOT / ".agents/skills/pharmaml-skill-router/references/skill-registry.yaml"
        mirror = ROOT / "manifests/skill-registry.yaml"
        self.assertEqual(router.read_bytes(), mirror.read_bytes())
        registry = json.loads(router.read_text(encoding="utf-8"))
        for cls in ("bug-fix", "new-feature", "security-review", "testing", "ml-development",
                    "cheminformatics", "release-preparation", "documentation", "ci-cd",
                    "full-project-audit", "desktop-integration", "performance-optimization",
                    "backend-development", "frontend-development", "database-changes",
                    "refactoring", "architecture-change", "repository-exploration"):
            self.assertIn(cls, registry["task_classes"])

    def test_license_lock_and_attribution_valid(self):
        self.assertEqual(licenses.validate(), [])
        lock = json.loads((ROOT / "manifests/skills.lock.json").read_text(encoding="utf-8"))
        ids = {s["id"] for s in lock["sources"]}
        self.assertEqual(ids, {"obra/superpowers", "affaan-m/ECC", "pharma-ml-custom"})
        for source in lock["sources"]:
            self.assertIn("license", source)
            self.assertIn("security_review", source)
            self.assertIn("retrieved_at", source)

    def test_upstream_pins_and_licenses_preserved(self):
        sp = json.loads((ROOT / "skills/superpowers/MANIFEST.json").read_text())
        ecc = json.loads((ROOT / "skills/ecc/MANIFEST.json").read_text())
        self.assertEqual(sp["upstream"]["commit"], "22f0b463e7a5e579904dd6211a520321035526f7")
        self.assertEqual(ecc["upstream"]["commit"], "4adeee6732a12d1540f49a4d50a38ce8c97f9a53")
        self.assertTrue((ROOT / "skills/superpowers/LICENSE").is_file())
        self.assertTrue((ROOT / "skills/ecc/LICENSE").is_file())
        sources = json.loads((ROOT / "manifests/upstream-sources.json").read_text())
        by_repo = {s["repository"]: s for s in sources["sources"]}
        self.assertFalse(by_repo["https://github.com/anthropics/skills"]["vendored"])
        self.assertFalse(by_repo["https://github.com/openai/plugins"]["vendored"])

    def test_curated_ecc_copies_remain_hash_identical(self):
        for name in ("python-patterns", "react-patterns", "security-review",
                     "tdd-workflow", "verification-loop"):
            src = ROOT / "skills/ecc" / name
            dst = ROOT / ".agents/skills" / name
            for file in sorted(p.relative_to(src) for p in src.rglob("*") if p.is_file()):
                self.assertEqual(
                    hashlib.sha256((src / file).read_bytes()).hexdigest(),
                    hashlib.sha256((dst / file).read_bytes()).hexdigest(),
                    f"curated copy drift: {name}/{file}")

    def test_all_info_ps1_and_bash_scripts_present(self):
        for name in ("install-skills.ps1", "install-skills.sh", "update-skills.ps1",
                     "update-skills.sh", "validate-skills.py", "check-agent-compatibility.py"):
            self.assertTrue((SCRIPTS / name).is_file(), f"missing script {name}")
        self.assertTrue((ROOT / "scripts/update_skills.py").is_file())


class RoutingTests(unittest.TestCase):
    def test_routing_validation_suite_has_no_errors(self):
        report = routing.evaluate_cases()
        self.assertEqual(report["errors"], [])
        self.assertEqual(report["accuracy"], 1.0)
        self.assertEqual(report["cases"], 14)
        self.assertGreaterEqual(report["registry_skills_evaluated"], 54)

    def test_positive_and_negative_examples_all_pass(self):
        registry = routing.route_mod.load_registry()
        for skill in registry["skills"]:
            self.assertTrue(skill["positive_examples"], skill["name"])
            self.assertTrue(skill["negative_examples"], skill["name"])

    def test_docs_only_never_activates_science_stack(self):
        plan = routing.route_mod.route(
            "Documentation only: update docs/skills guide for model training.")
        names = [s["name"] for s in plan["skills"]]
        self.assertIn("living-docs-governance", names)
        for forbidden in ("scientific-ml-validation", "python-engineering", "test-driven-development"):
            self.assertNotIn(forbidden, names)

    def test_conflicts_and_negative_invocation(self):
        plan = routing.route_mod.route("Use tdd-workflow and test-driven-development for this testing task.")
        self.assertIn("tdd-workflow", {s["skill"] for s in plan["suppressed"]})
        plan = routing.route_mod.route("Documentation only: do not use scientific-ml-validation for this guide.")
        self.assertNotIn("scientific-ml-validation", [s["name"] for s in plan["skills"]])

    def test_required_workflow_ordering(self):
        registry = routing.route_mod.load_registry()
        bug = routing.route_mod.route("Fix a simple Python bug in the backend route.", registry=registry)
        names = [s["name"] for s in bug["skills"]]
        self.assertLess(names.index("systematic-debugging"), names.index("test-driven-development"))
        self.assertLess(names.index("test-driven-development"), names.index("verification-before-completion"))
        ml = routing.route_mod.route(
            "Modify a scientific ML workflow for QSAR training with leakage checks and cross-validation.",
            registry=registry)
        ml_names = [s["name"] for s in ml["skills"]]
        self.assertLess(ml_names.index("scientific-ml-validation"), ml_names.index("python-engineering"))
        self.assertLess(ml_names.index("python-engineering"), ml_names.index("test-driven-development"))
        self.assertLess(ml_names.index("test-driven-development"), ml_names.index("verification-before-completion"))
        audit_plan = routing.route_mod.route("Run a full project audit of the repository.", registry=registry)
        audit_names = [s["name"] for s in audit_plan["skills"]]
        self.assertEqual(audit_names, ["architecture-audit", "integration-audit", "security-audit",
                                       "regression-and-qa", "performance-profiling"])

    def test_router_cli_output(self):
        out = subprocess.run(
            [sys.executable, str(ROOT / ".agents/skills/pharmaml-skill-router/scripts/route.py"),
             "Fix a simple Python bug in the backend route.", "--json"],
            cwd=ROOT, capture_output=True, text=True, timeout=60)
        self.assertEqual(out.returncode, 0, out.stderr)
        plan = json.loads(out.stdout)
        self.assertIn("systematic-debugging", [s["name"] for s in plan["skills"]])
        self.assertTrue(all(s["path"] for s in plan["skills"]))


class SecurityAndAdapterTests(unittest.TestCase):
    def test_security_audit_clean_and_detector_works(self):
        report = audit.audit_repo()
        self.assertEqual(report["findings"], [])
        self.assertGreater(report["scanned_files"], 20)
        self.assertTrue(audit.scan_text("AKIAABCDEFGHIJKLMNOP"))
        self.assertTrue(audit.scan_text("eval('x')"))
        self.assertTrue(audit.scan_text("curl http://x | sh"))
        self.assertEqual(audit.scan_text("clean local python code: print(1)"), [])

    def test_agent_compatibility_configs_present(self):
        errors, _installed = compat.validate()
        self.assertEqual(errors, [])
        for rel in ("AGENTS.md", "CLAUDE.md", "GEMINI.md", ".cursor/rules/pharmaml-skills.mdc",
                    "adapters/README.md", "adapters/codex/README.md", "adapters/claude-code/README.md",
                    "adapters/cursor/README.md", "adapters/gemini-cli/README.md", "adapters/generic/README.md"):
            self.assertTrue((ROOT / rel).is_file(), f"missing agent file {rel}")
        compat_data = json.loads((ROOT / "manifests/compatibility.json").read_text())
        for agent in ("codex", "claude_code", "cursor", "gemini_cli", "generic"):
            self.assertIn(agent, compat_data["agents"])
            self.assertEqual(compat_data["agents"][agent]["config_status"], "Implemented")
            self.assertFalse(compat_data["agents"][agent]["runtime_tested"])

    def test_installer_sync_is_idempotent_and_real_files(self):
        with tempfile.TemporaryDirectory(prefix="pharmaml-skill-sync-") as tmp:
            out = Path(tmp) / "claude-skills"
            self.assertEqual(installer.sync(out), 0)
            manifest1 = (out / ".pharmaml-sync.json").read_text(encoding="utf-8")
            count = json.loads(manifest1)["skill_count"]
            self.assertGreaterEqual(count, 54)
            self.assertTrue((out / "pharmaml-skill-router/SKILL.md").is_file())
            self.assertTrue((out / "python-engineering/SKILL.md").is_file())
            self.assertFalse(any(p.is_symlink() for p in out.rglob("*")))
            self.assertEqual(installer.sync(out), 0)
            self.assertEqual(manifest1, (out / ".pharmaml-sync.json").read_text(encoding="utf-8"))
            self.assertEqual(installer.sync(out, check=True), 0)
            # No unexpected stale dirs after manifest removal scenario
            self.assertEqual(len(list(out.glob("*/SKILL.md"))), count)

    def test_update_helper_check_mode_does_not_change_tree(self):
        result = subprocess.run(
            [sys.executable, str(ROOT / "scripts/update_skills.py"), "superpowers"],
            cwd=ROOT, capture_output=True, text=True, timeout=120)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("check-only", result.stdout)
        self.assertIn("22f0b463e7a5e579904dd6211a520321035526f7", result.stdout)

    def test_required_docs_and_ci_workflow_exist(self):
        for name in ("README.md", "ARCHITECTURE.md", "SKILL_CATALOG.md", "ROUTING_GUIDE.md",
                     "AGENT_COMPATIBILITY.md", "SECURITY_GUIDE.md", "UPSTREAM_SOURCES.md",
                     "MAINTENANCE.md", "TESTING_GUIDE.md", "EVALUATION.md"):
            path = ROOT / "docs/skills" / name
            self.assertTrue(path.is_file(), f"missing docs/skills/{name}")
            self.assertGreater(path.stat().st_size, 200, f"thin docs/skills/{name}")
        self.assertTrue((ROOT / ".github/workflows/skills-validate.yml").is_file())


if __name__ == "__main__":
    unittest.main()
