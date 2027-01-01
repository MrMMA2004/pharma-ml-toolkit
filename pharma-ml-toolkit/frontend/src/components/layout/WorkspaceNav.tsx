import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  Activity,
  Atom,
  BarChart3,
  BookOpen,
  BrainCircuit,
  ChevronDown,
  Database,
  Dna,
  Layers,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { WORKSPACES, type WorkspaceId } from "@/app/workspaces";
import { useWorkflowSectionContext } from "@/components/workflow/WorkflowSectionContext";
import { fmt, useTranslation } from "@/services/i18n";

/**
 * Responsive workspace navigation for the installable Studio.
 *
 * The desktop breakpoint follows the Part 3 reference: a persistent
 * vertical workspace rail with icon + label rows. Compact windows keep
 * the wrapped horizontal strip so all ten destinations remain reachable
 * without horizontal page scrolling.
 *
 * The section/stage menu remains attached to the ACTIVE workspace row.
 * It opens beside the row in the desktop rail and below it in the compact
 * strip; resize/scroll repositioning, keyboard operation, outside-close,
 * focus restoration and workflow-owned stage order remain unchanged.
 */
interface MenuPosition {
  readonly left: number;
  readonly top: number;
  readonly maxHeight: number;
  readonly width: number;
}

const MENU_GAP = 6;
const MENU_MIN_WIDTH = 224;
const MENU_MAX_WIDTH = 320;
const VIEWPORT_MARGIN = 8;
const MENU_MAX_HEIGHT = 360;

const WORKSPACE_ICONS: Record<WorkspaceId, LucideIcon> = {
  introduction: BookOpen,
  datasets: Database,
  "machine-learning": BrainCircuit,
  "deep-learning": Layers,
  "generative-ai": Sparkles,
  "molecular-docking": Atom,
  pkpd: Activity,
  "molecular-dynamics": Dna,
  "bacteriology-amr": ShieldCheck,
  visualization: BarChart3,
};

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
  // surface). Compact mode is a flex-wrap row; desktop mode is a
  // direction-aware vertical rail (the same markup serves both).
  const { t } = useTranslation();
  const chrome = t.workflowChrome;
  const { registration } = useWorkflowSectionContext();
  const [menuOpen, setMenuOpen] = useState(false);
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const triggerRefs = useRef<Partial<Record<WorkspaceId, HTMLButtonElement | null>>>({});
  const menuRef = useRef<HTMLDivElement | null>(null);
  const focusFirstOnOpenRef = useRef(false);

  const activeRegistration =
    registration !== null && registration.workflowId === active
      ? registration
      : null;

  const closeMenu = useCallback((refocusTrigger = false) => {
    focusFirstOnOpenRef.current = false;
    setMenuOpen(false);
    if (refocusTrigger) {
      triggerRefs.current[active]?.focus();
    }
  }, [active]);

  // Workspace change closes the menu (the active tab owns the menu).
  useEffect(() => {
    focusFirstOnOpenRef.current = false;
    setMenuOpen(false);
  }, [active]);

  // If the active workflow unmounts its registration (navigation away),
  // close the menu rather than leaving an orphan popover.
  useEffect(() => {
    if (activeRegistration === null) {
      setMenuOpen(false);
    }
  }, [activeRegistration]);

  const reposition = useCallback(() => {
    const trigger = triggerRefs.current[active];
    if (!trigger) {
      return;
    }
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const width = Math.min(
      MENU_MAX_WIDTH,
      Math.max(MENU_MIN_WIDTH, Math.min(rect.width, MENU_MAX_WIDTH)),
    );
    const sidebarLayout = window.innerWidth >= 1024;
    const direction = window.getComputedStyle(trigger).direction;
    let left = sidebarLayout
      ? direction === "rtl"
        ? rect.left - width - MENU_GAP
        : rect.right + MENU_GAP
      : rect.left;
    if (left + width > viewportWidth - VIEWPORT_MARGIN) {
      // Keep the menu adjacent to the active row where possible; fall
      // back to the visible viewport edge only when neither side fits.
      if (
        sidebarLayout &&
        direction !== "rtl" &&
        rect.left - width - MENU_GAP >= VIEWPORT_MARGIN
      ) {
        left = rect.left - width - MENU_GAP;
      } else {
        left = Math.max(VIEWPORT_MARGIN, viewportWidth - width - VIEWPORT_MARGIN);
      }
    }
    if (left < VIEWPORT_MARGIN) {
      if (
        sidebarLayout &&
        direction === "rtl" &&
        rect.right + width + MENU_GAP <= viewportWidth - VIEWPORT_MARGIN
      ) {
        left = rect.right + MENU_GAP;
      } else {
        left = VIEWPORT_MARGIN;
      }
    }
    let top = sidebarLayout ? rect.top : rect.bottom + MENU_GAP;
    let available = viewportHeight - top - VIEWPORT_MARGIN;
    if (available < 160) {
      // Near the bottom edge: open above the tab when there is room.
      const above = rect.top - MENU_GAP;
      const aboveHeight = Math.min(above, MENU_MAX_HEIGHT);
      if (aboveHeight >= 120) {
        top = Math.max(VIEWPORT_MARGIN, rect.top - MENU_GAP - aboveHeight);
        available = aboveHeight;
      }
    }
    const maxHeight = Math.max(
      96,
      Math.min(MENU_MAX_HEIGHT, available, viewportHeight - top - VIEWPORT_MARGIN),
    );
    setPosition({ left, top, maxHeight, width });
  }, [active]);

  useLayoutEffect(() => {
    if (!menuOpen || activeRegistration === null) {
      return;
    }
    const first = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]');
    if (focusFirstOnOpenRef.current && first) {
      focusFirstOnOpenRef.current = false;
      first.focus();
    }
  }, [menuOpen, activeRegistration]);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const handleResize = () => reposition();
    const handleScroll = () => reposition();
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target === null) {
        return;
      }
      if (menuRef.current?.contains(target)) {
        return;
      }
      if (triggerRefs.current[active]?.contains(target)) {
        return;
      }
      closeMenu();
    };
    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target as Node | null;
      if (target === null) {
        return;
      }
      if (menuRef.current?.contains(target)) {
        return;
      }
      if (triggerRefs.current[active]?.contains(target)) {
        return;
      }
      closeMenu();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        closeMenu(true);
      }
    };
    window.addEventListener("resize", handleResize);
    window.addEventListener("scroll", handleScroll, true);
    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("scroll", handleScroll, true);
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen, reposition, closeMenu, active]);

  const chooseStage = useCallback(
    (stageId: string) => {
      activeRegistration?.onStageChange(stageId);
      focusFirstOnOpenRef.current = false;
      setMenuOpen(false);
      triggerRefs.current[active]?.focus();
    },
    [activeRegistration, active],
  );

  return (
    <nav
      aria-label={t.nav.ariaLabel}
      className="w-full shrink-0 border-b border-[var(--color-border)] bg-[var(--color-card)] lg:min-h-0 lg:w-60 lg:border-b-0 lg:border-e"
    >
      <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center gap-1 px-4 py-2 sm:px-6 lg:mx-0 lg:max-w-none lg:flex-col lg:flex-nowrap lg:items-stretch lg:gap-1.5 lg:px-3 lg:py-4">
        <div className="hidden px-3 pb-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)] lg:block">
          {t.nav.ariaLabel}
        </div>
        {WORKSPACES.map((workspace) => {
          const isActive = workspace.id === active;
          const hasMenu = isActive && activeRegistration !== null;
          const menuId = `workspace-section-menu-${workspace.id}`;
          const WorkspaceIcon = WORKSPACE_ICONS[workspace.id];
          return (
            <button
              key={workspace.id}
              ref={(node) => {
                triggerRefs.current[workspace.id] = node;
              }}
              type="button"
              onClick={() => {
                if (isActive && activeRegistration !== null) {
                  if (menuOpen) {
                    focusFirstOnOpenRef.current = false;
                    setMenuOpen(false);
                  } else {
                    reposition();
                    setMenuOpen(true);
                  }
                  return;
                }
                onSelect(workspace.id);
                setMenuOpen(false);
              }}
              onKeyDown={(event) => {
                if (!hasMenu) {
                  return;
                }
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  focusFirstOnOpenRef.current = true;
                  reposition();
                  setMenuOpen(true);
                } else if (event.key === "ArrowUp" && menuOpen) {
                  event.preventDefault();
                  menuRef.current
                    ?.querySelectorAll<HTMLElement>('[role="menuitem"]')
                    .item(
                      (menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]')
                        .length ?? 1) - 1,
                    )
                    ?.focus();
                }
              }}
              aria-current={isActive ? "page" : undefined}
              aria-haspopup={hasMenu ? "menu" : undefined}
              aria-expanded={hasMenu ? menuOpen : undefined}
              aria-controls={hasMenu && menuOpen ? menuId : undefined}
              title={
                hasMenu
                  ? fmt(chrome.showSectionsTitle, activeRegistration?.title ?? "")
                  : undefined
              }
              className={cn(
                "relative inline-flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-1.5 text-start text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] lg:flex lg:w-full lg:whitespace-normal lg:py-2",
                isActive
                  ? "text-[var(--color-primary)] lg:bg-[var(--color-accent)] lg:text-[var(--color-accent-foreground)]"
                  : "text-[var(--color-muted-foreground)] hover:bg-[var(--color-accent)] hover:text-[var(--color-accent-foreground)]",
              )}
            >
              <WorkspaceIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0">{t.workspaces[workspace.id].label}</span>
              {hasMenu ? (
                <ChevronDown className="ms-auto h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : null}
              {isActive ? (
                <motion.span
                  layoutId="workspace-nav-underline"
                  className="absolute inset-x-2 -bottom-[9px] h-0.5 rounded-full bg-[var(--color-primary)] lg:inset-x-auto lg:inset-y-2 lg:start-0 lg:h-auto lg:w-0.5"
                  transition={{ type: "spring", stiffness: 500, damping: 40 }}
                />
              ) : null}
            </button>
          );
        })}
        {menuOpen && activeRegistration !== null && position !== null ? (
          <div
            ref={menuRef}
            id={`workspace-section-menu-${active}`}
            role="menu"
            aria-label={fmt(chrome.sectionsAria, activeRegistration.title)}
            style={{
              position: "fixed",
              left: `${position.left}px`,
              top: `${position.top}px`,
              width: `${position.width}px`,
              maxHeight: `${position.maxHeight}px`,
            }}
            className="z-50 overflow-y-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-2 shadow-elevated"
          >
            <button
              type="button"
              role="menuitem"
              aria-current={
                activeRegistration.activeStage === "overview" ? "true" : undefined
              }
              onClick={() => chooseStage("overview")}
              className={cn(
                "block w-full rounded-md px-3 py-1.5 text-start text-sm transition-colors hover:bg-[var(--color-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]",
                activeRegistration.activeStage === "overview"
                  ? "font-semibold text-[var(--color-foreground)]"
                  : "text-[var(--color-muted-foreground)]",
              )}
            >
              {chrome.overview}
            </button>
            {activeRegistration.stages.map((stage) => (
              <button
                key={stage.id}
                type="button"
                role="menuitem"
                aria-current={
                  stage.id === activeRegistration.activeStage ? "true" : undefined
                }
                onClick={() => chooseStage(stage.id)}
                title={stage.description}
                className={cn(
                  "block w-full rounded-md px-3 py-1.5 text-start text-sm transition-colors hover:bg-[var(--color-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]",
                  stage.id === activeRegistration.activeStage
                    ? "font-semibold text-[var(--color-foreground)]"
                    : "text-[var(--color-muted-foreground)]",
                )}
              >
                {stage.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </nav>
  );
}
