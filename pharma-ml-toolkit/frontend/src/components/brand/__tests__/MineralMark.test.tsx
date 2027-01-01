import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { MineralMark } from "../MineralMark";

/**
 * part23 Stage D §7.2 — the brand-mark contract: the canvas bowtie
 * (two apex-joined triangles, one path, two subpaths — the r405
 * reconciliation's DOM-verified extraction; stroke = 10% of glyph
 * width), stroke-only, colored through currentColor, decorative by
 * default with an optional accessible name.
 */
describe("MineralMark", () => {
  it("renders the canvas bowtie as one two-subpath path", () => {
    const { container } = render(<MineralMark />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    const paths = svg!.querySelectorAll("path");
    expect(paths).toHaveLength(1);
    expect(paths[0]!.getAttribute("d")).toBe(
      "M12 12L4 5H20L12 12ZM12 12L4 19H20L12 12Z",
    );
    // the source ratio preserved: glyph 16 wide x 14 tall on the 24-grid
    expect(svg!.getAttribute("stroke-width")).toBe("1.6");
  });

  it("is stroke-only and inherits the theme action color", () => {
    const { container } = render(<MineralMark />);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("fill")).toBe("none");
    expect(svg.getAttribute("stroke")).toBe("currentColor");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
  });

  it("exposes an accessible name when a title is given", () => {
    const { container, getByRole } = render(
      <MineralMark title="PharmaML Studio" />,
    );
    expect(getByRole("img", { name: "PharmaML Studio" })).toBeTruthy();
    expect(container.querySelector("svg")!.getAttribute("aria-hidden")).toBe(
      null,
    );
  });

  it("passes through a className for sizing and theme color", () => {
    const { container } = render(
      <MineralMark className="h-8 w-8 text-primary" />,
    );
    expect(
      container.querySelector("svg")!.classList.contains("text-primary"),
    ).toBe(true);
  });
});
