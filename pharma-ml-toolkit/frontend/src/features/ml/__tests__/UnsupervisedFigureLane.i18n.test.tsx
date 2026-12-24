import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { UnsupervisedLearningLane } from "@/features/ml/UnsupervisedLearningLane";
import { en } from "@/services/i18n";

describe("unsupervised figure lane title", () => {
  it("reads its title from i18n", () => {
    render(<UnsupervisedLearningLane selected={null} />);
    expect(
      screen.getByText(en.figureFamilyLane.lanes.unsupervisedDiagnostics.title),
    ).toBeInTheDocument();
  });
});