/**
 * part27 Phase 11 — the structured engine-failure report panel.
 *
 * The failed row's own diagnostics, rendered as an expandable panel
 * with the branch's bilingual labels.  The honesty rules asserted
 * here:
 *
 *   * every field renders from the parsed report alone — the stage,
 *     the engine, its own version answer, the resolved executable,
 *     the command, the return code, the receptor/ligand byte sizes,
 *     the expected-output existence, and both streams;
 *   * an absent field renders its own "not available" mark, never a
 *     fabricated value (a probing engine that never answers
 *     ``--version`` stays honestly absent);
 *   * the preserved failure-log block renders ONLY when the swept
 *     lane actually preserved one;
 *   * the parser refuses non-object payloads with null (the ok rows).
 */
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { EngineDiagnosticsPanel } from "@/components/docking/EngineDiagnosticsPanel";
import { parseDockingDiagnostics } from "@/services/docking/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

const FULL_REPORT = {
  engine: "/opt/engines/vina",
  engine_version: "AutoDock Vina v1.2.5",
  resolved_executable: "/opt/engines/vina",
  command: "/opt/engines/vina --receptor r.pdbqt --ligand l.pdbqt",
  returncode: 1,
  stdout: "Computing Vina grid ... done",
  stderr: 'Parse error on line 5 in file "l.pdbqt".',
  failed_stage: "engine-invocation",
  receptor: "/tmp/r.pdbqt",
  receptor_bytes: 4200,
  ligand: "/tmp/l.pdbqt",
  ligand_bytes: 318,
  expected_output: "/tmp/out.pdbqt",
  expected_output_exists: false,
  diagnostic_log: "/tmp/out.pdbqt.failure.log",
  diagnostic_log_text:
    "pharmaml docking engine failure diagnostics\nreturncode=1",
};

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("EngineDiagnosticsPanel (Phase 11)", () => {
  it("renders the structured fields from the parsed report", () => {
    const diag = parseDockingDiagnostics(FULL_REPORT);
    expect(diag).not.toBeNull();
    render(
      <EngineDiagnosticsPanel
        diagnostics={diag!}
        rowLabel="ethanol"
      />,
    );
    expect(
      screen.getByText(/Engine failure report — ethanol/),
    ).toBeInTheDocument();
    expect(screen.getByText("engine-invocation")).toBeInTheDocument();
    expect(screen.getByText("AutoDock Vina v1.2.5")).toBeInTheDocument();
    // the engine + the resolved executable + the command can repeat
    // the same path — assert presence, not uniqueness
    expect(
      screen.getAllByText("/opt/engines/vina").length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(
      screen.getByText(/--receptor r\.pdbqt --ligand l\.pdbqt/),
    ).toBeInTheDocument();
    expect(screen.getByText(/4200 B/)).toBeInTheDocument();
    // the expected-output row composes the path + the honest verdict
    // (the fixture's output does NOT exist — "does not exist", never
    // a flipped guess)
    expect(
      screen.getByText(
        (content) =>
          content.includes("out.pdbqt") &&
          content.includes("does not exist"),
      ),
    ).toBeInTheDocument();
    // the streams render verbatim inside their blocks
    expect(screen.getByText(/Parse error on line 5/)).toBeInTheDocument();
    expect(screen.getByText(/Computing Vina grid/)).toBeInTheDocument();
    // the preserved failure log block rides the panel
    expect(
      screen.getByText(/pharmaml docking engine failure diagnostics/),
    ).toBeInTheDocument();
  });

  it("renders the honest absence for fields the report does not carry", () => {
    const diag = parseDockingDiagnostics({
      engine: "/opt/engines/vina",
      failed_stage: "engine-invocation",
      returncode: null,
      // no version answer: the engine never answered --version
      // no streams, no files, no preserved log
    });
    expect(diag).not.toBeNull();
    render(
      <EngineDiagnosticsPanel
        diagnostics={diag!}
        rowLabel="row 3"
      />,
    );
    const na = en.dockingEngineDock.diagnosticsNotAvailable;
    const marks = screen.getAllByText(na);
    expect(marks.length).toBeGreaterThanOrEqual(4);
    // the return code renders its absence mark, never a guessed 0
    expect(screen.queryByText(/^0$/)).not.toBeInTheDocument();
    // no preserved-log block without preserved text
    const empty = en.dockingEngineDock.diagnosticsStreamEmpty;
    expect(screen.getAllByText(empty).length).toBe(2);
  });

  it("renders under the Persian branch too (the bilingual labels)", () => {
    getSettingsStore().update({ language: "fa" });
    document.documentElement.setAttribute("lang", "fa");
    const diag = parseDockingDiagnostics(FULL_REPORT);
    render(
      <EngineDiagnosticsPanel diagnostics={diag!} rowLabel="ethanol" />,
    );
    expect(
      screen.getByText(/گزارشِ خرابیِ موتور/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.dockingEngineDock.diagnosticsStage),
    ).toBeInTheDocument();
    // the machine values stay machine (the engine path, the version)
    expect(screen.getByText("AutoDock Vina v1.2.5")).toBeInTheDocument();
  });

  it("the parser refuses non-object payloads with null", () => {
    expect(parseDockingDiagnostics(null)).toBeNull();
    expect(parseDockingDiagnostics("engine failure")).toBeNull();
    expect(parseDockingDiagnostics([])).toBeNull();
    // the honest boolean + numeric parsing
    const diag = parseDockingDiagnostics({
      returncode: 1,
      expected_output_exists: true,
      receptor_bytes: 12,
    });
    expect(diag?.returncode).toBe(1);
    expect(diag?.expected_output_exists).toBe(true);
    expect(diag?.receptor_bytes).toBe(12);
    // a non-finite returncode never rides the report
    const bad = parseDockingDiagnostics({ returncode: Number.NaN });
    expect(bad?.returncode).toBeNull();
  });
});
