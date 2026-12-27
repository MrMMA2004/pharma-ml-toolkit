/**
 * The capability census card's DETAIL drill-down — the r426 connect-up
 * (GET /api/v1/capabilities/{capability_id}'s first SPA consumer).
 *
 * The user flows under test (the capabilities service mocked at the
 * network boundary only; the card and the DOM are real):
 *
 *   the detail read — the id input + fetch ride the DETAIL lane and
 *                     render the FULL registry record: the backend
 *                     module, the public API surface and the engines
 *                     (fields the census summary omits);
 *   the null body   — the route's null answer for an unknown id
 *                     surfaces as the typed refusal, never an empty
 *                     row laundered as a record;
 *   the empty input — a fetch without an id never leaves the browser.
 */

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const censusMocks = vi.hoisted(() => ({
  capabilities: vi.fn(),
  capability: vi.fn(),
}));
vi.mock("@/services/capabilities/client", () => ({
  capabilitiesApi: {
    capabilities: censusMocks.capabilities,
    capability: censusMocks.capability,
  },
}));

import { CapabilityCensusCard } from "@/components/system/CapabilityCensusCard";

const CENSUS = {
  total: 1,
  by_card: { "machine-learning": 1 },
  by_status: { integrated: 1 },
  capabilities: [
    {
      capability_id: "ml.scaffold-split",
      name: "Scaffold-aware splitting",
      card: "machine-learning",
      workspace: "machine-learning",
      status: "integrated",
      tests: ["tests/test_frontend_ml_split.py"],
      optional_deps: [],
    },
  ],
};

const DETAIL = {
  capability_id: "ml.scaffold-split",
  name: "Scaffold-aware splitting",
  backend_module: "pharmaml.ml.splits",
  frontend_module: null,
  public_api: ["scaffold_split", "ScaffoldSplitter"],
  card: "machine-learning",
  workspace: "machine-learning",
  status: "integrated",
  tests: ["tests/test_frontend_ml_split.py"],
  optional_deps: [],
  engines: ["scikit-learn"],
};

beforeEach(() => {
  censusMocks.capabilities.mockResolvedValue(CENSUS);
  censusMocks.capability.mockReset();
});

describe("the census card's detail drill-down", () => {
  it("reads one capability's FULL record through the detail lane", async () => {
    censusMocks.capability.mockResolvedValue(DETAIL);
    render(<CapabilityCensusCard />);

    await screen.findByText("Live capability census");

    await userEvent.type(
      screen.getByLabelText("The capability id to inspect"),
      "ml.scaffold-split",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Read the detail lane" }),
    );

    await waitFor(() => {
      expect(censusMocks.capability).toHaveBeenCalledWith("ml.scaffold-split");
    });
    // the fields the census summary omits are rendered from the detail
    await waitFor(() => {
      expect(screen.getByText(/backend pharmaml.ml.splits/)).toBeInTheDocument();
    });
    expect(
      screen.getByText(/public API: scaffold_split · ScaffoldSplitter/),
    ).toBeInTheDocument();
    expect(screen.getByText(/engines: scikit-learn/)).toBeInTheDocument();
  });

  it("surfaces the route's null body (an unknown id) as the typed refusal", async () => {
    censusMocks.capability.mockRejectedValue(
      new Error(
        "capability detail no.such: the registry returned no record for this capability_id",
      ),
    );
    render(<CapabilityCensusCard />);
    await screen.findByText("Live capability census");

    await userEvent.type(
      screen.getByLabelText("The capability id to inspect"),
      "no.such",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Read the detail lane" }),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /returned no record/,
      );
    });
  });

  it("refuses an empty id client-side — the request never leaves the browser", async () => {
    render(<CapabilityCensusCard />);
    await screen.findByText("Live capability census");

    await userEvent.click(
      screen.getByRole("button", { name: "Read the detail lane" }),
    );

    expect(censusMocks.capability).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /name a capability_id first/,
    );
  });
});
