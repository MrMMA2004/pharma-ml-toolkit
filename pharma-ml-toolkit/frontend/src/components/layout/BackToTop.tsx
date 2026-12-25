/**
 * part25 Phase 11 item 63 — the reusable BackToTop, mounted once in
 * the App shell for every workflow/stage.
 *
 * The whole application scrolls in the document: the shell root is a
 * plain `flex min-h-screen flex-col` column (src/app/App.tsx) with no
 * inner scroll containers, so ONE window-level listener set serves
 * every workspace. Visibility tracking is deliberately a passive
 * `scroll` listener plus a `resize` re-check — no IntersectionObserver,
 * because no sentinel element exists on every page and the document
 * scroll offset is the single truth.
 *
 * The contract:
 *  - Visible after the scroll threshold: hidden (rendered as null —
 *    never "invisible but focusable") while `window.scrollY` sits
 *    below `threshold` (default 400px, prop-overridable), mounted the
 *    moment the user scrolls past it. The binary choice is deliberate:
 *    no opacity/translate entrance animation, so reduced-motion users
 *    get no motion by construction rather than by an escape hatch.
 *    A page that mounts already scrolled (browser scroll restoration)
 *    starts visible — the lazy state initializer reads the live
 *    position before first paint.
 *  - Keyboard accessible by construction: a native <button> (Tab
 *    focusable, Enter/Space activate natively) with the aria-label
 *    "Back to top", the lucide ArrowUp icon aria-hidden, and a 44px
 *    touch target (h-11 w-11).
 *  - Reduced motion honored at CLICK time, never cached at mount: the
 *    click handler re-resolves
 *    `window.matchMedia("(prefers-reduced-motion: reduce)").matches`
 *    on every activation, so a user toggling the OS preference
 *    mid-session is honored on the very next click — smooth scrolling
 *    normally, instant ("auto") under the preference. A missing
 *    matchMedia (old embedded WebViews, the jsdom test host) degrades
 *    to the smooth default.
 *  - Sticky-header safe: the scroll target is exactly the document top
 *    (`window.scrollTo({ top: 0 })`). Nothing can end up hidden under
 *    a sticky header because the shell header rides normal document
 *    flow (a static <header>, not position: sticky/fixed) — top: 0 is
 *    the true top of the entire page.
 *  - Never collides with the floating chrome: the button anchors to
 *    the inline-START edge (part27 Phase 6 — `start-4`, the logical
 *    property: the physical left edge in LTR, the physical right edge
 *    under RTL, i.e. always the edge OPPOSITE the job-completion toast
 *    lane, which itself anchors to the inline end) with
 *    `bottom-[calc(1rem+env(safe-area-inset-bottom))]` — the env()
 *    calc clears the iOS home-indicator safe area — and z-30 keeps it
 *    UNDER the resource-monitor panel and the toasts (z-40) and under
 *    the settings popover / help tooltips (z-50) — every overlay wins.
 *
 * Focus stays on the button after activation — a deliberate no-op: no
 * focus juggling to the document top means screen-reader users keep
 * their place (the button announces itself again) and keyboard users
 * continue tabbing from a known point instead of being dropped into
 * freshly-scrolled content with no context.
 */

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";

import { useTranslation } from "@/services/i18n";

/** The scroll offset (px) past which the button appears (item 63 default). */
const DEFAULT_THRESHOLD_PX = 400;

/** The media query the click handler re-resolves on every activation. */
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export interface BackToTopProps {
  /** Scroll offset in px past which the button appears (default 400). */
  readonly threshold?: number;
}

export function BackToTop({ threshold = DEFAULT_THRESHOLD_PX }: BackToTopProps) {
  // part27 Phase 6 — the aria-label renders in the live locale.
  const { t } = useTranslation();
  // the lazy initializer reads the live position, so a pre-scrolled
  // mount (scroll restoration) starts visible instead of flashing
  // hidden until the first scroll event
  const [visible, setVisible] = useState<boolean>(
    () => window.scrollY >= threshold,
  );

  useEffect(() => {
    const recheck = () => {
      setVisible(window.scrollY >= threshold);
    };
    // sync once on mount / threshold change (covers the render-to-
    // effect gap), then on every document scroll (passive: the handler
    // never wants preventDefault) and on viewport resize (the same
    // offset can re-cross the threshold when the viewport changes)
    recheck();
    window.addEventListener("scroll", recheck, { passive: true });
    window.addEventListener("resize", recheck);
    return () => {
      window.removeEventListener("scroll", recheck);
      window.removeEventListener("resize", recheck);
    };
  }, [threshold]);

  // reduced motion is read HERE, at click time — the boolean is never
  // snapshotted at mount, so a mid-session OS preference toggle changes
  // the very next click
  const handleClick = () => {
    const mql =
      typeof window.matchMedia === "function"
        ? window.matchMedia(REDUCED_MOTION_QUERY)
        : null;
    const behavior: ScrollBehavior = mql?.matches ? "auto" : "smooth";
    window.scrollTo({ top: 0, behavior });
  };

  if (!visible) {
    // binary visibility: nothing in the DOM below the threshold — the
    // button can never be focused or announced while invisible
    return null;
  }

  return (
    <button
      type="button"
      aria-label={t.shell.backToTop}
      onClick={handleClick}
      className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] start-4 z-30 flex h-11 w-11 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-foreground)] shadow-elevated hover:bg-[var(--color-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
    >
      <ArrowUp className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}
