# Pending ledger correction — recorded 2026-11-29 00:5x +08:00 (tick of job 533878)

This session (trace 1a222ec2df086d09 / cron loop 202611290030) performed the
housekeeping drill in observation mode because a concurrent agent loop session
was actively committing r384 and implementing GEN-4 while this session ran.
Findings verified TRUE at the r384 fixed point (commit 671684ff, pushed):

1. ZIP SIZE TYPO (cosmetic, 1 byte): the committed r384 worklog entry and
   scratch/data/100runs-counter.json both claim the v1.2.256 zip is 28,486,622 B.
   The true byte count, verified with stat across ALL SIX homes + offsite,
   is 28,486,621 B. The sha-256 (1f70aa7b2fcdbf27497f3fa2803a45e5b4308b769f
   eb2426af1909e7895fe9f6) is correct as claimed. The next close-out that
   touches worklog.md + counter should carry this correction
   (28,486,622 -> 28,486,621) rather than amending r384 mid-flight.
2. OFFSITE COUNT: already correct in the committed note (28 zips verified).
3. ROOT dist-archive/ HOME: was wiped by the sandbox recycle after the r384
   ship; refilled this session from download/ and verified sha256-identical
   across all six homes + offsite (1f70aa7b2fcdbf27..., 28,486,621 B each).
4. CENSUS/COLLECTION deltas seen mid-flight (8,514 collected, 618,531 lines)
   were contamination from the concurrent GEN-4 work-in-progress, NOT errors
   in the committed r384 pins; do not re-true pins from those readings.
5. ZAP run 46038496882 re-polled live via the GitHub API this session:
   penetration-test run #8, status completed / conclusion cancelled,
   unchanged. Deep scan stays on the Monday 2026-11-30 slot.

Environment restored this session: venv repaired (VENV-REPAIR-DONE +
STUDIO-REPAIR-DONE, pharmaml 1.2.256 editable), root node_modules refilled
(bun install, next binary restored), dev daemon standing at http://localhost:3000
(GET / 200). PAT validated live (HTTP 200, never printed).
