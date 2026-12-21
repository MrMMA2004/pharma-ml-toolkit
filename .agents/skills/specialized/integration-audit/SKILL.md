---
name: integration-audit
description: "Use when tracing frontend/backend connectivity, API contracts, authentication, WebSocket events, persistence, background jobs, or workflow execution in PharmaML Studio and the root web console. Covers end-to-end feature flow and broken connections. Do not use as a substitute for a full security review or a focused unit fix."
license: MIT
compatibility: "PharmaML repository; Python 3.10+; uses repository tools and optional science dependencies"
metadata:
  source: pharma-ml-custom
  category: specialized
  version: "1.0.0"
  owner: pharma-ml-engineering
---

# Integration Audit

An integration exists only when the request path, contract, auth, and result
handling all connect and have test evidence.

## Scope

- Backend app factory and routes: `pharma-ml-toolkit/src/pharmaml/api/__init__.py`,
  `api/routes/*.py`, `api/security.py`, `api/events.py`, `api/jobs.py`.
- Frontend clients: `pharma-ml-toolkit/frontend/src/services/**/client.ts`,
  API startup gate, WebSocket client, table/artifact exports.
- Tauri host: `src-tauri/src/backend_manager.rs`, `commands.rs`, `security.rs`.
- Root web console: `src/`, API route handlers if present, Prisma schema.
- Tests: `pharma-ml-toolkit/tests/api/`, `frontend/src/**/__tests__/`,
  `frontend/scripts/qa-smoke.mjs`.

## Procedure

1. Pick one feature and trace it from UI action to service call, backend route,
   validation schema, service/domain function, store/persistence, and response.
2. Run
   `python3 .agents/skills/specialized/integration-audit/scripts/route_inventory.py`
   to list backend routes and frontend `/api/` string references.
3. For every endpoint, check: route prefix, method, required headers
   (`X-Session-Token` or documented dev token), request/response type, error
   handling, and a test that calls it.
4. For WebSocket flows, check `/api/v1/events`, token handling, reconnect, and
   job progress/cancel handling. Use `pharma-ml-toolkit/frontend/scripts/qa-smoke.mjs`
   when browser evidence is required.
5. Check persisted artifacts, ownership (`workflow` provenance), and job state
   after backend restart.
6. Record broken or missing connections with exact file paths and line-level
   symbols. Never mark an integration healthy because both sides have code.

## Required Output

- Integration inventory table: feature -> UI -> client -> endpoint -> handler
  -> test.
- Endpoint mapping with matched/unmatched route references.
- Broken connection report with reproduction steps.
- Missing functionality and integration test coverage gaps.

## Verification

- Route inventory script runs cleanly.
- Each healthy claim cites a passing focused test or a fresh live check.
- Each broken claim includes a minimal reproduction or failing command.
