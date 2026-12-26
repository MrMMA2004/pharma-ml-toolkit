import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

describe("root TypeScript source boundary", () => {
  test("does not typecheck archived merge snapshots as application source", () => {
    const config = JSON.parse(readFileSync("tsconfig.json", "utf8")) as {
      exclude?: string[];
    };
    assert.ok(
      config.exclude?.includes("scripts/_theirs_*.tsx"),
      "archived scripts/_theirs_*.tsx snapshots must stay outside the web-console typecheck",
    );
  });
});
