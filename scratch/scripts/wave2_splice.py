#!/usr/bin/env python3
"""wave2 splice — append the six new top-level branches (r577-r582) to
the dictionary tails (en.ts before '} as const;', fa.ts before the final
'};') and the auditTrail nested key-append (the two placeholders into
systemLedger.auditTrail). Dry-run by default, --write to apply."""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project")
EN = ROOT / "pharma-ml-toolkit/frontend/src/services/i18n/en.ts"
FA = ROOT / "pharma-ml-toolkit/frontend/src/services/i18n/fa.ts"
STAGE = ROOT / "scratch"

NEW_BRANCHES = {
    "wave2_r577": "workflowArtifactsCard",
    "wave2_r578": "modelRegistry",
    "wave2_r579": "runLineage",
    "wave2_r580": "chartChrome",
    "wave2_r581": "demoDataSection",
    "wave2_r582": "dataQualityCard+gridBoxViewer",
}


def branch_keys(block: str) -> list[str]:
    return re.findall(r"^    ([a-zA-Z0-9_]+):", block, re.M)


def top_keys(text: str) -> set[str]:
    return set(re.findall(r"^  ([a-zA-Z0-9_]+): \{", text, re.M))


def main() -> int:
    do_write = "--write" in sys.argv
    en_text = EN.read_text()
    fa_text = FA.read_text()

    # collect the branch blocks (the file content minus trailing blanks)
    en_blocks: list[str] = []
    fa_blocks: list[str] = []
    for lane in NEW_BRANCHES:
        eb = (STAGE / lane / "en_branch.txt").read_text().rstrip() + "\n"
        fb = (STAGE / lane / "fa_branch.txt").read_text().rstrip() + "\n"
        en_blocks.append(eb)
        fa_blocks.append(fb)
        # r582 stages TWO branches in one file — split on the top-level
        # key boundaries

    # the r582 file carries two top-level branches — split them
    def split_branches(text: str) -> list[tuple[str, str]]:
        """Return [(branchName, fullBlockWithJSDoc)] for a staged file."""
        out: list[tuple[str, str]] = []
        # find the top-level key lines
        key_lines = [(m.start(), m.group(1)) for m in re.finditer(r"^  ([a-zA-Z0-9_]+): \{$", text, re.M)]
        for idx, (pos, name) in enumerate(key_lines):
            # the block starts at the JSDoc '/' before pos (or pos itself)
            start = text.rfind("/**", 0, pos)
            if start == -1 or text[start:pos].strip(" \n/*").count("*/") == 0:
                start = pos
            end = key_lines[idx + 1][0] if idx + 1 < len(key_lines) else len(text)
            # trim the next block's JSDoc off the end
            nxt_jsdoc = text.rfind("/**", 0, end)
            if nxt_jsdoc != -1 and nxt_jsdoc > pos:
                end = nxt_jsdoc
            out.append((name, text[start:end].rstrip() + "\n"))
        return out

    for name, block in split_branches(en_blocks.pop()):  # r582 en
        en_blocks.append(block)
    for name, block in split_branches(fa_blocks.pop()):  # r582 fa
        fa_blocks.append(block)

    # sanity: every block's top-level keys are new + unique
    en_top = top_keys(en_text)
    fa_top = top_keys(fa_text)
    staged_keys: dict[str, list[str]] = {}
    for block in en_blocks:
        m = re.search(r"^  ([a-zA-Z0-9_]+): \{", block, re.M)
        name = m.group(1)
        assert name not in en_top and name not in staged_keys, f"duplicate branch {name}"
        staged_keys[name] = branch_keys(block)
    for block in fa_blocks:
        m = re.search(r"^  ([a-zA-Z0-9_]+): \{", block, re.M)
        name = m.group(1)
        assert name in staged_keys, f"fa branch {name} without en twin"
        assert branch_keys(block) == staged_keys[name], f"en/fa key mismatch on {name}"
    total = sum(len(v) for v in staged_keys.values())
    print(f"new branches: {sorted(staged_keys)}  total keys: {total}")

    # the auditTrail nested key-append (the wave-1 parser form)
    ak = (STAGE / "wave2_r582" / "en_keys.txt").read_text()
    fk = (STAGE / "wave2_r582" / "fa_keys.txt").read_text()
    en_append = [l for l in ak.splitlines() if re.match(r"^    [a-zA-Z0-9_]+:", l)]
    fa_append = [l for l in fk.splitlines() if re.match(r"^    [a-zA-Z0-9_]+:", l)]
    en_names = [re.match(r"^    (\w+):", l).group(1) for l in en_append]
    fa_names = [re.match(r"^    (\w+):", l).group(1) for l in fa_append]
    assert en_names == fa_names, "audit key mismatch"
    print(f"auditTrail append: {len(en_append)} keys")

    if not do_write:
        print("CHECK OK (dry run)")
        return 0

    # 1) append the new branches to the dictionary tails
    for text, blocks, closer in ((en_text, en_blocks, "} as const;"), (fa_text, fa_blocks, "} as const;")):
        pass  # fa.ts's closer differs — handle per-file below

    # en.ts: insert before the final '} as const;'
    idx = en_text.rfind("} as const;")
    assert idx != -1
    insert = "\n" + "\n".join(b.rstrip() for b in en_blocks) + "\n"
    new_en = en_text[:idx] + insert + en_text[idx:]
    EN.write_text(new_en)

    # fa.ts: insert before the final '};'
    idx = fa_text.rfind("\n};")
    assert idx != -1
    insert = "\n" + "\n".join(b.rstrip() for b in fa_blocks) + "\n"
    new_fa = fa_text[:idx] + "\n" + "\n".join(b.rstrip() for b in fa_blocks) + "\n" + fa_text[idx:]
    FA.write_text(new_fa)

    # 2) the auditTrail nested splice (both files): find 'auditTrail: {'
    # and insert the two keys before its closing '  },' at 4-space depth
    for path, keys in ((EN, en_append), (FA, fa_append)):
        text = path.read_text()
        m = re.search(r"^    auditTrail: \{$", text, re.M)
        assert m, f"auditTrail sub-branch not found in {path.name}"
        # find its closer: the line '    },' after the opener
        after = text[m.end():]
        close = re.search(r"^    \},$", after, re.M)
        assert close, f"auditTrail closer not found in {path.name}"
        insert_at = m.end() + close.start()
        block = "\n".join(keys) + "\n"
        new = text[:insert_at] + block + text[insert_at:]
        path.write_text(new)
    print("wave2 splice applied: 7 new branches + the auditTrail append")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
