import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { en } from "@/services/i18n";

describe("generative figure lanes", () => {
  it("centralizes their titles and descriptions in i18n", () => {
    expect(en.figureFamilyLane.lanes.generativeRl.title).toBe(
      "RL introspection figure",
    );
    expect(en.figureFamilyLane.lanes.generativeMcts.title).toBe(
      "MCTS introspection figure",
    );
    expect(en.figureFamilyLane.lanes.generativeExtra.title).toBe(
      "Extra generative panels",
    );
    const source = readFileSync("src/features/generative/GenerativePage.tsx", "utf8");
    expect(source).toContain("t.figureFamilyLane.lanes.generativeRl.title");
    expect(source).toContain("t.figureFamilyLane.lanes.generativeMcts.title");
    expect(source).toContain("t.figureFamilyLane.lanes.generativeExtra.title");
  });
});