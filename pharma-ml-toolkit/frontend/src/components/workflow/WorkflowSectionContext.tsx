/**
 * part33 Phase 5 — the single-source workflow section contract.
 *
 * Each live workflow page registers its stage registry (the SAME
 * canonical registry its WorkflowShell renders — never a second
 * hand-maintained app-level map) and its active stage / stage-change
 * callback here. The workspace navigation reads that registration to
 * anchor the section menu to the active workspace tab, replacing the
 * old in-page H1 dropdown.
 */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export interface WorkflowSectionStage {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
}

export interface WorkflowSectionRegistration {
  readonly workflowId: string;
  readonly title: string;
  readonly stages: readonly WorkflowSectionStage[];
  readonly activeStage: string;
  readonly onStageChange: (stageId: string) => void;
}

interface WorkflowSectionContextValue {
  readonly registration: WorkflowSectionRegistration | null;
  readonly register: (registration: WorkflowSectionRegistration) => void;
  readonly unregister: (workflowId: string) => void;
}

const NOOP_CONTEXT: WorkflowSectionContextValue = {
  registration: null,
  register: () => undefined,
  unregister: () => undefined,
};

const WorkflowSectionContext =
  createContext<WorkflowSectionContextValue>(NOOP_CONTEXT);

export function useWorkflowSectionContext(): WorkflowSectionContextValue {
  return useContext(WorkflowSectionContext);
}

function sameRegistry(
  a: WorkflowSectionRegistration,
  b: WorkflowSectionRegistration,
): boolean {
  if (
    a.workflowId !== b.workflowId ||
    a.title !== b.title ||
    a.activeStage !== b.activeStage ||
    a.stages.length !== b.stages.length
  ) {
    return false;
  }
  return a.stages.every((stage, index) => {
    const other = b.stages[index];
    return (
      other !== undefined &&
      stage.id === other.id &&
      stage.label === other.label &&
      stage.description === other.description
    );
  });
}

export function WorkflowSectionProvider({ children }: { children: ReactNode }) {
  // r746 (the CI web-console lint catch): the ref-read-inside-useMemo shape
  // tripped react-hooks/refs ("Cannot access refs during render"). The same
  // semantics ride a ref-free shape instead: the registration itself is the
  // state, a same-registry update returns the identical previous object
  // (no re-render, exactly the old no-version-bump path), and a visible
  // change swaps in the freshest registration object (the old
  // version-bump re-render). No ref is read during render anywhere.
  const [registration, setRegistration] =
    useState<WorkflowSectionRegistration | null>(null);

  const register = useCallback((next: WorkflowSectionRegistration) => {
    setRegistration((previous) => {
      // Always keep the freshest callback; only swap the object (and
      // therefore re-render the nav) when the visible registry changed.
      if (previous === null || !sameRegistry(previous, next)) {
        return next;
      }
      return previous;
    });
  }, []);

  const unregister = useCallback((workflowId: string) => {
    setRegistration((previous) => {
      if (previous !== null && previous.workflowId === workflowId) {
        return null;
      }
      return previous;
    });
  }, []);

  const value = useMemo<WorkflowSectionContextValue>(
    () => ({
      registration,
      register,
      unregister,
    }),
    [registration, register, unregister],
  );

  return (
    <WorkflowSectionContext.Provider value={value}>
      {children}
    </WorkflowSectionContext.Provider>
  );
}
