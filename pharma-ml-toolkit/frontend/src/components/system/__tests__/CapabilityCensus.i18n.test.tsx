import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const censusMocks = vi.hoisted(() => ({
  capabilities: vi.fn(),
  capability: vi.fn(),
}));
vi.mock("@/services/capabilities/client", () => ({
  capabilitiesApi: {
    capabilities: censusMocks.capabilities,
    capability: censusMocks.capability,
  },
}));

import { CapabilityCensusCard } from "@/components/system/CapabilityCensusCard";
import { en, fa, fmt } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 9 — the capability-census lane) — the
 * Introduction workspace's live capability census card rides the live
 * locale: the by-status summary, the honest-exceptions table and the
 * r426 detail drill-down. The English values are byte-identical to
 * the card's pre-flight literals (the parity twin re-proves it
 * source-level); every VALUE stays machine — the totals, the status
 * names, the card counts, the capability ids, the names, the
 * workspaces, the test files, the optional deps, the backend modules,
 * the public API symbols, the engines — so only the chrome localizes.
 */

/** A two-row payload: 1 integrated + 1 cli exception with deps. */
function payload2() {
  return {
    total: 2,
    by_card: { "machine-learning": 2 },
    by_status: { cli: 1, integrated: 1 },
    capabilities: [
      {
        capability_id: "ml.scaffold-split",
        name: "Scaffold-aware splitting",
        card: "machine-learning",
        workspace: "machine-learning",
        status: "integrated",
        tests: ["tests/test_frontend_ml_split.py"],
        optional_deps: [],
      },
      {
        capability_id: "md.plumed",
        name: "PLUMED CV parsing",
        card: "molecular-dynamics",
        workspace: "molecular-dynamics",
        status: "cli",
        tests: ["tests/test_md_cv.py", "tests/test_md_plumed.py"],
        optional_deps: ["mdanalysis"],
      },
    ],
  };
}

const DETAIL = {
  capability_id: "ml.scaffold-split",
  name: "Scaffold-aware splitting",
  backend_module: "pharmaml.ml.splits",
  frontend_module: null,
  public_api: ["scaffold_split", "ScaffoldSplitter"],
  card: "machine-learning",
  workspace: "machine-learning",
  status: "integrated",
  tests: ["tests/test_frontend_ml_split.py"],
  optional_deps: [],
  engines: ["scikit-learn"],
};

describe("the capability-census lane under the live locale (phase 6 flight 9)", () => {
  beforeEach(() => {
    censusMocks.capabilities.mockReset();
    censusMocks.capability.mockReset();
    window.localStorage.clear();
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
    getSettingsStore().reset();
    window.localStorage.clear();
  });

  it("renders the census chrome from the dictionary with the machine values machine", async () => {
    censusMocks.capabilities.mockResolvedValue(payload2());
    render(<CapabilityCensusCard />);
    await waitFor(() => {
      expect(screen.getByText(en.capabilityCensus.title)).toBeInTheDocument();
    });
    expect(screen.getByText(en.capabilityCensus.description)).toBeInTheDocument();
    // the count template carries the machine number
    expect(
      screen.getByText(fmt(en.capabilityCensus.totalTemplate, "2")),
    ).toBeInTheDocument();
    // the machine statuses and card counts stay machine end-to-end
    expect(screen.getByText(/integrated 1/)).toBeInTheDocument();
    expect(screen.getByText(/cli 1/)).toBeInTheDocument();
    expect(screen.getByText(/machine-learning: 2/)).toBeInTheDocument();
    // the singular exceptions toggle through the template
    const toggle = screen.getByRole("button", {
      name: fmt(en.capabilityCensus.exceptionsSingular, "1"),
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    // the exceptions table: the chrome localizes, the machine rows stay
    expect(
      screen.getByRole("columnheader", { name: en.capabilityCensus.colStatus }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: en.capabilityCensus.colTests }),
    ).toBeInTheDocument();
    expect(screen.getByText(/md\.plumed/)).toBeInTheDocument();
    expect(screen.getByText(/molecular-dynamics/)).toBeInTheDocument();
    expect(
      screen.getByText(/tests\/test_md_cv\.py · tests\/test_md_plumed\.py/),
    ).toBeInTheDocument();
    expect(screen.getByText(/optional: mdanalysis/)).toBeInTheDocument();
    // the detail lane's chrome + the machine route
    expect(screen.getByText(en.capabilityCensus.detailTitle)).toBeInTheDocument();
    expect(
      screen.getByText(/GET \/api\/v1\/capabilities\/\{capability_id\}/),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the census chrome follows, the machine values stay", async () => {
    censusMocks.capabilities.mockResolvedValue(payload2());
    render(<CapabilityCensusCard />);
    await waitFor(() => {
      expect(
        screen.getByText(fmt(en.capabilityCensus.totalTemplate, "2")),
      ).toBeInTheDocument();
    });
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(screen.getByText(fa.capabilityCensus.title)).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.capabilityCensus.totalTemplate, "2")),
    ).toBeInTheDocument();
    // the machine statuses and card counts survive the switch untouched
    expect(screen.getByText(/integrated 1/)).toBeInTheDocument();
    expect(screen.getByText(/cli 1/)).toBeInTheDocument();
    // the exceptions table chrome localizes around the machine rows
    fireEvent.click(
      screen.getByRole("button", { name: fmt(fa.capabilityCensus.exceptionsSingular, "1") }),
    );
    expect(
      screen.getByRole("columnheader", { name: fa.capabilityCensus.colCapability }),
    ).toBeInTheDocument();
    expect(screen.getByText(/md\.plumed/)).toBeInTheDocument();
    expect(screen.getByText(/molecular-dynamics/)).toBeInTheDocument();
    expect(screen.getByText(/tests\/test_md_cv\.py/)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("renders the detail drill-down through the Persian labels with the machine record intact", async () => {
    censusMocks.capabilities.mockResolvedValue(payload2());
    censusMocks.capability.mockResolvedValue(DETAIL);
    render(<CapabilityCensusCard />);
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: en.capabilityCensus.detailAction }),
      ).toBeInTheDocument();
    });
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await userEvent.type(
      screen.getByLabelText(fa.capabilityCensus.detailLabel),
      "ml.scaffold-split",
    );
    await userEvent.click(
      screen.getByRole("button", { name: fa.capabilityCensus.detailAction }),
    );
    await waitFor(() => {
      expect(censusMocks.capability).toHaveBeenCalledWith("ml.scaffold-split");
    });
    await waitFor(() => {
      // the machine record renders beside the Persian chrome word
      expect(screen.getByText(/pharmaml\.ml\.splits/)).toBeInTheDocument();
    });
    // the machine route stays Latin inside the Persian prose
    expect(
      screen.getByText(/GET \/api\/v1\/capabilities\/\{capability_id\}/),
    ).toBeInTheDocument();
  });

  it("refuses an empty id through the Persian chrome — the request never leaves the browser", async () => {
    censusMocks.capabilities.mockResolvedValue(payload2());
    render(<CapabilityCensusCard />);
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: en.capabilityCensus.detailAction }),
      ).toBeInTheDocument();
    });
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await userEvent.click(
      screen.getByRole("button", { name: fa.capabilityCensus.detailAction }),
    );
    expect(censusMocks.capability).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      fa.capabilityCensus.detailEmptyId.slice(0, 12),
    );
  });
});

describe("the capabilityCensus dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales", () => {
    expect(Object.keys(fa.capabilityCensus).sort()).toEqual(
      Object.keys(en.capabilityCensus).sort(),
    );
    // the English literals are the pre-flight literals (spot pins)
    expect(en.capabilityCensus.title).toBe("Live capability census");
    expect(en.capabilityCensus.totalTemplate).toBe("{0} capabilities");
    expect(en.capabilityCensus.exceptionsAllIntegrated).toBe(
      "every row is integrated",
    );
    expect(en.capabilityCensus.exceptionsPlural).toBe(
      "the {0} rows not integrated (the honest exceptions)",
    );
    expect(en.capabilityCensus.colTests).toBe("Tests & optional deps");
    expect(en.capabilityCensus.detailAction).toBe("Read the detail lane");
  });

  it("keeps the machine route and the placeholders through the Persian templates", () => {
    // the mixed-script rule: the machine route stays Latin in the Persian
    expect(fa.capabilityCensus.detailRouteNote).toContain(
      "GET /api/v1/capabilities/{capability_id}",
    );
    // the placeholders survive verbatim in both locales
    for (const locale of [en, fa]) {
      expect(locale.capabilityCensus.totalTemplate).toMatch(/\{0\}/);
      expect(locale.capabilityCensus.exceptionsSingular).toMatch(/\{0\}/);
      expect(locale.capabilityCensus.exceptionsPlural).toMatch(/\{0\}/);
    }
    // the Persian is real Persian
    expect(fa.capabilityCensus.title).toMatch(/[\u0600-\u06FF]/);
    expect(fa.capabilityCensus.description).toMatch(/[\u0600-\u06FF]/);
    expect(fa.capabilityCensus.detailEmptyId).toMatch(/[\u0600-\u06FF]/);
  });
});
