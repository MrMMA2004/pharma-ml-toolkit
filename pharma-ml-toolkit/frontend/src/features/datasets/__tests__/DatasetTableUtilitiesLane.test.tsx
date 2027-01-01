import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DatasetTableUtilitiesLane } from "../DatasetTableUtilitiesLane";

describe("DatasetTableUtilitiesLane", () => {
  it("appends selected files and hands the resulting CSV to the dataset upload flow", async () => {
    const onSelectMergedFile = vi.fn();
    render(<DatasetTableUtilitiesLane onSelectMergedFile={onSelectMergedFile} />);
    const files = [
      new File(["SMILES,activity\nCCO,5.2\n"], "train.csv", { type: "text/csv" }),
      new File(["SMILES,batch\nCCN,A\n"], "test.csv", { type: "text/csv" }),
    ];
    fireEvent.change(screen.getByLabelText("Files to merge"), { target: { files } });
    await screen.findByText(/2 files · 2 source rows · 3 union columns/i);
    fireEvent.click(screen.getByRole("button", { name: /use appended file in dataset upload/i }));
    await waitFor(() => expect(onSelectMergedFile).toHaveBeenCalledOnce());
    const merged = onSelectMergedFile.mock.calls[0]?.[0] as File;
    expect(merged.name).toBe("appended-dataset.csv");
    expect(await merged.text()).toContain("SMILES,activity,batch");
    expect(await merged.text()).toContain("CCN,,A");
  });

  it("reports invalid input rather than silently merging only a subset", async () => {
    const onSelectMergedFile = vi.fn();
    render(<DatasetTableUtilitiesLane onSelectMergedFile={onSelectMergedFile} />);
    const files = [
      new File(["id,value\n1,a\n"], "good.csv", { type: "text/csv" }),
      new File(["id,id\n1,2\n"], "duplicate.csv", { type: "text/csv" }),
    ];
    fireEvent.change(screen.getByLabelText("Files to merge"), { target: { files } });
    expect(await screen.findByRole("alert")).toHaveTextContent(/headers must be unique/i);
    expect(onSelectMergedFile).not.toHaveBeenCalled();
  });

  it("prepares row-bounded parts and preserves headers", async () => {
    render(<DatasetTableUtilitiesLane onSelectMergedFile={vi.fn()} />);
    const file = new File(["id,value\n1,a\n2,b\n3,c\n"], "input.csv", { type: "text/csv" });
    fireEvent.change(screen.getByLabelText("File to split"), { target: { files: [file] } });
    await waitFor(() => expect(screen.getByLabelText("Rows per part")).toHaveValue(1000));
    fireEvent.change(screen.getByLabelText("Rows per part"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Prepare parts" }));
    expect(await screen.findByText("2 part(s) prepared")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /download part 1 \(2 rows\)/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /download part 2 \(1 rows\)/i })).toBeInTheDocument();
  });
});
