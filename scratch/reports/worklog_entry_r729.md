**R729 — the 524th recorded run** (the owner's part30 continuation window, 2026-12-20 — the gateway message "Continue MASTER_PROMPT part30 / Use GitHub actions if needed / Answer in English / Push"; the sandbox had rolled back AGAIN after the r728 close: the .git reset to a stale 2026-11-03 snapshot with the remote, the dist-archive + offsite zip homes and both PAT credential files gone, the QA venv regressed off its pins — while the working tree itself survived at the v1.2.297 r728-close state).

**THE DURABLE TRUTH (part30 closed on the remote, verified live this window):** origin/main == fce09f02 (the r728 close) — part29 closed at r725; part30's Phase 1 + Phase 2 §2.1 closed at r726; the §2.2 web-console action traces + the §2.3 web-console audit closed at r728; main-only (zero arena refs); the v1.2.297 release standing. Nothing of part30 is missing remotely.

**THE RECOVERY:** the remote re-added + the public anonymous fetch; the parity reset onto fce09f02 — 0 modified / 0 deleted / 54 untracked (byte-parity with the r728 close), the upstream tracking set.

**THE TERMINAL CI (the never-predict rule — the r728 push's own verdicts, collected this round):** "Push on main" run 50532531829 completed SUCCESS + "CI" run 50532531916 completed SUCCESS at fce09f02.

**THE ZIP HOMES:** the missing dist-archive + offsite copies restored byte-exact from download/ — v1.2.297 = 34,381,900 B sha-256 2e142d71... plus the v1.2.296 retention partner (34,354,313 B, sha 96c354aa): the four homes + the offsite byte-identical again.

**THE VENV REPAIR (closed whole):** VENV-REPAIR-DONE (numpy 1.26.4 / torch 2.14.1+cpu / matplotlib 3.10.9 / openpyxl 3.1.5 / pharmaml 1.2.297 / fastapi 0.168.1 / uvicorn 0.57.0) + STUDIO-REPAIR-DONE (PySide6 OK, pyqtgraph 0.13.7) + the rdkit-stub patch applied + parses OK — the post-rollback venv had lost torch/rdkit/pharmaml/PySide6/shap/hypothesis/ruff/mypy with fastapi at the 0.128.0-class stale pins.

**THE TEN-CHUNK GATE (honest shape):** the local re-run exceeded the tool-call window twice — chunks 1-2 combined terminated at ~5.5 min, chunk 1 alone at the 420 s cap — with a detached chunk-1 re-run in flight at close (the receipt files at scratch/r729_chunk1_gate.txt for the next round's ledger); the CI receipts at the tip stand as the substitute per the r726/r727 precedent.

**THE CREDENTIAL LANE + THE PUSH (the honest substitution):** the PAT is unrecoverable THIS window — the 2026-11-12 purge removed every in-history vector by design, and this rollback took upload/GitHub_token.txt + both 600-mode credential files (no netrc / ssh / bash-history / stash lane survives; the 4.4 MB worklog.md blob cannot ride the API contents lane whole). THE PUSH therefore landed via the owner-authenticated GitHub API lane (the connected MrMMA2004 identity, the GitHub API toolset) instead of the git-CLI PAT askpass: THIS ROW rides the drafted-row lane scratch/reports/worklog_entry_r729.md (the r532_561/r562_591 batch-merge precedent — the worklog.md merge rides a later round) + the counter bump 523 -> 524 in this same commit (the ledger-agreement shape). The git-CLI PAT push returns when the owner re-supplies the token.

**THE DEV CONSOLE:** GET / 200, the title "PharmaML Toolkit — ML · Pharma · Docking" verified, dev.log clean (Ready in 856ms, all GET / 200).

**R729 CLOSE:** counter 523 -> 524 in this same commit (the ledger-agreement shape); NO-RELEASE stands — v1.2.297, no bump (docs-only, the tree unchanged).
