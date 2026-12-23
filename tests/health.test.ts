import { describe, test } from "node:test";
import assert from "node:assert/strict";

describe("health route", () => {
  test("returns ok status", async () => {
    const mod = await import("../src/app/api/health/route");
    const res = await mod.GET();
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, "ok");
    assert.equal(body.service, "pharmaml-web-console");
  });
});
