# External connectors policy

Status: decided 2027-01-01. This document is the decision record for
external data connectors. It does not add any live network feature.

## Decision

PharmaML Studio stays **offline-first**. The backend makes no outbound
network call while importing or analysing data. All connectors read a
local file that the user downloaded with their own tool.

The connector lane now has two local dump families, on the same route
shape:

- PubChem compound CSV: `POST /api/v1/connectors/pubchem/import`
- ChEMBL molecule CSV: `POST /api/v1/connectors/chembl/import`

Both map through `pharmaml/connectors.py`, cache the mapped CSV as a
downloadable artifact, and register a dataset only when the caller names
an explicit mapped target column. No target is ever invented.

## Live (online) fetch

A live fetch ("type a query, the backend downloads the dump") is **not
planned** for now. It changes the trust boundary of a desktop app that
promises offline operation, needs a remote-terms review, and adds
network failure modes that the current UI does not show.

If a later product decision wants it, the first live connector must meet
every rule below:

1. Opt in per call and off by default; a clear text explains that the
   app will contact a public service.
2. The server reads the remote data through one small, testable fetcher
   seam (no scattered `urllib` calls). Tests use a fake fetcher and never
   touch the network.
3. A single bounded request: explicit timeout, maximum record count,
   maximum response bytes, and no redirects to private addresses.
4. The response goes through the same mapper and the same cached CSV
   artifact path as the offline import; nothing bypasses the artifact.
5. No API key is required for the first connector. If one is ever needed,
   it stays in the user's environment or settings, never in a file or
   log.
6. The Tauri CSP and any allowlist change in the same commit, with a
   contract test pinning the allowed host.
7. Documentation states the remote source, its terms, and the rate
   limit the app respects.

Until those rules are approved and met, the answer to "live fetch" is
the offline import with a local dump.
