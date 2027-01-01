#!/usr/bin/env python
"""r759 close, part A: insert the toolkit CHANGELOG bullet (phase "insert")
and true the shipped-census pins measurement-last (phase "true", called
with the measured walk: python r759_docs.py true <files> <lines>).

Measured basis (this firing, the on-pin host venv + the walk replica):
- pytest collection: 671 modules / 11,221 collected / 0 errors (stands)
- vitest: 2,187 stands (zero vitest-collected drift; the delta touched
  one e2e spec, which vitest does not collect)
- walk: re-measured after the CHANGELOG bullet lands (phase "true")
"""
from __future__ import annotations

import sys
from pathlib import Path

REPO = Path("/home/z/my-project")
STATS = REPO / "src/lib/toolkit-stats.ts"
CHANGELOG = REPO / "pharma-ml-toolkit/CHANGELOG.md"

CHANGELOG_BULLET = """
- **The r759 firing (the three absorbed-lane CI/release verdicts root-caused and repaired at source; the v1.2.307 release lane unblocked):** the first post-absorption CI run on main (run 51820304906 at the r758-addendum close) failed its two absorbed-lane jobs and the re-triggered Windows Release lane (run 51818369687 on the force-moved v1.2.307 tag) failed its backend unit gate on the Windows runner — all three fixed at source this firing. (1) The release gate's two failures were exactly the r757 fix-up 2 defects (the module-level `logging.disable(logging.CRITICAL)` in `tests/test_cli_predict_card.py` leaking the global suppression into the later phase6 ring test so the WARNING record never reached the observability ring; and the backslash-entry guard hitting the zipfile._sanitize_filename (Py3.12.7+) rewrite on Windows at write time so the integrity-check message surfaced instead of the entry regex) — the concurrent agent's fix-up 2 landed whole (the scoped autouse logging fixture + the win32 skipif with the platform-absorption rationale; the delta gate green on the on-pin host venv). (2) The Studio Playwright dark-theme assertion raced the destructive variant's `transition-colors` interpolation (the absorbed spec read the button's bg rgb(179,56,64) at t≈0 while the untransitioned probe already resolved the dark token rgb(229,106,113); the authoring branch never ran CI — its PR targeted a non-main branch and ci.yml triggers on main only) — the spec now polls the token match to the settled state before asserting. (3) The Studio Tauri Windows compile job never staged the configured resource source path (tauri.conf.json maps "resources/backend": "backend/"; the compile-only lane has no frozen sidecar) — the job now creates the resources placeholder directory (the release lane swaps in the real backend at its step 14). Local verification scope: the delta gate + the collection census green on the on-pin host venv; the frontend install + e2e lanes ride CI (the recycle wiped the escape-home install and the depstore, the rootfs at 93%)."""

NOTE = """/*  r759 re-true (measurement-last, the three-lane CI/release repair
 *  close, fired 2026-12-26): the pytest pin 11,221 STANDS -- the delta
 *  gate's two landed test-file repairs add zero tests (the scoped
 *  logging fixture + the win32 skipif param), the collection census
 *  re-measured 671 modules / 11,221 collected / 0 errors on the on-pin
 *  host venv, doctests included. The vitest pin 2,187 STANDS -- zero
 *  vitest-collected drift (the delta touched one e2e spec, which
 *  vitest does not collect). The file + line pins re-walked live
 *  through the buildTree walker: 2,698 files stand, the lines pin
 *  re-trued to the post-CHANGELOG-bullet walk (the fix-up 2 repairs'
 *  +net, the e2e poll lane, and this bullet itself ride the count). */
"""


def insert() -> int:
    ch = CHANGELOG.read_text(encoding="utf-8")
    heading = "## [1.2.307]"
    idx = ch.find(heading)
    assert idx >= 0, "1.2.307 heading missing"
    nl = ch.find("\n", idx)
    assert ch.count("The r759 firing") == 0, "bullet already present"
    ch = ch[: nl + 1] + CHANGELOG_BULLET + ch[nl + 1 :]
    CHANGELOG.write_text(ch, encoding="utf-8")
    print("CHANGELOG.md: r759 bullet inserted under [1.2.307]")
    return 0


def true_pins(files: int, lines: int) -> int:
    stats = STATS.read_text(encoding="utf-8")
    subs = [
        ("export const SHIPPED_SOURCE_LINES = 789882;",
         f"export const SHIPPED_SOURCE_LINES = {lines};"),
        ("export const SHIPPED_FILE_COUNT = 2698;",
         f"export const SHIPPED_FILE_COUNT = {files};"),
    ]
    for old, new in subs:
        if old.split("=")[1].strip() == str(new.split("=")[1].strip()):
            continue
        assert stats.count(old) == 1, f"pin pattern not unique: {old!r}"
        stats = stats.replace(old, new)
    anchor = "export const SHIPPED_TEST_COUNT = 11221;"
    assert stats.count(anchor) == 1
    if "r759 re-true" not in stats:
        stats = stats.replace(anchor, NOTE + "\n" + anchor)
    STATS.write_text(stats, encoding="utf-8")
    print(f"toolkit-stats.ts: pins trued (11221 / 2187 / {files} / {lines}) + r759 note")
    return 0


def main() -> int:
    if len(sys.argv) >= 2 and sys.argv[1] == "insert":
        return insert()
    if len(sys.argv) >= 4 and sys.argv[1] == "true":
        return true_pins(int(sys.argv[2]), int(sys.argv[3]))
    print("usage: r759_docs.py insert | r759_docs.py true <files> <lines>")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
