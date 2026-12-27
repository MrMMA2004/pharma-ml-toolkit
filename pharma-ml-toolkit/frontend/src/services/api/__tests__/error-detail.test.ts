import { describe, expect, it } from "vitest";

import { formatApiErrorDetail } from "../client";

describe("FastAPI validation detail formatting", () => {
  it("renders field locations and messages without echoing submitted values", () => {
    const detail = {
      detail: [
        {
          type: "float_parsing",
          loc: ["body", "matrix", 3, 1],
          msg: "Input should be a valid number",
          input: "private-user-value",
        },
        {
          type: "missing",
          loc: ["body", "col_labels"],
          msg: "Field required",
        },
      ],
    };

    const message = formatApiErrorDetail(detail, 422);
    expect(message).toBe(
      "matrix.3.1: Input should be a valid number; col_labels: Field required",
    );
    expect(message).not.toContain("private-user-value");
  });

  it("keeps ordinary FastAPI string details readable", () => {
    expect(
      formatApiErrorDetail(
        { detail: "matrix needs at least two rows" },
        422,
      ),
    ).toBe("matrix needs at least two rows");
  });

  it("bounds long validation arrays", () => {
    const detail = {
      detail: Array.from({ length: 8 }, (_, index) => ({
        loc: ["body", "field", index],
        msg: "Invalid value",
      })),
    };
    const message = formatApiErrorDetail(detail, 422);
    expect(message).toContain("field.0: Invalid value");
    expect(message).toContain("and 2 more validation issue(s)");
  });
});
