# Navigation guide (UX-01/02)

The desktop shell uses two navigation levels.

## Workspace tabs

The top bar shows the workspace tabs in the fixed order from
`frontend/src/app/workspaces.ts`. The active tab has `aria-current="page"`.
The navigation wraps on narrow windows. It does not scroll sideways.

## Workflow sections

Inside a workspace, the workflow stages are listed in the active workspace
tab's section menu. The menu is anchored to that tab. It opens from the
keyboard with Enter or Space, moves with the arrow keys, and closes with
Escape.

The old in-page title dropdown is gone. Each workflow page now renders a
plain `<h1>` heading. The section menu lives only on the workspace tab, so
the page title and the section list cannot show different stage names.

## Where this is implemented

- `frontend/src/components/workflow/WorkflowSectionContext.tsx` — the
  resolved stage registry and active stage shared by the shell.
- `frontend/src/components/layout/WorkspaceNav.tsx` — the tab-anchored
  section menu and the wrapping tab row.
- `frontend/src/components/workflow/WorkflowShell.tsx` — registers the
  stages and renders the plain title.

The behavior is pinned by
`frontend/src/components/layout/__tests__/WorkspaceNav.sectionMenu.test.tsx`.
