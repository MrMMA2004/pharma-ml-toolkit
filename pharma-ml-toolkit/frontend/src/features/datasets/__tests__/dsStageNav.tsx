import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { WorkspaceId } from "@/app/workspaces";

import { DatasetsPage } from "@/features/datasets/DatasetsPage";

/**
 * part27 Phase 5 (r456) — the shared stage-navigation helpers for the
 * Datasets page tests.
 *
 * After the WorkflowShell migration only ONE stage renders at a time
 * (the page's eight lanes are stage-gated behind the shell's nav rail),
 * so every suite that drives a lane must first open the stage exactly
 * the way a user does: the number-prefixed nav button. These helpers
 * keep that drive pattern uniform across the lane suites — and they
 * run against each test file's OWN service mocks (vi.mock is applied
 * per file, so the DatasetsPage the helper renders is the same mocked
 * graph the file already set up). renderAtStage accepts the page's own
 * props (the DS-3 onNavigate lane) so the register-lane suite can pass
 * them through.
 */

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Click the shell nav button for a stage label ("1 · Import"). */
export async function gotoStage(label: string): Promise<void> {
  await userEvent.click(
    screen.getByRole("button", {
      name: new RegExp(`\\d+ · ${escapeRegex(label)}$`),
    }),
  );
}

/**
 * Render the page (with its optional props) and open a stage. Without
 * a label the page stands at the Overview — the shell's registry cards
 * plus the page's own overviewExtra (the demo-data lane + the §11.1
 * orientation).
 */
export async function renderAtStage(
  label?: string,
  props?: { onNavigate?: (id: WorkspaceId) => void },
): Promise<void> {
  render(<DatasetsPage {...props} />);
  if (label !== undefined) {
    await gotoStage(label);
  }
}
