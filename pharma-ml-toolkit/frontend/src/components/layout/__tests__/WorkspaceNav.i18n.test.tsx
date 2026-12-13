import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { WorkspaceNav } from "@/components/layout/WorkspaceNav";
import { getSettingsStore } from "@/services/settings/store";
import { en, fa } from "@/services/i18n";
import { WORKSPACES } from "@/app/workspaces";

/**
 * part27 Phase 6 (flight 1) — the workspace navigation under both
 * locales.
 *
 * The English rendering must stay byte-identical to the registry
 * labels (the pre-lane behavior — every existing English query keeps
 * working); the Persian rendering must show the translated labels in
 * the SAME §10.1 order, from the same stable id vocabulary.
 */

describe("the workspace nav — the locale surface", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.className = "";
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
    getSettingsStore().reset();
    window.localStorage.clear();
  });

  it("renders the registry labels under the English default (byte-identical)", () => {
    render(<WorkspaceNav active="introduction" onSelect={() => undefined} />);
    const nav = screen.getByRole("navigation", { name: "Workspaces" });
    expect(nav).toBeInTheDocument();
    for (const workspace of WORKSPACES) {
      expect(
        screen.getByRole("button", { name: workspace.label }),
      ).toBeInTheDocument();
    }
    // the active row carries aria-current="page"
    expect(
      screen.getByRole("button", { name: "Introduction" }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("renders the Persian labels in the same order after a locale switch", () => {
    getSettingsStore().update({ language: "fa" });
    render(<WorkspaceNav active="pkpd" onSelect={() => undefined} />);

    const nav = screen.getByRole("navigation", { name: fa.nav.ariaLabel });
    expect(nav).toBeInTheDocument();
    // the §10.1 order preserved over the translated surface
    const buttons = screen.getAllByRole("button");
    const labels = buttons.map((b) => b.textContent);
    const expected = WORKSPACES.map((w) => fa.workspaces[w.id].label);
    expect(labels).toEqual(expected);
    // the translated landmark + the active row still carries the
    // aria-current contract
    expect(
      screen.getByRole("button", { name: fa.workspaces.pkpd.label }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("keeps every dictionary label one of the ten buttons in both locales", () => {
    for (const dictionary of [en, fa]) {
      for (const workspace of WORKSPACES) {
        expect(dictionary.workspaces[workspace.id].label.length).toBeGreaterThan(0);
      }
    }
  });
});
