import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { MLPage } from "@/features/ml/MLPage";

/**
 * part27 Phase 5 (r446) — the shared stage-navigation helpers for the
 * Machine Learning page tests.
 *
 * After the WorkflowShell migration only ONE stage renders at a time
 * (the page's twenty-nine lanes are stage-gated behind the shell's
 * nav rail), so every suite that drives a lane must first open the
 * stage exactly the way a user does: the number-prefixed nav button.
 * These helpers keep that drive pattern uniform across the lane
 * suites — and they run against each test file's OWN service mocks
 * (vi.mock is applied per file, so the MLPage the helper renders is
 * the same mocked graph the file already set up).
 */

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Click the shell nav button for a stage label ("1 · Select Dataset"). */
export async function gotoStage(label: string): Promise<void> {
  await userEvent.click(
    screen.getByRole("button", {
      name: new RegExp(`\\d+ · ${escapeRegex(label)}$`),
    }),
  );
}

/**
 * Render the page and (optionally) open a stage. Without a label the
 * page stands at the Overview — the shell's registry cards plus the
 * page's own overviewExtra (the demo-data lane + the honest-state
 * orientation).
 */
export async function renderAtStage(label?: string): Promise<void> {
  render(<MLPage />);
  if (label !== undefined) {
    await gotoStage(label);
  }
}
