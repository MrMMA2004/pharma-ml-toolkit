import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { BulkActionBar } from "@/components/datasets/BulkActionBar";

/**
 * part25 Phase 9 — the bulk-action bar: the live selected count, the
 * filtered select-all, the explicit confirmation, the purge's SECOND
 * confirmation (the acknowledgement gate), and the per-ID results
 * summary.
 */

const base = {
  rowKind: "dataset" as const,
  filteredCount: 4,
  selectedIds: [],
  onSelectAll: vi.fn(),
  onClearSelection: vi.fn(),
  action: "delete" as const,
  busy: false,
  results: null,
  onConfirm: vi.fn(async () => undefined),
  onDismissResults: vi.fn(),
};

describe("the bulk-action bar", () => {
  it("shows the selected count out of the filtered total", () => {
    render(
      <BulkActionBar {...base} selectedIds={["ds-1", "ds-2"]} />,
    );
    expect(screen.getByText("2 of 4 datasets selected")).toBeInTheDocument();
  });

  it("select-all is scoped to the filter and disables at full coverage", async () => {
    render(
      <BulkActionBar {...base} selectedIds={["ds-1", "ds-2", "ds-3", "ds-4"]} />,
    );
    const selectAll = screen.getByRole("button", {
      name: "Select all 4 filtered datasets",
    });
    expect(selectAll).toBeDisabled();
    render(<BulkActionBar {...base} />);
    expect(
      screen.getByText("No datasets selected"),
    ).toBeInTheDocument();
  });

  it("the soft delete arms a confirmation naming the scope — no request yet", async () => {
    const onConfirm = vi.fn(async () => undefined);
    render(
      <BulkActionBar {...base} selectedIds={["ds-1"]} onConfirm={onConfirm} />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Delete 1 dataset \(to trash\)/ }),
    );
    expect(
      screen.getByText(/Move 1 dataset to the trash\?/),
    ).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
    // the confirm button fires the batch
    await userEvent.click(screen.getByRole("button", { name: "Move to trash" }));
    expect(onConfirm).toHaveBeenCalledWith("delete");
  });

  it("the purge requires the SECOND confirmation (the acknowledgement)", async () => {
    const onConfirm = vi.fn(async () => undefined);
    render(
      <BulkActionBar
        {...base}
        action="purge"
        selectedIds={["ds-1"]}
        onConfirm={onConfirm}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Permanently delete 1 dataset/ }),
    );
    expect(
      screen.getByText(/SECOND confirmation/),
    ).toBeInTheDocument();
    const final = screen.getByRole("button", {
      name: "Permanently delete",
    });
    expect(final).toBeDisabled();
    // the acknowledgement arms it
    await userEvent.click(
      screen.getByRole("checkbox", {
        // the label text follows the checkbox input
      }) ??
        screen.getByLabelText(/cannot be undone/, { selector: "input" }) ??
        screen.getByText(/cannot be undone/),
    );
    expect(final).toBeEnabled();
    await userEvent.click(final);
    expect(onConfirm).toHaveBeenCalledWith("purge");
  });

  it("the restore action fires directly (undo needs no gate)", async () => {
    const onConfirm = vi.fn(async () => undefined);
    render(
      <BulkActionBar
        {...base}
        action="restore"
        selectedIds={["ds-1"]}
        onConfirm={onConfirm}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Restore 1 dataset/ }),
    );
    expect(onConfirm).toHaveBeenCalledWith("restore");
  });

  it("the results summary lists every per-ID outcome", () => {
    render(
      <BulkActionBar
        {...base}
        selectedIds={["ds-1"]}
        results={{
          action: "bulk-delete",
          mode: "soft",
          outcomes: [
            { id: "ds-1", outcome: "deleted" },
            { id: "ds-nope", outcome: "unknown" },
          ],
          duplicates: ["ds-1"],
          summary: { deleted: 1, unknown: 1 },
        }}
      />,
    );
    expect(screen.getByText(/deleted: 1/)).toBeInTheDocument();
    expect(screen.getByText(/unknown: 1/)).toBeInTheDocument();
    expect(screen.getByText(/duplicates collapsed: 1/)).toBeInTheDocument();
    const rows = screen.getAllByRole("listitem");
    expect(
      rows.some((row) => row.textContent === "ds-1 — deleted"),
    ).toBe(true);
    expect(
      rows.some((row) => row.textContent === "ds-nope — unknown"),
    ).toBe(true);
  });
});
