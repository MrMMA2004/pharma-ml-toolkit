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
 * part27 Phase 5 exit gate (r459) — the Overview renders the
 * workflow's ORIGINAL ~five-line introduction (progressive
 * beginner→advanced, the honest limitation last) straight from the
 * definitions registry — the Phase-5 shell chrome list's own member
 * ("workflow title, original five-line introduction, accessible
 * section menu, step navigation…"). The registry is the single
 * source: no page carries a second copy to fork, exactly the
 * section-menu rule ("the menu is the stage registry verbatim").
 * r442 wrote the introductions and the search indexed them; this
 * round is the first time they actually render.
 *
 * Domain pages migrate one at a time (the pilot-first rule): they
 * declare a stage registry with STABLE stage ids and render their
 * existing cards inside the active stage; parity tests pin the
 * migration. The shared error/empty/loading states below are the
 * shell's consistent-state contract (§4's "consistent
 * error/loading/empty states").
 */

import { useCallback, useRef, useState, type ReactNode } from "react";
import {
  CircleAlert,
  CircleDashed,
  CircleDotDashed,
  ChevronDown,
} from "lucide-react";
import { WORKFLOW_DEFINITIONS } from "@/features/workflows/definitions";
import {
  StageVisualizationDownload,
  type StageResultPayload,
} from "@/components/workflow/StageVisualizationDownload";
import {
  fmt,
  pageChromeFor,
  stageVocabularyFor,
  useTranslation,
  workflowIntroductionFor,
} from "@/services/i18n";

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

/**
 * part27 Phase 6 (flight 2) — the status vocabulary moved into the
 * dictionary (workflowChrome.status*): the honest three-state markers
 * render in the live locale, the state names themselves stay the
 * stable machine ids ("todo"/"in-progress"/"done") so the status
 * CONTRACT is untouched. The English literals are byte-identical to
 * this table's pre-lane values.
 */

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
  /**
   * The active stage's own result data for the automatic
   * Visualization + Download section. Omit to fall back to the
   * workflow's registered artifacts; pass null to hide the section.
   */
  readonly stageResult?: StageResultPayload | null;
  /**
   * part27 Phase 5 (r444) — the overview's optional domain slot: the
   * caller's own overview content (a live status board, guidance
   * cards) rendered UNDER the registry cards. The shell still owns
   * the overview chrome (the registry grid + the honest-status
   * note); everything in this slot is caller-owned, exactly like
   * the stage children. Bacteriology & AMR's live module-status
   * board is the first consumer — dropping real overview content
   * on migration was never an option.
   */
  readonly overviewExtra?: ReactNode;
}

/** The status badge (nav + overview share it). */
function StatusBadge({ status }: { status: WorkflowStageStatus }) {
  const { t } = useTranslation();
  const labels: Readonly<Record<WorkflowStageStatus, string>> = {
    todo: t.workflowChrome.statusTodo,
    "in-progress": t.workflowChrome.statusInProgress,
    done: t.workflowChrome.statusDone,
  };
  const Icon =
    status === "done" ? CircleDotDashed : status === "in-progress" ? CircleAlert : CircleDashed;
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--color-muted-foreground)]">
      <Icon aria-hidden className="h-3 w-3" />
      {labels[status]}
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
  overviewExtra,
  stageResult,
}: WorkflowShellProps) {
  const { locale, t } = useTranslation();
  const chrome = t.workflowChrome;
  // part27 Phase 6 (flight 7 — the page chrome: the shell title/purpose
  // wiring + the boundary-notice lane): the header's own literals — the
  // h1 title, the one-line purpose under it, the optional boundary
  // notice — resolve the LIVE locale's pageChrome entry keyed by the
  // stable workspace id; a miss (a synthetic workflow id in an isolated
  // unit context) falls back to the page's own props, never a blank
  // (the r459 defensive rule). The English dictionary values are
  // byte-identical to the pages' prop literals (the parity twin pins
  // it), so the English path is unchanged.
  const pageStrings =
    pageChromeFor(locale, workflowId) ??
    { title, purpose, boundaryNotice: boundaryNotice ?? null };
  // part27 Phase 6 (flight 4 — the page-registry stage vocabulary):
  // every stage the shell renders — the section menu, the rail, the
  // overview cards, the active stage's heading — resolves the LIVE
  // locale's entry from the dictionaries, keyed by the stable ids; a
  // miss (a synthetic workflow id, an unknown stage) falls back to
  // the page registry's own label/description, never a blank. The
  // English dictionary values are byte-identical to the registries
  // (the parity suite pins it), so the English path is unchanged.
  const resolveStage = (
    stage: WorkflowStageDef,
  ): { label: string; description: string } =>
    stageVocabularyFor(locale, workflowId, stage.id) ?? stage;
  const activeStageDef =
    stages.find((stage) => stage.id === activeStage) ?? null;
  const activeStageStrings = activeStageDef === null ? null : resolveStage(activeStageDef);
  const activeIndex =
    activeStageDef === null ? -1 : stages.indexOf(activeStageDef);

  // r459 — the registry-sourced introduction (the Phase-5 shell chrome
  // member): looked up defensively so a synthetic workflowId in an
  // isolated unit context simply renders no introduction, and the ten
  // real pages render THEIR OWN registry row (the single source — the
  // same verbatim rule the section menu follows).
  // part27 Phase 6 (flight 5 — the definitions-registry introductions):
  // the overview's introduction resolves the LIVE locale's dictionary
  // lines first (the English values are byte-identical to the registry
  // arrays — the parity twin pins it), with the registry's own array
  // as the fallback — a synthetic workflow id keeps rendering exactly
  // the registry row, never a blank.
  const registryIntroduction =
    workflowIntroductionFor(locale, workflowId) ??
    (WORKFLOW_DEFINITIONS.find((def) => (def.id as string) === workflowId)
      ?.introduction ?? null);

  // part27 Phase 5 — the workflow-title section menu (r443). Hover
  // opens it, but hover is NEVER the only interaction: keyboard focus
  // opens it, click opens it too (the touch path — idempotent, since
  // a tap usually fires focus before click), and Escape, a selection,
  // focus leaving the whole disclosure, and mouse-leave all close it.
  // The menu is the stage registry verbatim — Overview first, then
  // every stage in display order — so direct navigation can never
  // fork from the registry (the single-source rule the definitions
  // parity tests pin).
  const [sectionMenuOpen, setSectionMenuOpen] = useState(false);
  const titleTriggerRef = useRef<HTMLButtonElement | null>(null);
  // the programmatic refocus (Escape / selection) re-fires the trigger's
  // onFocus synchronously — this flag keeps that refocus from reopening
  // the menu the close just dismissed.
  const suppressFocusOpenRef = useRef(false);
  const closeSectionMenu = useCallback((refocusTrigger = false) => {
    setSectionMenuOpen(false);
    if (refocusTrigger) {
      suppressFocusOpenRef.current = true;
      titleTriggerRef.current?.focus();
      suppressFocusOpenRef.current = false;
    }
  }, []);
  const chooseFromMenu = useCallback(
    (stageId: string) => {
      onStageChange(stageId);
      closeSectionMenu(true);
    },
    [onStageChange, closeSectionMenu],
  );

  return (
    <div
      data-workflow={workflowId}
      className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8"
    >
      <header>
        <div
          className="relative inline-block"
          onMouseOut={(event) => {
            // the pointer-out close uses the relatedTarget containment
            // check (not onMouseLeave): mouseout with a null relatedTarget
            // (programmatic pointer moves, some touch sequences) keeps
            // the menu open — only a real exit to an outside target
            // closes it.
            if (
              event.relatedTarget !== null &&
              !event.currentTarget.contains(event.relatedTarget as Node | null)
            ) {
              closeSectionMenu();
            }
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              closeSectionMenu();
            }
          }}
        >
          <h1 className="text-3xl font-bold tracking-tight text-[var(--color-foreground)]">
            <button
              ref={titleTriggerRef}
              type="button"
              aria-haspopup="menu"
              aria-expanded={sectionMenuOpen}
              aria-controls={sectionMenuOpen ? `${workflowId}-section-menu` : undefined}
              title={fmt(chrome.showSectionsTitle, pageStrings.title)}
              className="inline-flex items-center gap-2 rounded-md text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
              onMouseEnter={() => setSectionMenuOpen(true)}
              onFocus={() => {
                if (suppressFocusOpenRef.current) return;
                setSectionMenuOpen(true);
              }}
              onClick={() => setSectionMenuOpen(true)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.stopPropagation();
                  closeSectionMenu(true);
                } else if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setSectionMenuOpen(true);
                }
              }}
            >
              {pageStrings.title}
              <ChevronDown
                aria-hidden
                className={`h-5 w-5 shrink-0 text-[var(--color-muted-foreground)] transition-transform ${
                  sectionMenuOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          </h1>
          {sectionMenuOpen ? (
            <div
              id={`${workflowId}-section-menu`}
              role="menu"
              aria-label={fmt(chrome.sectionsAria, pageStrings.title)}
              className="absolute start-0 z-30 mt-2 w-72 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-2 shadow-lg"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => chooseFromMenu("overview")}
                className={`block w-full rounded-md px-3 py-1.5 text-start text-sm transition-colors hover:bg-[var(--color-muted)] ${
                  activeStage === "overview"
                    ? "font-semibold text-[var(--color-foreground)]"
                    : "text-[var(--color-muted-foreground)]"
                }`}
              >
                {chrome.overview}
              </button>
              {stages.map((stage) => {
                const stageStrings = resolveStage(stage);
                return (
                <button
                  key={stage.id}
                  type="button"
                  role="menuitem"
                  onClick={() => chooseFromMenu(stage.id)}
                  title={stageStrings.description}
                  className={`block w-full rounded-md px-3 py-1.5 text-start text-sm transition-colors hover:bg-[var(--color-muted)] ${
                    stage.id === activeStage
                      ? "font-semibold text-[var(--color-foreground)]"
                      : "text-[var(--color-muted-foreground)]"
                  }`}
                >
                  {stageStrings.label}
                </button>
                );
              })}
            </div>
          ) : null}
        </div>
        <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">{pageStrings.purpose}</p>
      </header>

      {pageStrings.boundaryNotice ? (
        <div
          data-workflow-boundary
          className="mt-4 flex items-start gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-4 py-3"
        >
          <CircleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-foreground)]" />
          <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
            {pageStrings.boundaryNotice}
          </p>
        </div>
      ) : null}

      {/* the stage navigation rail — one button per stage + Overview */}
      <nav
        aria-label={fmt(chrome.stagesAria, pageStrings.title)}
        className="mt-5 flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          onClick={() => onStageChange("overview")}
          aria-current={activeStage === "overview" ? "step" : undefined}
          className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] ${
            activeStage === "overview"
              ? "border-[var(--color-foreground)] bg-[var(--color-muted)] text-[var(--color-foreground)]"
              : "border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
          }`}
        >
          {chrome.overview}
        </button>
        {stages.map((stage, index) => {
          const active = stage.id === activeStage;
          const status = stageStatus?.[stage.id];
          const stageStrings = resolveStage(stage);
          return (
            <button
              key={stage.id}
              type="button"
              title={stageStrings.description}
              onClick={() => onStageChange(stage.id)}
              aria-current={active ? "step" : undefined}
              className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] ${
                active
                  ? "border-[var(--color-foreground)] bg-[var(--color-muted)] text-[var(--color-foreground)]"
                  : "border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
              }`}
            >
              <span className="font-semibold">{index + 1} · {stageStrings.label}</span>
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
        <section aria-label={chrome.overviewRegionAria} className="mt-6">
          {/* r459 — the registry's ~five-line introduction, the Phase-5
              orientation prose: progressive beginner→advanced, the
              honest limitation last. It rides ABOVE the stage grid so
              the front door reads what-this-is before the map. */}
          {registryIntroduction ? (
            <div
              data-workflow-introduction
              className="mb-6 max-w-3xl space-y-2"
            >
              {registryIntroduction.map((line) => (
                <p
                  key={line}
                  className="text-sm leading-relaxed text-[var(--color-muted-foreground)]"
                >
                  {line}
                </p>
              ))}
            </div>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stages.map((stage, index) => {
              const status = stageStatus?.[stage.id];
              const stageStrings = resolveStage(stage);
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
                    {stageStrings.label}
                  </h2>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                  {stageStrings.description}
                </p>
                <div className="mt-3 flex items-center justify-between">
                  {status ? <StatusBadge status={status} /> : <span />}
                  <button
                    type="button"
                    aria-label={fmt(chrome.goToStageAria, String(index + 1))}
                    onClick={() => onStageChange(stage.id)}
                    className="rounded-md border border-[var(--color-border)] px-2.5 py-1 text-xs text-[var(--color-foreground)] hover:bg-[var(--color-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
                  >
                    {chrome.open}
                  </button>
                </div>
              </div>
              );
            })}
          </div>
          {stageStatus ? (
            <p className="mt-4 text-xs text-[var(--color-muted-foreground)]">
              {chrome.statusNote}
            </p>
          ) : null}
          {/* r444 — the caller's own overview content rides UNDER the
              registry cards (Bacteriology's live module-status board
              is the first consumer); the shell keeps owning the chrome. */}
          {overviewExtra ? (
            <div className="mt-6" data-workflow-overview-extra>
              {overviewExtra}
            </div>
          ) : null}
        </section>
      ) : activeStageDef !== null ? (
        <section
          aria-label={fmt(chrome.stageRegionAria, String(activeIndex + 1))}
          className="mt-6"
        >
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--color-muted)] text-xs font-semibold text-[var(--color-muted-foreground)]">
              {activeIndex + 1}
            </span>
            <h2 className="text-lg font-semibold text-[var(--color-foreground)]">
              {activeStageStrings?.label ?? activeStageDef.label}
            </h2>
          </div>
          {/* part27 Phase 5 — the explanatory subtitle: the stage's own
              description under the heading, so a concise nav label never
              has to carry the whole scientific task (the Phase-5 rule:
              concise labels, explanatory subtitles where useful). */}
          <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
            {activeStageStrings?.description ?? activeStageDef.description}
          </p>
          <div className="mt-3">{children}</div>
          {stageResult === null ? null : (
            <StageVisualizationDownload
              key={activeStage}
              title={stageResult?.title}
              rows={stageResult?.rows}
              figures={stageResult?.figures}
              artifacts={stageResult?.artifacts}
              workflow={workflowId}
              stageLabel={activeStageStrings?.label ?? activeStageDef.label}
              producerId={`${workflowId}:${activeStage}`}
            />
          )}
        </section>
      ) : null}
    </div>
  );
}

/** The consistent error surface (part26 §4) — verbatim, never swallowed. */
export function WorkflowErrorState({ message }: { message: string }) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      aria-label={t.workflowChrome.errorRegionAria}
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
