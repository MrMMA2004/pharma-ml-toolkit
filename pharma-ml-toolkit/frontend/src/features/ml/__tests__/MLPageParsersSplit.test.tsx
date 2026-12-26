import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("MLPage parsers split", () => {
  it("moves the pure parsers, validators, and samples into a focused module", () => {
    const page = readFileSync("src/features/ml/MLPage.tsx", "utf8");
    const source = readFileSync("src/features/ml/mlPageParsers.ts", "utf8");
    expect(source).toContain("export function parseMatrixLines");
    expect(source).toContain("export function adSpaceRequest");
    expect(source).toContain("export function parseJsonObject");
    expect(source).toContain("export function parseJsonRowLines");
    expect(source).toContain("export const KNN_TRAIN_SAMPLE");
    expect(source).toContain("export const KNN_TEST_SAMPLE");
    expect(source).toContain("export const BOX_METADATA_SAMPLE");
    expect(source).toContain("export const BOX_ROWS_SAMPLE");
    expect(source).toContain("export function describeError");
    expect(source).toContain("export function validateModelParams");
    expect(page).toContain(
      '} from "@/features/ml/mlPageParsers";',
    );
    expect(page).not.toContain("function parseMatrixLines");
    expect(page).not.toContain("function validateModelParams");
  });
});
