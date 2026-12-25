/**
 * part34 Phase 6 (r765) — the diagnostics bundle extensions.
 *
 * The parser narrows the new bundle fields (bundle_schema, generated_at,
 * platform, recent_logs, recent_jobs) and fills honest empty defaults when
 * an older backend does not send them (nothing is fabricated).
 */
import { describe, expect, it } from "vitest";

import { parseDiagnosticsSnapshot } from "@/services/system/diagnostics";

function basePayload(): Record<string, unknown> {
  return {
    backend: { name: "pharmaml", version: "1.2.300", python: "3.12.16" },
    dependencies: [],
    scientific_tools: [],
    storage: {
      persistent: false,
      data_dir: null,
      reason: "ephemeral session",
      disk: { path: "/app", total: 10, used: 4, free: 6 },
      database: null,
      tables: null,
      vault_bytes: null,
      integrity: null,
    },
    crash: { source: "in-session", recent_failed: [] },
    logs: { level: "WARNING", handlers: [], log_file: null, note: "n" },
    recovery: {
      persisted_by_state: {},
      in_session_by_state: {},
      source: "none",
      note: "n",
    },
    scope: { implemented: [], not_implemented: [], note: "n" },
  };
}

describe("parseDiagnosticsSnapshot — Phase 6 bundle fields", () => {
  it("parses the platform, recent-logs and recent-jobs blocks", () => {
    const snapshot = parseDiagnosticsSnapshot(
      {
        ...basePayload(),
        bundle_schema: "pharmaml-diagnostics-bundle/1",
        generated_at: "2026-12-24T10:00:00+00:00",
        platform: {
          system: "Windows",
          release: "11",
          machine: "AMD64",
          python_implementation: "CPython",
          frozen: true,
        },
        recent_logs: {
          source: "bounded in-memory ring",
          capacity: 200,
          count: 1,
          records: [
            {
              ts: "2026-12-24T09:59:00+00:00",
              source: "request",
              level: "WARNING",
              logger: "pharmaml.api.request",
              message: "GET /api/v1/nope -> 404 in 2 ms",
              request_id: "abc123",
            },
          ],
          note: "sanitized",
        },
        recent_jobs: {
          source: "sqlite job history",
          count: 1,
          jobs: [
            {
              job_id: "job-1",
              operation: "ml.train",
              workspace: "machine-learning",
              state: "FAILED",
              created_at: "2026-12-24T09:00:00+00:00",
              started_at: "2026-12-24T09:00:01+00:00",
              completed_at: "2026-12-24T09:00:03+00:00",
              duration_ms: 2000,
              error: "RuntimeError: boom",
            },
          ],
        },
      },
      "bundle",
    );
    expect(snapshot.bundle_schema).toBe("pharmaml-diagnostics-bundle/1");
    expect(snapshot.generated_at).toBe("2026-12-24T10:00:00+00:00");
    expect(snapshot.platform).toEqual({
      system: "Windows",
      release: "11",
      machine: "AMD64",
      python_implementation: "CPython",
      frozen: true,
    });
    expect(snapshot.recent_logs.count).toBe(1);
    expect(snapshot.recent_logs.records[0]?.request_id).toBe("abc123");
    expect(snapshot.recent_jobs.jobs[0]?.duration_ms).toBe(2000);
    expect(snapshot.recent_jobs.jobs[0]?.error).toBe("RuntimeError: boom");
  });

  it("fills honest empty defaults when the new blocks are absent", () => {
    const snapshot = parseDiagnosticsSnapshot(basePayload(), "bundle");
    expect(snapshot.bundle_schema).toBeNull();
    expect(snapshot.generated_at).toBeNull();
    expect(snapshot.platform.system).toBeNull();
    expect(snapshot.platform.frozen).toBeNull();
    expect(snapshot.recent_logs.records).toEqual([]);
    expect(snapshot.recent_logs.capacity).toBe(0);
    expect(snapshot.recent_jobs.jobs).toEqual([]);
    expect(snapshot.recent_jobs.count).toBe(0);
  });
});
