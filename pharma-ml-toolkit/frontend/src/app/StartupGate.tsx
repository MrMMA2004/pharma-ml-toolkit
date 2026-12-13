/**
 * The §14.1 startup gate — the shell mounts the workspaces only after
 * the backend handshake completes, health is verified, and the event
 * stream opens (part11 Phase Fourteen; the Phase Sixteen audit's
 * central fix: previously the pages mounted unconditionally and every
 * service call would throw pre-handshake).
 *
 * Three honest states, never a silent fake:
 * - `connecting` — the handshake is in flight (backend launch,
 *   health probe, WS open);
 * - `failed` — the typed `StartupError` stage + message verbatim,
 *   with a Retry (§14.2's controlled restart, not a page reload);
 * - `ready` — the workspaces mount; the connection banner below the
 *   header consumes `useEventStreamState` (its first consumer: a
 *   subtle strip whenever the WS lane degrades, silent when healthy).
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { useEventStreamState } from "@/hooks/useJobTracking";
import { MineralMark } from "@/components/brand/MineralMark";
import {
  initializeBackend,
  restartBackend,
  StartupError,
  type StartupInfo,
  type StartupFailureCause,
} from "@/services/api/startup";
import { fmt, fmt2, useTranslation } from "@/services/i18n";
import type { Dictionary } from "@/services/i18n/en";

type Phase = "connecting" | "failed" | "ready";

interface Failure {
  readonly stage: StartupError["stage"];
  readonly cause: StartupFailureCause;
  readonly message: string;
}

/**
 * part27 Phase 6 (flight 3) — the honest headline per failure cause
 * rides the live locale (part14 D-3 — §3.1 item 12: "The backend did
 * not start" is reserved for failures that actually are startup
 * failures; authorization rejections and reachability/CORS blocks get
 * named for what they are — in BOTH locales now).
 */
function headlineFor(cause: StartupFailureCause, t: Dictionary): string {
  switch (cause) {
    case "auth":
      return t.startup.headlineAuth;
    case "network":
      return t.startup.headlineNetwork;
    case "http":
    case "protocol":
      return t.startup.headlineUnhealthy;
    default:
      return t.startup.headlineDefault;
  }
}

export function StartupGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<Phase>("connecting");
  const [info, setInfo] = useState<StartupInfo | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const booted = useRef(false);

  // The attempt runner — shared by the boot and the retry so both
  // lanes surface failures through the same honest state machine.
  // The boot runs `initializeBackend` (the §14.1 first-boot
  // sequence); the Retry button runs `restartBackend` (part22's D-12
  // fix: a post-startup backend crash means the old endpoint is
  // DEAD — the retry asks the host to respawn the sidecar and
  // re-establishes the endpoint, instead of re-probing the dead
  // port forever).
  const run = useCallback(async (init: () => Promise<StartupInfo>) => {
    try {
      const started = await init();
      setInfo(started);
      setPhase("ready");
    } catch (err) {
      const failure: Failure =
        err instanceof StartupError
          ? { stage: err.stage, cause: err.cause, message: err.message }
          : {
              stage: "acquire",
              cause: "handshake",
              message: err instanceof Error ? err.message : String(err),
            };
      setFailure(failure);
      setPhase("failed");
    }
  }, []);

  const retry = useCallback(() => {
    setPhase("connecting");
    setFailure(null);
    void run(restartBackend);
  }, [run]);

  useEffect(() => {
    if (booted.current) {
      // React StrictMode mounts effects twice in dev — the §14.1
      // sequence runs exactly once per process
      return;
    }
    booted.current = true;
    // The §14.1 boot is exactly the "synchronize React with an
    // external system" case effects exist for (the external system
    // is the Python sidecar handshake). Every setState in `run`
    // happens strictly after `await initializeBackend()` — the
    // async boundary the set-state-in-effect heuristic cannot see.
    // (The inline suppression was removed at r406 when the rule was
    // dispositioned off globally — eslint.config.mjs's D-14 note.)
    void run(initializeBackend);
  }, [run]);

  if (phase === "connecting") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-background)] p-6">
        <div className="w-full max-w-md rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-6 text-center shadow-sm">
          {/* part23 Stage D §7.2 — the Mineral splash surface: the teal
              hourglass mark breathing over the wordmark while the
              backend handshake completes (replaces the anonymous
              pulsing dot). */}
          <MineralMark
            className="mx-auto mb-4 h-10 w-10 animate-pulse text-[var(--color-primary)]"
          />
          <div className="text-sm font-semibold text-[var(--color-foreground)]">
            PharmaML Studio
          </div>
          <h1 className="mt-1 text-base font-semibold text-[var(--color-foreground)]">
            {t.startup.startingTitle}
          </h1>
          <p className="mt-2 text-sm text-[var(--color-muted-foreground)]">
            {t.startup.startingProse}
          </p>
          <p className="sr-only" role="status">
            {t.startup.startingStatus}
          </p>
        </div>
      </div>
    );
  }

  if (phase === "failed" && failure !== null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-background)] p-6">
        <div className="w-full max-w-md rounded-xl border border-red-300 bg-[var(--color-card)] p-6 shadow-sm">
          <h1 className="text-base font-semibold text-[var(--color-foreground)]">
            {headlineFor(failure.cause, t)}
          </h1>
          <p className="mt-1 text-xs font-medium uppercase tracking-wide text-[var(--color-muted-foreground)]">
            {fmt2(t.startup.stageCause, failure.stage, failure.cause)}
          </p>
          <p className="mt-2 break-words text-sm text-[var(--color-foreground)]">
            {failure.message}
          </p>
          <button
            type="button"
            onClick={retry}
            className="mt-4 inline-flex h-9 items-center justify-center rounded-md bg-[var(--color-primary)] px-4 text-sm font-medium text-[var(--color-primary-foreground)] transition-colors hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {t.startup.retry}
          </button>
        </div>
      </div>
    );
  }

  // phase === "ready"
  return (
    <>
      {info !== null && (
        <span className="sr-only" data-testid="startup-ready">
          {fmt2(t.startup.readySr, info.version, info.source)}
        </span>
      )}
      <ConnectionBanner />
      {children}
    </>
  );
}

/**
 * The live-update health strip — the shell's honest WS indicator
 * (silent while the stream is open or has not yet been asked to
 * connect; a visible strip the moment it degrades, reconnects, or
 * closes).  REST stays the authoritative path, so this is a notice,
 * never a blocker: job progress falls back to polling.
 */
function ConnectionBanner() {
  const { t } = useTranslation();
  const ws = useEventStreamState();
  if (ws.state === "open" || ws.state === "idle") {
    return null;
  }
  const label =
    ws.state === "connecting"
      ? t.startup.wsConnecting
      : ws.state === "reconnecting"
        ? fmt(t.startup.wsReconnecting, String(ws.attempts))
        : ws.terminalReason !== null
          // the D-6 lane: a policy rejection (untrusted Origin / refused
          // token) is permanent — name the cause so the operator can act,
          // instead of a mute "closed" the storm used to end on
          ? fmt(t.startup.wsClosedReason, ws.terminalReason)
          : t.startup.wsClosed;
  return (
    <div
      role="status"
      className="border-b border-[var(--color-border)] bg-[var(--color-muted)] px-4 py-1.5 text-center text-xs text-[var(--color-muted-foreground)]"
    >
      {label}
    </div>
  );
}
