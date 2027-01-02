import { Suspense, useCallback, useRef, useState } from "react";
import { BackToTop } from "@/components/layout/BackToTop";
import { WorkspaceNav } from "@/components/layout/WorkspaceNav";
import { WorkflowSectionProvider } from "@/components/workflow/WorkflowSectionContext";
import { WorkflowSectionSearch } from "@/components/workflow/WorkflowSectionSearch";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { ResourceMonitorHost } from "@/components/system/ResourceMonitor";
import { SettingsEntry } from "@/components/settings/SettingsEntry";
import { JobCompletionToasts } from "@/components/settings/JobCompletionToasts";
import {
  BacteriologyPage,
  DLPage,
  DatasetsPage,
  DockingPage,
  GenerativePage,
  IntroductionPage,
  MDPage,
  MLPage,
  PKPDPage,
  VisualizationPage,
} from "@/app/workspacePages";
import { StartupGate } from "@/app/StartupGate";
import { MineralMark } from "@/components/brand/MineralMark";
import { INITIAL_WORKSPACE, WORKSPACES, type WorkspaceId } from "@/app/workspaces";
import { useTranslation } from "@/services/i18n";

/**
 * The application shell — part11 §10.
 *
 * The whole shell mounts inside the §14.1 StartupGate: no page
 * renders before the backend handshake completes, health is
 * verified, and the event stream opens.
 *
 * Only the active workspace page mounts, and every workspace page is a
 * lazy chunk loaded on first selection (workspacePages.ts), so the
 * startup shell does not download the charting or 3D engines until a
 * page that uses them opens. Introduction is selected at startup, in
 * the exact §10.1 navigation order. The Part 3 responsive workspace rail
 * stays vertical on desktop and returns to a wrapped strip on compact
 * windows; the workspace IDs and order remain unchanged. The connected workflow rows render
 * their real API-driven pages; the queued rows keep the honest shell
 * (the campaign ledger owns the queue). The part16 §10 settings entry
 * rides the header (present on every workspace) with the compact
 * popover panel, and the job-completion toast lane mounts once in
 * the shell (gated by the notifications preference). The part16 §8
 * floating resource monitor rides the same header next to the gear
 * — openable and closable through the persisted visible preference,
 * polling the existing /api/v1/system/resources service at the
 * interval the settings panel owns (never simulated values).
 *
 * part27 Phase 5 (r443) — the global subsection search rides the
 * header too, present on EVERY workspace; a chosen hit carries the
 * exact routing pair (workflow id + stage id | null). The pair is
 * honored end-to-end for the shell-migrated workflows (PK/PD,
 * Bacteriology & AMR from r444, and Machine Learning from r446):
 * the App switches the workspace AND forwards the requested stage as
 * a typed stage request the page consumes and then clears. For the
 * not-yet-migrated workflows the pair degrades honestly to the
 * workflow root (their stage targeting rides each page's shell
 * migration — the pilot-first rule), never a silent wrong-section
 * jump.
 */
/** The Suspense fallback while a lazy workspace chunk loads. */
function WorkspaceLoading() {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      aria-live="polite"
      className="px-4 py-8 text-sm text-[var(--color-muted-foreground)] sm:px-6 lg:px-8"
    >
      {t.appShell.loadingWorkspace}
    </div>
  );
}

export function App() {
  // part27 Phase 6 (flight 6 — the App-shell chrome): the header
  // tagline rides the live locale; the brand wordmark above it stays
  // the component literal (machine data never translated).
  const { t } = useTranslation();
  const [active, setActive] = useState<WorkspaceId>(INITIAL_WORKSPACE);
  // the pending exact-section request from the global search (r443):
  // { stageId, nonce } — the nonce makes repeated requests to the same
  // stage re-consume even when the values are referentially equal.
  const [stageRequest, setStageRequest] = useState<{
    stageId: string | null;
    nonce: number;
  } | null>(null);
  const stageRequestNonce = useRef(0);

  const handleSelect = useCallback((id: WorkspaceId) => {
    setActive(id);
  }, []);

  const handleSearchNavigate = useCallback((id: WorkspaceId, stageId: string | null) => {
    setActive(id);
    // r446 — Machine Learning joins PK/PD + Bacteriology & AMR as a
    // shell-migrated workflow: the exact-section pair routes end-to-end.
    // r457's own catch: the r455/r456 migrations mounted MD + Datasets
    // and wired their page props, but the routing condition was never
    // extended with their ids — a search hit on an MD or Datasets stage
    // switched the workspace while the pair silently dropped (the else
    // branch nulled it). The condition now carries every
    // shell-migrated workspace — all TEN after r458 (Visualization, the
    // last workspace, rides this round); the source pin in App.test.tsx
    // keeps the list from forking again.
    if (
      id === "pkpd" ||
      id === "machine-learning" ||
      id === "bacteriology-amr" ||
      id === "deep-learning" ||
      id === "generative-ai" ||
      id === "molecular-docking" ||
      id === "molecular-dynamics" ||
      id === "datasets" ||
      id === "introduction" ||
      id === "visualization"
    ) {
      stageRequestNonce.current += 1;
      setStageRequest({ stageId, nonce: stageRequestNonce.current });
    } else {
      setStageRequest(null);
    }
  }, []);

  const consumeStageRequest = useCallback(() => setStageRequest(null), []);

  const entry = WORKSPACES.find((w) => w.id === active);
  if (!entry) {
    // unreachable while WORKSPACES covers every WorkspaceId — the
    // exhaustive registry is drift-guarded by the pytest contract test
    throw new Error(`unknown workspace: ${active}`);
  }

  return (
    <StartupGate>
      <WorkflowSectionProvider>
      <div className="flex min-h-screen flex-col bg-[var(--color-background)]">
        <header className="shrink-0 border-b border-[var(--color-border)] bg-[var(--color-card)]">
          {/* flex-wrap (r459): at 390px the brand + the controls row
              exceed the viewport — the controls wrap under the brand
              instead of pushing the page past its width (the touch
              dimension of the Phase-5 exit gate: the search, the
              monitor, and the settings entry stay reachable at mobile
              widths with zero page-level horizontal scroll). */}
          <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
            {/* part23 Stage D §7.2 — the canvas nav header: the teal
                hourglass mark (MineralMark) beside the ink wordmark;
                the old generic plus-cross tile is retired. */}
            <MineralMark
              className="h-8 w-8 shrink-0 text-[var(--color-primary)]"
              title="PharmaML Studio"
            />
            <div>
              <div className="text-sm font-semibold leading-tight text-[var(--color-foreground)]">
                PharmaML Studio
              </div>
              <div className="text-[11px] leading-tight text-[var(--color-muted-foreground)]">
                {t.appShell.tagline}
              </div>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <WorkflowSectionSearch onNavigate={handleSearchNavigate} />
              <ResourceMonitorHost />
              <SettingsEntry />
            </div>
          </div>
        </header>
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <WorkspaceNav active={active} onSelect={handleSelect} />
          <main className="min-w-0 flex-1">
          <Suspense fallback={<WorkspaceLoading />}>
          {entry.id === "introduction" ? (
            <IntroductionPage
              stageRequest={stageRequest}
              onStageRequestConsumed={consumeStageRequest}
            />
          ) : entry.id === "datasets" ? (
            <DatasetsPage
              onNavigate={handleSelect}
              stageRequest={stageRequest}
              onStageRequestConsumed={consumeStageRequest}
            />
          ) : entry.id === "machine-learning" ? (
            <MLPage
              stageRequest={stageRequest}
              onStageRequestConsumed={consumeStageRequest}
            />
          ) : entry.id === "deep-learning" ? (
            <DLPage
              stageRequest={stageRequest}
              onStageRequestConsumed={consumeStageRequest}
            />
          ) : entry.id === "generative-ai" ? (
            <GenerativePage
              stageRequest={stageRequest}
              onStageRequestConsumed={consumeStageRequest}
            />
          ) : entry.id === "molecular-docking" ? (
            <DockingPage
              stageRequest={stageRequest}
              onStageRequestConsumed={consumeStageRequest}
            />
          ) : entry.id === "pkpd" ? (
            <PKPDPage
              stageRequest={stageRequest}
              onStageRequestConsumed={consumeStageRequest}
            />
          ) : entry.id === "molecular-dynamics" ? (
            <MDPage
              stageRequest={stageRequest}
              onStageRequestConsumed={consumeStageRequest}
            />
          ) : entry.id === "visualization" ? (
            <VisualizationPage
              stageRequest={stageRequest}
              onStageRequestConsumed={consumeStageRequest}
            />
          ) : entry.id === "bacteriology-amr" ? (
            <BacteriologyPage
              stageRequest={stageRequest}
              onStageRequestConsumed={consumeStageRequest}
            />
          ) : (
            <WorkspaceShell entry={entry} />
          )}
          </Suspense>
          </main>
        </div>
        {/* part25 Phase 11 item 63 — the reusable back-to-top, mounted once for every workflow */}
        <BackToTop />
        <JobCompletionToasts />
      </div>
      </WorkflowSectionProvider>
    </StartupGate>
  );
}
