import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AdCatalogLane } from "@/features/ml/AdCatalogLane";
import type { AdCatalogView } from "@/services/ml/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r536 — the ML page's AD-method catalog annex lane, the
 * thirty-rounds firing continuing) — the lane rides the live locale
 * through the new ``mlAdMethodCatalog`` branch (the FeatureChips
 * precedent: the component itself binds the dictionary, so the
 * standalone render IS the page's lane): the card's title and
 * description, the read button with its busy label, the table's
 * aria-label with its three column headers, the two column-list
 * captions, and the busy/empty states localize. Every registry VALUE
 * stays machine (the method entry point names — the four analyze
 * routes — the engine names, the default parameter keys, the shared
 * result columns and the Williams plot's own columns, the backend's
 * own error string) rendered verbatim, never localized. The machine
 * tokens (AD, Williams) stay Latin inside the Persian prose.
 * Services are mocked at the network/service boundary only; the
 * component and its DOM are the real ones.
 */

const adCatalogMocks = vi.hoisted(() => ({
  adCatalog: vi.fn(),
}));

vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: {
      ...actual.mlApi,
      adCatalog: adCatalogMocks.adCatalog,
    },
  };
});

/** The backend's own catalog answer (the route's wire shape verbatim —
 * the four AD entry points with their engines and defaults; the
 * domain-box row ships no defaults, so its cell renders the honest
 * em-dash). */
const CATALOG: AdCatalogView = {
  entryPoints: [
    {
      route: "/knn",
      backend: "knn_applicability_domain",
      defaults: { k: 5, percentile: 95.0, metric: "euclidean" },
    },
    {
      route: "/analyze",
      backend: "applicability_domain",
      defaults: {
        k: 5,
        percentile: 95.0,
        n_models: 30,
        uncertainty: true,
        random_state: 0,
      },
    },
    {
      route: "/leverage-williams",
      backend: "leverage_williams (regression models only)",
      defaults: { residual_limit: 3.0, figure: false },
    },
    {
      route: "/domain-box",
      backend: "check_domain_box (persisted feature_ranges)",
      defaults: {},
    },
  ],
  resultColumns: [
    "name",
    "predicted",
    "prediction_sd",
    "knn_distance",
    "inside_ad",
    "low_uncertainty",
    "reliable",
  ],
  williamsColumns: ["name", "leverage", "std_residual", "inside"],
};

beforeEach(() => {
  vi.clearAllMocks();
  adCatalogMocks.adCatalog.mockReset();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML AD-method catalog lane under the live locale (r536)", () => {
  it("renders the lane chrome from the dictionary with the machine rows standing", async () => {
    adCatalogMocks.adCatalog.mockResolvedValue(CATALOG);
    render(<AdCatalogLane />);

    // the card rides the branch (English = verbatim)
    expect(screen.getByText(en.mlAdMethodCatalog.title)).toBeInTheDocument();
    expect(
      screen.getByText(en.mlAdMethodCatalog.description),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlAdMethodCatalog.readButton }),
    ).toBeInTheDocument();

    // the empty state rides the branch before the read (the card is a
    // projection: no request leaves until the read)
    expect(screen.getByText(en.mlAdMethodCatalog.emptyState)).toBeInTheDocument();
    expect(adCatalogMocks.adCatalog).not.toHaveBeenCalled();

    await userEvent.click(
      screen.getByRole("button", { name: en.mlAdMethodCatalog.readButton }),
    );
    expect(adCatalogMocks.adCatalog).toHaveBeenCalledTimes(1);

    // the table rides the branch: the aria-label and the three headers
    expect(
      screen.getByRole("table", { name: en.mlAdMethodCatalog.tableLabel }),
    ).toBeInTheDocument();
    for (const header of [
      en.mlAdMethodCatalog.headerEntryPoint,
      en.mlAdMethodCatalog.headerBackendEngine,
      en.mlAdMethodCatalog.headerDefaults,
    ]) {
      expect(screen.getByRole("columnheader", { name: header })).toBeInTheDocument();
    }
    expect(
      screen.getByText(en.mlAdMethodCatalog.resultColumnsLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.mlAdMethodCatalog.williamsColumnsLabel),
    ).toBeInTheDocument();

    // the machine rows stand verbatim: the four entry-point routes,
    // the backend engines, the default parameter keys, the two column
    // lists (joined by the lane's own renderer), and the honest
    // em-dash for the defaults-free row
    expect(screen.getByText("/knn")).toBeInTheDocument();
    expect(screen.getByText("/analyze")).toBeInTheDocument();
    expect(screen.getByText("/leverage-williams")).toBeInTheDocument();
    expect(screen.getByText("/domain-box")).toBeInTheDocument();
    expect(screen.getByText("knn_applicability_domain")).toBeInTheDocument();
    expect(
      screen.getByText("check_domain_box (persisted feature_ranges)"),
    ).toBeInTheDocument();
    expect(screen.getByText(/k=5 · percentile=95 · metric="euclidean"/)).toBeInTheDocument();
    expect(
      screen.getByText(/n_models=30 · uncertainty=true · random_state=0/),
    ).toBeInTheDocument();
    // (the defaults map rides the lane's own renderer verbatim:
    // JSON.stringify — 3.0 renders as 3, strings stay quoted)
    expect(screen.getByText(/residual_limit=3 · figure=false/)).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(
      screen.getByText(
        /name · predicted · prediction_sd · knn_distance · inside_ad · low_uncertainty · reliable/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/name · leverage · std_residual · inside/),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the registry values survive", async () => {
    adCatalogMocks.adCatalog.mockResolvedValue(CATALOG);
    render(<AdCatalogLane />);
    await userEvent.click(
      screen.getByRole("button", { name: en.mlAdMethodCatalog.readButton }),
    );
    expect(
      await screen.findByRole("table", {
        name: en.mlAdMethodCatalog.tableLabel,
      }),
    ).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the chrome follows the Persian branch
    expect(screen.getByText(fa.mlAdMethodCatalog.title)).toBeInTheDocument();
    expect(screen.queryByText(en.mlAdMethodCatalog.title)).not.toBeInTheDocument();
    expect(
      screen.getByRole("table", { name: fa.mlAdMethodCatalog.tableLabel }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: fa.mlAdMethodCatalog.headerEntryPoint }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: fa.mlAdMethodCatalog.headerDefaults }),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.mlAdMethodCatalog.resultColumnsLabel)).toBeInTheDocument();
    expect(screen.getByText(fa.mlAdMethodCatalog.williamsColumnsLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlAdMethodCatalog.readButton }),
    ).toBeInTheDocument();

    // the registry VALUES survive verbatim (the machine rows): the
    // routes, the engines, the defaults map, the column lists
    expect(screen.getByText("/knn")).toBeInTheDocument();
    expect(screen.getByText("/domain-box")).toBeInTheDocument();
    expect(screen.getByText("knn_applicability_domain")).toBeInTheDocument();
    expect(screen.getByText(/metric="euclidean"/)).toBeInTheDocument();
    expect(
      screen.getByText(/name · predicted · prediction_sd/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/name · leverage · std_residual · inside/),
    ).toBeInTheDocument();
  });

  it("the busy labels and the error path ride the branch; the backend error stays machine", async () => {
    // the busy ride: the read holds pending, the button and the body
    // ride the branch's busy pair
    let release!: (value: AdCatalogView) => void;
    adCatalogMocks.adCatalog.mockImplementation(
      () =>
        new Promise<AdCatalogView>((resolve) => {
          release = resolve;
        }),
    );
    const pending = render(<AdCatalogLane />);
    await userEvent.click(
      screen.getByRole("button", { name: en.mlAdMethodCatalog.readButton }),
    );
    expect(
      screen.getByRole("button", { name: en.mlAdMethodCatalog.readingLabel }),
    ).toBeDisabled();
    expect(screen.getByText(en.mlAdMethodCatalog.busyState)).toBeInTheDocument();
    release(CATALOG);
    expect(
      await screen.findByRole("table", {
        name: en.mlAdMethodCatalog.tableLabel,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlAdMethodCatalog.readButton }),
    ).toBeEnabled();
    pending.unmount();

    // the error path: the backend's own error string surfaces verbatim
    // (machine, never localized) and the empty state stands after it
    adCatalogMocks.adCatalog.mockRejectedValue(
      new Error("ad catalog: entry_points is not an array"),
    );
    const failed = render(<AdCatalogLane />);
    await userEvent.click(
      screen.getByRole("button", { name: en.mlAdMethodCatalog.readButton }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "ad catalog: entry_points is not an array",
    );
    expect(screen.getByText(en.mlAdMethodCatalog.emptyState)).toBeInTheDocument();
    failed.unmount();
  });

  it("renders the lane in Persian from the start with the machine rows standing", async () => {
    getSettingsStore().update({ language: "fa" });
    adCatalogMocks.adCatalog.mockResolvedValue(CATALOG);
    render(<AdCatalogLane />);

    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });

    // the Persian empty state rides before the read; the English is gone
    expect(screen.getByText(fa.mlAdMethodCatalog.emptyState)).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlAdMethodCatalog.emptyState),
    ).not.toBeInTheDocument();
    expect(adCatalogMocks.adCatalog).not.toHaveBeenCalled();

    await userEvent.click(
      screen.getByRole("button", { name: fa.mlAdMethodCatalog.readButton }),
    );
    expect(
      await screen.findByRole("table", { name: fa.mlAdMethodCatalog.tableLabel }),
    ).toBeInTheDocument();

    // the Persian headers + captions ride the branch
    for (const header of [
      fa.mlAdMethodCatalog.headerEntryPoint,
      fa.mlAdMethodCatalog.headerBackendEngine,
      fa.mlAdMethodCatalog.headerDefaults,
    ]) {
      expect(screen.getByRole("columnheader", { name: header })).toBeInTheDocument();
    }
    expect(screen.getByText(fa.mlAdMethodCatalog.resultColumnsLabel)).toBeInTheDocument();
    expect(
      screen.getByText(fa.mlAdMethodCatalog.williamsColumnsLabel),
    ).toBeInTheDocument();

    // the machine rows stay Latin under Persian (the registry's own
    // answer, rendered verbatim)
    expect(screen.getByText("/knn")).toBeInTheDocument();
    expect(screen.getByText("/leverage-williams")).toBeInTheDocument();
    expect(screen.getByText("knn_applicability_domain")).toBeInTheDocument();
    expect(screen.getByText("applicability_domain")).toBeInTheDocument();
    expect(
      screen.getByText(/uncertainty=true · random_state=0/),
    ).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(
      screen.getByText(/name · predicted · prediction_sd/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/name · leverage · std_residual · inside/),
    ).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlAdMethodCatalog).sort()).toEqual(
      Object.keys(en.mlAdMethodCatalog).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &rsquo; renders ’)
    expect(en.mlAdMethodCatalog.title).toBe(
      "The applicability-domain method catalog",
    );
    expect(en.mlAdMethodCatalog.description).toBe(
      "The registry’s own answer — the four AD entry points with their backend engines and default parameters, the shared result columns and the Williams plot’s own columns. The AD cards’ method pickers above are checked against this, never the other way round.",
    );
    expect(en.mlAdMethodCatalog.readButton).toBe("Read the catalog");
    expect(en.mlAdMethodCatalog.readingLabel).toBe("Reading…");
    expect(en.mlAdMethodCatalog.tableLabel).toBe("The AD entry points");
    expect(en.mlAdMethodCatalog.headerEntryPoint).toBe("Entry point");
    expect(en.mlAdMethodCatalog.headerBackendEngine).toBe("Backend engine");
    expect(en.mlAdMethodCatalog.headerDefaults).toBe("Defaults");
    expect(en.mlAdMethodCatalog.resultColumnsLabel).toBe(
      "Shared result columns",
    );
    expect(en.mlAdMethodCatalog.williamsColumnsLabel).toBe(
      "Williams plot columns",
    );
    expect(en.mlAdMethodCatalog.busyState).toBe("Reading the AD catalog…");
    expect(en.mlAdMethodCatalog.emptyState).toBe(
      "Read the catalog to see the four analyze lanes’ live registry answer (routes, engines, defaults, result columns).",
    );

    // the Persian title matches the flight-4 stage vocabulary's own
    // label (one rendering of the one lane, both places)
    expect(fa.mlAdMethodCatalog.title).toBe(
      "کاتالوگِ روش‌های دامنهٔ کاربرد",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlAdMethodCatalog.description).toContain("AD");
    expect(fa.mlAdMethodCatalog.description).toContain("Williams");
    expect(fa.mlAdMethodCatalog.williamsColumnsLabel).toContain("Williams");
    expect(fa.mlAdMethodCatalog.busyState).toContain("AD");
    expect(fa.mlAdMethodCatalog.tableLabel).toContain("AD");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlAdMethodCatalog)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
