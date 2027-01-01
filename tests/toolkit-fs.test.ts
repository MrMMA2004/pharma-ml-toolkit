import { describe, test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import {
  TOOLKIT_ROOT,
  isViewableFile,
  resolveToolkitPath,
} from "../src/lib/toolkit-fs";

/**
 * Guards the filesystem boundary used by /api/toolkit/file.
 *
 * The route refuses any ".." segment itself; resolveToolkitPath is the
 * second line of defense that must keep every resolved path inside
 * pharma-ml-toolkit/ even if a caller forgets that check.
 */
describe("toolkit path guard", () => {
  test("resolves a normal relative path inside the toolkit root", () => {
    const resolved = resolveToolkitPath("src/pharmaml/__init__.py");
    assert.equal(resolved, path.join(TOOLKIT_ROOT, "src", "pharmaml", "__init__.py"));
    assert.ok(resolved.startsWith(TOOLKIT_ROOT + path.sep));
  });

  test("refuses an empty path", () => {
    assert.throws(() => resolveToolkitPath(""), /expected a relative path/);
  });

  test("refuses an absolute path", () => {
    assert.throws(() => resolveToolkitPath("/etc/passwd"), /expected a relative path/);
  });

  test("refuses an embedded NUL byte", () => {
    assert.throws(() => resolveToolkitPath("src/pharmaml\0/__init__.py"), /expected a relative path/);
  });

  test("refuses a path that climbs out of the toolkit root", () => {
    assert.throws(() => resolveToolkitPath("../package.json"), /escaping the toolkit root/);
    assert.throws(() => resolveToolkitPath("src/../../outside.py"), /escaping the toolkit root/);
    assert.throws(
      () => resolveToolkitPath("../pharma-ml-toolkit-sibling/file.py"),
      /escaping the toolkit root/
    );
  });
});

describe("toolkit viewable-file allowlist", () => {
  test("allows the documented source and text types", () => {
    for (const relPath of [
      "src/pharmaml/__init__.py",
      "pyproject.toml",
      "README.md",
      "docs/INDEX.md",
      ".github/workflows/ci.yml",
      "setup.cfg",
      "pytest.ini",
      "examples/demo.ipynb",
      "package.json",
      "Dockerfile",
      "tests/.dockerignore",
      "sub/dir/.gitignore",
    ]) {
      assert.equal(isViewableFile(relPath), true, relPath);
    }
  });

  test("refuses binary, archive and unknown types", () => {
    for (const relPath of [
      "download/pharma-ml-toolkit.zip",
      "docs/report.pdf",
      "docs/figures/plot.png",
      "dist/setup.exe",
      "db/custom.db",
      "Makefile",
    ]) {
      assert.equal(isViewableFile(relPath), false, relPath);
    }
  });
});
