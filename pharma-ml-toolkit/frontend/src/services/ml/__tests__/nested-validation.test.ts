import { describe, expect, it } from "vitest";
import { parseMLNestedValidationResult } from "../client";

describe("parseMLNestedValidationResult", () => {
  it("parses a nested Ridge result and retains the limitation statement", () => {
    const parsed = parseMLNestedValidationResult({
      dataset_id: "dataset-1",
      task: "regression",
      model: "ridge",
      features: ["x1", "x2"],
      target: "pIC50",
      group: "scaffold",
      outer_folds: 3,
      inner_folds: 2,
      seed: 42,
      folds: [
        { fold: 1, train_rows: 48, test_rows: 24, mae: 0.21, selected_alpha: 1 },
        { fold: 2, train_rows: 48, test_rows: 24, mae: 0.19, selected_alpha: 10 },
        { fold: 3, train_rows: 48, test_rows: 24, mae: 0.22, selected_alpha: 0.1 },
      ],
      mean_mae: 0.2067,
      limitations: "Estimates a fixed tuning procedure only.",
    });
    expect(parsed.metric_name).toBe("mean_absolute_error");
    expect(parsed.mean_metric).toBeCloseTo(0.2067);
    expect(parsed.group).toBe("scaffold");
    expect(parsed.folds).toHaveLength(3);
  });

  it("parses logistic balanced accuracy and fails closed on malformed scores", () => {
    const source = {
      dataset_id: "dataset-2",
      task: "classification",
      model: "logistic_regression",
      features: ["morgan_1"],
      target: "class",
      group: null,
      outer_folds: 3,
      inner_folds: 3,
      seed: 7,
<<<<<<< HEAD
      folds: [
        { fold: 1, train_rows: 48, test_rows: 24, balanced_accuracy: 0.8, selected_C: 1 },
        { fold: 2, train_rows: 48, test_rows: 24, balanced_accuracy: 0.75, selected_C: 1 },
      ],
=======
      folds: [{ fold: 1, train_rows: 48, test_rows: 24, balanced_accuracy: 0.8, selected_C: 1 }],
>>>>>>> origin/audit/legacy-webgui-to-windows-2026-12-29
      mean_balanced_accuracy: 0.8,
      limitations: "Group choice remains the user's responsibility.",
    };
    expect(parseMLNestedValidationResult(source).metric_name).toBe("balanced_accuracy");
    expect(() => parseMLNestedValidationResult({
      ...source,
<<<<<<< HEAD
      folds: [
        { fold: 1, train_rows: 48, test_rows: 24, balanced_accuracy: Number.NaN },
        { fold: 2, train_rows: 48, test_rows: 24, balanced_accuracy: 0.7, selected_C: 1 },
      ],
=======
      folds: [{ fold: 1, train_rows: 48, test_rows: 24, balanced_accuracy: Number.NaN }],
>>>>>>> origin/audit/legacy-webgui-to-windows-2026-12-29
    })).toThrow(/finite outer-fold metric/i);
  });
});
