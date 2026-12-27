# Backend Semantic Review Protocol

**Scope:** every Python source file under pharma-ml-toolkit/src/pharmaml/  
**Pinned baseline:** audit branch commit recorded in backend-semantic-review-ledger.json  
**Expected inventory:** 408 Python files at the pinned baseline

## Purpose

This protocol separates syntactic/importability checks from semantic correctness. AST parsing, import tests, code coverage, and a frozen-module probe are useful evidence, but none proves that every function, branch, scientific calculation, state transition, or error path is correct.

The JSON ledger is the authoritative per-file review record. Every entry pins the Git blob SHA of the content being reviewed. A changed blob SHA invalidates the previous review status and returns the file to not_reviewed.

## Status definitions

- **not_reviewed**: no semantic line-by-line review has been completed.
- **in_progress**: a reviewer is actively reviewing the pinned blob; completed line ranges and interim findings may be recorded.
- **reviewed_no_findings**: every physical source line has been examined; no unresolved semantic defect remains; the completed ranges and evidence are recorded.
- **reviewed_findings**: every physical source line has been examined and one or more findings are recorded. Each finding must have a severity, exact source line(s), impact, reproduction or reasoning, and a linked regression/acceptance test. This status is not a pass by itself.

Do not mark a file reviewed because it parses, imports, has tests, has high coverage, or resembles a known implementation.

## Required line-by-line review

For each file, record non-overlapping reviewed_line_ranges that cover every physical line from line 1 through the final line, including blank lines and comments. Review imports and module initialization as well as every function, class, method, branch, exception handler, and cleanup block. Follow calls into dependent modules whenever local reasoning does not establish a contract.

Use the following checklist. Mark a dimension as not applicable only with a short reason.

1. **Control flow and state:** valid state transitions, invariants, early returns, cancellation points, retries, partial failures, idempotency, and cleanup on every exit path.
2. **Inputs and boundaries:** types, missing/null values, empty collections, NaN/Inf, malformed structures, oversized data, untrusted paths, boundary values, and domain-specific validation.
3. **Scientific correctness:** formula derivation, units, parameter meaning, assumptions, sign conventions, time bases, numerical conditioning, convergence, tolerance, rounding, independent reference calculations, and deterministic seeds.
4. **Scientific data integrity:** molecule/row alignment, invalid-item accounting, duplicate handling, feature/target separation, leakage controls, split strategy, label encoding, provenance, and honest partial-result semantics.
5. **Concurrency:** multiprocessing spawn safety on Windows, worker ownership, shared state, locks, thread safety, cancellation races, timeout behavior, deadlock risks, and bounded queues.
6. **Persistence and filesystem:** transaction boundaries, schema migrations, foreign keys, rollback, path containment, atomic writes, stale temporary files, file-vault integrity, and recovery after interruption.
7. **Security:** authentication/authorization boundaries, loopback and origin checks, path traversal, unsafe deserialization, command construction, secret exposure, and error-message redaction.
8. **Resources:** asymptotic complexity, memory bounds, CPU/GPU behavior, temporary allocations, file descriptors, subprocess lifecycle, resource release, and long-running stability.
9. **Contracts and consumers:** request/response schema, HTTP status semantics, serialization, OpenAPI parity, frontend service-client use, actual workspace/stage consumer, and capability-registry status.
10. **Windows distribution:** PyInstaller hidden imports, dynamic imports, runtime DLLs, package data, executable lookup, environment paths, writable user-data location, and installed-MSI behavior.

## Required evidence per finding

Each finding must include:

- stable finding ID;
- severity (blocker, critical, high, medium, low);
- file path and exact line range;
- a concise description of the defect or risk;
- a concrete impact on users, scientific results, security, or stability;
- a minimal reproduction, counterexample, or independent derivation;
- a regression test or an explicit reason why a test cannot be automated;
- the API route, workflow stage, and capability-registry entry affected, when applicable;
- whether the issue is fixed, open, or accepted with documented rationale.

Do not report speculative defects as confirmed. Distinguish observed failures from untested risks.

## Review order

Review in dependency/risk order, but retain coverage of all 408 files:

1. API startup, security, job/event lifecycle, process supervision, persistence, stores, file vault, and serialization.
2. API route modules and their request/response contracts.
3. workflow engines/runners, dataset handling, preprocessing, model training, validation, and evaluation.
4. domain engines: cheminformatics, docking, PK/PD, molecular dynamics, generative chemistry, bacteriology/AMR, visualization, and statistics.
5. shared utilities, compatibility adapters, registries, reporting, plotting, and package initializers.

## Completion gate

The semantic-review gate is complete only when:

- all 408 manifest entries are still SHA-matched to the reviewed source;
- every file is reviewed_no_findings or reviewed_findings;
- each entry's reviewed line ranges cover all lines without gaps;
- no blocker/critical/high finding remains open;
- every accepted medium/low finding has a recorded rationale;
- new/changed code has regression tests;
- scientific computations have independent reference or invariant tests where a reference is feasible;
- the installed Windows acceptance workflow is green for the same commit.

This ledger is a tracker, not evidence that the reviews have already happened. At creation, all entries intentionally start as not_reviewed.
