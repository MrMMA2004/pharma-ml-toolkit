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

## Known limits

- Real destructive-flow confirmation (datasets delete card) was not exercised
  end-to-end in this pass; the primitive is verified.
- Tauri / WebView2 shell cannot be built or run in this Linux sandbox;
  only the Chromium web lane was checked.
- Narrow-width (390 px) layout and per-workspace console-error sweep were
  not recorded as screenshots; the Playwright lane covers the boot path.
