/**
 * The shared workflow shell — part26 §4 R02 (the architecture
 * direction: standardize the workflow experience without flattening
 * the domains).
 *
 * The Bacteriology & AMR workspace's Overview + independently
 * navigable stages is the INTERACTION reference this shell extracts;
 * it is not a scientific template. The shell owns only the generic
 * chrome — workflow title, purpose, the optional boundary notice,
 * the Overview stage, the stage navigation rail with honest
 * per-stage status, and the active stage's own heading. Every piece
 * of domain logic (stage content, inputs, API calls, result types,
 * validation) stays with the caller's children — there is no generic
 * mega-component here by design (part26 §4's own rule).
 *
 * Domain pages migrate one at a time (the pilot-first rule): they
 * declare a stage registry with STABLE stage ids and render their
 * existing cards inside the active stage; parity tests pin the
 * migration. The shared error/empty/loading states below are the
 * shell's consistent-state contract (§4's "consistent
 * error/loading/empty states").
 */

import type { ReactNode } from "react";
import { CircleAlert, CircleDashed, CircleDotDashed } from "lucide-react";

/**
 * A stage registry entry — part26 §4's "domain stage registry":
 * stable stage IDs, display order (the array position), and the
 * one-line description the Overview and nav titles render.
 */
export interface WorkflowStageDef {
  /** The stable stage id (never renamed once shipped). */
  readonly id: string;
  /** The display label — also the active stage's own heading text. */
  readonly label: string;
  /** One line: what this stage does (Overview + nav title). */
  readonly description: string;
}

/** The honest per-stage progress vocabulary (never fabricated). */
export type WorkflowStageStatus = "todo" | "in-progress" | "done";

const STATUS_LABELS: Readonly<Record<WorkflowStageStatus, string>> = {
  todo: "not started",
  "in-progress": "in progress",
  done: "done",
};

export interface WorkflowShellProps {
  /** The stable workspace id (used for test scoping only). */
  readonly workflowId: string;
  /** The workflow title (the h1). */
  readonly title: string;
  /** One-line purpose, rendered under the title on every stage. */
  readonly purpose: string;
  /**
   * The optional boundary notice (research/clinical limits etc.) —
   * rendered as the top banner on every stage, part24 §2.4's rule.
   */
  readonly boundaryNotice?: string | null;
  /** The stage registry, in display order. */
  readonly stages: readonly WorkflowStageDef[];
  /** Optional honest per-stage statuses for the nav rail + Overview. */
  readonly stageStatus?: Readonly<Record<string, WorkflowStageStatus>>;
  /** The active stage id; "overview" is the shell's own first stage. */
  readonly activeStage: string;
  readonly onStageChange: (stageId: string) => void;
  /** The active stage's content — the shell never owns domain logic. */
  readonly children: ReactNode;
}

/** The status badge (nav + overview share it). */
function StatusBadge({ status }: { status: WorkflowStageStatus }) {
  const Icon =
    status === "done" ? CircleDotDashed : status === "in-progress" ? CircleAlert : CircleDashed;
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--color-muted-foreground)]">
      <Icon aria-hidden className="h-3 w-3" />
      {STATUS_LABELS[status]}
    </span>
  );
}

export function WorkflowShell({
  workflowId,
  title,
  purpose,
  boundaryNotice,
  stages,
  stageStatus,
  activeStage,
  onStageChange,
  children,
}: WorkflowShellProps) {
  const activeStageDef =
    stages.find((stage) => stage.id === activeStage) ?? null;
  const activeIndex =
    activeStageDef === null ? -1 : stages.indexOf(activeStageDef);

  return (
    <div
      data-workflow={workflowId}
      className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8"
    >
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-foreground)]">
          {title}
        </h1>
        <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">{purpose}</p>
      </header>

      {boundaryNotice ? (
        <div className="mt-4 flex items-start gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-4 py-3">
          <CircleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-foreground)]" />
          <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
            {boundaryNotice}
          </p>
        </div>
      ) : null}

      {/* the stage navigation rail — one button per stage + Overview */}
      <nav
        aria-label={`${title} stages`}
        className="mt-5 flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          onClick={() => onStageChange("overview")}
          aria-current={activeStage === "overview" ? "step" : undefined}
          className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
            activeStage === "overview"
              ? "border-[var(--color-foreground)] bg-[var(--color-muted)] text-[var(--color-foreground)]"
              : "border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
          }`}
        >
          Overview
        </button>
        {stages.map((stage, index) => {
          const active = stage.id === activeStage;
          const status = stageStatus?.[stage.id];
          return (
            <button
              key={stage.id}
              type="button"
              title={stage.description}
              onClick={() => onStageChange(stage.id)}
              aria-current={active ? "step" : undefined}
              className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "border-[var(--color-foreground)] bg-[var(--color-muted)] text-[var(--color-foreground)]"
                  : "border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
              }`}
            >
              <span className="font-semibold">{index + 1} · {stage.label}</span>
              {status ? (
                <span aria-hidden="true">
                  <StatusBadge status={status} />
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {activeStage === "overview" ? (
        <section aria-label="workflow overview" className="mt-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stages.map((stage, index) => {
              const status = stageStatus?.[stage.id];
              return (
              <div
                key={stage.id}
                className="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-4"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--color-muted)] text-xs font-semibold text-[var(--color-muted-foreground)]">
                    {index + 1}
                  </span>
                  <h2 className="text-sm font-semibold text-[var(--color-foreground)]">
                    {stage.label}
                  </h2>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                  {stage.description}
                </p>
                <div className="mt-3 flex items-center justify-between">
                  {status ? <StatusBadge status={status} /> : <span />}
                  <button
                    type="button"
                    aria-label={`go to stage ${index + 1}`}
                    onClick={() => onStageChange(stage.id)}
                    className="rounded-md border border-[var(--color-border)] px-2.5 py-1 text-xs text-[var(--color-foreground)] hover:bg-[var(--color-muted)]"
                  >
                    Open
                  </button>
                </div>
              </div>
              );
            })}
          </div>
          {stageStatus ? (
            <p className="mt-4 text-xs text-[var(--color-muted-foreground)]">
              Stage statuses are honest progress markers only — every stage
              stays independently navigable and no stage is ever blocked on
              another's completion.
            </p>
          ) : null}
        </section>
      ) : activeStageDef !== null ? (
        <section aria-label={`stage ${activeIndex + 1}`} className="mt-6">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--color-muted)] text-xs font-semibold text-[var(--color-muted-foreground)]">
              {activeIndex + 1}
            </span>
            <h2 className="text-lg font-semibold text-[var(--color-foreground)]">
              {activeStageDef.label}
            </h2>
          </div>
          <div className="mt-3">{children}</div>
        </section>
      ) : null}
    </div>
  );
}

/** The consistent error surface (part26 §4) — verbatim, never swallowed. */
export function WorkflowErrorState({ message }: { message: string }) {
  return (
    <div
      role="alert"
      aria-label="workflow error"
      className="rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-4 py-3 text-sm text-[var(--color-foreground)]"
    >
      {message}
    </div>
  );
}

/** The consistent empty-state guidance (part26 §4). */
export function WorkflowEmptyState({ guidance }: { guidance: string }) {
  return (
    <p className="rounded-md border border-dashed border-[var(--color-border)] px-4 py-3 text-sm text-[var(--color-muted-foreground)]">
      {guidance}
    </p>
  );
}

/** The consistent loading surface (part26 §4) — states what loads. */
export function WorkflowLoadingState({ label }: { label: string }) {
  return (
    <p
      role="status"
      className="rounded-md border border-[var(--color-border)] px-4 py-3 text-sm text-[var(--color-muted-foreground)]"
    >
      {label}…
    </p>
  );
}
