import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DescriptorCatalogPanel } from "@/features/datasets/DescriptorCatalogPanel";
import { api } from "@/services/api/client";
import { en, fmt } from "@/services/i18n";

/**
 * part25 Phase 3 item 18 — the catalog panel's contract: search/filter
 * over the stable-ID catalog, exact-column selection, the item-20
 * pre-run estimate, and the honest rdkit-only Apply gate. The network
 * boundary (api.get/api.post) is mocked; the panel is the real one.
 */

vi.mock("@/services/api/client", () => ({
  api: { get: vi.fn(), post: vi.fn() },
}));

const MOLWT = {
  id: "rdkit.MolWt",
  kind: "descriptor",
  family: "rdkit_2d",
  label: "MolWt",
  description: "Molecular weight (RDDkit docstring)",
  unit: "g/mol",
  cost: "cheap",
  missing_behavior: "row_dropped",
  controls: {},
};

const MORGAN = {
  id: "fp.morgan",
  kind: "fingerprint",
  family: "fingerprint",
  label: "Morgan (ECFP-style)",
  description: "Circular-environment fingerprint.",
  unit: null,
  cost: "cheap",
  missing_behavior: "row_dropped",
  controls: { radius: { default: 2 } },
};

describe("DescriptorCatalogPanel (part25 Phase 3 item 18)", () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset();
    vi.mocked(api.post).mockReset();
    vi.mocked(api.get).mockResolvedValue({
      total: 2,
      entries: [MOLWT, MORGAN],
    });
  });

  it("lists the catalog entries with unit, cost and family", async () => {
    render(<DescriptorCatalogPanel nRows={100} onApplyColumns={() => {}} />);
    await waitFor(() => {
      expect(
        screen.getByText(fmt(en.datasetsDescriptorGeneration.totalEntriesTemplate, "2")),
      ).toBeTruthy();
    });
    expect(screen.getByText("rdkit.MolWt")).toBeTruthy();
    expect(screen.getByText("g/mol")).toBeTruthy();
    expect(screen.getByText("fp.morgan")).toBeTruthy();
    expect(screen.getAllByText(en.datasetsDescriptorGeneration.undocumentedUnit).length).toBeGreaterThan(0);
  });

  it("passes the search query and family filter to the catalog lane", async () => {
    render(<DescriptorCatalogPanel nRows={10} onApplyColumns={() => {}} />);
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    fireEvent.change(screen.getByLabelText(en.datasetsDescriptorGeneration.searchLabel), {
      target: { value: "weight" },
    });
    fireEvent.change(screen.getByLabelText(en.datasetsDescriptorGeneration.familyLabel), {
      target: { value: "rdkit_2d" },
    });
    await waitFor(() => {
      const last = vi.mocked(api.get).mock.calls.at(-1)?.[0] as string;
      expect(last).toContain("q=weight");
      expect(last).toContain("family=rdkit_2d");
    });
  });

  it("selecting an entry fetches and shows the estimate", async () => {
    vi.mocked(api.post).mockResolvedValue({
      columns: 1,
      n_rows: 250,
      estimated_bytes: 2000,
      note: "arithmetic",
    });
    render(<DescriptorCatalogPanel nRows={250} onApplyColumns={() => {}} />);
    await waitFor(() => expect(screen.getByLabelText(fmt(en.datasetsDescriptorGeneration.selectRowTemplate, "MolWt"))).toBeTruthy());
    fireEvent.click(screen.getByLabelText(fmt(en.datasetsDescriptorGeneration.selectRowTemplate, "MolWt")));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/chemistry/descriptor-estimate",
        { selection: ["rdkit.MolWt"], n_rows: 250 },
      );
    });
    expect(screen.getByTestId("catalog-estimate").textContent).toContain(
      "250 rows: 1 columns",
    );
  });

  it("applies rdkit selections and gates fingerprint selections honestly", async () => {
    const onApply = vi.fn();
    render(<DescriptorCatalogPanel nRows={10} onApplyColumns={onApply} />);
    await waitFor(() => expect(screen.getByLabelText(fmt(en.datasetsDescriptorGeneration.selectRowTemplate, "MolWt"))).toBeTruthy());
    fireEvent.click(screen.getByLabelText(fmt(en.datasetsDescriptorGeneration.selectRowTemplate, "MolWt")));
    const apply = screen.getByRole("button", {
      name: fmt(en.datasetsDescriptorGeneration.applyCountTemplate, "1"),
    });
    fireEvent.click(apply);
    expect(onApply).toHaveBeenCalledWith(["rdkit.MolWt"]);

    fireEvent.click(screen.getByLabelText(fmt(en.datasetsDescriptorGeneration.selectRowTemplate, "Morgan (ECFP-style)")));
    await waitFor(() => {
      expect(
        screen.getByText(en.datasetsDescriptorGeneration.exactColumnNote),
      ).toBeTruthy();
    });
    expect(
      (screen.getByRole("button", {
        name: fmt(en.datasetsDescriptorGeneration.applyCountTemplate, "2"),
      }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });
});
