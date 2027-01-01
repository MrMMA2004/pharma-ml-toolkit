# BACKEND_FRONTEND_ARCHITECTURE — part23 §9.3 (the architecture layer doc)

Created round 406 (the 199th recorded run — MASTER_PROMPT part23 Stage E,
the documentation-reconciliation round). This document names the
repository's runtime layers, their boundaries, and the contracts between
them. The per-capability route-level mapping lives in
`docs/QA/BACKEND_FRONTEND_TRACEABILITY.md` (the §9.1 matrix); this is the
structural view above it.

## The layers (runtime order)

```
┌──────────────────────────────────────────────────────────────────────┐
│ 1. Scientific engines      pharma-ml-toolkit/src/pharmaml/{ml,dl,    │
│                            chem,docking,pkpd,md,viz,data}/           │
│                            Pure Python science. No GUI, no HTTP.     │
├──────────────────────────────────────────────────────────────────────┤
│ 2. FastAPI service         src/pharmaml/api/ — routes/ (the         │
│                            per-workspace REST surface), server.py    │
│                            (uvicorn sidecar), security.py (the       │
│                            trusted-origin/CORS/session-token         │
│                            policy), ml_reports.py (the PDF lane).    │
│                            Pydantic schemas per route.              │
├──────────────────────────────────────────────────────────────────────┤
│ 3. The exported contract   contracts/openapi.json + the generated    │
│                            TypeScript api.d.ts — drift-guarded       │
│                            (regenerate: npm run generate:types).     │
├──────────────────────────────────────────────────────────────────────┤
│ 4. Studio frontend         pharma-ml-toolkit/frontend/ — Vite +      │
│                            React + TS: services/ (the typed API      │
│                            client), hooks/, components/, app/ (the   │
│                            nine workspaces behind the StartupGate).  │
├──────────────────────────────────────────────────────────────────────┤
│ 5. Tauri/Rust host         src-tauri/ — backend_manager.rs (the      │
│                            sidecar supervisor: D-11 job object,      │
│                            D-12 restart), commands.rs (the two       │
│                            protected IPC bridges), security.rs       │
│                            (loopback/token contract). No science.    │
├──────────────────────────────────────────────────────────────────────┤
│ 6. Packaging               packaging/ — PyInstaller sidecar spec,    │
│                            windows/ (NSIS + WiX + version_info),     │
│                            sbom/ (CycloneDX). The EXE/MSI lane.      │
└──────────────────────────────────────────────────────────────────────┘
   Separately, at the repository root: the Next.js Web Console (src/,
   the download/QA dashboard — NOT the desktop frontend) and the agent
   skill layer (AGENTS.md, skills/, .agents/skills/ — part23 §8).
```

## The contracts between layers

- **Engines → service**: plain Python imports; the route layer owns
  request validation (Pydantic) and response shaping. The parallelism
  policy is centralized in `pharmaml.ml.parallelism` (part23 Stage A).
- **Service → frontend**: the exported OpenAPI contract is the ONLY
  truth; the generated `api.d.ts` must never be hand-edited (the
  contract-drift gate enforces it).
- **Frontend → host**: the Studio GUI runs in the Tauri WebView and
  talks to the sidecar over the loopback HTTP origin with the
  session-token headers (security.py's trusted-origin policy); the two
  IPC bridges in commands.rs are the only privileged channels.
- **Artifact integrity**: every downloadable artifact carries the
  SHA-256 digest headers (`X-Artifact-SHA256`, ETag) that the frontend
  verifies against its own hash of the received bytes (part23 Stage A's
  RC-4 fix; the expose-headers CORS contract).
- **Web Console → toolkit**: the root dashboard reads the shipped-zip
  facts (size/sha/version, the file-census pins) from the release homes
  and the version carriers — never by importing toolkit code.

## Boundaries (the rules that keep the layers honest)

1. No GUI logic in the engines; no scientific logic in the Rust host.
2. The frontend never fabricates numbers a route did not return
   (the SuggestedValueInput/range-mirror contract, part23 Stage D).
3. The root Next.js app and the desktop application are SEPARATE
   applications with separate builds; the only shared artifacts are the
   documented version/stat carriers (AGENTS.md §scopes).
4. The legacy quarantine (`legacy/`) is retired code kept for history —
   never imported by the live tree (`tests/test_legacy_retirement.py`).
5. The skill layers (skills/, .agents/skills/) are agent-facing
   documentation/tooling — never shipped in release zips, never imported
   by application code.

## r412 note (part25 Phase 1)

The end-to-end lane-level trace (UI → typed client → route → domain →
JobManager → artifact → export, with verified file:line evidence) now
lives in `DATA_FLOW.md` (same directory). The drift guards named under
"The contracts between layers" were re-run green at r412 (14/14, rc=0).
