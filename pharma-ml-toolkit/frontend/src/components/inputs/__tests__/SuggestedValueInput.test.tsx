import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { SuggestedValueInput } from "../SuggestedValueInput";

/**
 * part23 Stage D §6.3 — the canonical editable-suggestion input's
 * contract: custom typing always wins, the suggestions never constrain,
 * the six §6.3 requirements render (label, explanation, default, range,
 * unit), and an out-of-range entry is honest (aria-invalid + the alert)
 * — never silently discarded.
 */

function Harness(props: {
  min?: number;
  max?: number;
  integer?: boolean;
  suggestions?: readonly number[];
  unit?: string;
  defaultValue?: number;
  suggestedRange?: Readonly<{ min: number; max: number }>;
}) {
  const [v, setV] = useState<number | null>(0.001);
  return (
    <SuggestedValueInput
      label="Learning rate"
      explanation="The optimizer's step size; smaller rates train slower but steadier."
      value={v}
      onChange={setV}
      suggestions={props.suggestions ?? [0.001, 0.003, 0.01, 0.03, 0.1]}
      min={props.min}
      max={props.max}
      suggestedRange={props.suggestedRange}
      integer={props.integer}
      unit={props.unit}
      defaultValue={props.defaultValue}
    />
  );
}

describe("SuggestedValueInput", () => {
  it("renders the six §6.3 requirements", () => {
    render(
      <SuggestedValueInput
        label="CV folds"
        explanation="K-fold cross-validation repeats the train/test split k times."
        value={5}
        onChange={() => undefined}
        suggestions={[3, 5, 10]}
        min={2}
        max={10}
        integer
        defaultValue={5}
      />,
    );
    expect(screen.getByText("CV folds")).toBeInTheDocument();
    expect(
      screen.getByText(/K-fold cross-validation repeats/),
    ).toBeInTheDocument();
    expect(screen.getByText(/valid range 2–10/)).toBeInTheDocument();
    expect(screen.getByText(/default 5/)).toBeInTheDocument();
    expect(screen.getByDisplayValue("5")).toBeInTheDocument();
  });

  it("shows the unit where applicable", () => {
    render(
      <Harness unit="Å" min={0.1} max={2} />,
    );
    expect(screen.getByText("Å")).toBeInTheDocument();
  });

  it("fires onChange as the user types a custom value", () => {
    const onChange = vi.fn();
    render(
      <SuggestedValueInput
        label="Epochs"
        explanation="Training passes over the dataset."
        value={40}
        onChange={onChange}
        suggestions={[20, 40, 60, 100]}
        min={1}
        max={500}
        integer
      />,
    );
    const input = screen.getByDisplayValue("40") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "75" } });
    expect(onChange).toHaveBeenCalledWith(75);
  });

  it("propagates null when the field is emptied and commits on blur", () => {
    const onChange = vi.fn();
    render(
      <SuggestedValueInput
        label="Seed"
        explanation="The random seed for reproducibility."
        value={42}
        onChange={onChange}
        suggestions={[0, 42, 123]}
        integer
      />,
    );
    const input = screen.getByDisplayValue("42") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "" } });
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("clicking a suggestion sets the value and closes the list", () => {
    const onChange = vi.fn();
    render(
      <SuggestedValueInput
        label="Learning rate"
        explanation="The optimizer's step size."
        value={0.001}
        onChange={onChange}
        suggestions={[0.001, 0.003, 0.01]}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Learning rate: show suggested values" }),
    );
    const listbox = screen.getByRole("listbox", {
      name: "Learning rate suggested values",
    });
    expect(listbox).toBeInTheDocument();
    fireEvent.click(screen.getByRole("option", { name: "0.01" }));
    expect(onChange).toHaveBeenCalledWith(0.01);
    expect(
      screen.queryByRole("listbox", {
        name: "Learning rate suggested values",
      }),
    ).toBeNull();
  });

  it("marks the default suggestion in the list", () => {
    render(<Harness defaultValue={0.001} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Learning rate: show suggested values" }),
    );
    expect(screen.getByText("(default)")).toBeInTheDocument();
  });

  it("shows an honest range error and aria-invalid for out-of-range input", () => {
    render(<Harness min={0.1} max={2} unit="Å" />);
    const input = screen.getByDisplayValue("0.001") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "5" } });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent(/above the valid range \(maximum 2 Å\)/);
    expect(screen.getByRole("alert")).toHaveTextContent(
      /never silently discarded/,
    );
  });

  it("shows a suggested span without constraining custom values", () => {
    const onChange = vi.fn();
    render(
      <SuggestedValueInput
        label="max_depth"
        explanation="Suggested values from the selected estimator's search grid."
        value={10}
        onChange={onChange}
        suggestions={[4, 8, 12]}
        suggestedRange={{ min: 4, max: 12 }}
        integer
      />,
    );
    expect(screen.getByText(/suggested range 4–12/)).toBeInTheDocument();
    const input = screen.getByDisplayValue("10") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "35" } });
    expect(input.getAttribute("aria-invalid")).not.toBe("true");
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith(35);
  });

  it("rejects non-numeric input honestly", () => {
    render(<Harness />);
    const input = screen.getByDisplayValue("0.001") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "abc" } });
    expect(screen.getByRole("alert")).toHaveTextContent(
      /must be a number/,
    );
  });

  it("rejects non-integer input for integer fields", () => {
    render(
      <SuggestedValueInput
        label="Seed"
        explanation="The random seed."
        value={42}
        onChange={() => undefined}
        suggestions={[0, 42, 123]}
        integer
      />,
    );
    const input = screen.getByDisplayValue("42") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "42.5" } });
    expect(screen.getByRole("alert")).toHaveTextContent(/whole number/);
  });

  it("nudges with the arrow keys around the default", () => {
    const onChange = vi.fn();
    render(
      <SuggestedValueInput
        label="Epochs"
        explanation="Training passes."
        value={null}
        onChange={onChange}
        suggestions={[20, 40]}
        defaultValue={40}
        step={5}
        integer
      />,
    );
    const input = screen.getByLabelText("Epochs") as HTMLInputElement;
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(onChange).toHaveBeenLastCalledWith(45);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(onChange).toHaveBeenLastCalledWith(35);
  });
});
