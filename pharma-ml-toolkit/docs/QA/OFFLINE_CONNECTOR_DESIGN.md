# Offline connector design (design only)

No connector to ChEMBL, PubChem, DepMap or GDSC exists. This document
defines an offline-first shape that adds value without a network call.

## Principle

- The app never calls a remote service at score or analysis time.
- A user downloads a public dump (CSV, SDF, TSV) with their own tool.
- The app imports that file through the existing dataset loader, then
  maps columns to the PharmaML schema with a small, explicit mapper.

## First slice (proposed)

1. A column-mapping dialog in the Datasets stage: pick source columns for
   SMILES, activity, target name, assay type, and units.
2. Store the mapping as dataset metadata so a re-import is repeatable.
3. A documented list of supported dump formats per source, with a
   checksum check on the imported file.
4. No automatic download, no API key, no background sync.

## Why not a live connector

- Offline-first is a stated design rule.
- Restricted data must never be bundled.
- A live connector would need retry, rate-limit, and cache logic that
  the app does not need for its local analysis role.

## Next step

Pick one source (PubChem compound CSV is the simplest) and build the
mapper plus a test on a shipped fixture before adding any UI.
