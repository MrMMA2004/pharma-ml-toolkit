# Design System Part 3 — Desktop Integration Review

**Review date:** 2027-01-02  
**Target surface:** Installable Windows Studio (Tauri 2 + WebView2 + local FastAPI sidecar)  
**Source reviewed:** user-provided `Design System part3.zip` (three vector SVG canvases)

## 1. Source inventory

The archive contains three large vector boards:

| Board | SVG viewBox | Uncompressed size | Review focus |
| --- | ---: | ---: | --- |
| 1 | 8900 × 10012 | 19,897,771 B | Design rationale, theme/semantic primitives, token export, component states |
| 2 | 11270 × 9740 | 32,290,229 B | Workspace shell, page layouts, scientific workflow forms and report examples |
| 3 | 15789 × 19022 | 79,491,976 B | Chart families, light/dark component states, scientific result and status surfaces |

All three SVGs use outlined vector text rather than ordinary SVG `<text>` nodes. The boards were inspected as rendered visual references; token values were not transcribed or invented from ambiguous vector geometry.

## 2. Existing desktop implementation confirmed

The installable Studio already has substantial coverage of the reference direction:

- Ten registered workspaces in the expected order, lazy-loaded into the Tauri-hosted frontend.
- A shared app shell with workflow subsection navigation and global subsection search.
- Mineral light/dark/system appearance, compact/comfortable density, persisted chart-palette preference, and settings hydration fallback.
- A typed design-token registry with a seven-color chart palette; dark mode has its own paired chart values.
- A shared Plotly surface with theme-derived axis styling, horizontal legends, point inspection, heatmap cell identity, resize handling, and cleanup.
- A series-differentiation helper that combines color, line dash, and marker shape rather than relying on hue alone.

These capabilities were already present before this review. Recreating them as parallel UI systems would increase drift and was not warranted by the new boards.

## 3. Source-confirmed defect fixed

The chart reference board presents palette variants as live chart states. The settings store already toggled the root `.charts-cvd` class, but `PlotlyFigure`'s `MutationObserver` compared only foreground, border, and font tokens. A palette-only change therefore did not call `Plotly.react` again. Because token colors are resolved to concrete sRGB values before rendering, an already-open chart could continue showing the previous palette until its data or layout changed.

**Change:** `PlotlyFigure.readTheme()` now captures all seven computed `--chart-1` … `--chart-7` values. The observer includes that palette signature in its change check, so a palette-only root-class update redraws mounted charts. The existing theme, trace, point-inspection, resize, and cleanup contracts remain unchanged.

**Regression coverage:** a new `PlotlyFigure` component test changes only `--chart-1`, toggles `.charts-cvd`, and asserts that the mounted chart is redrawn with the new resolved color.

The second board's application-shell layouts also establish a persistent desktop left rail. The old Studio navigation was a wrapped horizontal strip at every width. `WorkspaceNav` now renders a vertical 15rem desktop rail with a domain-relevant icon and label for each of the ten registered workspaces, a selected-row treatment, and the workflow stage menu beside the active row. At compact widths it retains the wrapped horizontal navigation. `App` places the active workspace beside the rail only at the desktop breakpoint. Workspace IDs, order, translated labels, exact stage routing, keyboard interaction, focus restoration, and workflow-owned stage ordering remain intact.

**Navigation regression coverage:** the existing navigation component test now asserts the ten icon-bearing rows, the desktop rail layout, compact wrapping, and absence of horizontal overflow. The application-shell test also pins the rail/main layout while preserving its exact ten-workspace order and page-switch contract.

## 4. Constraints retained

- Mineral remains the only selectable family with a complete semantic token set. Direction-only alternatives must not be promoted into switchable themes without a full source-backed token set and owner approval.
- Chart data colors remain separate from action/status colors; no new colors are inferred from mockups.
- The desktop remains local-first and offline-capable. This change adds no runtime dependency, network call, or new permission.
- No legacy PySide6/Qt entry point or web-console source is used as the implementation target.

## 5. Verification status

- Source review: completed for all three SVG boards.
- Focused chart-palette and responsive-navigation regression tests: added; execution is delegated to the repository's pull-request CI.
- Typecheck/build and the wider frontend suite: pending CI result.
- Windows installer/GUI acceptance: not claimed. The change is frontend-only, but the final WebView2 rendering and interactive visual acceptance still require the Windows CI/owner-hardware lanes.
