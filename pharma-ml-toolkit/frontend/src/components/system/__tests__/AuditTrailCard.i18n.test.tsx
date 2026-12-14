import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const eventsMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/audit/client", () => ({
  auditApi: { events: eventsMock },
}));

import { AuditTrailCard } from "@/components/system/AuditTrailCard";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r582 — the shared-cards lane, the thirty-rounds
 * firing r562-r591): the audit-trail browser's two filter
 * placeholders join the existing ``systemLedger.auditTrail``
 * branch — the "e.g." prose rides the live locale while the machine
 * VALUE tokens (ds-abc123, artifact.download) stay Latin inside the
 * Persian prose (the capabilityCensus detailPlaceholder precedent).
 * Every other VALUE stays machine — the event types, the subject
 * ids, the timestamps, the counts, the detail cells; the flight-8
 * chrome (title, labels, headers, the ring note) keeps its own
 * branch keys.
 *
 * The audit service is mocked at the module boundary only; the
 * card, its filter state machine, and the DOM are the real ones.
 */

const EVENTS = [
  {
    event_id: "aud-2",
    event_type: "dataset.soft_delete",
    subject_type: "dataset",
    subject_id: "ds-20250601-0001",
    actor: "session",
    detail: { outcome: "deleted", mode: "soft" },
    created_at: "2025-06-01T11:00:03+00:00",
  },
  {
    event_id: "aud-1",
    event_type: "artifact.download",
    subject_type: "artifact",
    subject_id: "art-123",
    actor: "session",
    detail: { filename: "report.pdf", sha256: "abc123" },
    created_at: "2025-06-01T10:00:03+00:00",
  },
];

beforeEach(() => {
  eventsMock.mockReset();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the AuditTrailCard placeholders under the live locale (r582 — the shared-cards lane)", () => {
  it("renders the two filter placeholders from the dictionary with the machine VALUE tokens Latin", async () => {
    eventsMock.mockResolvedValue({ events: EVENTS, count: 2 });
    render(<AuditTrailCard />);

    await waitFor(() => {
      expect(eventsMock).toHaveBeenCalled();
    });
    // the placeholders ride the branch's new keys
    expect(
      screen.getByLabelText(en.systemLedger.auditTrail.filterSubjectIdAria),
    ).toHaveAttribute("placeholder", en.systemLedger.auditTrail.subjectIdPlaceholder);
    expect(
      screen.getByLabelText(en.systemLedger.auditTrail.filterEventTypeAria),
    ).toHaveAttribute("placeholder", en.systemLedger.auditTrail.eventTypePlaceholder);
    // the machine VALUE tokens stay Latin inside the English prose
    expect(en.systemLedger.auditTrail.subjectIdPlaceholder).toContain("ds-abc123");
    expect(en.systemLedger.auditTrail.eventTypePlaceholder).toContain("artifact.download");
    // the flight-8 chrome keeps its branch keys
    expect(
      screen.getByRole("heading", { name: en.systemLedger.auditTrail.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.systemLedger.auditTrail.subjectId)).toBeInTheDocument();
    expect(screen.getByText(en.systemLedger.auditTrail.eventType)).toBeInTheDocument();
    // the event rows stay machine end-to-end
    expect(await screen.findByText("dataset.soft_delete")).toBeInTheDocument();
    expect(screen.getByText("ds-20250601-0001")).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the placeholders follow, the VALUE tokens stay Latin", async () => {
    eventsMock.mockResolvedValue({ events: EVENTS, count: 2 });
    render(<AuditTrailCard />);
    await screen.findByText("dataset.soft_delete");

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    // the placeholder prose localizes with the machine tokens Latin inside
    expect(
      screen.getByLabelText(fa.systemLedger.auditTrail.filterSubjectIdAria),
    ).toHaveAttribute("placeholder", fa.systemLedger.auditTrail.subjectIdPlaceholder);
    expect(
      screen.getByLabelText(fa.systemLedger.auditTrail.filterEventTypeAria),
    ).toHaveAttribute("placeholder", fa.systemLedger.auditTrail.eventTypePlaceholder);
    expect(fa.systemLedger.auditTrail.subjectIdPlaceholder).toContain("مثلاً");
    expect(fa.systemLedger.auditTrail.subjectIdPlaceholder).toContain("ds-abc123");
    expect(fa.systemLedger.auditTrail.eventTypePlaceholder).toContain("artifact.download");
    // the flight-8 chrome and the event data keep their lanes
    expect(
      screen.getByRole("heading", { name: fa.systemLedger.auditTrail.title }),
    ).toBeInTheDocument();
    expect(screen.getByText("dataset.soft_delete")).toBeInTheDocument();
    expect(screen.getByText("ds-20250601-0001")).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("rebuilds the query from the typed filter (the placeholder never becomes the value)", async () => {
    eventsMock.mockResolvedValue({ events: [], count: 0 });
    render(<AuditTrailCard />);
    await waitFor(() => {
      expect(eventsMock).toHaveBeenCalled();
    });

    // the placeholder's machine token typed into the box stays the
    // machine filter value on the wire
    await userEvent.type(
      screen.getByLabelText(en.systemLedger.auditTrail.filterSubjectIdAria),
      "ds-abc123",
    );
    await waitFor(() => {
      expect(eventsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ subjectId: "ds-abc123" }),
      );
    });
  });
});

describe("the auditTrail sub-branch dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the two r582 keys", () => {
    const enKeys = Object.keys(en.systemLedger.auditTrail).sort();
    const faKeys = Object.keys(fa.systemLedger.auditTrail).sort();
    expect(faKeys).toEqual(enKeys);
    expect(enKeys).toContain("subjectIdPlaceholder");
    expect(enKeys).toContain("eventTypePlaceholder");
    // the English values are the pre-flight placeholders verbatim
    expect(en.systemLedger.auditTrail.subjectIdPlaceholder).toBe("e.g. ds-abc123");
    expect(en.systemLedger.auditTrail.eventTypePlaceholder).toBe(
      "e.g. artifact.download",
    );
  });

  it("keeps the machine VALUE tokens Latin inside the real Persian", () => {
    expect(fa.systemLedger.auditTrail.subjectIdPlaceholder).toBe("مثلاً ds-abc123");
    expect(fa.systemLedger.auditTrail.eventTypePlaceholder).toBe(
      "مثلاً artifact.download",
    );
    for (const key of ["subjectIdPlaceholder", "eventTypePlaceholder"] as const) {
      expect(fa.systemLedger.auditTrail[key]).toMatch(/[\u0600-\u06FF]/);
    }
  });
});
