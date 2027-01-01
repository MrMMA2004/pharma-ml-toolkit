# Open items (current)

Short register of what is still open. Historical rounds live in
`REMAINING_GAPS.md`. Update this file when an item closes.

## UI verification (no browser run yet)

- Card format selectors on Dataset Inspect and Model Registry.
- Multi-task panel (raw JSON replaced with a per-task table this round).
- Workflow Builder preflight, upload, saved-spec controls.
- SAR, scaffold, similarity, active-learning panels (download added this round).

## Features still partial or missing

- Cross-workflow comparison export: implemented as the G-7 `POST /api/v1/runs/compare` lane plus a Download JSON button in `RunLineage.tsx` (matrix §4.9, V).
- Workflow replay route is backend-only by design (no UI caller).
- Transporter prediction (data-blocked; policy in TRANSPORTER_ENDPOINT_POLICY.md).
- External connectors: offline PubChem/ChEMBL import APIs and the Datasets Import UI are implemented on `feat/windows-offline-connectors-parity-2027-01-01`; hosted CI and installed-MSI acceptance remain pending.
- Persisted workflow runs do not serve raw frames or fitted models.
- Uploaded workflow assets now default to a durable folder under the
  user's home directory; `PHARMAML_STUDIO_DATA` still overrides it.
- Active-learning run store is in-memory and session-scoped (32 runs).

## Platform and measurement (needs hardware or a runner)

- Windows native memory provider (not run on real Windows).
- GPU memory probe for the admission lane.
- Browser runtime performance (time-to-first-usable-UI, render latency).
- CSV/Excel large-file limits (documented, not changed).

## Docs

- Capability matrix guard (tool + test) to stop row drift.
- Compact this register; archive older rounds.
