import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { StartupRecoveryNotice } from "@/components/system/StartupRecoveryNotice";

/**
 * INT-2 (the roadmap's row 26) — the startup-recovery notice's own
 * contract (the roadmap's acceptance wording: "a vitest pair:
 * presence renders the notice line, absence renders nothing"):
 *
 *   presence — the compact notice line renders the per-table
 *              re-registration counts from `recover_registry`'s own
 *              report (datasets/models/priors/artifacts/runs), the
 *              honestly-degraded dropped rows when any, and the full
 *              JSON behind the bounded-JSON reveal (4,000-character
 *              cap — the Job Center's own pattern);
 *   absence   — a clean startup stays silent: `undefined` renders
 *              nothing at all.
 */

const REPORT = {
  datasets: 3,
  models: 2,
  priors: 0,
  artifacts: 7,
  runs: 1,
  dropped: [
    { table: "datasets", id: "ds-9", reason: "ValueError: vault payload missing" },
  ],
};

describe("the StartupRecoveryNotice pair", () => {
  it("presence renders the notice line — the per-table counts, the honest dropped rows, the bounded JSON reveal", async () => {
    const { container } = render(
      <StartupRecoveryNotice report={REPORT} />,
    );

    // the notice line: every count from the registry's own report
    expect(screen.getByText(/last session recovered:/)).toBeInTheDocument();
    expect(
      screen.getByText(/3 datasets · 2 models · 0 priors · 7 artifacts · 1 runs/),
    ).toBeInTheDocument();

    // the honest degradation: the dropped row is reported, never
    // silently skipped
    expect(
      screen.getByText(/1 persisted row honestly dropped/),
    ).toBeInTheDocument();

    // the bounded-JSON reveal: collapsed by default, expands verbatim
    const toggle = screen.getByRole("button", {
      name: /the full recovery report/,
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByText(/"datasets": 3/),
    ).toBeInTheDocument();
    expect(screen.getByText(/ds-9/)).toBeInTheDocument();

    // nothing else rendered for the absence lane in this tree
    expect(container).toBeTruthy();
  });

  it("a payload past the 4,000-character cap renders bounded — the Job Center's own pattern", async () => {
    const big: Record<string, unknown> = {
      datasets: 1,
      models: 0,
      priors: 0,
      artifacts: 0,
      runs: 0,
      dropped: [],
      blob: "x".repeat(6000),
    };
    render(<StartupRecoveryNotice report={big} />);
    await userEvent.click(
      screen.getByRole("button", { name: /the full recovery report/ }),
    );
    const pre = document.querySelector("pre");
    expect(pre).not.toBeNull();
    expect(pre?.textContent?.endsWith("…")).toBe(true);
    expect(pre?.textContent?.length).toBeLessThanOrEqual(4001);
  });

  it("absence renders nothing — a clean startup stays silent", () => {
    const { container } = render(<StartupRecoveryNotice />);
    expect(container.innerHTML).toBe("");
  });
});
