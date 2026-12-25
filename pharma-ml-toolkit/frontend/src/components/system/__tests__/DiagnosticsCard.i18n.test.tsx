import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const diagnosticsMock = vi.hoisted(() => vi.fn());
const cleanupMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/system/client", () => ({
  systemApi: {
    diagnostics: diagnosticsMock,
    cleanupCache: cleanupMock,
  },
}));

import { DiagnosticsCard } from "@/components/system/DiagnosticsCard";
import type { DiagnosticsSnapshot } from "@/services/system/client";
import { en, fa, fmt } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 12 — the diagnostics lane, the LAST
 * Introduction page-body surface) — the §15.5 diagnostics/recovery
 * card rides the live locale. The English values are byte-identical
 * to the card's pre-flight literals; every VALUE stays machine —
 * the dependency names and versions, the probe expressions, the tier
 * tokens, the byte figures, the crash rows, the log level, the
 * recovery state tokens — so only the chrome localizes, with the
 * positional templates carrying the machine counts and errors
 * through untouched. The §15.5 guarantee quote stays VERBATIM in
 * both locales (the requirements' own English sentence).
 */

function snapshot(
  overrides: Partial<DiagnosticsSnapshot> = {},
): DiagnosticsSnapshot {
  return {
    backend: { name: "pharmaml", version: "1.2.240", python: "3.12.16" },
    dependencies: [
      {
        name: "numpy",
        role: "the numeric core (the 1.26.4 pin)",
        tier: "required",
        importable: true,
        version: "1.26.4",
        error: null,
      },
      {
        name: "mordred",
        role: "the descriptor engine",
        tier: "optional",
        importable: false,
        version: null,
        error: "ModuleNotFoundError",
      },
    ],
    scientific_tools: [
      {
        name: "rdkit",
        version: "2026.9.1",
        importable: true,
        functional_probe: true,
        probe: "Chem.MolFromSmiles('CCO') is not None",
      },
      {
        name: "torch",
        version: null,
        importable: false,
        functional_probe: null,
        probe: "torch.tensor([1,2]) + torch.tensor([1,1]) == [2,3]",
      },
    ],
    storage: {
      persistent: true,
      data_dir: "/var/lib/pharmaml-studio",
      reason: null,
      disk: {
        path: "/app",
        total: 50_000_000_000,
        used: 28_000_000_000,
        free: 22_000_000_000,
      },
      database: {
        file: "studio.db",
        size_bytes: 94_208,
        schema_version: 3,
        journal_mode: "wal",
      },
      tables: { datasets: 2, jobs: 1 },
      vault_bytes: 4_096,
      integrity: "ok",
    },
    crash: {
      source: "sqlite job history (the FAILED rows survive restarts)",
      recent_failed: [
        {
          job_id: "job-abc123",
          operation: "ml.train",
          workspace: "machine-learning",
          error: "RuntimeError: the seeded failure",
          completed_at: "2026-11-24T08:00:00Z",
        },
      ],
    },
    logs: {
      level: "WARNING",
      handlers: [{ kind: "console", path: null }],
      log_file: null,
      note: "read-only configuration report",
    },
    recovery: {
      persisted_by_state: { FAILED: 1 },
      in_session_by_state: { QUEUED: 0, RUNNING: 0, COMPLETED: 0, FAILED: 0 },
      source: "sqlite job history (survives the process)",
      note: "the two views never pretend to be one",
    },
    scope: {
      implemented: ["dependency availability checks"],
      not_implemented: ["automatic job resume after a crash"],
      note: "Do not delete user data during diagnostic or cleanup operations.",
    },
    bundle_schema: "pharmaml-diagnostics-bundle/1",
    generated_at: "2026-12-24T10:00:00+00:00",
    platform: {
      system: "Linux",
      release: "6.8.0",
      machine: "x86_64",
      python_implementation: "CPython",
      frozen: false,
    },
    recent_logs: {
      source: "bounded in-memory ring (not persisted; cleared on restart)",
      capacity: 200,
      count: 1,
      records: [
        {
          ts: "2026-12-24T09:59:00+00:00",
          source: "request",
          level: "WARNING",
          logger: "pharmaml.api.request",
          message: "GET /api/v1/nope -> 401 in 1 ms",
          request_id: "abc123def456",
        },
      ],
      note: "sanitized at the source",
    },
    recent_jobs: {
      source: "sqlite job history (the last 20 rows, newest first)",
      count: 1,
      jobs: [
        {
          job_id: "job-abc123",
          operation: "ml.train",
          workspace: "machine-learning",
          state: "FAILED",
          created_at: "2026-12-24T09:00:00+00:00",
          started_at: "2026-12-24T09:00:01+00:00",
          completed_at: "2026-12-24T09:00:03+00:00",
          duration_ms: 2000,
          error: "RuntimeError: the seeded failure",
        },
      ],
    },
    ...overrides,
  };
}

describe("the diagnostics lane under the live locale (phase 6 flight 12)", () => {
  beforeEach(() => {
    diagnosticsMock.mockReset();
    cleanupMock.mockReset();
    window.localStorage.clear();
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
    getSettingsStore().reset();
    window.localStorage.clear();
  });

  it("renders the card chrome from the dictionary with the machine values machine", async () => {
    diagnosticsMock.mockResolvedValue(snapshot());
    render(<DiagnosticsCard />);
    await waitFor(() => {
      expect(screen.getByText(en.diagnostics.title)).toBeInTheDocument();
    });
    expect(screen.getByText(en.diagnostics.description)).toBeInTheDocument();
    // the refresh chrome rides the dictionary aria
    expect(
      screen.getByRole("button", { name: en.diagnostics.refreshAria }),
    ).toBeInTheDocument();
    // the machine backend identity stays machine
    expect(screen.getByText("1.2.240")).toBeInTheDocument();
    expect(screen.getByText(/Python 3\.12\.16/)).toBeInTheDocument();
    // the tool rows: machine names, versions and probes
    expect(screen.getByText("rdkit")).toBeInTheDocument();
    expect(screen.getByText("2026.9.1")).toBeInTheDocument();
    expect(screen.getByText(en.diagnostics.toolAbsent)).toBeInTheDocument();
    expect(screen.getByText(/Chem\.MolFromSmiles/)).toBeInTheDocument();
    // the storage labels ride the dictionary, the figures stay machine
    expect(screen.getByText(en.diagnostics.diskFreeLabel)).toBeInTheDocument();
    expect(screen.getByText(/20\.49 GB/)).toBeInTheDocument();
    expect(screen.getByText(/92\.0 kB/)).toBeInTheDocument();
    // the machine integrity token rides the machine value span
    expect(screen.getByText(/ · ok/)).toBeInTheDocument();
    // the dependency table template carries the machine count
    await userEvent.click(
      screen.getByText(fmt(en.diagnostics.dependencyTableTemplate, "2")),
    );
    expect(screen.getByText("numpy")).toBeInTheDocument();
    expect(
      screen.getByText(fmt(en.diagnostics.unavailableTemplate, "ModuleNotFoundError")),
    ).toBeInTheDocument();
    // the crash rows stay machine verbatim
    expect(screen.getByText(/RuntimeError: the seeded failure/)).toBeInTheDocument();
    expect(screen.getByText(/job-abc123/)).toBeInTheDocument();
    // the §15.5 guarantee rides the dictionary (the quote verbatim)
    expect(screen.getByText(en.diagnostics.cleanupGuarantee)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.diagnostics.cleanupAria }),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine values stay", async () => {
    diagnosticsMock.mockResolvedValue(snapshot());
    render(<DiagnosticsCard />);
    await waitFor(() => {
      expect(screen.getByText("1.2.240")).toBeInTheDocument();
    });
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the chrome follows the live locale
    expect(screen.getByText(fa.diagnostics.title)).toBeInTheDocument();
    expect(screen.getByText(fa.diagnostics.description)).toBeInTheDocument();
    expect(screen.getByText(fa.diagnostics.toolsTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.diagnostics.storageTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.diagnostics.diskFreeLabel)).toBeInTheDocument();
    expect(screen.getByText(fa.diagnostics.crashTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.diagnostics.logsTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.diagnostics.recoveryTitle)).toBeInTheDocument();
    // the backend word localizes while the machine identity stays
    expect(screen.getByText(/پس‌زمینه · Python/)).toHaveTextContent("1.2.240");
    // the machine integrity token survives the switch in the machine span
    expect(screen.getByText(/ · ok/)).toBeInTheDocument();
    expect(screen.getByText(/Python 3\.12\.16/)).toBeInTheDocument();
    // the machine values survive the switch untouched
    expect(screen.getByText("rdkit")).toBeInTheDocument();
    expect(screen.getByText("2026.9.1")).toBeInTheDocument();
    expect(screen.getByText(/20\.49 GB/)).toBeInTheDocument();
    expect(screen.getByText("WARNING")).toBeInTheDocument();
    expect(screen.getByText(/FAILED:1/)).toBeInTheDocument();
    expect(screen.getByText(/job-abc123/)).toBeInTheDocument();
    expect(screen.getByText(/ml\.train/)).toBeInTheDocument();
    // the §15.5 guarantee quote stays VERBATIM inside the Persian prose
    expect(screen.getByText(fa.diagnostics.cleanupGuarantee)).toHaveTextContent(
      "Do not delete user data during diagnostic or cleanup operations.",
    );
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("rides the cleanup note from the LIVE dictionary at render time (never a frozen closure)", async () => {
    diagnosticsMock.mockResolvedValue(snapshot());
    cleanupMock.mockResolvedValue({
      cleared: { samples_stats_entries: 17 },
      preserved: ["datasets", "trained models", "the job history"],
      note: "Do not delete user data during diagnostic or cleanup operations.",
    });
    render(<DiagnosticsCard />);
    await screen.findByText("1.2.240");
    await userEvent.click(
      screen.getByRole("button", { name: en.diagnostics.cleanupAria }),
    );
    await waitFor(() => {
      expect(cleanupMock).toHaveBeenCalledTimes(1);
    });
    // the note renders through the English template with the machine count
    expect(
      screen.getByText(fmt(en.diagnostics.cleanupNotePlural, "17")),
    ).toBeInTheDocument();
    // the runtime switch re-renders the note from the LIVE dictionary
    // (the machine count held in state, the template live — the r485
    // stale-closure lesson applied)
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(
      screen.getByText(fmt(fa.diagnostics.cleanupNotePlural, "17")),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(fmt(en.diagnostics.cleanupNotePlural, "17")),
    ).not.toBeInTheDocument();
    // the machine count rides the Persian template untouched
    expect(
      screen.getByText(fmt(fa.diagnostics.cleanupNotePlural, "17")),
    ).toHaveTextContent("17");
  });

  it("rides the error banner's prefix from the live dictionary with the machine error", async () => {
    diagnosticsMock.mockRejectedValue(new Error("backend unreachable"));
    render(<DiagnosticsCard />);
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Diagnostics failed:");
    expect(banner.textContent).toContain("backend unreachable");
    // the switch re-renders the prefix from the live dictionary while
    // the machine error message stays verbatim
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    const persianBanner = screen.getByRole("alert");
    expect(persianBanner.textContent).toContain(
      "تشخیصِ سامانه شکست خورد:",
    );
    expect(persianBanner.textContent).toContain("backend unreachable");
    expect(persianBanner.textContent).not.toContain("Diagnostics failed:");
  });

  it("renders the ephemeral storage line and the empty crash state through the Persian templates", async () => {
    diagnosticsMock.mockResolvedValue(
      snapshot({
        storage: {
          persistent: false,
          data_dir: null,
          reason: "ephemeral session — no data_dir was configured",
          disk: {
            path: "/app",
            total: 50_000_000_000,
            used: 28_000_000_000,
            free: 22_000_000_000,
          },
          database: null,
          tables: null,
          vault_bytes: null,
          integrity: null,
        },
        crash: {
          source: "sqlite job history",
          recent_failed: [],
        },
      }),
    );
    render(<DiagnosticsCard />);
    await waitFor(() => {
      expect(screen.getByText(en.diagnostics.title)).toBeInTheDocument();
    });
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the ephemeral prefix localizes, the machine reason stays verbatim
    expect(
      screen.getByText(/نشستِ زودگذر/),
    ).toHaveTextContent("no data_dir was configured");
    // the empty crash state rides the template with the machine source
    expect(
      screen.getByText(fmt(fa.diagnostics.noFailedTemplate, "sqlite job history")),
    ).toBeInTheDocument();
    // the recovery fallbacks ride the dictionary
    expect(screen.getByText(fa.diagnostics.recoveryIdle)).toBeInTheDocument();
  });
});

describe("the diagnostics dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales", () => {
    expect(Object.keys(fa.diagnostics).sort()).toEqual(
      Object.keys(en.diagnostics).sort(),
    );
    // the English literals are the pre-flight literals (spot pins)
    expect(en.diagnostics.title).toBe("System Diagnostics & Recovery");
    expect(en.diagnostics.cleanupNoteSingular).toBe(
      "Cleared {0} cached sample stat — user data preserved.",
    );
    expect(en.diagnostics.cleanupNotePlural).toBe(
      "Cleared {0} cached sample stats — user data preserved.",
    );
    expect(en.diagnostics.dependencyTableTemplate).toBe(
      "The dependency availability table ({0} probes)",
    );
    expect(en.diagnostics.noFailedTemplate).toBe(
      "No failed jobs recorded ({0}).",
    );
    expect(en.diagnostics.unavailableTemplate).toBe("unavailable ({0})");
    expect(en.diagnostics.functionalProbesPrefix).toBe("Functional probes: ");
    expect(en.diagnostics.cleanupAria).toBe(
      "Clear the derived cache (user data preserved)",
    );
  });

  it("keeps the §15.5 guarantee quote and the placeholders through the Persian", () => {
    // the honest-evidence rule: the §15.5 guarantee quote stays
    // VERBATIM inside the Persian prose (the requirements' own
    // English sentence — never translated, never re-worded)
    expect(fa.diagnostics.cleanupGuarantee).toContain(
      "Do not delete user data during diagnostic or cleanup operations.",
    );
    // the placeholders survive verbatim in both locales
    const templateKeys = [
      "dependencyTableTemplate",
      "unavailableTemplate",
      "noFailedTemplate",
      "cleanupNoteSingular",
      "cleanupNotePlural",
    ] as const;
    for (const locale of [en, fa]) {
      for (const key of templateKeys) {
        expect(locale.diagnostics[key]).toMatch(/\{0\}/);
      }
    }
    // the Persian is real Persian
    for (const key of [
      "title",
      "description",
      "toolsTitle",
      "storageTitle",
      "crashTitle",
      "cleanupGuarantee",
    ] as const) {
      expect(fa.diagnostics[key]).toMatch(/[\u0600-\u06FF]/);
    }
  });
});
