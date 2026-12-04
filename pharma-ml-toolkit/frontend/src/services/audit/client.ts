/**
 * The audit-trail read client — part25 Phase 8/9's append-only ledger
 * over `GET /api/v1/audit` (the r426 connect-up: the lane's first SPA
 * consumer).
 *
 * The backend contract (mirrored field-for-field from
 * `routes/audit.py` — the one-DTO-source rule the Python drift guards
 * in `tests/api` pin):
 *
 * * `GET /api/v1/audit` — the audit tail (newest first), filterable
 *   by subject_type / subject_id / event_type, bounded by `limit`
 *   (1..500 — the route's own MAX_AUDIT_EVENTS bound). Every download
 *   (`artifact.download`), every digest mismatch the client reports
 *   (`artifact.download_mismatch`), and every lifecycle action
 *   (`dataset.soft_delete` / `dataset.restore` / `dataset.purge_delete`
 *   / the `run.*` mirrors) is queryable here.
 *
 * Read-only by construction: the AuditStore exposes no update or
 * delete lane, so neither does this client. Every response is
 * narrowed through the parse guards — an unexpected backend shape
 * surfaces as a typed error, never a silent `any`.
 */

import { api } from "@/services/api/client";

/** One append-only audit row as the route projects it. */
export interface AuditEventView {
  readonly event_id: string;
  readonly event_type: string;
  readonly subject_type: string;
  readonly subject_id: string;
  readonly actor: string;
  readonly detail: Readonly<Record<string, unknown>>;
  readonly created_at: string;
}

/** The parsed `GET /api/v1/audit` answer. */
export interface AuditTrailView {
  readonly events: readonly AuditEventView[];
  readonly count: number;
}

/** The audit-tail filters (the route's own query parameters). */
export interface AuditTrailParams {
  /** Filter to one subject family (e.g. "dataset", "run", "artifact"). */
  readonly subjectType?: string;
  /** Filter to one subject id. */
  readonly subjectId?: string;
  /** Filter to one event type (e.g. "dataset.soft_delete"). */
  readonly eventType?: string;
  /** The tail bound (the backend refuses outside 1..500). */
  readonly limit?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseAuditEvent(raw: unknown, what: string): AuditEventView {
  if (!isRecord(raw)) {
    throw new Error(`${what}: an audit event row is not an object`);
  }
  const eventId = raw["event_id"];
  const eventType = raw["event_type"];
  const subjectType = raw["subject_type"];
  const subjectId = raw["subject_id"];
  const createdAt = raw["created_at"];
  if (
    typeof eventId !== "string" ||
    typeof eventType !== "string" ||
    typeof subjectType !== "string" ||
    typeof subjectId !== "string" ||
    typeof createdAt !== "string"
  ) {
    throw new Error(
      `${what}: event_id/event_type/subject_type/subject_id/created_at have wrong shapes`,
    );
  }
  return {
    event_id: eventId,
    event_type: eventType,
    subject_type: subjectType,
    subject_id: subjectId,
    actor: typeof raw["actor"] === "string" ? raw["actor"] : "session",
    detail: isRecord(raw["detail"]) ? raw["detail"] : {},
    created_at: createdAt,
  };
}

export const auditApi = {
  /**
   * `GET /api/v1/audit` — the audit tail (newest first), filterable
   * by subject and event type, bounded. The route is read-only by
   * construction: there is no update or delete lane to call.
   */
  async events(params?: AuditTrailParams): Promise<AuditTrailView> {
    const parts: string[] = [];
    if (params?.subjectType) {
      parts.push(`subject_type=${encodeURIComponent(params.subjectType)}`);
    }
    if (params?.subjectId) {
      parts.push(`subject_id=${encodeURIComponent(params.subjectId)}`);
    }
    if (params?.eventType) {
      parts.push(`event_type=${encodeURIComponent(params.eventType)}`);
    }
    if (params?.limit !== undefined) {
      parts.push(`limit=${encodeURIComponent(String(params.limit))}`);
    }
    const path =
      parts.length === 0
        ? "/api/v1/audit"
        : `/api/v1/audit?${parts.join("&")}`;
    const raw = (await api.get(path)) as Record<string, unknown>;
    const eventsRaw = raw["events"];
    if (!Array.isArray(eventsRaw)) {
      throw new Error("the audit trail answer is malformed (events)");
    }
    const events = eventsRaw.map((row, i) =>
      parseAuditEvent(row, `the audit event row ${i}`),
    );
    return {
      events,
      count: typeof raw["count"] === "number" ? raw["count"] : events.length,
    };
  },
};
