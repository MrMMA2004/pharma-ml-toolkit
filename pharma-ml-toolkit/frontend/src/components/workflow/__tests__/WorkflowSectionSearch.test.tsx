import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import {
  WorkflowSectionSearch,
  type WorkflowSectionSearchProps,
} from "@/components/workflow/WorkflowSectionSearch";

/**
 * part27 Phase 5 (r443) — the global subsection search UI, mounted in
 * the app header on EVERY workspace. This suite pins the Phase-5
 * search rules the component owns (the matching itself is the pure
 * core, pinned in features/workflows/__tests__/search.test.ts):
 *
 * - the empty state (a blank query) states the census — what the
 *   search covers — and never renders "everything";
 * - the no-result state is an explicit role=status line, never an
 *   empty panel;
 * - hits carry the workflow + subsection context (grouped by
 *   workflow; root hits read "the whole workflow");
 * - every hit routes with the exact pair (workflowId, stageId | null);
 * - Escape clears the query first and closes the panel second; focus
 *   leaving the disclosure closes it; touch/click selects.
 */
function renderSearch(
  overrides?: Partial<WorkflowSectionSearchProps>,
) {
  const onNavigate = vi.fn();
  const view = render(
    <WorkflowSectionSearch onNavigate={onNavigate} {...overrides} />,
  );
  return { ...view, onNavigate, user: userEvent.setup() };
}

describe("WorkflowSectionSearch (part27 Phase 5, r443)", () => {
  it("renders the labelled input with the honest index census as the placeholder", () => {
    renderSearch();
    const input = screen.getByRole("searchbox", {
      name: "Search workflow sections",
    });
    expect(input).toBeInTheDocument();
    expect(input).toHaveAttribute("placeholder", "Search 120 sections…");
  });

  it("focus with a blank query shows the census hint (never 'everything')", async () => {
    const { user } = renderSearch();
    await user.click(screen.getByRole("searchbox"));
    expect(
      screen.getByText(/search 120 sections across the ten workflows/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Section search results" })).toBeNull();
  });

  it("a no-match query renders the explicit no-result state", async () => {
    const { user } = renderSearch();
    const input = screen.getByRole("searchbox");
    await user.click(input);
    await user.type(input, "zzzz-not-a-thing");
    const status = screen.getByRole("status", { name: "no search results" });
    expect(status).toHaveTextContent(/no section matches/i);
    expect(status).toHaveTextContent("zzzz-not-a-thing");
  });

  it("hits render grouped by workflow with the subsection context and route the exact pair", async () => {
    const { user, onNavigate } = renderSearch();
    const input = screen.getByRole("searchbox");
    await user.click(input);
    await user.type(input, "docking");
    const group = screen.getByRole("group", { name: "Section search results" });
    // the workflow context header (the label appears in the header AND
    // the workflow-root hit's title line — at least the header stands)
    expect(
      within(group).getAllByText("Molecular Docking").length,
    ).toBeGreaterThanOrEqual(1);
    // the workflow-root hit reads the whole workflow
    const rootHit = within(group).getByRole("button", {
      name: "go to Molecular Docking",
    });
    expect(within(rootHit).getByText("the whole workflow")).toBeInTheDocument();
    // a stage hit carries the subsection and routes with its stage id
    // — the r450 truing: the shipped page's own "Configure Engine"
    // label is the authority (was "Select Engine" in the r442 draft,
    // whose description carried the word "docking"; the trued
    // description no longer matches the "docking" query, so the
    // stage-hit leg queries the label itself)
    await user.clear(input);
    await user.type(input, "configure engine");
    const stageHit = within(
      screen.getByRole("group", { name: "Section search results" }),
    ).getByRole("button", {
      name: "go to Molecular Docking — Configure Engine",
    });
    await user.click(stageHit);
    expect(onNavigate).toHaveBeenCalledWith("molecular-docking", "engine");
  });

  it("the workflow-root hit routes with a null stage id and resets the search", async () => {
    const { user, onNavigate } = renderSearch();
    const input = screen.getByRole("searchbox");
    await user.click(input);
    await user.type(input, "PK/PD");
    const group = screen.getByRole("group", { name: "Section search results" });
    await user.click(
      within(group).getByRole("button", { name: "go to PK/PD" }),
    );
    expect(onNavigate).toHaveBeenCalledWith("pkpd", null);
    // the query is cleared and the panel closed after routing
    expect(input).toHaveValue("");
    expect(
      screen.queryByRole("group", { name: "Section search results" }),
    ).toBeNull();
  });

  it("the r443-renamed stage is reachable by its task name with its context", async () => {
    const { user } = renderSearch();
    const input = screen.getByRole("searchbox");
    await user.click(input);
    await user.type(input, "non-compartmental");
    const group = screen.getByRole("group", { name: "Section search results" });
    expect(
      within(group).getAllByText("PK/PD").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      within(group).getByRole("button", {
        name: "go to PK/PD — Non-Compartmental Analysis",
      }),
    ).toBeInTheDocument();
  });

  it("Escape clears the query first, then closes the panel", async () => {
    const { user } = renderSearch();
    const input = screen.getByRole("searchbox");
    await user.click(input);
    await user.type(input, "docking");
    expect(
      screen.getByRole("group", { name: "Section search results" }),
    ).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(input).toHaveValue("");
    // still open after the clearing Escape (the census hint shows)
    expect(
      screen.getByText(/search 120 sections across the ten workflows/i),
    ).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(
      screen.queryByText(/search 120 sections across the ten workflows/i),
    ).toBeNull();
  });

  it("focus leaving the whole disclosure closes the panel", async () => {
    const { user } = renderSearch();
    const input = screen.getByRole("searchbox");
    await user.click(input);
    await user.type(input, "docking");
    expect(
      screen.getByRole("group", { name: "Section search results" }),
    ).toBeInTheDocument();
    // focusout bubbles where blur does not — React's onBlur rides it
    fireEvent.focusOut(input);
    expect(
      screen.queryByRole("group", { name: "Section search results" }),
    ).toBeNull();
  });
});
