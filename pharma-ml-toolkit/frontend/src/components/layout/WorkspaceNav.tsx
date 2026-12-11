import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { WORKSPACES, type WorkspaceId } from "@/app/workspaces";
import { useTranslation } from "@/services/i18n";

/**
 * The horizontal workspace navigation — part11 §10.1.
 *
 * Requirements implemented here: exactly nine primary entries in the
 * exact order, Introduction selected at startup, a visually clear
 * active state, mouse AND keyboard operation (the buttons are real
 * <button>s in a `<nav role=tablist>`-free landmark — arrow-key
 * roving follows in the interaction-polish row), clean small-window
 * behavior (the strip scrolls horizontally rather than wrapping or
 * dropping entries), and no duplicate page instances (the parent
 * mounts one page per workspace and preserves state).
 */
export function WorkspaceNav({
  active,
  onSelect,
}: {
  active: WorkspaceId;
  onSelect: (id: WorkspaceId) => void;
}) {
  // part27 Phase 6 — the labels come from the live dictionary (the
  // registry's English label stays the single source of truth for the
  // ID contract + the parity suite; the nav renders the translated
  // surface). The strip is a flex row inside the document direction:
  // under RTL it flows right-to-left natively, no layout change.
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t.nav.ariaLabel}
      className="shrink-0 border-b border-[var(--color-border)] bg-[var(--color-card)]"
    >
      <div className="mx-auto flex max-w-screen-2xl items-center gap-1 overflow-x-auto px-4 py-2 sm:px-6 lg:px-8">
        {WORKSPACES.map((workspace) => {
          const isActive = workspace.id === active;
          return (
            <button
              key={workspace.id}
              type="button"
              onClick={() => onSelect(workspace.id)}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "relative shrink-0 rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]",
                isActive
                  ? "text-[var(--color-primary)]"
                  : "text-[var(--color-muted-foreground)] hover:bg-[var(--color-accent)] hover:text-[var(--color-accent-foreground)]",
              )}
            >
              {t.workspaces[workspace.id].label}
              {isActive ? (
                <motion.span
                  layoutId="workspace-nav-underline"
                  className="absolute inset-x-2 -bottom-[9px] h-0.5 rounded-full bg-[var(--color-primary)]"
                  transition={{ type: "spring", stiffness: 500, damping: 40 }}
                />
              ) : null}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
