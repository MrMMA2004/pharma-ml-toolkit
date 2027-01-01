---
name: pharmaml-export-pipeline
description: Verify and repair the PharmaML export lane end-to-end — one click registers the table artifact AND saves it through the verified CSV/TSV/XLSX lane with parse-back and digest parity, with a cancelled dialog neutral.
---

# Skill: pharmaml-export-pipeline

Project-specific skill for the **export pipeline** (table artifact
export to CSV/TSV/XLSX from the Web Console, with the FastAPI
verified lane underneath). Written from the r722 Phase-C evidence
(`pharma-ml-toolkit/docs/audits/EXPORT_FAILURE_ANALYSIS.md`).

## Triggers

- Export buttons produce no file, a wrong file, or a file the target
  app cannot open.
- Export claims success without a digest, or writes to the wrong
  destination.
- CSV/TSV/XLSX parity questions (encodings, separators, headers,
  round-trip fidelity).
- New export surface work (adding a table to the export registry).

## Non-triggers

- ML job execution itself (→ `pharmaml-ml-debugging`).
- Native file dialogs on Windows desktop (→
  `pharmaml-tauri-windows-debugging`) — the browser/web download
  lane is in scope here.

## Source inspection (read first, in order)

1. `pharma-ml-toolkit/docs/audits/EXPORT_FAILURE_ANALYSIS.md` — the
   preferred UX contract and the edge matrix.
2. The 9-test API E2E export suite (the CSV/TSV/XLSX parse-back +
   digest parity cases) in `pharma-ml-toolkit/tests/api/`.
3. The frontend export call site (the workflow page's export button
   → the typed client → the export route) and the artifact
   registration chain.
4. The digest/verification helper (content hash lane) the export
   reuses.

## Step-by-step workflow

1. **Reproduce the one-click contract**: a single click must (a)
   register the table artifact AND (b) immediately save it through
   the full verified lane (native dialog or browser download). A
   cancelled dialog is neutral — nothing registered as saved, no
   error banner.
2. **Verify parse-back + digest parity** for every format offered
   (CSV/TSV/XLSX): write → read back → compare the table content →
   compare the digest against the registered artifact.
3. **Walk the edge matrix** before declaring done: empty selection,
   empty table, cancelled dialog, non-ASCII headers, large table,
   re-export overwrite.
4. **Write the failing test first** for any defect found (the E2E
   suite shape), fix the narrowest layer, re-run green.
5. **Record the acceptance state honestly**: the API-level chain
   verified vs the Windows GUI acceptance outstanding — never claim
   the GUI lane green without a live GUI receipt.

## Safety constraints

- Never mark an export "saved" without the digest verification lane
  passing.
- Never write outside the user-selected destination.
- A cancelled dialog must be exactly neutral (no partial artifact,
  no silent registry entry, no error banner).
- Preserve scientific caveats and provenance rows in the exported
  content (REAL/SYNTHETIC markers travel with the data).

## Tests

- The 9-test API E2E export suite (parse-back + digest parity + edge
  matrix) — must stay green.
- The frontend vitest drives (red-first pinning the one-click
  contract + the cancelled-dialog neutrality).
- The api leg of the ten-chunk gate.

## Deliverables

Dated addendum in `docs/audits/EXPORT_FAILURE_ANALYSIS.md` with the
reproduction, root cause, and receipts; the touched-file list; the
explicit statement of any outstanding Windows GUI acceptance.

## Links

- FastAPI (streaming responses / file responses):
  https://fastapi.tiangolo.com/
- openpyxl (XLSX round-trip) — pinned in the toolkit requirements.
- WCAG 2.2 (dialog/button labelling):
  https://www.w3.org/TR/WCAG22/

## Limitations

- The Windows GUI acceptance lane (native save dialog on the desktop
  surface) requires real Windows hardware — state it as outstanding
  when only the API chain is verified.
- OS-level download interception (browser quarantine, path length)
  is environment-dependent; document, don't code around blindly.

## Escalation rules

- A new export format must come with its own parse-back + digest
  parity cases before the button ships.
- If the native dialog lane is blocked by platform policy, keep the
  browser-download twin as the verified fallback and record the
  divergence — do not remove the digest lane to force success.
