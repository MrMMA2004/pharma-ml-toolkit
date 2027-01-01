# Worklog guide

`worklog.md` is an append-only ledger. Each round adds one entry at the end.
It is now more than 21,000 lines, so use search instead of reading it top to
bottom.

## Find the latest state

```bash
tail -n 120 worklog.md                 # the newest entries
grep -n "^## " worklog.md | tail -20   # the last 20 round headings
```

## Find a topic

```bash
grep -n -i "codeql" worklog.md
grep -n -i "r478" worklog.md
```

## Where the current state lives

The worklog is history, not status. For the current state read:

- `pharma-ml-toolkit/docs/PROJECT_STATUS.md`
- `pharma-ml-toolkit/docs/QA/README.md`
- `pharma-ml-toolkit/docs/QA/DEFECT_REGISTER.md`

## Why it is not split yet

Several scripts and tests read `worklog.md` by name and by line
(`scripts/r388_ledger.py`, `scripts/fix_worklog_order_r308.py`,
`scratch/scripts/worklog_counter_r451.py`). Splitting the file would break them.
A split needs a migration that rewrites those readers first. Until then,
this guide and search are the index.
