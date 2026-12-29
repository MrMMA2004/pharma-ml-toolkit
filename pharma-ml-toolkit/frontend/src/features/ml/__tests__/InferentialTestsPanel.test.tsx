import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const analyzeMock = vi.hoisted(() => ({ analyze: vi.fn() }));

vi.mock("@/services/ml/inferential", () => ({
  inferentialApi: { analyze: analyzeMock.analyze },
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="inferential-box-plot" />,
}));

import { InferentialTestsPanel } from "@/features/ml/InferentialTestsPanel";

const RESULT = {
  groups: [
    { label: "Control", n: 4, mean: 2.5, std: 1.29099 },
    { label: "Dose A", n: 4, mean: 4.5, std: 1.29099 },
    { label: "Dose B", n: 4, mean: 7.5, std: 1.29099 },
  ],
  anova: {
    method: "Welch ANOVA" as const,
    df1: 2,
    df2: 6,
    F: 16.25,
    p_value: 0.0038,
  },
  tukey: [
    {
      method: "Tukey HSD" as const,
      group_a: "Control",
      group_b: "Dose A",
      mean_a: 2.5,
      mean_b: 4.5,
      difference: -2,
      standard_error: 0.91287,
      statistic: -2.19089,
      p_adjusted: 0.04,
    },
  ],
  games_howell: [
    {
      method: "Games–Howell" as const,
      group_a: "Control",
      group_b: "Dose A",
      mean_a: 2.5,
      mean_b: 4.5,
      difference: -2,
      standard_error: 0.91287,
      statistic: -2.19089,
      p_adjusted: 0.048,
    },
  ],
  n_groups: 3,
  n_observations: 12,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("InferentialTestsPanel", () => {
  it("runs named groups and publishes visual and exportable result data", async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    analyzeMock.analyze.mockResolvedValueOnce(RESULT);

    render(<InferentialTestsPanel onResult={onResult} />);

    await user.click(screen.getByRole("button", { name: "Run inferential tests" }));

    await waitFor(() => {
      expect(analyzeMock.analyze).toHaveBeenCalledWith([
        { label: "Control", values: [1.2, 1.4, 1.1, 1.5, 1.3] },
        { label: "Dose A", values: [1.8, 2.0, 1.7, 2.1, 1.9] },
        { label: "Dose B", values: [2.6, 2.4, 2.8, 2.7, 2.5] },
      ]);
    });

    expect(await screen.findByText("16.25")).toBeInTheDocument();
    expect(screen.getByText("0.0038")).toBeInTheDocument();
    expect(screen.getByText("Tukey HSD — family-wise error control")).toBeInTheDocument();
    expect(screen.getByText("Games–Howell — unequal variances and sample sizes")).toBeInTheDocument();
    expect(screen.getByTestId("inferential-box-plot")).toBeInTheDocument();
    expect(onResult).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Inferential group analysis",
        rows: expect.arrayContaining([
          expect.objectContaining({ section: "Welch ANOVA", p_value: 0.0038 }),
          expect.objectContaining({ section: "Tukey HSD", adjusted_p_value: 0.04 }),
          expect.objectContaining({ section: "Games–Howell", adjusted_p_value: 0.048 }),
        ]),
        figures: expect.arrayContaining([
          expect.objectContaining({ id: "inferential-group-distributions" }),
        ]),
      }),
    );
  });

  it("rejects constant groups locally before making an API request", async () => {
    const user = userEvent.setup();
    render(<InferentialTestsPanel />);

    const editor = screen.getByLabelText("Independent groups");
    await user.clear(editor);
    await user.type(editor, "Control: 1, 1, 1\nDose: 2, 3, 4");
    await user.click(screen.getByRole("button", { name: "Run inferential tests" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("non-zero variance");
    expect(analyzeMock.analyze).not.toHaveBeenCalled();
  });

  it("invalidates the stage export when the submitted input changes", async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    analyzeMock.analyze.mockResolvedValueOnce(RESULT);
    render(<InferentialTestsPanel onResult={onResult} />);

    await user.click(screen.getByRole("button", { name: "Run inferential tests" }));
    await screen.findByText("Tukey HSD — family-wise error control");

    const editor = screen.getByLabelText("Independent groups");
    fireEvent.change(editor, {
      target: { value: "Control: 1, 2, 3\nDose A: 2, 4, 6" },
    });

    await waitFor(() => {
      expect(onResult).toHaveBeenLastCalledWith(null);
    });
    expect(screen.getByText(/Group inputs changed after this result/i)).toBeInTheDocument();
  });
});
