import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AdvancedValidationPanel } from "../AdvancedValidationPanel";
import { advancedValidationApi } from "@/services/ml/advancedValidation";
import type { DatasetView } from "@/services/datasets/client";

/**
 * r782 — the provenance surface and the cross-run deltas (brainstorm
 * items 8 + 9).
 *
 * Pinned here:
 *  - the run provenance card (schema / inputs / environment) renders
 *    from a completed result's `provenance` object, with the honest
 *    unsigned-records notice;
 *  - the comparison table carries the per-metric Delta + Direction
 *    columns and the cross-run verdict sentence;
 *  - the onResult payload (what the stage download exports as CSV)
 *    carries the delta/direction fields too.
 */

vi.mock("@/services/ml/advancedValidation", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/ml/advancedValidation")>();
  return { ...actual, advancedValidationApi: { uncertainty: vi.fn() } };
});

const uncertaintyRun = vi.fn();

function dataset(id: string): DatasetView {
  return {
    dataset_id: id,
    name: `${id}.csv`,
    source_filename: `${id}.csv`,
    size_bytes: 4096,
    shape: [60, 4],
    columns: ["sample_id", "x1", "x2", "response"],
    target: "response",
    task: "regression",
    n_features: 2,
    feature_names: ["x1", "x2"],
    classes: null,
    class_counts: null,
    dropped_columns: [],
    categorical_columns: ["sample_id"],
    summary: {},
    created_at: "2026-12-30T00:00:00Z",
  };
}

const DATASETS: readonly DatasetView[] = [
  dataset("ds-train"),
  dataset("ds-calib"),
  dataset("ds-test"),
];
const SELECTED: DatasetView = DATASETS[0]!;

async function runUncertainty(result: Record<string, unknown>) {
  uncertaintyRun.mockResolvedValue(result);
  const user = userEvent.setup();
  const onResult = vi.fn();
  render(
    <AdvancedValidationPanel datasets={DATASETS} selected={SELECTED} onResult={onResult} />,
  );
  await user.selectOptions(screen.getByLabelText("Analysis"), "uncertainty");
  await user.selectOptions(screen.getByLabelText("Training dataset"), "ds-train");
  await user.selectOptions(screen.getByLabelText("Calibration dataset"), "ds-calib");
  await user.selectOptions(screen.getByLabelText("Test dataset"), "ds-test");
  await user.type(screen.getByLabelText("Target"), "response");
  await user.type(screen.getByLabelText("Leakage-unit key"), "key");
  await user.click(screen.getByRole("button", { name: "Run analysis" }));
  await screen.findByText("Analysis completed");
  return { user, onResult };
}

describe("the run-provenance surface (item 8)", () => {
  beforeEach(() => {
    uncertaintyRun.mockReset();
    vi.mocked(advancedValidationApi.uncertainty).mockImplementation(uncertaintyRun);
  });

  it("renders the provenance card with its schema, inputs and honest notice", async () => {
    await runUncertainty({
      coverage: 0.9,
      alpha: 0.1,
      provenance: {
        schema: "pharmaml-uncertainty-run/1",
        inputs: { train: { sha256: "a".repeat(64) } },
        environment: { python: "3.12", platform: "win32" },
      },
    });

    const card = screen.getByRole("group", { name: "Run provenance details" });
    expect(
      screen.getByText("Run provenance (schema, inputs, environment)"),
    ).toBeInTheDocument();
    expect(card.textContent).toContain("pharmaml-uncertainty-run/1");
    expect(card.textContent).toContain("python");
    expect(screen.getByText(/Unsigned records captured by the backend/)).toBeInTheDocument();
  });

  it("stays absent when the result carries no provenance object", async () => {
    await runUncertainty({ coverage: 0.9, alpha: 0.1 });
    expect(
      screen.queryByText("Run provenance (schema, inputs, environment)"),
    ).not.toBeInTheDocument();
  });
});

describe("the cross-run deltas and verdict (item 9)", () => {
  const buildReport = (coverage: number, meanWidth: number) => ({
    provenance: {
      schema: "pharmaml-uncertainty-run/1",
      inputs: {
        train: { sha256: "a".repeat(64) },
        calibration: { sha256: "b".repeat(64) },
        test: { sha256: "c".repeat(64) },
      },
      parameters: { workflow: "split-conformal-ridge", alpha: 0.1, features: ["x1", "x2"] },
      environment: { python: "3.12", platform: "win32" },
    },
    coverage,
    mean_width: meanWidth,
    n_test: 35,
  });

  async function compareReports(first: File, second: File) {
    const user = userEvent.setup();
    const onResult = vi.fn();
    render(
      <AdvancedValidationPanel datasets={DATASETS} selected={SELECTED} onResult={onResult} />,
    );
    await user.click(screen.getByText("Compare saved uncertainty reports (JSON)"));
    await user.upload(screen.getByLabelText("First uncertainty report (JSON)"), first);
    await user.upload(screen.getByLabelText("Second uncertainty report (JSON)"), second);
    await user.click(screen.getByRole("button", { name: "Compare reports" }));
    await screen.findByText("Comparison complete");
    return onResult;
  }

  function reportFile(report: unknown, name: string) {
    return new File([JSON.stringify(report)], name, { type: "application/json" });
  }

  it("renders the delta and direction columns with the cross-run verdict", async () => {
    await compareReports(
      reportFile(buildReport(0.88, 0.85), "first.json"),
      reportFile(buildReport(0.9, 0.9), "second.json"),
    );

    expect(
      screen.getByText(/Same inputs, workflow, parameters and environment: 1 metric\(s\) improved, 1 regressed/),
    ).toBeInTheDocument();
    expect(screen.getByText("Delta")).toBeInTheDocument();
    expect(screen.getByText("Direction")).toBeInTheDocument();
    expect(screen.getByText("Nominal coverage target")).toBeInTheDocument();

    const rows = screen.getAllByRole("row");
    const coverageRow = rows.find((row) => row.textContent?.startsWith("coverage"));
    expect(coverageRow?.textContent).toContain("improved");
    const widthRow = rows.find((row) => row.textContent?.startsWith("mean_width"));
    expect(widthRow?.textContent).toContain("regressed");
  });

  it("publishes the delta fields in the stage-result rows (the CSV export carries them)", async () => {
    const onResult = await compareReports(
      reportFile(buildReport(0.88, 0.85), "first.json"),
      reportFile(buildReport(0.9, 0.9), "second.json"),
    );

    await waitFor(() => {
      expect(onResult).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Saved uncertainty report comparison",
          rows: expect.arrayContaining([
            expect.objectContaining({
              section: "verdict",
              metric: "Cross-run summary",
              value: expect.stringContaining("1 metric(s) improved"),
            }),
            expect.objectContaining({
              section: "metrics",
              metric: "coverage",
              delta: expect.anything(),
              direction: "improved",
              nominal_coverage_target_first: 0.9,
              nominal_coverage_target_second: 0.9,
            }),
          ]),
        }),
      );
    });
  });

  it("states the honest non-comparable verdict when workflows differ", async () => {
    const divergent = buildReport(0.9, 0.8);
    divergent.provenance.parameters = { ...divergent.provenance.parameters, workflow: "split-conformal-logistic" };
    await compareReports(reportFile(buildReport(0.9, 0.8), "a.json"), reportFile(divergent, "b.json"));

    expect(
      screen.getByText(/differ in provenance; metrics are not directly comparable/),
    ).toBeInTheDocument();
  });
});

import { waitFor } from "@testing-library/react";
