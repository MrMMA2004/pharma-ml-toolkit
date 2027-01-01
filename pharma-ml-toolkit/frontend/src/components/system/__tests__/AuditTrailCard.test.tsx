/**
 * The audit-trail card's own contract (the r426 connect-up —
 * `GET /api/v1/audit`'s first SPA consumer).
 *
 * The user flows under test (the audit service mocked at the network
 * boundary only; the card and the DOM are real):
 *
 *   the tail        — the events render newest-first with the event
 *                     type, the subject pair and the bounded detail;
 *   the filters     — the subject/event/limit controls rebuild the
 *                     query string on the wire;
 *   the empty tail  — the honest zero states the recording rule
 *                     instead of a fabricated row;
 *   the failure     — a rejected read surfaces through the error
 *                     banner, never a silent table.
 */

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const eventsMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/audit/client", () => ({
  auditApi: { events: eventsMock },
}));

import { AuditTrailCard } from "@/components/system/AuditTrailCard";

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
});

describe("the AuditTrailCard (the append-only ledger's read lane)", () => {
  it("reads the tail on mount and renders every row's event, subject pair and detail", async () => {
    eventsMock.mockResolvedValue({ events: EVENTS, count: 2 });
    render(<AuditTrailCard />);

    await waitFor(() => {
      expect(eventsMock).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 50 }),
      );
    });
    expect(await screen.findByText("dataset.soft_delete")).toBeInTheDocument();
    expect(screen.getByText("artifact.download")).toBeInTheDocument();
    expect(screen.getByText("ds-20250601-0001")).toBeInTheDocument();
    expect(screen.getByText(/filename=report\.pdf/)).toBeInTheDocument();
    expect(
      screen.getByRole("table", { name: "Audit events (2)" }),
    ).toBeInTheDocument();
  });

  it("rebuilds the query from the filters — subject type, event type and the bound", async () => {
    eventsMock.mockResolvedValue({ events: [], count: 0 });
    render(<AuditTrailCard />);
    await waitFor(() => {
      expect(eventsMock).toHaveBeenCalled();
    });

    await userEvent.selectOptions(
      screen.getByLabelText("Filter by subject type"),
      "dataset",
    );
    await userEvent.type(
      screen.getByLabelText("Filter by event type"),
      "dataset.restore",
    );
    await userEvent.selectOptions(
      screen.getByLabelText("The tail bound"),
      "100",
    );

    await waitFor(() => {
      expect(eventsMock).toHaveBeenLastCalledWith({
        subjectType: "dataset",
        subjectId: undefined,
        eventType: "dataset.restore",
        limit: 100,
      });
    });
  });

  it("states the honest empty tail instead of a fabricated row", async () => {
    eventsMock.mockResolvedValue({ events: [], count: 0 });
    render(<AuditTrailCard />);

    expect(await screen.findByText(/No audit events matched/)).toBeInTheDocument();
  });

  it("surfaces a rejected read through the error banner, never a silent table", async () => {
    eventsMock.mockRejectedValue(new Error("API 503: audit store unavailable"));
    render(<AuditTrailCard />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/unavailable/);
    });
  });
});
