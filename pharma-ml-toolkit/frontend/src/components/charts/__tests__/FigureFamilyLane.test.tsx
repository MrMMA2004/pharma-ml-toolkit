import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FigureFamilyLane } from "@/components/charts/FigureFamilyLane";

const artifactsMocks = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: artifactsMocks.download },
}));
vi.mock("@/services/artifacts/download", () => ({
  saveDownloadedBlob: vi.fn(async () => ({ saved: true })),
}));

const artifact = {
  artifact_id: "art-1",
  kind: "figure",
  filename: "family.png",
  size_bytes: 1024,
  sha256: "a".repeat(64),
  content_type: "image/png",
  created_at: "2026-12-24T00:00:00Z",
  meta: {},
};

describe("FigureFamilyLane", () => {
  beforeEach(() => {
    artifactsMocks.download.mockReset();
  });

  it("renders the selected family through onRender and shows the artifact", async () => {
    const onRender = vi.fn().mockResolvedValue(artifact);
    const user = userEvent.setup();
    render(
      <FigureFamilyLane
        title="Demo lane"
        families={[
          { id: "alpha", label: "Alpha" },
          { id: "beta", label: "Beta" },
        ]}
        onRender={onRender}
      />,
    );

    expect(screen.getByText("Demo lane")).toBeInTheDocument();
    await user.selectOptions(
      screen.getByLabelText("Demo lane chart family"),
      "beta",
    );
    await user.click(screen.getByRole("button", { name: /render figure artifact/i }));

    await waitFor(() => expect(onRender).toHaveBeenCalledWith("beta"));
    expect(await screen.findByText("family.png")).toBeInTheDocument();
  });

  it("downloads the rendered artifact and reports a verified digest", async () => {
    const onRender = vi.fn().mockResolvedValue(artifact);
    artifactsMocks.download.mockResolvedValue({
      digest_verified: true,
      actual_sha256: "b".repeat(64),
      filename: "family.png",
    });
    const user = userEvent.setup();
    render(
      <FigureFamilyLane
        title="Demo lane"
        families={[{ id: "alpha", label: "Alpha" }]}
        onRender={onRender}
      />,
    );

    await user.click(screen.getByRole("button", { name: /render figure artifact/i }));
    await screen.findByText("family.png");
    await user.click(screen.getByRole("button", { name: /download/i }));

    await waitFor(() =>
      expect(screen.getByText(/digest verified/i)).toBeInTheDocument(),
    );
    expect(artifactsMocks.download).toHaveBeenCalledWith("art-1");
  });

  it("surfaces a render error without inventing an artifact", async () => {
    const onRender = vi.fn().mockRejectedValue(new Error("backend said no"));
    const user = userEvent.setup();
    render(
      <FigureFamilyLane
        title="Demo lane"
        families={[{ id: "alpha", label: "Alpha" }]}
        onRender={onRender}
      />,
    );

    await user.click(screen.getByRole("button", { name: /render figure artifact/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("backend said no");
    expect(screen.queryByText("family.png")).not.toBeInTheDocument();
  });

  it("renders extra controls for the selected family", async () => {
    const onRender = vi.fn().mockResolvedValue(artifact);
    const user = userEvent.setup();
    render(
      <FigureFamilyLane
        title="Demo lane"
        families={[
          { id: "alpha", label: "Alpha" },
          { id: "beta", label: "Beta" },
        ]}
        onRender={onRender}
        extraControls={(family) =>
          family === "beta" ? <span>beta extras</span> : null
        }
      />,
    );
    expect(screen.queryByText("beta extras")).not.toBeInTheDocument();
    await user.selectOptions(
      screen.getByLabelText("Demo lane chart family"),
      "beta",
    );
    expect(screen.getByText("beta extras")).toBeInTheDocument();
  });
});