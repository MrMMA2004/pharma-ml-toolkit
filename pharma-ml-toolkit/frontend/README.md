# PharmaML Studio frontend

This is the React + TypeScript single-page application loaded by the Tauri 2 desktop host. Production builds are static assets bundled locally for WebView2; the production app does not use the Vite development server, a remote URL, or a CDN.

## Stack

TypeScript + React + Vite + Tailwind CSS + shadcn/ui primitives + Motion for React + Plotly.js + Three.js. Scientific computation remains in the Python FastAPI/WebSocket backend; the frontend is a typed client.

## Frontend commands

Run from `pharma-ml-toolkit/frontend/`:

```bash
npm ci
npm run generate:types # regenerate src/types/api.d.ts from the backend contract
npm run typecheck      # strict tsc --noEmit
npm test               # Vitest component and service tests
npm run build          # typecheck + production Vite build -> dist/
npm run dev            # dev-only Vite server on :5174
```

## Browser development with a live backend

A browser session uses a **development-only** same-origin fallback. Start the local API backend separately, then copy the port and per-session token from its `PHARMAML-READY` handshake into the Vite process environment:

```bash
# In another terminal, from pharma-ml-toolkit/ after installing API runtime dependencies:
python -m pharmaml.api

# In the frontend terminal, using the port and token from that handshake:
PHARMAML_DEV_BACKEND_PORT=<port> VITE_PHARMAML_TOKEN=<session-token> npm run dev
```

Vite proxies relative `/api` and WebSocket requests to the local backend. The token is session-scoped: keep it local, do not commit it or paste it into shared logs, and do not use this dev-only channel in a production build. Without a backend and the two environment values, the frontend startup gate will report that it cannot connect; it does not fabricate backend results.

The backend refuses requests whose `Host` or `Origin` is not loopback. The Vite proxy keeps dev requests same-origin, so no extra step is needed in normal use. If a custom dev setup exposes the backend on a non-loopback host, route browser requests through a same-origin relay (see `scratch/studio_relay_*.mjs` for examples).

## Capture the README screenshots

The root README shows two Studio captures. Rebuild them with the script below, so the numbers on the page stay reproducible. The script needs a machine that can launch Chromium: a desktop, or the CI runner, not a minimal Linux image.

```bash
# Terminal 1: the API backend. Copy the port and token from its PHARMAML-READY line.
python -m pharmaml.api

# Terminal 2: the frontend, with the backend port and token in its environment.
PHARMAML_DEV_BACKEND_PORT=<port> VITE_PHARMAML_TOKEN=<session-token> npm run dev

# Terminal 3: capture the Introduction page and the Machine Learning page.
node scripts/capture-screenshots.mjs --round <round> \
  --url http://localhost:5174 --backend http://127.0.0.1:<port> \
  --session-token <session-token>
```

The CI job `studio-e2e` runs the same script after its smoke test and fails when either capture is missing. The script writes `r<round>-introduction-desktop.png` and `r<round>-machine-learning-desktop.png` into `docs/gui/screenshots/` on your machine, and into the job's artifact directory in CI. It refuses to replace a file that already exists unless you pass `--force`, because a capture is evidence. Then set `CAPTURE_ROUND` in `scripts/check_github_page.py` to the new round; the page check fails until the page shows the newest capture.

CI passes `--prefix ci-r<run number>`, so its artifact files are named `ci-r<run number>-...`. A run number is not a capture round: the page check treats the newest `r<round>` file as the capture the page must show, and a CI artifact must not enter that sequence.

### Move a CI artifact onto the page

Download the `studio-captures` artifact from a CI run, then promote it as one reviewed round. The promoter copies both files under the round name and updates `CAPTURE_ROUND` and the page label together:

```bash
python scripts/promote_studio_captures.py --round <round> --from <downloaded artifact directory>
python scripts/check_github_page.py
```

It refuses a missing capture, a file that is not a PNG, an older round, and an existing target file without `--force`.

### Compare a fresh capture with the page's capture

The comparison tool needs Pillow. It prints the changed share, writes a diff image with the changed pixels in red, and fails above the limit you set:

```bash
python scripts/compare_studio_captures.py \
  ../docs/gui/screenshots/r<old>-introduction-desktop.png <new capture> \
  --max-change 0.25 --diff-out /tmp/introduction-diff.png
```

## Native Tauri shell and sidecar

The Rust host starts a frozen Python sidecar from `src-tauri/resources/backend/pharmaml-backend/pharmaml-backend.exe`. That generated Windows resource directory is **not checked into the source tree**. The repository's [Windows release workflow](../../.github/workflows/windows-release.yml) builds and stages the sidecar on a Windows runner before bundling the app. Consequently, `cargo tauri dev` or `cargo tauri build` is not a complete fresh-checkout launch recipe: the native shell needs a compatible sidecar staged at that path first. A successful hosted build or install-smoke run also does not establish independent clean-machine verification.

## Layout

```text
src/
  app/          shell + ten-workspace registry
  components/   shared UI and layout primitives
  features/     ten workspaces (nine API-backed + the Introduction start page)
  services/     typed REST and WebSocket clients
  types/        generated API types from ../contracts/openapi.json
  styles/       light/dark design tokens and chart palette
```

## Implementation boundaries

The workspace registry (`src/app/workspaces.ts`) records the nine navigation entries. The eight scientific workflow pages call the real backend through their service clients; Introduction is the informational start page. Tests cover the workspace registry, typed client contracts, and startup gate. See [`../docs/RESEARCH_WORKFLOWS.md`](../docs/RESEARCH_WORKFLOWS.md) for Python/CLI workflow assumptions and limits. That guide also preserves clearly labeled PySide6 interface notes for historical context; those retired screens are not current Studio features. Neither API documentation nor tests imply feature parity.

## Manual checks

- Mobile layout: open the page at a 390 px viewport and confirm `document.documentElement.scrollWidth <= document.documentElement.clientWidth` for every workspace, especially after loading artifacts.
- Windows installer: install the packaged MSI/EXE on a clean Windows machine and confirm the sidecar starts and the app loads. This cannot be verified in this repository's Linux CI.
