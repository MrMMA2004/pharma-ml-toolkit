import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { GridBoxViewer } from "@/components/docking/GridBoxViewer";
import type { Molecule3DAtom } from "@/components/molecular3d/Molecule3D";
import { en, fa, fmt, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r582 — the shared-cards lane, the thirty-rounds
 * firing r562-r591): the Manual Grid Box's synchronized 3D viewer
 * rides the live ``gridBoxViewer`` branch (21 keys) — the card title
 * and description, the four visibility toggles with the
 * none-arrived suffix, the WebGL-unavailable fallback title and
 * note, the scene-failure line, the malformed-config note and the
 * SVG projection aria in the fallback diagram, the center/size/
 * volume readout templates, the in-box atom census templates, the
 * no-receptor status note, and the parse-diagnostic templates.
 * Every 3D-scene VALUE stays machine — the config numbers and their
 * formatCoord/boxVolume/countAtomsInBox computations, the
 * validation warning messages, the parse diagnostics, the X/Y/Z
 * axis labels with Å units, and the pinned REFERENCE_FRAME_NOTE /
 * UNIT_NOTE / spacing note (the service's own drift-guarded
 * literals, English in BOTH locales).
 *
 * jsdom has no WebGL, so the REAL component renders its honest
 * fallback lane — which is exactly the surface worth asserting.
 */

const RECEPTOR: readonly Molecule3DAtom[] = [
  { element: "C", x: 0, y: 0, z: 0, label: "CA ALA A 1" },
  { element: "N", x: 1.5, y: 0, z: 0, label: "N ALA A 1" },
  { element: "O", x: 3.2, y: 1.1, z: 0.4, label: "O GLY A 2" },
  { element: "C", x: 500, y: 500, z: 500, label: "FE far" },
];

const SANE_CONFIG = {
  centerX: 1,
  centerY: 0.5,
  centerZ: 0.2,
  sizeX: 22.5,
  sizeY: 22.5,
  sizeZ: 22.5,
} as const;

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("GridBoxViewer under the live locale (r582 — the shared-cards lane)", () => {
  it("renders the card chrome from the dictionary with the 3D-scene VALUES machine", () => {
    render(
      <GridBoxViewer
        receptorAtoms={RECEPTOR}
        receptorDiagnostics={null}
        ligand={null}
        config={SANE_CONFIG}
        spacing={0.375}
      />,
    );

    expect(
      screen.getByRole("heading", { name: en.gridBoxViewer.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.gridBoxViewer.description)).toBeInTheDocument();
    // the toggles carry the branch labels (the none-arrived suffix composed)
    expect(
      screen.getByRole("checkbox", { name: en.gridBoxViewer.toggleProtein }),
    ).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: en.gridBoxViewer.toggleGridBox }),
    ).toBeChecked();
    const ligand = screen.getByRole("checkbox", {
      name: `${en.gridBoxViewer.toggleLigand}${en.gridBoxViewer.noneArrivedSuffix}`,
    });
    expect(ligand).toBeDisabled();
    expect(
      screen.getByRole("checkbox", { name: en.gridBoxViewer.toggleBindingSite }),
    ).toBeChecked();
    // the WebGL fallback title and note ride the branch
    expect(screen.getByText(en.gridBoxViewer.webglUnavailable)).toBeInTheDocument();
    expect(screen.getByText(en.gridBoxViewer.webglFallbackNote)).toBeInTheDocument();
    // the readouts compose the machine numbers through the templates
    expect(
      screen.getByText(
        fmtN(en.gridBoxViewer.centerTemplate, ["1.00", "0.50", "0.20"]),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmtN(en.gridBoxViewer.sizeTemplate, ["22.50", "22.50", "22.50"]),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmt(en.gridBoxViewer.volumeTemplate, "11,390.625")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmtN(en.gridBoxViewer.receptorCensusTemplate, ["3", "4"])),
    ).toBeInTheDocument();
    // the pinned unit note stays machine (English in both locales)
    expect(screen.getByText(/All coordinates and dimensions are Ångström/)).toBeInTheDocument();
  });

  it("renders the honest no-receptor status note and the projection aria through the templates", () => {
    render(
      <GridBoxViewer
        receptorAtoms={[]}
        receptorDiagnostics={null}
        ligand={null}
        config={SANE_CONFIG}
        spacing={0.375}
      />,
    );

    // the box-first rule's status note rides the branch
    expect(screen.getByTestId("receptor-status")).toHaveTextContent(
      en.gridBoxViewer.noReceptorNote,
    );
    // the SVG fallback carries the composed projection aria
    const svg = screen.getByTestId("gridbox-fallback-svg");
    expect(svg.getAttribute("aria-label")).toBe(
      fmtN(en.gridBoxViewer.projectionAriaTemplate, [
        "1.00",
        "0.50",
        "0.20",
        "22.50",
        "22.50",
        "22.50",
      ]),
    );
    // the protein/ligand toggles honestly disabled with the suffix
    expect(
      screen.getByRole("checkbox", {
        name: `${en.gridBoxViewer.toggleProtein}${en.gridBoxViewer.noneArrivedSuffix}`,
      }),
    ).toBeDisabled();
  });

  it("toggles flip without touching the readouts (the read-only viewer rule)", async () => {
    const user = userEvent.setup();
    render(
      <GridBoxViewer
        receptorAtoms={RECEPTOR}
        receptorDiagnostics={null}
        ligand={null}
        config={SANE_CONFIG}
        spacing={0.375}
      />,
    );
    await user.click(screen.getByRole("checkbox", { name: en.gridBoxViewer.toggleProtein }));
    // the numeric truth is untouched — the viewer cannot drift it
    expect(
      screen.getByText(fmtN(en.gridBoxViewer.centerTemplate, ["1.00", "0.50", "0.20"])),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmtN(en.gridBoxViewer.receptorCensusTemplate, ["3", "4"])),
    ).toBeInTheDocument();
  });

  it("surfaces the receptor parse diagnostics through the template, machine verbatim", () => {
    render(
      <GridBoxViewer
        receptorAtoms={RECEPTOR}
        receptorDiagnostics="2 malformed records skipped (counted, never silent)"
        ligand={null}
        config={SANE_CONFIG}
        spacing={0.375}
      />,
    );
    expect(
      screen.getByText(
        fmt(en.gridBoxViewer.receptorParseTemplate, "2 malformed records skipped (counted, never silent)"),
      ),
    ).toBeInTheDocument();
  });

  it("renders the ligand census through its template once a ligand arrived", () => {
    render(
      <GridBoxViewer
        receptorAtoms={RECEPTOR}
        receptorDiagnostics={null}
        ligand={{
          atoms: [
            { element: "C", x: 1, y: 0.5, z: 0.2, label: null },
            { element: "O", x: 2, y: 1, z: 0.4, label: null },
          ],
          bonds: [{ a: 0, b: 1 }],
          diagnostics: null,
        }}
        config={SANE_CONFIG}
        spacing={0.375}
      />,
    );
    expect(
      screen.getByText(fmtN(en.gridBoxViewer.ligandCensusTemplate, ["2", "2"])),
    ).toBeInTheDocument();
  });

  it("states the malformed-config note from the branch with the machine validation chip", () => {
    render(
      <GridBoxViewer
        receptorAtoms={RECEPTOR}
        receptorDiagnostics={null}
        ligand={null}
        config={{ ...SANE_CONFIG, sizeX: 0 }}
        spacing={0.375}
      />,
    );
    expect(screen.getByText(en.gridBoxViewer.malformedNote)).toBeInTheDocument();
    // the validation warning message stays machine (the service's own)
    expect(screen.getByText(/Every box dimension must be positive/)).toBeInTheDocument();
    expect(screen.queryByTestId("gridbox-fallback-svg")).toBeNull();
  });

  it("pins the service's own machine notes verbatim (the drift-guarded literals)", () => {
    render(
      <GridBoxViewer
        receptorAtoms={RECEPTOR}
        receptorDiagnostics={null}
        ligand={null}
        config={SANE_CONFIG}
        spacing={0.375}
      />,
    );
    expect(
      screen.getAllByText(/never shifts, rescales, or rotates/).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/Grid spacing 0\.375 Å rides the dock request/).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/vina ignores it/).length,
    ).toBeGreaterThan(0);
  });

  it("switches to Persian at runtime: the chrome follows, the 3D-scene VALUES and the pinned notes stay machine", () => {
    render(
      <GridBoxViewer
        receptorAtoms={RECEPTOR}
        receptorDiagnostics={null}
        ligand={null}
        config={SANE_CONFIG}
        spacing={0.375}
      />,
    );

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    // the card chrome localizes
    expect(
      screen.getByRole("heading", { name: fa.gridBoxViewer.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.gridBoxViewer.description)).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: fa.gridBoxViewer.toggleGridBox }),
    ).toBeChecked();
    expect(screen.getByText(fa.gridBoxViewer.webglUnavailable)).toBeInTheDocument();
    expect(screen.getByText(fa.gridBoxViewer.webglFallbackNote)).toBeInTheDocument();
    // the readout templates carry the machine numbers inside the Persian prose
    expect(
      screen.getByText(fmtN(fa.gridBoxViewer.centerTemplate, ["1.00", "0.50", "0.20"])),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmtN(fa.gridBoxViewer.receptorCensusTemplate, ["3", "4"])),
    ).toBeInTheDocument();
    // the machine coordinate computation stays untouched end-to-end
    expect(screen.getByText(/22\.50/)).toBeInTheDocument();
    // the pinned service notes stay the machine English text
    expect(screen.getByText(/All coordinates and dimensions are Ångström/)).toBeInTheDocument();
    expect(
      screen.getAllByText(/never shifts, rescales, or rotates/).length,
    ).toBeGreaterThan(0);
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });
});

describe("the gridBoxViewer dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales (21 keys)", () => {
    expect(Object.keys(fa.gridBoxViewer).sort()).toEqual(
      Object.keys(en.gridBoxViewer).sort(),
    );
    expect(Object.keys(en.gridBoxViewer)).toHaveLength(21);
  });

  it("keeps the machine tokens Latin inside the Persian prose and the placeholders alive", () => {
    expect(fa.gridBoxViewer.webglUnavailable).toContain("WebGL");
    expect(fa.gridBoxViewer.description).toContain("Phase 9");
    expect(fa.gridBoxViewer.centerTemplate).toContain("Å");
    expect(fa.gridBoxViewer.sizeTemplate).toContain("Å");
    expect(fa.gridBoxViewer.volumeTemplate).toContain("Å³");
    // the positional slots survive verbatim in both locales
    for (const key of [
      "centerTemplate",
      "sizeTemplate",
      "volumeTemplate",
      "receptorCensusTemplate",
      "ligandCensusTemplate",
      "receptorParseTemplate",
      "ligandParseTemplate",
      "projectionAriaTemplate",
    ] as const) {
      expect(en.gridBoxViewer[key]).toMatch(/\{0\}/);
      expect(fa.gridBoxViewer[key]).toMatch(/\{0\}/);
      expect((fa.gridBoxViewer[key].match(/\{[0-9]\}/g) ?? []).sort()).toEqual(
        (en.gridBoxViewer[key].match(/\{[0-9]\}/g) ?? []).sort(),
      );
    }
    // the Persian is real Persian (every value carries Arabic-script)
    for (const [key, value] of Object.entries(fa.gridBoxViewer)) {
      expect(value, key).toMatch(/[\u0600-\u06FF]/);
    }
  });
});
