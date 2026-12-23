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
  useRef,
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
  const registrationRef = useRef<WorkflowSectionRegistration | null>(null);
  const [version, setVersion] = useState(0);

  const register = useCallback((next: WorkflowSectionRegistration) => {
    const previous = registrationRef.current;
    // Always keep the freshest callback; only bump the version (and
    // therefore re-render the nav) when the visible registry changed.
    registrationRef.current = next;
    if (previous === null || !sameRegistry(previous, next)) {
      setVersion((value) => value + 1);
    }
  }, []);

  const unregister = useCallback((workflowId: string) => {
    if (registrationRef.current?.workflowId === workflowId) {
      registrationRef.current = null;
      setVersion((value) => value + 1);
    }
  }, []);

  const value = useMemo<WorkflowSectionContextValue>(
    () => ({
      registration: registrationRef.current,
      register,
      unregister,
    }),
    // version is the intentional re-render trigger for the ref-held registration
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version, register, unregister],
  );

  return (
    <WorkflowSectionContext.Provider value={value}>
      {children}
    </WorkflowSectionContext.Provider>
  );
}
