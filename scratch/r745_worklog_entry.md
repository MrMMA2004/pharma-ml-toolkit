## r745 — the dependabot sweep: all five standing dependabot branches absorbed into main (two proposals honestly rejected in the resolutions per the repo's own documented evidence), the lockfiles trued, the Phase 6 Windows release dispatched to CI

The directive's "absorb other branches then delete other branches" applied to
the five dependabot branches that had appeared on the remote since the
morning's fetch: each absorbed by a TRUE merge, each branch then deleted.

* `dependabot/github_actions/minor-and-patch-96004df8d7` — the
  dtolnay/rust-toolchain proposal. Absorbed with the **1.120.0 bump
  rejected in the resolution**: the pin's own comment (and the r705/r725
  repair history) document that 1.120.0 is a nonexistent rust version that
  404s the toolchain download on the runner — the r676/r718 corruption
  class, re-proposed here for the third time. The workflows keep the r394
  @1.92.0 pin (tauri 2.13's MSRV, matching RUST_TOOLCHAIN); YAML re-validated
  after the resolution.
* `dependabot/pip/pharma-ml-toolkit/packaging/windows/minor-and-patch-03a9050b81`
  — tqdm 4.70.2, meeko 0.9.0, fastapi 0.168.3, uvicorn 0.58.0,
  python-multipart 0.0.37 kept; the **scipy 1.18.1 proposal rejected** in
  the resolution (the r718/r719 pip ResolutionImpossible evidence: 1.18.1
  needs numpy>=2.0 against this stack's 1.26.4 — dependabot's third
  re-proposal of the same impossible pin).
* `dependabot/pip/pharma-ml-toolkit/minor-and-patch-777c912663` — tqdm
  4.70.2 kept in requirements.txt; the **ruff 0.17.8 proposal rejected** in
  the resolution (ci.yml line 285 pins ruff==0.17.1 and the pyproject pin
  exists exactly to keep local lint equal to CI — the part30 phase-9 drift
  class; dependabot touched neither ci.yml nor the baseline).
* `dependabot/npm_and_yarn/minor-and-patch-f7fc1808c5` — the root
  web-wrapper group (33 minor-and-patch updates), absorbed as-is; the root
  bun install resolved cleanly (372 packages).
* `dependabot/npm_and_yarn/pharma-ml-toolkit/frontend/minor-and-patch-b348c1ab67`
  — the toolkit frontend group (@radix-ui/react-tabs 1.2.6,
  @playwright/test 1.66.1 + group), absorbed as-is.

The bun locks for both trees were trued to the absorbed groups in a
follow-up commit. Gates on the final state: frontend `tsc --noEmit` exit 0;
the merged feature battery 4 files / 47 tests green (WorkspaceNav.sectionMenu,
WorkflowShell, StatDatasetLane, AdSpaceRequestLane); test_requirements +
test_frontend_services green (26 tests) — the pin-rejection resolutions
carried no drift. The five branches deleted from the remote after the push.

The Phase 6 Windows rebuild (the part33 close-out's last register row that
needs a Windows runner): dispatched via the windows-release.yml
workflow_dispatch on the pushed main — the frozen-backend release gate (the
26-row feature matrix probe), the NSIS EXE + WiX MSI build, and the release
verdict all ride that CI run's own evidence, exactly as REMAINING_GAPS.md
foretold ("the CI Windows Release/Install Smoke lanes must produce that
evidence on the pushed branch").

Counter 540 → 541.
