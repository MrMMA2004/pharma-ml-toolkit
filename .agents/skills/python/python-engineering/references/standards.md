# Python Standards Checklist

- [ ] Compatible with Python 3.10 floor; CI pins 3.12.
- [ ] Public functions have type hints; new files use
      `from __future__ import annotations`.
- [ ] Optional imports are lazy and raise the project's DependencyError.
- [ ] Domain modules do not import FastAPI or application/api layers.
- [ ] Subprocess calls use argument lists, no shell, bounded time.
- [ ] Logging uses module logger; no secrets in logs.
- [ ] Parallel work is bounded by CPU/RAM budget.
- [ ] Focused tests added before implementation change; results reported.
