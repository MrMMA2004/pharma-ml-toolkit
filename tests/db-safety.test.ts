import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { getDbResetConfirmation, getDbResetGuardError } from "../scripts/db-safety.mjs";
import { getPrismaLogLevels } from "../src/lib/prisma-log-levels";

const safeReset = {
  databaseUrl: "file:./db/custom.db",
  allowReset: "1",
  nodeEnv: "development",
  isInteractive: true,
};

describe("web-console database safety", () => {
  test("routine schema sync never opts into accepting data loss", () => {
    const scripts = JSON.parse(readFileSync("package.json", "utf8")).scripts;
    assert.equal(scripts["db:push"], "prisma db push");
    assert.equal(scripts["db:reset"], "node scripts/guarded-db-reset.mjs");
  });

  test("destructive reset requires an explicit opt-in", () => {
    const error = getDbResetGuardError({ ...safeReset, allowReset: undefined });
    assert.match(error ?? "", /PHARMAML_ALLOW_DB_RESET=1/);
  });

  test("destructive reset is refused in production", () => {
    const error = getDbResetGuardError({ ...safeReset, nodeEnv: "production" });
    assert.match(error ?? "", /NODE_ENV=production/);
  });

  test("destructive reset is refused without an interactive terminal", () => {
    const error = getDbResetGuardError({ ...safeReset, isInteractive: false });
    assert.match(error ?? "", /interactive terminal/);
  });

  test("only local SQLite file URLs are accepted", () => {
    for (const databaseUrl of [
      undefined,
      "postgresql://localhost/app",
      "file://server/share/app.db",
      "file:" + "\\\\" + "server\\share\\app.db",
      "file:",
      "file::memory:",
      "file:./db/custom.db?mode=memory",
      "file:./db/custom.db\n?mode=ro",
    ]) {
      const error = getDbResetGuardError({ ...safeReset, databaseUrl });
      assert.ok(error, "expected reset to be refused for " + String(databaseUrl));
    }
    assert.equal(getDbResetGuardError(safeReset), null);
  });

  test("confirmation phrase binds to the exact database URL", () => {
    assert.equal(
      getDbResetConfirmation(safeReset.databaseUrl),
      "RESET file:./db/custom.db",
    );
  });

  test("SQL query logging is development-only", () => {
    assert.deepEqual(getPrismaLogLevels("development"), ["query", "warn", "error"]);
    assert.deepEqual(getPrismaLogLevels("test"), ["error"]);
    assert.deepEqual(getPrismaLogLevels("production"), ["error"]);
    const expectedFromEnvironment = process.env.NODE_ENV === "development"
      ? ["query", "warn", "error"]
      : ["error"];
    assert.deepEqual(getPrismaLogLevels(), expectedFromEnvironment);
  });
});
