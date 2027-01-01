import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const apiMock = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  download: vi.fn(),
  exportBundle: vi.fn(),
  workflowSummary: vi.fn(),
  delete: vi.fn(),
}));
vi.mock("@/services/artifacts/client", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/services/artifacts/client")
  >();
  return { ...actual, artifactsApi: apiMock };
});

const saveMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/artifacts/download", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/services/artifacts/download")
  >();
  return {
    ...actual,
    saveArtifact: saveMock,
    // keep the real sanitizer (the metadata disclosure uses it)
    sanitizeArtifactFilename: actual.sanitizeArtifactFilename,
  };
});

/**
 * R436 (part26 Phase 10 / R10) — the event-stream mock: the card's
 * refresh-after-success subscription rides `getEventStream().subscribe`;
 * `available: true` with a no-op subscribe keeps the guarded path
 * quiet so the manual Refresh stays the only reload lane here.
 */
const streamMock = vi.hoisted(() => ({
  available: true,
  subscribe: vi.fn(),
}));
vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => {
    if (!streamMock.available) {
      throw new Error(
        "the backend endpoint is not configured yet (the startup handshake has not completed)",
      );
    }
    return { subscribe: streamMock.subscribe };
  },
}));

import { WorkflowArtifactsCard } from "@/components/artifacts/WorkflowArtifactsCard";
import { countedNoun, en, fa, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r577 — the thirty-rounds firing, wave 2, the
 * ARTIFACTS-CARD lane) — the workflow result card rides the live
 * locale through the NEW ``workflowArtifactsCard`` branch: the
 * titleTemplate/description pair, the refresh aria + button, the
 * loading/unavailable status words, the errorTemplate with the
 * machine payload verbatim, the busy/empty states, the
 * summaryTemplate with the counted artifactNoun, the table caption
 * with the File/Kind/Size/Created headers and the sr-only Actions,
 * the run/job/dataset/model ref templates, the save-lane statuses
 * (verifyingSavingLabel, cancelledMessage, digestVerifiedTemplate,
 * digestUnverifiedNote, savedTauriTemplate,
 * downloadedBrowserTemplate, digestMismatchMessage), the
 * download/view aria templates with the View/Hide labels, and the
 * metadata disclosure labels (shaLabel/suggestedNameLabel/
 * downloadLabel). Every machine VALUE stays machine — the artifact
 * filenames, kinds, MIME, sizes, sha256s, timestamps, the run/job +
 * dataset/model ids, the workflow token in the title/caption slots,
 * the download route, the backend's error payload. The save statuses
 * keep their machine pieces in state and compose at render time from
 * the live dictionary (the r485 stale-closure lesson — a locale
 * switch re-renders an existing status line without a re-download).
 */

const artifact = {
  artifact_id: "art-ml001",
  kind: "report",
  filename: "ridge-report.pdf",
  content_type: "application/pdf",
  size_bytes: 4096,
  sha256: "f".repeat(64),
  created_at: "2026-12-05T10:00:00Z",
  meta: { model_name: "ridge" },
  provenance: {
    workflow: "ml",
    run_id: "run-77",
    dataset_id: "ds-1",
    model_id: "mdl-1",
  },
  download_url: "/api/v1/artifacts/art-ml001/download",
};

/** The en provenance line as the card composes it (machine ids in slots). */
const enProvenance = [
  "ml",
  fmtN(en.workflowArtifactsCard.runRefTemplate, ["run-77"]),
  fmtN(en.workflowArtifactsCard.datasetRefTemplate, ["ds-1"]),
  fmtN(en.workflowArtifactsCard.modelRefTemplate, ["mdl-1"]),
].join(" · ");

/** The fa provenance line (the machine ids stay machine in the slots). */
const faProvenance = [
  "ml",
  fmtN(fa.workflowArtifactsCard.runRefTemplate, ["run-77"]),
  fmtN(fa.workflowArtifactsCard.datasetRefTemplate, ["ds-1"]),
  fmtN(fa.workflowArtifactsCard.modelRefTemplate, ["mdl-1"]),
].join(" · ");

const savedResult = {
  saved: true,
  channel: "browser-anchor",
  filename: "ridge-report.pdf",
  path: null,
  size_bytes: 4096,
  sha256: artifact.sha256,
  actual_sha256: artifact.sha256,
  digest_verified: true,
  cancelled: false,
};

/** The en saved line the browser-anchor channel composes. */
const enSavedLine = fmtN(en.workflowArtifactsCard.downloadedBrowserTemplate, [
  "ridge-report.pdf",
  "4.0 KiB",
  fmtN(en.workflowArtifactsCard.digestVerifiedTemplate, ["ffffffffffff"]),
]);

/** The fa saved line — same machine pieces, live Persian template. */
const faSavedLine = fmtN(fa.workflowArtifactsCard.downloadedBrowserTemplate, [
  "ridge-report.pdf",
  "4.0 KiB",
  fmtN(fa.workflowArtifactsCard.digestVerifiedTemplate, ["ffffffffffff"]),
]);

beforeEach(() => {
  apiMock.list.mockReset();
  saveMock.mockReset();
  streamMock.available = true;
  streamMock.subscribe.mockReset();
  streamMock.subscribe.mockReturnValue(() => undefined);
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the workflow result card under the live locale (phase 6 r577)", () => {
  it("renders the card chrome from the dictionary with the machine values machine", async () => {
    apiMock.list.mockResolvedValue([artifact]);
    render(<WorkflowArtifactsCard workflow="ml" />);
    await waitFor(() => {
      expect(
        screen.getByText(fmtN(en.workflowArtifactsCard.titleTemplate, ["ml"])),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(en.workflowArtifactsCard.description)).toBeInTheDocument();
    // the refresh chrome rides the dictionary aria + label
    expect(
      screen.getByRole("button", {
        name: en.workflowArtifactsCard.refreshAria,
      }),
    ).toBeInTheDocument();
    // the summary composes the counted noun with the machine bytes
    expect(
      screen.getByText(
        fmtN(en.workflowArtifactsCard.summaryTemplate, [
          "1",
          countedNoun("en", en.workflowArtifactsCard.artifactNoun, 1),
          "4.0 KiB",
        ]),
      ),
    ).toBeInTheDocument();
    // the table's sr-only caption + the five headers ride the branch
    expect(
      screen.getByText(fmtN(en.workflowArtifactsCard.captionTemplate, ["ml"])),
    ).toBeInTheDocument();
    for (const key of ([
      "headerFile",
      "headerKind",
      "headerSize",
      "headerCreated",
      "headerActions",
    ] as const)) {
      expect(
        screen.getByRole("columnheader", {
          name: en.workflowArtifactsCard[key],
        }),
      ).toBeInTheDocument();
    }
    // the provenance refs ride the templates with the machine ids
    expect(screen.getByText(enProvenance)).toBeInTheDocument();
    // the machine values stay machine verbatim
    expect(screen.getByText("ridge-report.pdf")).toBeInTheDocument();
    expect(screen.getByText("report")).toBeInTheDocument();
    expect(screen.getByText("application/pdf")).toBeInTheDocument();
    expect(screen.getAllByText("4.0 KiB")).toHaveLength(1);
    expect(screen.getByText("2026-12-05 10:00:00")).toBeInTheDocument();
    // the query rides the machine workflow filter
    expect(apiMock.list).toHaveBeenCalledWith({ workflow: "ml" });
  });

  it("the metadata disclosure rides the labels while the machine contract stays machine", async () => {
    apiMock.list.mockResolvedValue([artifact]);
    render(<WorkflowArtifactsCard workflow="ml" />);
    await userEvent.click(
      await screen.findByRole("button", {
        name: fmtN(en.workflowArtifactsCard.viewMetadataAriaTemplate, [
          "ridge-report.pdf",
        ]),
      }),
    );
    expect(screen.getByText(en.workflowArtifactsCard.shaLabel)).toBeInTheDocument();
    // the machine digest rides the disclosure line after the label
    const shaLine = screen
      .getByText(en.workflowArtifactsCard.shaLabel)
      .closest("p");
    expect(shaLine).toHaveTextContent("f".repeat(64));
    expect(
      screen.getByText(en.workflowArtifactsCard.suggestedNameLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.workflowArtifactsCard.downloadLabel),
    ).toBeInTheDocument();
    expect(screen.getByText("/api/v1/artifacts/art-ml001/download")).toBeInTheDocument();
    // the toggle re-labels itself from the branch
    expect(
      screen.getByRole("button", {
        name: fmtN(en.workflowArtifactsCard.viewMetadataAriaTemplate, [
          "ridge-report.pdf",
        ]),
      }),
    ).toHaveTextContent(en.workflowArtifactsCard.hideButton);
  });

  it("switches to Persian at runtime: the chrome follows, the machine values stay", async () => {
    apiMock.list.mockResolvedValue([artifact]);
    render(<WorkflowArtifactsCard workflow="ml" />);
    await waitFor(() => {
      expect(screen.getByText("ridge-report.pdf")).toBeInTheDocument();
    });
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the chrome follows the live locale
    expect(
      screen.getByText(fmtN(fa.workflowArtifactsCard.titleTemplate, ["ml"])),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.workflowArtifactsCard.description)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.workflowArtifactsCard.refreshAria }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmtN(fa.workflowArtifactsCard.summaryTemplate, [
          "1",
          countedNoun("fa", fa.workflowArtifactsCard.artifactNoun, 1),
          "4.0 KiB",
        ]),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmtN(fa.workflowArtifactsCard.captionTemplate, ["ml"])),
    ).toBeInTheDocument();
    for (const key of ([
      "headerFile",
      "headerKind",
      "headerSize",
      "headerCreated",
      "headerActions",
    ] as const)) {
      expect(
        screen.getByRole("columnheader", {
          name: fa.workflowArtifactsCard[key],
        }),
      ).toBeInTheDocument();
    }
    // the provenance refs localize around the machine ids
    expect(screen.getByText(faProvenance)).toBeInTheDocument();
    // the machine values survive the switch untouched
    expect(screen.getByText("ridge-report.pdf")).toBeInTheDocument();
    expect(screen.getByText("application/pdf")).toBeInTheDocument();
    expect(screen.getByText("2026-12-05 10:00:00")).toBeInTheDocument();
    // the download aria rides the Persian template with the machine filename
    expect(
      screen.getByRole("button", {
        name: fmtN(fa.workflowArtifactsCard.downloadAriaTemplate, [
          "ridge-report.pdf",
        ]),
      }),
    ).toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("the save lane composes its status line at render time from the LIVE dictionary (the r485 lesson)", async () => {
    apiMock.list.mockResolvedValue([artifact]);
    saveMock.mockResolvedValue(savedResult);
    render(<WorkflowArtifactsCard workflow="ml" />);
    await userEvent.click(
      await screen.findByRole("button", {
        name: fmtN(en.workflowArtifactsCard.downloadAriaTemplate, [
          "ridge-report.pdf",
        ]),
      }),
    );
    expect(saveMock).toHaveBeenCalledWith({
      artifact_id: "art-ml001",
      filename: "ridge-report.pdf",
      sha256: artifact.sha256,
    });
    // the terminal line composes in English first
    await waitFor(() => {
      expect(screen.getByText(enSavedLine)).toBeInTheDocument();
    });
    // the runtime switch re-renders the EXISTING line from the live
    // dictionary (the machine pieces held in state, the template
    // live) — without a second download
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(screen.getByText(faSavedLine)).toBeInTheDocument();
    expect(screen.queryByText(enSavedLine)).not.toBeInTheDocument();
    // the machine values ride inside the Persian line untouched
    expect(screen.getByText(faSavedLine)).toHaveTextContent("ridge-report.pdf");
    expect(screen.getByText(faSavedLine)).toHaveTextContent("4.0 KiB");
    expect(saveMock).toHaveBeenCalledTimes(1);
  });

  it("the save lane's busy label rides the dictionary and re-renders live under a pending save", async () => {
    apiMock.list.mockResolvedValue([artifact]);
    const release: { resolve?: (value: unknown) => void } = {};
    saveMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          release.resolve = resolve;
        }),
    );
    render(<WorkflowArtifactsCard workflow="ml" />);
    await userEvent.click(
      await screen.findByRole("button", {
        name: fmtN(en.workflowArtifactsCard.downloadAriaTemplate, [
          "ridge-report.pdf",
        ]),
      }),
    );
    // the busy label rides the live dictionary
    await waitFor(() => {
      expect(
        screen.getByText(en.workflowArtifactsCard.verifyingSavingLabel),
      ).toBeInTheDocument();
    });
    // the runtime switch re-renders the PENDING line from the live
    // dictionary too
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(
      screen.getByText(fa.workflowArtifactsCard.verifyingSavingLabel),
    ).toBeInTheDocument();
    // resolving the save composes the terminal line in Persian
    act(() => {
      release.resolve?.(savedResult);
    });
    await waitFor(() => {
      expect(screen.getByText(faSavedLine)).toBeInTheDocument();
    });
  });

  it("a digest mismatch is surfaced as the honest refusal — and the refusal re-renders in Persian", async () => {
    apiMock.list.mockResolvedValue([artifact]);
    saveMock.mockRejectedValue(
      new (await import("@/services/artifacts/download"))
        .ArtifactDigestMismatchError("a".repeat(64), "b".repeat(64)),
    );
    render(<WorkflowArtifactsCard workflow="ml" />);
    await userEvent.click(
      await screen.findByRole("button", {
        name: fmtN(en.workflowArtifactsCard.downloadAriaTemplate, [
          "ridge-report.pdf",
        ]),
      }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(en.workflowArtifactsCard.digestMismatchMessage),
      ).toBeInTheDocument();
    });
    // the refused line re-renders from the live dictionary
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(
      screen.getByText(fa.workflowArtifactsCard.digestMismatchMessage),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.workflowArtifactsCard.digestMismatchMessage),
    ).not.toBeInTheDocument();
    // the machine tokens stay Latin inside the Persian refusal
    expect(fa.workflowArtifactsCard.digestMismatchMessage).toContain("DIGEST");
  });

  it("the error path rides the template prefix with the machine payload verbatim", async () => {
    apiMock.list.mockRejectedValue(new Error("registry offline"));
    render(<WorkflowArtifactsCard workflow="ml" />);
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toBe(
      fmtN(en.workflowArtifactsCard.errorTemplate, ["registry offline"]),
    );
    // the status word rides the branch while the error is live
    expect(
      screen.getByText(en.workflowArtifactsCard.unavailableStatus),
    ).toBeInTheDocument();
    // the switch re-renders the prefix from the live dictionary while
    // the machine error message stays verbatim
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    const persianBanner = screen.getByRole("alert");
    expect(persianBanner.textContent).toBe(
      fmtN(fa.workflowArtifactsCard.errorTemplate, ["registry offline"]),
    );
    expect(persianBanner.textContent).toContain("registry offline");
    expect(
      screen.getByText(fa.workflowArtifactsCard.unavailableStatus),
    ).toBeInTheDocument();
  });

  it("the honest empty state rides the branch (the machine workflow token stays in the title slot)", async () => {
    apiMock.list.mockResolvedValue([]);
    render(<WorkflowArtifactsCard workflow="pkpd" />);
    await waitFor(() => {
      expect(
        screen.getByText(en.workflowArtifactsCard.emptyState),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByText(fmtN(en.workflowArtifactsCard.titleTemplate, ["pkpd"])),
    ).toBeInTheDocument();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(screen.getByText(fa.workflowArtifactsCard.emptyState)).toBeInTheDocument();
    // the machine workflow token stays Latin inside the Persian title
    expect(
      screen.getByText(fmtN(fa.workflowArtifactsCard.titleTemplate, ["pkpd"])),
    ).toHaveTextContent("pkpd");
  });
});

describe("the workflowArtifactsCard dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales", () => {
    expect(Object.keys(fa.workflowArtifactsCard).sort()).toEqual(
      Object.keys(en.workflowArtifactsCard).sort(),
    );
    // the English literals are the card's pre-flight literals (spot pins)
    expect(en.workflowArtifactsCard.titleTemplate).toBe(
      "Workflow artifacts — {0}",
    );
    expect(en.workflowArtifactsCard.refreshAria).toBe(
      "Refresh the workflow artifacts",
    );
    expect(en.workflowArtifactsCard.errorTemplate).toBe(
      "the workflow artifacts could not be loaded: {0}",
    );
    expect(en.workflowArtifactsCard.summaryTemplate).toBe("{0} {1} · {2}");
    expect(en.workflowArtifactsCard.savedTauriTemplate).toBe(
      "saved {0} -> {1} ({2})",
    );
    expect(en.workflowArtifactsCard.downloadedBrowserTemplate).toBe(
      "downloaded {0} ({1}, {2})",
    );
    expect(en.workflowArtifactsCard.digestMismatchMessage).toBe(
      "DIGEST MISMATCH — the bytes differ from the registry's promise; the save was REFUSED",
    );
    expect(en.workflowArtifactsCard.shaLabel).toBe("sha256:");
    expect(en.workflowArtifactsCard.viewMetadataAriaTemplate).toBe(
      "View metadata for {0}",
    );
  });

  it("keeps the template placeholders through both locales and the Persian real", () => {
    const oneSlotKeys = ([
      "titleTemplate",
      "errorTemplate",
      "captionTemplate",
      "runRefTemplate",
      "jobRefTemplate",
      "datasetRefTemplate",
      "modelRefTemplate",
      "digestVerifiedTemplate",
      "downloadAriaTemplate",
      "viewMetadataAriaTemplate",
    ] as const);
    const threeSlotKeys = ([
      "summaryTemplate",
      "savedTauriTemplate",
      "downloadedBrowserTemplate",
    ] as const);
    for (const locale of [en, fa]) {
      for (const key of oneSlotKeys) {
        expect(locale.workflowArtifactsCard[key]).toMatch(/\{0\}/);
      }
      for (const key of threeSlotKeys) {
        expect(locale.workflowArtifactsCard[key]).toMatch(/\{0\}/);
        expect(locale.workflowArtifactsCard[key]).toMatch(/\{1\}/);
        expect(locale.workflowArtifactsCard[key]).toMatch(/\{2\}/);
      }
    }
    // the Persian is real Persian for every prose value (the pure
    // slot template itself carries no prose)
    for (const [key, value] of Object.entries(fa.workflowArtifactsCard)) {
      if (key === "summaryTemplate") {
        continue;
      }
      expect(value).toMatch(/[\u0600-\u06FF]/);
    }
    // the machine tokens stay Latin inside the Persian prose
    expect(fa.workflowArtifactsCard.titleTemplate).toBe(
      "مصنوع‌هایِ گردش‌کار — {0}",
    );
    expect(fa.workflowArtifactsCard.shaLabel).toContain("sha256");
    expect(fa.workflowArtifactsCard.digestVerifiedTemplate).toContain("digest");
    expect(fa.workflowArtifactsCard.digestUnverifiedNote).toContain("digest");
    expect(fa.workflowArtifactsCard.savedTauriTemplate).toContain("->");
  });
});
