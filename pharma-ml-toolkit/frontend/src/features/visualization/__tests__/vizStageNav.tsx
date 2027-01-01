import { render, screen } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  VisualizationPage,
  type VizStageRequest,
} from "@/features/visualization/VisualizationPage";

/**
 * part27 Phase 5 (r458) — the shared stage-navigation helpers for the
 * Visualization page tests.
 *
 * After the WorkflowShell migration only ONE stage renders at a time
 * (the page's seven lanes are stage-gated behind the shell's nav rail —
 * the old stage-6 Filter/Compare and stage-7 Cross-workflow sections
 * ride the single folded `compare` stage together), so every suite
 * that drives a lane must first open the stage exactly the way a user
 * does: the number-prefixed nav button. These helpers keep that drive
 * pattern uniform across the lane suites — and they run against each
 * test file's OWN service mocks (vi.mock is applied per file, so the
 * VisualizationPage the helper renders is the same mocked graph the
 * file already set up). renderAtStage accepts the page's own props
 * (the stage-request pair) so the plumbing suite can pass them through.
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
 * plus the page's own overviewExtra (the demo-data lane + the §11.8
 * orientation).
 */
export async function renderAtStage(
  label?: string,
  props?: {
    stageRequest?: VizStageRequest | null;
    onStageRequestConsumed?: () => void;
  },
): Promise<RenderResult> {
  const view = render(<VisualizationPage {...props} />);
  if (label !== undefined) {
    await gotoStage(label);
  }
  return view;
}
