import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { SuggestedTextValueInput } from "../SuggestedTextValueInput";

/**
 * part25 Phase 11 item 66 — the suggested-TEXT input's contract,
 * mirroring the numeric twin's test conventions: custom typing
 * always wins (the raw text propagates on every keystroke — even
 * when invalid, it is never silently discarded), the suggestions
 * never constrain, the default surfaces twice ("· default X" in
 * the explanation line, the "(default)" badge in the list), and
 * the caller's validate drives the honest alert.
 */

function Harness(props: {
  suggestions?: readonly string[];
  defaultValue?: string;
  validate?: (value: string) => string | null;
  disabled?: boolean;
}) {
  const [v, setV] = useState("smiles-prior");
  return (
    <SuggestedTextValueInput
      label="Prior name"
      explanation="The label the trained prior registers under in the session registry."
      value={v}
      onChange={setV}
      suggestions={
        props.suggestions ?? ["smiles-prior", "selfies-prior", "qed-prior"]
      }
      defaultValue={props.defaultValue}
      validate={props.validate}
      disabled={props.disabled}
    />
  );
}

describe("SuggestedTextValueInput", () => {
  it("renders the label + explanation with the default folded in", () => {
    render(
      <SuggestedTextValueInput
        label="Prior name"
        explanation="The label the trained prior registers under in the session registry."
        value="smiles-prior"
        onChange={() => undefined}
        suggestions={["smiles-prior", "selfies-prior", "qed-prior"]}
        defaultValue="smiles-prior"
      />,
    );
    expect(screen.getByText("Prior name")).toBeInTheDocument();
    expect(
      screen.getByText(/session registry/),
    ).toBeInTheDocument();
    expect(screen.getByText(/· default smiles-prior/)).toBeInTheDocument();
    expect(screen.getByDisplayValue("smiles-prior")).toBeInTheDocument();
  });

  it("omits the default line + badge when no default is given", () => {
    render(<Harness />);
    expect(screen.queryByText(/· default/)).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Prior name: show suggested values" }),
    );
    expect(screen.queryByText("(default)")).toBeNull();
  });

  it("fires onChange as the user types a custom value", () => {
    const onChange = vi.fn();
    render(
      <SuggestedTextValueInput
        label="Prior name"
        explanation="The label the trained prior registers under."
        value="smiles-prior"
        onChange={onChange}
        suggestions={["smiles-prior", "selfies-prior", "qed-prior"]}
      />,
    );
    const input = screen.getByDisplayValue("smiles-prior") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "my-own-prior" } });
    expect(onChange).toHaveBeenCalledWith("my-own-prior");
  });

  it("propagates the honest empty — empty string, never null", () => {
    const onChange = vi.fn();
    render(
      <SuggestedTextValueInput
        label="Prior name"
        explanation="The label the trained prior registers under."
        value="smiles-prior"
        onChange={onChange}
        suggestions={["smiles-prior"]}
      />,
    );
    const input = screen.getByDisplayValue("smiles-prior") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "" } });
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("opens the listbox from the chevron; clicking an option selects it and closes", () => {
    render(<Harness />);
    fireEvent.click(
      screen.getByRole("button", { name: "Prior name: show suggested values" }),
    );
    const listbox = screen.getByRole("listbox", {
      name: "Prior name suggested values",
    });
    expect(listbox).toBeInTheDocument();
    fireEvent.click(screen.getByRole("option", { name: "qed-prior" }));
    expect(screen.getByDisplayValue("qed-prior")).toBeInTheDocument();
    expect(
      screen.queryByRole("listbox", {
        name: "Prior name suggested values",
      }),
    ).toBeNull();
  });

  it("marks the current option aria-selected and the default option with the badge", () => {
    render(<Harness defaultValue="smiles-prior" />);
    fireEvent.click(
      screen.getByRole("button", { name: "Prior name: show suggested values" }),
    );
    // the current value's option is aria-selected
    const current = screen.getByRole("option", {
      name: /smiles-prior\(default\)/,
    });
    expect(current.getAttribute("aria-selected")).toBe("true");
    // the badge rides ONLY the defaultValue match, never the others
    expect(screen.getByText("(default)")).toBeInTheDocument();
    const other = screen.getByRole("option", { name: "selfies-prior" });
    expect(other.getAttribute("aria-selected")).toBe("false");
    expect(other.textContent).not.toContain("(default)");
  });

  it("shows the caller's validate error, keeps the raw text, and clears on fix", () => {
    render(
      <Harness
        validate={(v) =>
          v.includes(" ") ? "prior names cannot contain spaces" : null
        }
      />,
    );
    const input = screen.getByDisplayValue("smiles-prior") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "my own prior" } });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("alert")).toHaveTextContent(
      /cannot contain spaces/,
    );
    // the raw invalid text stays in the field — never silently discarded
    expect(input).toHaveValue("my own prior");
    // fixing it clears the error and the aria-invalid
    fireEvent.change(input, { target: { value: "my-own-prior" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(input).toHaveValue("my-own-prior");
  });

  it("closes the open list with Escape", () => {
    render(<Harness />);
    fireEvent.click(
      screen.getByRole("button", { name: "Prior name: show suggested values" }),
    );
    expect(
      screen.getByRole("listbox", { name: "Prior name suggested values" }),
    ).toBeInTheDocument();
    fireEvent.keyDown(screen.getByDisplayValue("smiles-prior"), {
      key: "Escape",
    });
    expect(
      screen.queryByRole("listbox", {
        name: "Prior name suggested values",
      }),
    ).toBeNull();
  });

  it("never nudges with the arrow keys — text has no step", () => {
    const onChange = vi.fn();
    render(
      <SuggestedTextValueInput
        label="Prior name"
        explanation="The label the trained prior registers under."
        value="smiles-prior"
        onChange={onChange}
        suggestions={["smiles-prior", "selfies-prior"]}
      />,
    );
    const input = screen.getByLabelText("Prior name") as HTMLInputElement;
    fireEvent.keyDown(input, { key: "ArrowUp" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveValue("smiles-prior");
  });

  it("disables the input and the chevron together", () => {
    render(<Harness disabled />);
    expect(screen.getByLabelText("Prior name")).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Prior name: show suggested values" }),
    ).toBeDisabled();
  });

  it("disables the chevron when there is nothing to suggest", () => {
    render(<Harness suggestions={[]} />);
    expect(
      screen.getByRole("button", { name: "Prior name: show suggested values" }),
    ).toBeDisabled();
  });

  it("enforces maxLength — typing beyond the cap never reaches onChange", async () => {
    const seen: string[] = [];
    function TypedHarness() {
      const [v, setV] = useState("");
      return (
        <SuggestedTextValueInput
          label="SMARTS"
          explanation="The substructure pattern the objective scores."
          value={v}
          onChange={(value) => {
            seen.push(value);
            setV(value);
          }}
          suggestions={["c1ccccc1C(=O)O"]}
          maxLength={5}
        />
      );
    }
    render(<TypedHarness />);
    const input = screen.getByLabelText("SMARTS");
    expect(input).toHaveAttribute("maxlength", "5");
    await userEvent.type(input, "abcdefgh");
    // the DOM caps typing at 5 chars, so onChange never sees longer
    for (const value of seen) {
      expect(value.length).toBeLessThanOrEqual(5);
    }
    expect(input).toHaveValue("abcde");
  });
});
