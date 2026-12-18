#!/usr/bin/env python3
"""R466 directive-round-two splitter B: cli.py (4,101 lines) ->
cli_commands.py (the 60 command bodies + their private helpers + the
generative const, lines 1331-3987 verbatim) + cli.py (the argparse
builder, the _HANDLERS dispatch table, the console-error filter and
main(), keeping the pyproject console-script entry `pharmaml.cli:main`).

The wiring audit showed _build_parser references zero command names
(pure argparse) and the tail references zero command-block helpers —
so the cut is a clean seam: cli.py imports the _cmd_* names from
cli_commands for _HANDLERS, everything else moves verbatim."""
from __future__ import annotations

import re
import sys
from pathlib import Path

SRC = Path("/home/z/my-project/pharma-ml-toolkit/src/pharmaml/cli.py")
CMDS = SRC.parent / "cli_commands.py"

# 1-indexed line numbers of the seam, from the survey:
# 1-61    : docstring + imports + _LOG
# 62-1330 : _build_parser
# 1331-3987 : command bodies + _GENERATIVE_SMILES_COLUMNS
# 3988-4101 : _HANDLERS + _NoConsoleCliError + _attach + main + guard


def main() -> int:
    lines = SRC.read_text().splitlines(keepends=True)
    assert len(lines) == 4101, f"line census drift: {len(lines)}"
    # sanity: the seam lines are what the survey said
    assert lines[61].startswith("def _build_parser("), lines[61]
    assert lines[1330].startswith("def _cmd_models("), lines[1330]
    assert lines[3987].startswith("_HANDLERS = {"), lines[3987]

    header = "".join(lines[:62])          # through 'def _build_parser(' line
    parser_body = "".join(lines[62:1330])  # parser body up to _cmd_models
    commands = "".join(lines[1330:3987])   # command bodies + const
    tail = "".join(lines[3987:])           # _HANDLERS onward

    # names in the commands block that _HANDLERS/main reference:
    cmd_names = sorted(set(re.findall(r"^def (\w+)\(", commands, re.M)))
    handlers_refs = sorted(set(re.findall(r"(?<![\w.])(_[a-z]\w*)\(", tail)))
    imported = [n for n in cmd_names if n in handlers_refs]
    missing = [n for n in handlers_refs if n not in cmd_names]
    # _build_parser/_attach/_HANDLERS live in cli.py itself:
    missing = [n for n in missing if not n.startswith("_attach") and n != "_build_parser"]
    if missing:
        return SystemExit(f"SEAM FAIL: tail references unknown {missing}")

    # ---- cli_commands.py ----
    cmd_doc = '"""Command bodies for the pharmaml CLI (the r466 split).\n\nThe 4,101-line cli.py monolith split along its natural seam: this\nmodule carries the ``_cmd_*`` handler bodies and their private helpers\n(``_load_cli_dataset``, ``_train_figure_bundle``, the generative seed\nplumbing ...); :mod:`pharmaml.cli` keeps the argparse builder, the\n``_HANDLERS`` dispatch table and ``main()`` (the console-script entry).\n"""\n\n'
    imports = """from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path
from typing import Any

from pharmaml.logger import get_logger

_LOG = get_logger("cli")


"""
    CMDS.write_text(cmd_doc + imports + commands.rstrip("\n") + "\n")

    # ---- cli.py (parser + dispatch + main) ----
    # the tail's _cmd_* references now import from cli_commands
    imp_block = ("from pharmaml.cli_commands import (\n"
                 + "".join(f"    {n},\n" for n in imported) + ")\n")
    # header ends at the _build_parser def line; insert the import after _LOG
    head_lines = lines[:62]
    log_idx = next(i for i, l in enumerate(head_lines) if l.startswith("_LOG ="))
    new_header = ("".join(head_lines[:log_idx + 1]) + "\n" + imp_block
                  + "\n\n" + "".join(head_lines[log_idx + 1:]))
    SRC.write_text(new_header + parser_body + "\n" + tail.rstrip("\n") + "\n")

    # ---- verification ----
    new_cli = SRC.read_text()
    new_cmds = CMDS.read_text()
    assert parser_body in new_cli, "parser body not verbatim in new cli.py"
    assert tail in new_cli, "tail not verbatim in new cli.py"
    assert commands in new_cmds, "commands not verbatim in cli_commands.py"
    print(f"SPLIT OK: cli_commands.py {len(new_cmds.splitlines())} lines; "
          f"cli.py {len(new_cli.splitlines())} lines; "
          f"{len(imported)} handler names imported across the seam")
    return 0


if __name__ == "__main__":
    sys.exit(main())
