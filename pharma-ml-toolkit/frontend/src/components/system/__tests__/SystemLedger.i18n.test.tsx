import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const jobsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  result: vi.fn(),
  cancel: vi.fn(),
}));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: {
    list: jobsMocks.list,
    result: jobsMocks.result,
    cancel: jobsMocks.cancel,
  },
}));

const eventsMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/audit/client", () => ({
  auditApi: { events: eventsMock },
}));

import { AuditTrailCard } from "@/components/system/AuditTrailCard";
import { JobCenterCard } from "@/components/system/JobCenterCard";
import { StartupRecoveryNotice } from "@/components/system/StartupRecoveryNotice";
import { en, fa, fmt } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";
import type { JobView } from "@/services/jobs/types";

/**
 * part27 Phase 6 (flight 8 — the system-ledger lane) — the session-ledger
 * cluster rides the live locale: the Job Center, the audit-trail
 * browser, and the startup-recovery notice. The English values are
 * byte-identical to the components' pre-flight literals (the parity
 * twin re-proves it source-level); every VALUE stays machine — the
 * job ids, the states, the operations, the workspaces, the progress
 * numbers, the timestamps, the event types, the subject ids, the
 * table names, the GET/POST routes — so only the chrome localizes.
 */

const job = (overrides: Partial<JobView> = {}): JobView => ({
  job_id: "job-200",
  operation: "ml.train",
  workspace: "machine-learning",
  state: "RUNNING",
  created_at: "2026-12-12T09:00:00Z",
  started_at: "2026-12-12T09:00:01Z",
  completed_at: null,
  progress: 42,
  stage: "fitting",
  configuration: {},
  cancellation: "none",
  error: null,
  ...overrides,
});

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
];

const REPORT = {
  datasets: 3,
  models: 2,
  priors: 0,
  artifacts: 7,
  runs: 1,
  dropped: [{ table: "datasets", id: "ds-9", reason: "ValueError: vault payload missing" }],
};

describe("the system-ledger lane under the live locale (phase 6 flight 8)", () => {
  beforeEach(() => {
    jobsMocks.list.mockReset();
    jobsMocks.result.mockReset();
    jobsMocks.cancel.mockReset();
    eventsMock.mockReset();
    window.localStorage.clear();
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
    getSettingsStore().reset();
    window.localStorage.clear();
  });

  it("renders the Job Center chrome from the dictionary with the machine values machine", async () => {
    jobsMocks.list.mockResolvedValue({ jobs: [job()] });
    render(<JobCenterCard />);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: en.systemLedger.jobCenter.title })).toBeInTheDocument();
    });
    // the intro splits around the machine route
    expect(screen.getByText(en.systemLedger.jobCenter.introA, { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/GET \/api\/v1\/jobs/)).toBeInTheDocument();
    // the count template carries the machine number (one job -> the singular)
    expect(
      screen.getByText(fmt(en.systemLedger.jobCenter.countSingular, "1")),
    ).toBeInTheDocument();
    // the row keeps every VALUE machine while the micro-labels localize
    expect(screen.getByText(/ml\.train/)).toBeInTheDocument();
    expect(screen.getByText(/machine-learning/)).toBeInTheDocument();
    expect(screen.getByText(/job-200/)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`42`))).toBeInTheDocument();
    // the row's id segment renders through the template
    expect(screen.getByText(/id job-200/)).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the Job Center chrome follows, the values stay machine", async () => {
    jobsMocks.list.mockResolvedValue({ jobs: [job()] });
    render(<JobCenterCard />);
    await waitFor(() => {
      expect(screen.getByText(/ml\.train/)).toBeInTheDocument();
    });
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(screen.getByRole("heading", { name: fa.systemLedger.jobCenter.title })).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.systemLedger.jobCenter.countPlural, "1")),
    ).toBeInTheDocument();
    // the machine values survive the switch untouched
    expect(screen.getByText(/ml\.train/)).toBeInTheDocument();
    expect(screen.getByText(/job-200/)).toBeInTheDocument();
    expect(screen.getByText(/machine-learning/)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("renders the cancel gate through the Persian templates with the POST route Latin", async () => {
    jobsMocks.list.mockResolvedValue({ jobs: [job({ state: "QUEUED" })] });
    render(<JobCenterCard />);
    await waitFor(() => {
      expect(screen.getByText(/ml\.train/)).toBeInTheDocument();
    });
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // arm the two-step gate on the live-state row
    fireEvent.click(screen.getByRole("button", { name: fmt(fa.systemLedger.jobCenter.cancelAria, "ml.train") }));
    const body = screen.getByText(/POST \/api\/v1\/jobs\/job-200\/cancel/);
    expect(body).toBeInTheDocument();
    // the machine id rides INSIDE the Persian prose; the route stays Latin
    expect(body.textContent).toContain(fa.systemLedger.jobCenter.cancelBody.replace("{0}", "job-200").slice(0, 20));
    expect(screen.getByRole("button", { name: fa.systemLedger.jobCenter.keepRunning })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: fa.systemLedger.jobCenter.confirmCancel })).toBeInTheDocument();
  });

  it("renders the audit-trail chrome from the dictionary, the event data machine", async () => {
    eventsMock.mockResolvedValue({ events: EVENTS, count: 1 });
    render(<AuditTrailCard />);
    await waitFor(() => {
      expect(screen.getByText(en.systemLedger.auditTrail.title)).toBeInTheDocument();
    });
    expect(screen.getByText(en.systemLedger.auditTrail.description)).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: en.systemLedger.auditTrail.colWhen })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: en.systemLedger.auditTrail.colDetail })).toBeInTheDocument();
    // the table aria carries the machine count through the template
    expect(
      screen.getByRole("table", { name: fmt(en.systemLedger.auditTrail.tableAria, "1") }),
    ).toBeInTheDocument();
    // the event row stays machine end-to-end
    expect(screen.getByText(/dataset\.soft_delete/)).toBeInTheDocument();
    expect(screen.getByText(/ds-20250601-0001/)).toBeInTheDocument();
    // the runtime switch localizes the headers, keeps the data
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(screen.getByText(fa.systemLedger.auditTrail.title)).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: fa.systemLedger.auditTrail.colWhen }),
    ).toBeInTheDocument();
    expect(screen.getByText(/dataset\.soft_delete/)).toBeInTheDocument();
    expect(screen.getByText(/ds-20250601-0001/)).toBeInTheDocument();
  });

  it("renders the startup-recovery notice through the templates with the machine counts", () => {
    render(<StartupRecoveryNotice report={REPORT} />);
    // the counts join is machine (the table names stay Latin, the zero
    // counts ride along); the template carries it inside the sentence
    const JOIN = "3 datasets · 2 models · 0 priors · 7 artifacts · 1 runs";
    expect(
      screen.getByText(fmt(en.systemLedger.startupRecovery.recoveredTemplate, JOIN)),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmt(en.systemLedger.startupRecovery.droppedSingular, "1")),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: en.systemLedger.startupRecovery.fullReport })).toBeInTheDocument();
    // the runtime switch: the Persian template with the same machine join
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(
      screen.getByText(fmt(fa.systemLedger.startupRecovery.recoveredTemplate, JOIN)),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.systemLedger.startupRecovery.droppedSingular, "1")),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: fa.systemLedger.startupRecovery.fullReport })).toBeInTheDocument();
  });
});

describe("the systemLedger dictionaries (the data guards)", () => {
  it("carries the three branches with the identical key inventory in both locales", () => {
    const enBranches = en.systemLedger;
    const faBranches = fa.systemLedger;
    for (const branch of ["jobCenter", "auditTrail", "startupRecovery"] as const) {
      expect(Object.keys(faBranches[branch]).sort()).toEqual(
        Object.keys(enBranches[branch]).sort(),
      );
    }
    // the English literals are the pre-flight literals (spot pins)
    expect(en.systemLedger.jobCenter.title).toBe("The Job Center");
    expect(en.systemLedger.jobCenter.cardTitle).toBe("The session ledger");
    expect(en.systemLedger.jobCenter.empty).toBe(
      "No jobs this session yet — run a computation in any workspace and it lands here.",
    );
    expect(en.systemLedger.auditTrail.title).toBe("The audit trail");
    expect(en.systemLedger.auditTrail.ringNote).toContain(
      "The in-memory ring keeps the newest 500 rows",
    );
    expect(en.systemLedger.startupRecovery.recoveredTemplate).toBe("last session recovered: {0}");
  });

  it("keeps the machine routes and placeholders through the Persian templates", () => {
    // the mixed-script rule: the machine routes stay Latin in the Persian
    expect(fa.systemLedger.jobCenter.cancelBody).toContain("POST /api/v1/jobs/{0}/cancel");
    // the placeholders survive verbatim in both locales
    for (const template of [
      en.systemLedger.jobCenter.countSingular,
      en.systemLedger.jobCenter.countPlural,
      en.systemLedger.jobCenter.startedTemplate,
      en.systemLedger.jobCenter.idTemplate,
      en.systemLedger.jobCenter.fetchResultAria,
      en.systemLedger.jobCenter.cancelAria,
      en.systemLedger.jobCenter.cancelTitle,
      en.systemLedger.jobCenter.cancelBody,
      en.systemLedger.jobCenter.acknowledged,
      en.systemLedger.jobCenter.alreadyGone,
      en.systemLedger.auditTrail.tableAria,
      en.systemLedger.startupRecovery.recoveredTemplate,
      en.systemLedger.startupRecovery.droppedSingular,
      en.systemLedger.startupRecovery.droppedPlural,
    ]) {
      expect(template).toMatch(/\{[01]\}/);
    }
    for (const faTemplate of [
      fa.systemLedger.jobCenter.countSingular,
      fa.systemLedger.jobCenter.startedTemplate,
      fa.systemLedger.jobCenter.idTemplate,
      fa.systemLedger.jobCenter.cancelBody,
      fa.systemLedger.auditTrail.tableAria,
      fa.systemLedger.startupRecovery.recoveredTemplate,
      fa.systemLedger.startupRecovery.droppedPlural,
    ]) {
      expect(faTemplate).toMatch(/\{[01]\}/);
    }
    // the Persian is real Persian
    expect(fa.systemLedger.jobCenter.title).toMatch(/[\u0600-\u06FF]/);
    expect(fa.systemLedger.auditTrail.description).toMatch(/[\u0600-\u06FF]/);
    expect(fa.systemLedger.startupRecovery.fullReport).toMatch(/[\u0600-\u06FF]/);
  });
});
