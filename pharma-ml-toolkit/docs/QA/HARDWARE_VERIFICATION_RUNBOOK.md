# Hardware-bound verification runbook

These checks cannot run in the Linux cloud sandbox. Each needs a real
host or runner. Run them on a dedicated session and record the result in
`docs/QA/OPEN_ITEMS.md` with the date and host details.

## 1. Windows packaged app (Tauri)

Needed: a Windows host or the existing `studio-tauri-windows` CI job
(`.github/workflows/ci.yml`), which already builds and installs the MSI.

1. Build or download the MSI for the current commit.
2. Install it, start PharmaML Studio, confirm the sidecar handshake and
   the recovery screen behaviour.
3. Import a small CSV in the Datasets workspace and export a dataset card
   in PDF format.
4. Run the connector panel import (PubChem CSV) once on the installed
   build.
5. Record: build hash, Windows version, pass/fail per step, and any
   error text.

## 2. Windows native memory provider

Needed: a Windows host with the frozen sidecar.

1. Start a small training job through the API.
2. Read the memory telemetry fields and confirm the native provider is
   used (not the fallback).
3. Record the provider name and the measured peak memory.

## 3. GPU memory probe (admission lane)

Needed: a host with a GPU visible to the backend.

1. Start a job that triggers the admission check.
2. Confirm the GPU memory probe returns a real device value.
3. Record the device, the value, and the admission verdict.

## 4. Browser runtime performance

Needed: a fixed hardware runner with Chromium installed through
`npx playwright install --with-deps chromium`.

1. Start the backend and the Vite dev server (`e2e/start-fullstack.sh`).
2. Run the full-stack Playwright lane and record time-to-first-usable-UI
   from a performance trace.
3. Record runner CPU, RAM, browser version, and the measured number.
   No performance number is claimed until this is run.

## 5. Large CSV/Excel files

The connector upload cap is `MAX_UPLOAD_BYTES` (64 MiB). A synthetic
benchmark already exists: run
`python tools/benchmark_connector_import.py --rows 100000` from
`pharma-ml-toolkit/` and record the reported seconds and MiB/s.

An over-cap upload returns a typed 413 that names the cap and asks the
user to split the file. Raising or streaming past the cap needs a
measured benchmark on the target hardware first.

## Recording

Add a dated line under "Platform and measurement — DEFERRED" in
`docs/QA/OPEN_ITEMS.md` only after the check runs, or move the item out
of the deferred list when it passes.
