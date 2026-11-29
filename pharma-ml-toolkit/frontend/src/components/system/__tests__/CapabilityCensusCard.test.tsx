import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CapabilityCensusCard } from "@/components/system/CapabilityCensusCard";

/**
 * INT-1 (the roadmap's row 25) — the live capability census card's own
 * contract as a component-level user flow, pinned against a mocked
 * 62-row registry payload (the roadmap's own acceptance wording):
 *
 *   the by-status summary — the total and every status count render
 *                          from the registry's own by_status block;
 *   the by-card chips     — the per-workspace counts render;
 *   the honest exceptions — collapsed by default; the toggle expands
 *                          exactly the rows whose status is not
 *                          "integrated", each naming its own tests and
 *                          optional deps;
 *   the empty-exceptions  — an all-integrated census says so instead
 *                          of an empty table;
 *   the failure lane      — a rejected census surfaces the error and
 *                          the retry re-fetches.
 *
 * The capabilities service is mocked at the module boundary only; the
 * component, its state machine, and the DOM are the real ones.
 */

const censusMocks = vi.hoisted(() => ({ capabilities: vi.fn() }));
vi.mock("@/services/capabilities/client", () => ({
  capabilitiesApi: { capabilities: censusMocks.capabilities },
}));

/** A 62-row payload: 59 integrated + 1 api + 1 cli + 1 blocked. */
function payload62(): {
  total: number;
  by_card: Record<string, number>;
  by_status: Record<string, number>;
  capabilities: Array<Record<string, unknown>>;
} {
  const rows: Array<Record<string, unknown>> = [];
  for (let i = 0; i < 59; i += 1) {
    rows.push({
      capability_id: `cap-int-${i}`,
      name: `Integrated capability ${i}`,
      card: "machine-learning",
      workspace: "machine-learning",
      status: "integrated",
      tests: [`tests/test_cap_${i}.py`],
      optional_deps: [],
    });
  }
  rows.push({
    capability_id: "ml.ad-box",
    name: "Domain of applicability box",
    card: "machine-learning",
    workspace: "machine-learning",
    status: "api",
    tests: ["tests/api/test_ml_domain.py"],
    optional_deps: ["scikit-learn"],
  });
  rows.push({
    capability_id: "md.plumed",
    name: "PLUMED CV parsing",
    card: "molecular-dynamics",
    workspace: "molecular-dynamics",
    status: "cli",
    tests: ["tests/test_md_cv.py", "tests/test_md_plumed.py"],
    optional_deps: ["mdanalysis"],
  });
  rows.push({
    capability_id: "dl.signing",
    name: "Windows code signing",
    card: "deep-learning",
    workspace: "deep-learning",
    status: "blocked",
    tests: [],
    optional_deps: ["certificate"],
  });
  return {
    total: 62,
    by_card: {
      "deep-learning": 1,
      "machine-learning": 60,
      "molecular-dynamics": 1,
    },
    by_status: { api: 1, blocked: 1, cli: 1, integrated: 59 },
    capabilities: rows,
  };
}

beforeEach(() => {
  censusMocks.capabilities.mockReset();
});

describe("the CapabilityCensusCard pair", () => {
  it("pins the by-status summary against a mocked 62-row payload", async () => {
    censusMocks.capabilities.mockResolvedValueOnce(payload62());
    render(<CapabilityCensusCard />);

    expect(
      await screen.findByText(/62 capabilities/),
    ).toBeInTheDocument();
    // every status count renders from the registry's own by_status
    expect(screen.getByText(/api 1/)).toBeInTheDocument();
    expect(screen.getByText(/blocked 1/)).toBeInTheDocument();
    expect(screen.getByText(/cli 1/)).toBeInTheDocument();
    expect(screen.getByText(/integrated 59/)).toBeInTheDocument();

    // the by-card chips render
    expect(screen.getByText(/machine-learning: 60/)).toBeInTheDocument();
    expect(screen.getByText(/molecular-dynamics: 1/)).toBeInTheDocument();
  });

  it("collapses the honest exceptions by default; the toggle expands exactly the not-integrated rows with their tests and optional deps", async () => {
    censusMocks.capabilities.mockResolvedValueOnce(payload62());
    render(<CapabilityCensusCard />);
    await screen.findByText(/62 capabilities/);

    const toggle = screen.getByRole("button", {
      name: /not integrated \(the honest exceptions\)/,
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    // the exception rows stay hidden until the toggle
    expect(screen.queryByText(/PLUMED CV parsing/)).toBeNull();

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(await screen.findByText(/PLUMED CV parsing/)).toBeInTheDocument();
    expect(screen.getByText(/Domain of applicability box/)).toBeInTheDocument();
    expect(screen.getByText(/Windows code signing/)).toBeInTheDocument();
    // the integrated rows never render in the exceptions table
    expect(screen.queryByText(/Integrated capability 0/)).toBeNull();
    // each exception names its own tests and optional deps
    expect(
      screen.getByText(/tests\/test_md_cv\.py · tests\/test_md_plumed\.py/),
    ).toBeInTheDocument();
    expect(screen.getByText(/optional: mdanalysis/)).toBeInTheDocument();
  });

  it("an all-integrated census says so instead of rendering an empty exceptions table", async () => {
    censusMocks.capabilities.mockResolvedValueOnce({
      total: 1,
      by_card: { datasets: 1 },
      by_status: { integrated: 1 },
      capabilities: [
        {
          capability_id: "cap-1",
          name: "The one capability",
          card: "datasets",
          workspace: "datasets",
          status: "integrated",
          tests: ["tests/test_cap_1.py"],
          optional_deps: [],
        },
      ],
    });
    render(<CapabilityCensusCard />);
    expect(
      await screen.findByRole("button", { name: /every row is integrated/ }),
    ).toBeInTheDocument();
  });

  it("surfaces a rejected census honestly, and the retry re-fetches", async () => {
    censusMocks.capabilities.mockRejectedValueOnce(
      new Error("registry read failed"),
    );
    render(<CapabilityCensusCard />);
    expect(await screen.findByText(/registry read failed/)).toBeInTheDocument();

    censusMocks.capabilities.mockResolvedValueOnce(payload62());
    await userEvent.click(
      screen.getByRole("button", { name: /Refresh/ }),
    );
    expect(await screen.findByText(/62 capabilities/)).toBeInTheDocument();
    expect(censusMocks.capabilities).toHaveBeenCalledTimes(2);
  });
});
