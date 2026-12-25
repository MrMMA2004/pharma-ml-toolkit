/**
 * INT-3 (the roadmap's row 21) — the contextual-help popover.
 *
 * A tiny, dependency-free info-icon popover over the shared glossary
 * service (`GET /api/v1/glossary`, session-cached): the term's slug is
 * the prop (the engine's stable key — the user never sees it), the
 * popover renders the engine's OWN short title and explanation, and
 * NO term is ever re-declared here (one engine, two renderers: the Qt
 * tooltips and this web popover cannot drift apart).
 *
 * The failure mode is honest: while the glossary is loading the icon
 * shows a muted dash and the popover says the help table is still
 * loading; if the fetch failed the popover says so and offers a retry
 * — never a fabricated definition.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Info } from "lucide-react";
import {
  clearGlossaryCache,
  glossary,
  type GlossaryRow,
} from "@/services/glossary/client";

export interface HelpTermProps {
  /** The glossary engine's stable slug (e.g. "auc_pk"). */
  readonly term: string;
  /** An optional visible label rendered beside the icon. */
  readonly label?: string;
}

type HelpState =
  | { readonly kind: "loading" }
  | { readonly kind: "error"; readonly message: string }
  | { readonly kind: "ready"; readonly row: GlossaryRow }
  | { readonly kind: "unknown" };

export function HelpTerm({ term, label }: HelpTermProps) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<HelpState>({ kind: "loading" });
  const containerRef = useRef<HTMLSpanElement | null>(null);

  // the fetch rides the session cache: one GET for every popover.
  // The state's initial "loading" comes from useState — the effect only
  // SUBSCRIBES (the async callbacks set state when the external table
  // resolves; no synchronous setState in the effect body).
  useEffect(() => {
    let active = true;
    glossary()
      .then((view) => {
        if (!active) return;
        const row = view.rows.find((entry) => entry.term === term);
        setState(row ? { kind: "ready", row } : { kind: "unknown" });
      })
      .catch(() => {
        if (!active) return;
        setState({ kind: "error", message: "the glossary fetch failed" });
      });
    return () => {
      active = false;
    };
  }, [term]);

  // close on outside click / Escape — the standard popover contract
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        containerRef.current !== null &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const retry = useCallback(() => {
    clearGlossaryCache();
    setState({ kind: "loading" });
    glossary()
      .then((view) => {
        const row = view.rows.find((entry) => entry.term === term);
        setState(row ? { kind: "ready", row } : { kind: "unknown" });
      })
      .catch(() => setState({ kind: "error", message: "the glossary fetch failed" }));
  }, [term]);

  return (
    <span
      ref={containerRef}
      className="relative inline-flex items-center gap-1"
      data-testid={`help-term-${term}`}
    >
      {label !== undefined ? <span>{label}</span> : null}
      <button
        type="button"
        aria-label={`Help for ${label ?? term}`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
      >
        <Info aria-hidden className="h-3 w-3" />
      </button>
      {open ? (
        <span
          role="tooltip"
          className="absolute left-0 top-5 z-50 block w-64 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 text-left shadow-elevated"
        >
          {state.kind === "loading" ? (
            <span className="block text-xs text-[var(--color-muted-foreground)]">
              loading the glossary…
            </span>
          ) : state.kind === "error" ? (
            <span className="block text-xs text-[var(--color-muted-foreground)]">
              {state.message} —{" "}
              <button type="button" className="underline" onClick={retry}>
                retry
              </button>
            </span>
          ) : state.kind === "unknown" ? (
            <span className="block text-xs text-[var(--color-muted-foreground)]">
              no glossary entry for {term} (the engine&apos;s table is the
              single source — nothing is invented client-side)
            </span>
          ) : (
            <>
              <span className="block text-xs font-semibold text-[var(--color-foreground)]">
                {state.row.short}
              </span>
              <span className="mt-0.5 block text-[11px] leading-snug text-[var(--color-muted-foreground)]">
                {state.row.long}
              </span>
            </>
          )}
        </span>
      ) : null}
    </span>
  );
}
