#!/usr/bin/env python3
"""r449 worklog surgery: (1) relocate R447's orphaned closing anchor from EOF
to its home position (between R447's entry and R448's header — the R448 splice
went before the standing anchor instead of after it); (2) insert the R449 entry
(the 245th recorded run: the twentieth-rollback recovery + R448's post-close CI
verification) before R448's closing anchor, ending with R449's own anchor."""
from pathlib import Path

WL = Path("/home/z/my-project/worklog.md")
R447_ANCHOR = "The counter moves 242 → **243** at this close."
R448_ANCHOR = "The counter moves 243 → **244** at this close."
R449_ANCHOR = "The counter moves 244 → **245** at this close."
R448_HDR = "**R448 — the 244th recorded run"

ENTRY = """**R449 — the 245th recorded run (the standing "Continue MASTER_PROMPT part27 / Answer in English / Push" directive — the twelfth delivery, trace 1a25594a20a4c4b5 riding the eleven prior; the round is the TWENTIETH sandbox rollback recovery + R448's post-close CI verification pass, the r433 precedent shape — the rollback hit POST-CLOSE, so the recovery is the round's whole lane and no migration opens; the NO-RELEASE rule stands at v1.2.296, no re-ship — the toolkit tree untouched, the r305 no-tree-change rule):**

**THE ARRIVAL**: the directive arrived at the closed R448 (the eleventh delivery's Generative migration — origin/main `d3abc39c`, counter 244) with the sandbox ROLLED BACK for the twentieth time: `.git` reverted to the round-186 terminal (`2eb0ede` + the platform's UUID commit), the origin remote + `.credentials/` + `/tmp` wiped (the healer's state with it), the venv stripped of torch/pharmaml/rdkit, the repo-root `dist-archive/` + the offsite home gone — but the working tree itself carried the full R448 state intact (the class touches `.git` + home-adjacent state, never the working tree).

**THE RECOVERY (the r306/r433 recipe)**: the PAT re-spliced disk-only from `upload/GitHub_token.txt` (93 chars, `github_pat_` prefix, charset-validated, API-verified HTTP 200 login MrMMA2004, 600-mode at `.credentials/github_pat` — never printed; `scratch/scripts/pat_recover_r448.py` the masked drill with the r333 PDF splice as fallback); the remote re-added token-free; the fetch 842 commits / ~1.6 GiB (the first attempt's 120s tool-window timeout left a resumable temp pack — the detached relaunch completed clean); **the tree verified against the durable terminal: `reset --mixed` onto `d3abc39c` found the working tree BYTE-IDENTICAL to origin/main across every tracked path — zero modified, zero deleted** (the first fully-clean post-rollback tree in the rollback history — nothing to absorb, nothing to correct); the ghost set swept (the r432-named `scratch/ml-codes-extract/`, the corrupted ghost `pharma-ml-toolkit/.github/` carrying the `branches: ain]` display-eaten ci.yml — the r446-documented artifact class, the REAL workflows stand at the repo root, and the old-version zip resurrections v1.2.103/105/106/294/295 swept from the homes per the ship ritual's standing policy; the evidence pngs + the Dec-6 `playground.py` pair stand tolerated untracked — six closes saw them and didn't adopt them); the upstream re-wired (main → origin/main); `core.fileMode=false` re-set (the r446 class).

**THE HOMES**: the repo-root `dist-archive/` + the offsite home `/home/z/pharma-ml-toolkit-zips/` restored from the byte-exact survivors — all SIX homes re-verified byte-identical `da11888a879bad6a…` / 32,075,079 B / 1,843 entries + the testzip spot-check OK at the offsite; the offsite design canvas restored `417bd670d3f86ada…` (19,899,234 B).

**THE ENVIRONMENT**: the venv repaired by the standing drill — VENV-REPAIR-DONE numpy 1.26.4 / torch 2.14.1+cpu / pharmaml 1.2.296 editable / the full import surface + the Studio GUI stack (PySide6 OK, pyqtgraph 0.13.7, the EGL stub + rdkit-stub patches applied); the dev daemon recovered WITHOUT a cycle — the arrival probe's 000 was the cold-compile window, not the janitor class (the 1.4 GiB compile + the postcss child completed on their own; GET / → 200 in 0.27s, one stack); **the healer re-armed** (`scratch/scripts/dev_healer.py`, pid 2444, 10s probes, heals=0 — the R447 standing equipment back on duty; the `/tmp` wipe took its state file, so the heal count restarts at zero).

**THE VERIFICATION (the records-at-next-touch duty)**: R448's push CI verified green at `d3abc39c` FIRST-POLL — [48047185140] CI + [48047184273] Push on main, both completed/success (`scratch/scripts/ci_poll_r448.py`, the full-40-char-sha filter — the r446 lesson); the r446-pattern chain now runs unbroken five terminals deep (309494dc → 6e701b5f → dd92ba20 → the R448 trio 0cbcbaae/a967009c/d3abc39c).

**THE COUNTER-ANCHOR TRUE-UP**: the R448 insertion had left R447's closing anchor orphaned at EOF (the splice went before the standing anchor instead of after it); the anchor line moved home between R447's entry and R448's header — the anchors now ascend cleanly to this round's own.

**NOT DONE / HONEST LEDGER**: part27 Phase 5's exit gate stays **OPEN** — five workspaces still to migrate onto the shell, **Docking first at the next delivery** (the 5,450-line DockingPage is the biggest yet: ~12 shipped StageHeader sections against the r442 draft registry's nine stages — Ligands/Prepare Ligands/Receptor/Binding Site/Grid/Select Engine/Dock/Poses/Interactions/Export plus the page's extra surface; the fork-truing, the carries, the plumbing suite, the census, the gates, and the re-ship each per the r444–r448 discipline; then MD, Datasets, Visualization, Introduction — each its own round per the pilot-first rule), then the exit-gate verification (keyboard/touch/screen-reader passes over the full surface); the Phase-4 queue stands (the register lanes, the other route families, the infrastructure extraction); part27 Phases 6–17 queue; Figma editing BLOCKED (View seat, no exact source URL — the plugin markers ride the standing directive with no concrete asset); the installed-app dimensions of part26 R05/R06/R13/R22 NOT TESTED until a real Windows machine; signing BLOCKED; F-356-02 OPEN. This round's capacity went whole to the recovery + the verification — the honest scope at this arrival, the r433 precedent; the Docking lane opens with a full window. The CI dispatched by this round's push records at the next touch.

"""


def main() -> int:
    lines = WL.read_text().splitlines(keepends=True)
    # 1. strip the orphaned R447 anchor (blank + anchor) at EOF
    tail = "".join(lines[-3:])
    if R447_ANCHOR not in tail:
        print("FAIL: R447 anchor not at EOF as expected")
        return 2
    while lines and (not lines[-1].strip() or lines[-1].startswith(R447_ANCHOR)):
        lines.pop()
    out = []
    inserted_r447 = False
    for ln in lines:
        if ln.startswith(R448_HDR) and not inserted_r447:
            out.append(R447_ANCHOR + "\n")
            out.append("\n")
            inserted_r447 = True
        out.append(ln)
    if not inserted_r447:
        print("FAIL: R448 header never found")
        return 2
    if not lines[-1].startswith(R448_ANCHOR):
        print("FAIL: after stripping, the file does not end with R448's anchor")
        return 2
    # the clean ascending pattern: R449's entry APPENDS AFTER R448's anchor
    out.append("\n")
    out.append(ENTRY)
    out.append(R449_ANCHOR + "\n")
    WL.write_text("".join(out))
    # verify
    txt = WL.read_text()
    assert txt.count(R447_ANCHOR) == 1, "R447 anchor count"
    assert txt.count(R448_ANCHOR) == 1, "R448 anchor count"
    assert txt.count(R449_ANCHOR) == 1, "R449 anchor count"
    assert R447_ANCHOR in txt.split(R448_HDR)[0], "R447 anchor before R448 header"
    assert txt.rstrip().endswith(R449_ANCHOR), "file ends with R449 anchor"
    print("OK: anchor trued + R449 entry appended after R448's anchor; EOF = the 244->245 anchor")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
