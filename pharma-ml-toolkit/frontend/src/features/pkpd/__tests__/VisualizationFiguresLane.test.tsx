import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PKPDPage } from "@/features/pkpd/PKPDPage";

/**
 * part33 — the PK/PD Exposure/Response Visualization stage's two backend
 * visualization figure lanes: POST /api/v1/visualization/concentration-profile
 * and POST /api/v1/visualization/dose-accumulation (viz/pharma_plots.py).
 * The page, state machines and DOM are real; services are mocked at the
 * network boundary only.
 */

const pkpdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  nca: vi.fn(),
  bateman: vi.fn(),
  concentrationProfile: vi.fn(),
  doseAccumulation: vi.fn(),
}));

vi.mock("@/services/pkpd/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/pkpd/client")>();
  return {
    ...actual,
    pkpdApi: {
      ...actual.pkpdApi,
      catalog: pkpdMocks.catalog,
      nca: pkpdMocks.nca,
      bateman: pkpdMocks.bateman,
    },
  };
});

vi.mock("@/services/visualization/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/visualization/client")>();
  return {
    ...actual,
    vizApi: {
      ...actual.vizApi,
      concentrationProfile: pkpdMocks.concentrationProfile,
      doseAccumulation: pkpdMocks.doseAccumulation,
    },
  };
});

vi.mock("@/services/artifacts/download", () => ({
  saveDownloadedBlob: vi.fn(async () => ({ saved: true })),
}));

const artifactsMocks = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock("@/services/artifacts/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/artifacts/client")>();
  return {
    ...actual,
    artifactsApi: {
      ...actual.artifactsApi,
      download: artifactsMocks.download,
    },
  };
});

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list },
}));

const jobsMocks = vi.hoisted(() => ({ result: vi.fn() }));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: jobsMocks.result },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

const GRID_TIMES = Array.from({ length: 49 }, (_, i) => i * 0.5);
const BATEMAN_ANSWER = {
  dose_per_volume: 5,
  ka: 1.5,
  ke: 0.25,
  n_points: 49,
  times: GRID_TIMES,
  concentration: GRID_TIMES.map(
    (t) => 5 * (Math.exp(-0.25 * t) - Math.exp(-1.5 * t)),
  ),
};

const PROFILE_ARTIFACT = {
  artifact_id: "art-profile-1",
  kind: "figure",
  filename: "concentration-profile.png",
  size_bytes: 12000,
  sha256: "b".repeat(64),
  content_type: "image/png",
  created_at: "2026-12-24T00:00:00Z",
  meta: { n_points: 49, format: "PNG", dpi: 150 },
};

const ACCUM_ARTIFACT = {
  artifact_id: "art-accum-1",
  kind: "figure",
  filename: "dose-accumulation.png",
  size_bytes: 13000,
  sha256: "c".repeat(64),
  content_type: "image/png",
  created_at: "2026-12-24T00:00:00Z",
  meta: { tau: 12, n_doses: 6, format: "PNG", dpi: 150 },
};

beforeEach(() => {
  vi.clearAllMocks();
  pkpdMocks.catalog.mockResolvedValue({
    groups: [
      { group: "noncompartmental", routes: ["nca"], backend: "pk.nca" },
    ],
  });
  pkpdMocks.bateman.mockResolvedValue(BATEMAN_ANSWER);
  pkpdMocks.concentrationProfile.mockResolvedValue({
    artifact: PROFILE_ARTIFACT,
    n_points: 49,
    data: {
      times: BATEMAN_ANSWER.times,
      conc: BATEMAN_ANSWER.concentration,
    },
  });
  pkpdMocks.doseAccumulation.mockResolvedValue({
    artifact: ACCUM_ARTIFACT,
    tau: 12,
    n_doses: 6,
    data: { times: [0, 12], conc: [0, 5] },
  });
  artifactsMocks.download.mockImplementation(async (id: string) => ({
    blob: new Blob(["png"]),
    filename: id === "art-profile-1" ? "concentration-profile.png" : "dose-accumulation.png",
    sha256: id === "art-profile-1" ? "b".repeat(64) : "c".repeat(64),
    actual_sha256: id === "art-profile-1" ? "b".repeat(64) : "c".repeat(64),
    digest_verified: true,
  }));
  datasetsMocks.list.mockResolvedValue({ datasets: [] });
  jobsMocks.result.mockResolvedValue({});
});

async function gotoStage(label: string): Promise<void> {
  await userEvent.click(
    screen.getByRole("button", {
      name: new RegExp(`\\d+ · ${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`),
    }),
  );
}

describe("the PK/PD backend visualization figure lanes", () => {
  it("registers the concentration profile from the simulated curve", async () => {
    render(<PKPDPage />);
    await gotoStage("Fit/Simulate");
    await userEvent.click(
      screen.getByRole("button", { name: /^Simulate$/ }),
    );
    await waitFor(() => expect(pkpdMocks.bateman).toHaveBeenCalledTimes(1));

    await gotoStage("Exposure/Response Visualization");
    const button = await screen.findByRole("button", {
      name: "Register concentration profile",
    });
    expect(button).toBeEnabled();
    await userEvent.click(button);

    await waitFor(() =>
      expect(pkpdMocks.concentrationProfile).toHaveBeenCalledTimes(1),
    );
    const options = pkpdMocks.concentrationProfile.mock.calls[0]?.[0] as {
      times: number[];
      conc: number[];
      auc: number | null;
      format: string;
    };
    expect(options.times).toEqual(BATEMAN_ANSWER.times);
    expect(options.conc).toEqual(BATEMAN_ANSWER.concentration);
    expect(options.auc).toBeNull();
    expect(options.format).toBe("PNG");
    await waitFor(() =>
      expect(screen.getByText(/concentration-profile\.png/)).toBeInTheDocument(),
    );
    expect(screen.getByText(/digest verified/)).toBeInTheDocument();
  });

  it("registers the dose-accumulation figure from the explicit inputs", async () => {
    render(<PKPDPage />);
    await gotoStage("Exposure/Response Visualization");
    expect(
      screen.getByRole("button", { name: "Register concentration profile" }),
    ).toBeDisabled();

    await userEvent.clear(screen.getByLabelText("dose accumulation dose (mg)"));
    await userEvent.type(
      screen.getByLabelText("dose accumulation dose (mg)"),
      "250",
    );
    await userEvent.clear(screen.getByLabelText("dose accumulation tau (h)"));
    await userEvent.type(
      screen.getByLabelText("dose accumulation tau (h)"),
      "8",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Register dose accumulation" }),
    );

    await waitFor(() =>
      expect(pkpdMocks.doseAccumulation).toHaveBeenCalledTimes(1),
    );
    expect(pkpdMocks.doseAccumulation).toHaveBeenCalledWith({
      dose: 250,
      tau: 8,
      tHalf: 6,
      ke: null,
      vd: 30,
      f: 1,
      nDoses: 6,
      title: "PK/PD — repeated dosing approach to steady state",
      format: "PNG",
      dpi: 150,
    });
    await waitFor(() =>
      expect(screen.getByText(/dose-accumulation\.png/)).toBeInTheDocument(),
    );
    expect(screen.getByText(/digest verified/)).toBeInTheDocument();
  });
});
