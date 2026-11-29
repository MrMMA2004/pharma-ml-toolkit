import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * INT-3 (the roadmap's row 21) — the HelpTerm popover contract.
 *
 * The roadmap's acceptance: a popover that opens and renders. The
 * honest clauses pinned here:
 *
 *   the popover sources the engine's OWN rows through the shared
 *   session-cached glossary service (no term re-declared client-side);
 *   the term's short title and long explanation render on open;
 *   a slug the engine does not carry says so honestly instead of
 *   inventing a definition; a failed fetch surfaces the failure with
 *   a retry, never a fabricated entry; the popover closes on Escape.
 */

const glossaryMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/glossary/client", () => ({
  glossary: () => glossaryMock(),
  clearGlossaryCache: () => undefined,
}));

import { HelpTerm } from "@/components/help/HelpTerm";

const ENGINE_ROWS = [
  {
    term: "auc_pk",
    short: "AUC (pharmacokinetic)",
    long: "The area under the concentration-time curve — the total exposure, in concentration x time units.",
  },
  {
    term: "half_life",
    short: "Half-life",
    long: "The time plasma concentration takes to halve (the terminal phase).",
  },
];

function engineAnswer() {
  return {
    total: 2,
    source: "pharmaml.studio.glossary.GLOSSARY",
    rows: ENGINE_ROWS,
  };
}

beforeAll(() => {
  glossaryMock.mockResolvedValue(engineAnswer());
});

beforeEach(() => {
  glossaryMock.mockReset();
  glossaryMock.mockResolvedValue(engineAnswer());
});

describe("the HelpTerm popover — the INT-3 acceptance", () => {
  it("opens on click and renders the engine's own short + long", async () => {
    const user = userEvent.setup();
    render(<HelpTerm term="auc_pk" label="AUC" />);

    // the label renders beside the info icon; the tooltip is closed
    expect(screen.getByText("AUC")).toBeInTheDocument();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Help for AUC" }));
    const tooltip = screen.getByRole("tooltip");
    expect(tooltip).toHaveTextContent("AUC (pharmacokinetic)");
    expect(tooltip).toHaveTextContent(/total exposure/);
  });

  it("renders the loading state before the cached fetch resolves, then the entry", async () => {
    let resolveFetch: (value: ReturnType<typeof engineAnswer>) => void = () => {};
    glossaryMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );
    const user = userEvent.setup();
    render(<HelpTerm term="half_life" label="half_life" />);
    await user.click(screen.getByRole("button", { name: "Help for half_life" }));
    expect(screen.getByRole("tooltip")).toHaveTextContent(/loading the glossary/);

    resolveFetch(engineAnswer());
    expect(await screen.findByText("Half-life")).toBeInTheDocument();
  });

  it("says so honestly when the engine carries no such slug", async () => {
    const user = userEvent.setup();
    render(<HelpTerm term="not_a_slug" label="mystery" />);
    await user.click(screen.getByRole("button", { name: "Help for mystery" }));
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      /no glossary entry for not_a_slug/,
    );
  });

  it("surfaces a failed fetch with a retry — never a fabricated definition", async () => {
    glossaryMock.mockRejectedValueOnce(new Error("network down"));
    const user = userEvent.setup();
    render(<HelpTerm term="auc_pk" label="AUC" />);
    await user.click(screen.getByRole("button", { name: "Help for AUC" }));
    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip).toHaveTextContent(/glossary fetch failed/);
    expect(tooltip).toHaveTextContent("retry");

    // the retry re-fetches (the cache was cleared) and lands
    glossaryMock.mockResolvedValueOnce(engineAnswer());
    await user.click(screen.getByRole("button", { name: "retry" }));
    expect(await screen.findByText("AUC (pharmacokinetic)")).toBeInTheDocument();
  });

  it("closes on Escape", async () => {
    const user = userEvent.setup();
    render(<HelpTerm term="auc_pk" label="AUC" />);
    await user.click(screen.getByRole("button", { name: "Help for AUC" }));
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
