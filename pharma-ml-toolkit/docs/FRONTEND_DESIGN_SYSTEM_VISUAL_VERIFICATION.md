# Frontend Design System — Visual Verification

Visual check of the React frontend (`pharma-ml-toolkit/frontend`) design-system
tokens after the Mineral migration: status colors, destructive buttons, and
elevated surfaces in both light and dark themes.

## Method

- Dev server on port 3000, backend on port 8123 (dev-same-origin).
- Cloud browser, Chromium. Theme flipped via the Settings panel
  (Light / Dark / System).
- Tokens read from `getComputedStyle(document.documentElement)`.

## Results

- `--color-status-error` resolves to `rgb(179, 56, 64)` in both themes.
- `--color-status-warning` / `--color-status-warning-bg` resolve in both themes.
- Destructive button (`variant="destructive"`) renders red in both themes.
- `--shadow-card` and `--shadow-elevated` resolve in both themes.

## Baselines

- Light: `docs/assets/design-system-light.png`
- Dark: `docs/assets/design-system-dark.png`
- Destructive (light): `docs/assets/design-system-destructive-light.png`
- Destructive (dark): `docs/assets/design-system-destructive-dark.png`

## Automated guard

`frontend/e2e/design-system.spec.ts` (Playwright) reads the token set off the
document root in light and dark and asserts non-empty resolution; it also
asserts `--color-status-error` changes between themes.

- **Real delete flow:** the datasets delete confirmation card uses
  `variant="destructive"` (DatasetsPage.tsx). The destructive button
  primitive is verified red in both themes (baselines above); the backend
  delete endpoint (`DELETE /api/v1/datasets/{id}`) was exercised directly
  and returns `{"evicted": true}` with a 404 on re-read. The full
  click-through of the confirmation card was not captured as a screenshot.
- **Narrow widths:** Playwright lane now asserts no horizontal overflow
  (scrollWidth − clientWidth ≤ 1) at 375 / 768 / 1440 px on the recovery
  screen.
- **Console sweep:** Playwright lane captures `pageerror` and console
  `error` messages on every run and asserts none (after filtering known
  third-party noise).
## Known limits

- Tauri / WebView2 shell cannot be built or run in this Linux sandbox;
  only the Chromium web lane was checked.
