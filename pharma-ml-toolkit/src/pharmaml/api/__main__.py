"""``python -m pharmaml.api`` — the WinUI-hostable backend entry."""

from __future__ import annotations

import multiprocessing


def _run() -> None:
    from .server import main

    main()


if __name__ == "__main__":
    # Windows spawn / frozen-app rule: a worker process must never
    # re-enter the server startup.  freeze_support() intercepts the
    # multiprocessing child command line first; the guard keeps a
    # plain import of this module from starting a server.
    multiprocessing.freeze_support()
    _run()
