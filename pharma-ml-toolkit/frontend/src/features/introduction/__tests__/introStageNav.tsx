import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  IntroductionPage,
  type IntroStageRequest,
} from "@/features/introduction/IntroductionPage";

/**
 * part27 Phase 5 (r457) — the shared stage-navigation helpers for the
 * Introduction page tests.
 *
 * After the WorkflowShell migration only ONE stage renders at a time
 * (the page's four sections are stage-gated behind the shell's nav
 * rail, the Overview carrying the caller-owned orientation), so every
 * suite that drives a section must first open the stage exactly the
 * way a user does: the number-prefixed nav button. These helpers keep
 * that drive pattern uniform across the suites — and they run against
 * each test file's OWN service mocks (vi.mock is applied per file, so
 * the IntroductionPage the helper renders is the same mocked graph
 * the file already set up).
 */

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Click the shell nav button for a stage label ("1 · The Ten Workspaces"). */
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
 * page's own overviewExtra (the offline badge, the lead paragraph,
 * the three architecture cards, the global demo-data lane).
 *
 * `stageRequest` / `onStageRequestConsumed` ride through so the
 * plumbing pairs can use the same render path. The RTL render result
 * is returned so callers can query the container's own structure.
 */
export async function renderAtStage(
  label?: string,
  stageRequest?: IntroStageRequest | null,
  onStageRequestConsumed?: () => void,
): Promise<ReturnType<typeof render>> {
  const view = render(
    <IntroductionPage
      stageRequest={stageRequest ?? null}
      onStageRequestConsumed={onStageRequestConsumed}
    />,
  );
  if (label !== undefined) {
    await gotoStage(label);
  }
  return view;
}
