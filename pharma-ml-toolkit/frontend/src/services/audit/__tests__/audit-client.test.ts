/**
 * The audit-trail client's own contract (the r426 connect-up —
 * `GET /api/v1/audit`'s first SPA consumer).
 *
 * The narrowed DTO field-for-field, the filter query string built
 * from every optional parameter, the honest empty tail, and the
 * typed refusal for drifted payloads — the same house pattern every
 * client test holds on this side of the wire.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const getMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/api/client", () => ({
  api: { get: (path: string) => getMock(path) },
}));

import { auditApi } from "@/services/audit/client";

function eventPayload(overrides: Record<string, unknown> = {}) {
  return {
    event_id: "aud-4f0a9c21b7d3",
    event_type: "artifact.download",
    subject_type: "artifact",
    subject_id: "art-123",
    actor: "session",
    detail: { filename: "report.pdf", sha256: "abc123" },
    created_at: "2025-06-01T10:00:03+00:00",
    ...overrides,
  };
}

describe("auditApi.events (the audit-trail read lane)", () => {
  beforeEach(() => {
    getMock.mockReset();
  });

  it("reads the tail at the pinned path and narrows every field", async () => {
    getMock.mockResolvedValue({
      events: [eventPayload(), eventPayload({ event_id: "aud-2", event_type: "dataset.soft_delete", subject_type: "dataset" })],
      count: 2,
    });

    const view = await auditApi.events();

    expect(getMock).toHaveBeenCalledWith("/api/v1/audit");
    expect(view.count).toBe(2);
    expect(view.events).toHaveLength(2);
    expect(view.events[0]?.event_type).toBe("artifact.download");
    expect(view.events[0]?.subject_type).toBe("artifact");
    expect(view.events[0]?.detail["filename"]).toBe("report.pdf");
    expect(view.events[1]?.event_type).toBe("dataset.soft_delete");
  });

  it("builds the filter query string from every optional parameter", async () => {
    getMock.mockResolvedValue({ events: [], count: 0 });

    await auditApi.events({
      subjectType: "dataset",
      subjectId: "ds-1",
      eventType: "dataset.restore",
      limit: 25,
    });

    expect(getMock).toHaveBeenCalledWith(
      "/api/v1/audit?subject_type=dataset&subject_id=ds-1&event_type=dataset.restore&limit=25",
    );

    // an omitted parameter stays off the wire
    await auditApi.events({ limit: 100 });
    expect(getMock).toHaveBeenCalledWith("/api/v1/audit?limit=100");
  });

  it("tolerates the honest empty tail (zero rows, zero claims)", async () => {
    getMock.mockResolvedValue({ events: [], count: 0 });

    const view = await auditApi.events();

    expect(view.events).toEqual([]);
    expect(view.count).toBe(0);
  });

  it("defaults the actor to 'session' when the row omits it", async () => {
    getMock.mockResolvedValue({
      events: [
        eventPayload({
          actor: undefined,
          event_type: "run.purge_delete",
          subject_type: "run",
        }),
      ],
      count: 1,
    });

    const view = await auditApi.events();
    expect(view.events[0]?.actor).toBe("session");
  });

  it("refuses a drifted row — a missing event_id never renders silent any", async () => {
    getMock.mockResolvedValue({ events: [{ event_type: "artifact.download" }], count: 1 });
    await expect(auditApi.events()).rejects.toThrow(/audit event row 0/);
  });

  it("refuses a malformed answer (the events array missing)", async () => {
    getMock.mockResolvedValue({ count: 0 });
    await expect(auditApi.events()).rejects.toThrow(
      /audit trail answer is malformed/,
    );
  });
});
