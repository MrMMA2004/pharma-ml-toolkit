/**
 * The AD-method catalog lane's own contract (the r426 connect-up —
 * GET /api/v1/applicability-domain/catalog's first SPA consumer).
 *
 * The lane renders the registry's own answer: the four entry points
 * with their backend engines and default parameters, the shared
 * result columns, and the Williams plot's own columns. A failed read
 * surfaces through the error banner, never a fabricated catalog.
 */

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const adCatalogMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/ml/client", () => ({
  mlApi: { adCatalog: adCatalogMock },
}));

import { AdCatalogLane } from "@/features/ml/AdCatalogLane";

const CATALOG = {
  entryPoints: [
    {
      route: "/knn",
      backend: "knn_applicability_domain",
      defaults: { k: 5, percentile: 95, metric: "euclidean" },
    },
    {
      route: "/analyze",
      backend: "applicability_domain",
      defaults: { k: 5, percentile: 95, n_models: 30 },
    },
    {
      route: "/leverage-williams",
      backend: "leverage_williams (regression models only)",
      defaults: { residual_limit: 3, figure: false },
    },
    {
      route: "/domain-box",
      backend: "check_domain_box (persisted feature_ranges)",
      defaults: {},
    },
  ],
  resultColumns: [
    "name",
    "predicted",
    "prediction_sd",
    "knn_distance",
    "inside_ad",
  ],
  williamsColumns: ["name", "leverage", "std_residual", "inside"],
};

beforeEach(() => {
  adCatalogMock.mockReset();
});

describe("the AdCatalogLane (the registry's own answer)", () => {
  it("renders the four entry points with engines, defaults and both column sets", async () => {
    adCatalogMock.mockResolvedValue(CATALOG);
    render(<AdCatalogLane />);

    await userEvent.click(screen.getByRole("button", { name: "Read the catalog" }));

    await waitFor(() => {
      expect(adCatalogMock).toHaveBeenCalledWith();
    });
    await waitFor(() => {
      expect(screen.getByText("/knn")).toBeInTheDocument();
    });
    expect(screen.getByText("knn_applicability_domain")).toBeInTheDocument();
    expect(screen.getByText("leverage_williams (regression models only)")).toBeInTheDocument();
    // both the /knn and /analyze rows carry the shared k=5 · percentile=95 defaults
    expect(screen.getAllByText(/k=5 · percentile=95/).length).toBe(2);
    expect(
      screen.getByText(/name · predicted · prediction_sd/),
    ).toBeInTheDocument();
    expect(screen.getByText(/leverage · std_residual/)).toBeInTheDocument();
  });

  it("surfaces a failed catalog read through the error banner, never a fabricated table", async () => {
    adCatalogMock.mockRejectedValue(new Error("API 503: catalog unavailable"));
    render(<AdCatalogLane />);

    await userEvent.click(screen.getByRole("button", { name: "Read the catalog" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/unavailable/);
    });
  });

  it("states the read-first hint before any fetch", () => {
    render(<AdCatalogLane />);
    expect(
      screen.getByText(/Read the catalog to see the four analyze lanes/),
    ).toBeInTheDocument();
  });
});
