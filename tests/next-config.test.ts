import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import nextConfig from "../next.config";

/**
 * Guards the standalone-trace excludes in next.config.ts.
 *
 * Two regressions this pins:
 *  - an exclude pattern named like a root folder that pharma-ml-toolkit/ also
 *    has (docs, tests, examples) also drops the toolkit copy, and
 *    /api/toolkit/reference then answers 500 "docs/INDEX.md is missing";
 *  - excluding the current release zip breaks the served archive under
 *    /api/toolkit/download.
 */
describe("next.config standalone trace excludes", () => {
  const excludes = nextConfig.outputFileTracingExcludes;

  test("excludes developer-only folders from both server traces", () => {
    assert.ok(excludes, "outputFileTracingExcludes is missing");
    for (const key of ["/*", "next-server"]) {
      const list = excludes[key];
      assert.ok(Array.isArray(list), `${key} has no exclude list`);
      for (const pattern of [
        "./scratch/**",
        "./upload/**",
        "./extracted/**",
        "./skills/**",
        "./worklog.md",
      ]) {
        assert.ok(list.includes(pattern), `${key} lacks the exclude ${pattern}`);
      }
    }
  });

  test("never excludes a folder name that pharma-ml-toolkit also has", () => {
    for (const pattern of excludes?.["/*"] ?? []) {
      assert.ok(
        !/^\.\/(docs|tests|examples)\//.test(pattern),
        `pattern would also drop the toolkit copy: ${pattern}`
      );
    }
  });

  test("keeps the current release zip in the trace", () => {
    const version = readFileSync(
      path.join(process.cwd(), "pharma-ml-toolkit", "VERSION"),
      "utf8"
    ).trim();
    const currentZip = `pharma-ml-toolkit-v${version}.zip`;
    for (const pattern of excludes?.["/*"] ?? []) {
      assert.ok(
        !pattern.endsWith(currentZip),
        `the current release zip is excluded from the trace: ${pattern}`
      );
    }
  });
});

describe("next.config security headers", () => {
  test("sends the baseline hardening headers on every route", async () => {
    const headersFn = nextConfig.headers;
    assert.ok(headersFn, "next.config headers() is missing");
    const rules = await headersFn();
    const all = rules.flatMap((rule) => rule.headers);
    const byKey = new Map(all.map((header) => [header.key.toLowerCase(), header.value]));
    assert.ok(rules.some((rule) => rule.source === "/(.*)"), "no catch-all header rule");
    assert.equal(byKey.get("x-content-type-options"), "nosniff");
    assert.equal(byKey.get("referrer-policy"), "strict-origin-when-cross-origin");
    assert.match(byKey.get("permissions-policy") ?? "", /camera=\(\)/);
  });
});
