# Full-app Keyboard-Accessibility Audit — part24 G-8 residue (r722)

Scope: the systematic keyboard-only audit beyond the AMR workspace
(the r410 G-8 lane audited only the new Bacteriology & AMR workspace).
This pass is a source-level audit of all ten workspaces plus an
automated regression guard. It closes the recorded code gap; the live
keyboard walk in a real Windows WebView stays an owner acceptance
check (the Linux sandbox has no packaged desktop shell).

## 1. Workspace coverage

Every workspace page renders through the shared `WorkflowShell` (one
keyboard contract, not ten copies):

| Workspace | Page | Shared shell |
| --- | --- | --- |
| Introduction | `features/introduction/IntroductionPage.tsx` | yes |
| Datasets | `features/datasets/DatasetsPage.tsx` | yes |
| Machine Learning | `features/ml/MLPage.tsx` | yes |
| Deep Learning | `features/dl/DLPage.tsx` | yes |
| Generative AI | `features/generative/GenerativePage.tsx` | yes |
| Molecular Docking | `features/docking/DockingPage.tsx` | yes |
| PK/PD | `features/pkpd/PKPDPage.tsx` | yes |
| Molecular Dynamics | `features/md/MDPage.tsx` | yes |
| Bacteriology & AMR | `features/bacteriology/BacteriologyPage.tsx` | yes |
| Visualization | `features/visualization/VisualizationPage.tsx` | yes |

## 2. Keyboard invariants verified in the source

- natural tab order: no positive `tabIndex` exists in any shipped
  frontend source file (only `0` and `-1` where a focus target is
  intentional);
- stage navigation: the shell marks the active stage with
  `aria-current="step"` and renders real `<button>` elements for the
  overview and every stage;
- the workflow section menu is a disclosure trigger with
  `aria-haspopup`, `aria-expanded`, Escape-to-close and focus return;
- visible focus: the shell controls and the shared `Button` primitive
  carry the 2 px `--color-ring` `focus-visible` ring;
- workspace cards, labels and screen-reader-only names ride semantic
  HTML (no click-handler-only `div` role substitutes in the audited
  navigation surface);
- table captions and `scope="col"` headers are guarded by the
  per-workspace suites (the AMR G-8 block pins the reference shape).

## 3. Automated guard

`frontend/src/features/workflows/__tests__/keyboardAccessibilityAudit.test.ts`
(4 tests) pins the invariants above: all ten pages import/use
`WorkflowShell`; no shipped source uses a positive `tabIndex`; the
shell keeps `aria-current`, Escape handling and at least three
focus-ring classes; the shared `Button` keeps its focus-visible ring.

`frontend/src/features/workflows/__tests__/keyboardInteractionAudit.test.tsx`
(1 test) drives the shared shell with real keyboard input: Tab focuses
the section-menu trigger and opens the menu, Escape closes it and
returns focus to the title, and Tab + Enter activates a stage (the
stage's `aria-current="step"` and its content change).
The existing `WorkflowShell.test.tsx` keyboard cases remain green.

## 4. Findings

No new keyboard defect was found. The shared shell is the single
keyboard surface; the automatic static guards, the real keyboard
interaction suite and the earlier per-workspace component tests cover
the code-level contract. A live browser keyboard walk on the packaged
Windows app remains an owner acceptance check (the honest environment
limit, never claimed as executed here).
