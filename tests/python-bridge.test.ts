import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { runPythonBridge } from "../src/lib/python-bridge";

describe("python bridge script guard", () => {
  test("refuses a script name that tries to leave the scripts directory", async () => {
    await assert.rejects(
      runPythonBridge({ script: "../package.json", payload: {} }),
      /BRIDGE_MISSING:\.\.\/package\.json/
    );
  });

  test("refuses a script name with a path separator", async () => {
    await assert.rejects(
      runPythonBridge({ script: "sub/studio_bridge.py", payload: {} }),
      /BRIDGE_MISSING:sub\/studio_bridge\.py/
    );
  });

  test("reports a missing bridge script with its name", async () => {
    await assert.rejects(
      runPythonBridge({ script: "missing_bridge_for_test.py", payload: {} }),
      /BRIDGE_MISSING:missing_bridge_for_test\.py/
    );
  });
});
