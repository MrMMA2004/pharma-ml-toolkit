import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  WorkflowSectionSearch,
  type WorkflowSectionSearchProps,
} from "@/components/workflow/WorkflowSectionSearch";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 2) — the cross-workflow section search rides
 * the live locale. Every string this component renders comes from the
 * dictionary (the en values byte-identical to the pre-lane literals —
 * the Phase-5 contract suite pins them); the MATCHING index stays the
 * registry's own English vocabulary (machine data, never translated),
 * and the result-group headers resolve the live locale's workspace
 * labels from the dictionaries (the en path stays registry-pinned).
 */

function renderSearch(overrides?: Partial<WorkflowSectionSearchProps>) {
  const onNavigate = vi.fn();
  const view = render(
    <WorkflowSectionSearch onNavigate={onNavigate} {...overrides} />,
  );
  return { ...view, onNavigate, user: userEvent.setup() };
}

describe("the section search under the live locale (phase 6 flight 2)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.className = "";
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
    getSettingsStore().reset();
    window.localStorage.clear();
  });

  it("renders the English strings byte-identical (the Phase-5 contract, re-proven through the dictionary)", async () => {
    const { user } = renderSearch();
    const input = screen.getByRole("searchbox", {
      name: "Search workflow sections",
    });
    expect(input).toHaveAttribute("placeholder", "Search 120 sections…");
    await user.click(input);
    expect(
      screen.getByText(/search 120 sections across the ten workflows/i),
    ).toBeInTheDocument();
  });

  it("switches to Persian: the guidance strings and the group headers follow, the index still matches English", async () => {
    const { user } = renderSearch();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    const input = screen.getByRole("searchbox", {
      name: "جست‌وجوی بخش‌های جریان‌کارها",
    });
    expect(input).toHaveAttribute("placeholder", "جست‌وجوی 120 بخش…");

    // a hit on the ENGLISH registry vocabulary still matches — the
    // index is machine data, never translated (the Phase-5 suite's
    // own "docking" query)
    await user.type(input, "docking");
    const group = screen.getByRole("group", { name: "نتایج جست‌وجوی بخش‌ها" });
    expect(within(group).getAllByRole("button").length).toBeGreaterThanOrEqual(1);
    // the group header renders the live locale's label
    expect(within(group).getAllByText("اتصال مولکولی").length).toBeGreaterThanOrEqual(1);
    // the hit descriptors are Persian
    expect(within(group).getAllByText("زیربخشِ مرحله").length).toBeGreaterThanOrEqual(1);
  });

  it("shows the explicit Persian no-result line for a non-matching query", async () => {
    const { user } = renderSearch();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    const input = screen.getByRole("searchbox", {
      name: "جست‌وجوی بخش‌های جریان‌کارها",
    });
    await user.type(input, "zzzz-not-a-thing");
    const status = screen.getByRole("status", { name: "بدون نتیجهٔ جست‌وجو" });
    expect(status).toHaveTextContent(/بخشی مطابقِ/);
    expect(status).toHaveTextContent("zzzz-not-a-thing");
  });
});
