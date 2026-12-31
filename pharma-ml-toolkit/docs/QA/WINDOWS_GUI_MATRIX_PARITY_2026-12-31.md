# Windows GUI matrix-visualization parity — 2026-12-31

## Scope

This follow-up moves two legacy visualization capabilities into the installable Studio Datasets workflow without deleting their existing Visualization workspace implementations. The source review covered the current Windows Studio React surface, the legacy Visualization components, the Datasets workflow, and the previously recorded GUI parity audit. The old Playground and Qt launcher remain reference-only; neither is made a runtime entry point.

## Implemented

- Added the Image Lab matrix/ROI panel to Datasets → Visualize. It receives the currently selected `DatasetView`, so it operates on the registered dataset rather than requiring a separate workflow-level dataset selection.
- Added the freeform matrix heatmap explorer to the same stage. This keeps paste/upload, colormap, draggable ROI, ROI statistics, histogram, and ROI CSV export next to dataset visualization.
- Relayed Image Lab's `StageResultPayload` rows and artifacts into the Datasets stage result, preserving the stage-level visualization/download surface rather than leaving results isolated in the panel.
- Kept the pre-existing statistical and chemistry figure lanes unchanged.
- Added a component-level regression test asserting both matrix tools are mounted in the Datasets Visualize stage.

## Safety and compatibility

- No legacy capability was deleted.
- No backend route or scientific calculation was changed.
- No data is fabricated; Image Lab continues to use its existing typed API client.
- The freeform matrix explorer retains its own ROI CSV download and does not overwrite the registered dataset's artifact result.
- The existing Visualization workspace remains available until the moved tools have passed the full desktop acceptance matrix and any other consumers are accounted for.

## Validation status

- GitHub branch comparison confirms this branch is four commits ahead of `main` and has no divergence at the time of this note.
- The component-level regression test was added but has **not** been executed in this environment.
- No GitHub Actions run was returned for this branch at the time of writing.
- TypeScript build, Vitest, Playwright, packaged Tauri/WebView2 startup, MSI installation, and artifact download/ROI interaction remain pending CI or Windows-host validation.

## Next parity gates

1. Run frontend typecheck, the Datasets component test, and the complete Vitest suite.
2. Exercise Image Lab with a real selected dataset, including column selection, matrix generation, ROI bounds, and artifact download.
3. Exercise freeform heatmap paste and file upload, all colormaps, drag ROI, statistics, histogram, and ROI CSV download.
4. Confirm stage-result exports include Image Lab rows/artifacts and do not leak results across dataset changes or stage navigation.
5. Compare the remaining legacy Visualization capabilities against their actual Datasets/ML/DL/PK-PD/Docking owners before retiring the standalone Visualization workflow. Do not remove it until each capability has a tested destination.
