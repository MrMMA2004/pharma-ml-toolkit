# Clean-machine install check — checklist and record

The landing page says the independent clean-machine check is **not
recorded**. This file is the place to record it. Fill one row per run.
Do not mark a run as recorded until every required step below has an
observed result.

## Why this check exists

CI builds the Windows installer on a hosted runner and installs it in a
smoke job. Neither of those proves that a fresh Windows machine, with no
developer tools, can install, start, upgrade and uninstall the app
offline. That is the one claim the project still makes without evidence.

## Environment to use

- A Windows 10 or Windows 11 virtual machine with a snapshot taken
  first, no Python, no Node, no Visual Studio, no developer tools.
- The exact installer from the GitHub Release being checked (record the
  file name and its SHA-256).
- Network access only for the first download step; disconnect for the
  offline checks.

## Required steps

| Step | What to do | Expected | Result |
| :--- | :--- | :--- | :--- |
| 1 | On the snapshot, confirm no Python or Node is installed (`where python`, `where node`) | both report "not found" | |
| 2 | Copy the installer to the VM and record its SHA-256 | matches the release checksum | |
| 3 | Run the installer as a standard user | completes, no admin prompt beyond the documented one | |
| 4 | Start the app from the Start menu | window opens, backend sidecar starts, no console window | |
| 5 | Open each of the nine workspaces once | each renders, no error banner | |
| 6 | Run one bundled example (data inspect, then one short workflow) | finishes with a visible result | |
| 7 | Disconnect the network and repeat steps 4 and 6 | app still starts and the workflow still runs | |
| 8 | Open the uninstaller and remove the app | removes the program, reports the kept user data explicitly | |
| 9 | Check `%LOCALAPPDATA%` and `%APPDATA%` for leftovers | only documented data remains, or the record states what stayed | |
| 10 | Reinstall from the same installer | completes, existing user data is reused as documented | |
| 11 | Record the VM snapshot name, the installer SHA-256, the date, the OS build and who ran it | this file gets a filled row | |

## Record

| Date | Installer | SHA-256 | OS build | VM snapshot | Result | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| — | — | — | — | — | **not recorded** | No clean-machine run has been recorded yet. |

## Rules

- A hosted-runner smoke job is not a clean-machine check. Keep the two
  separate in every report.
- If a step fails, record the observed error text and the step number.
  Do not soften the result.
- When the first run is recorded, update the "not recorded" sentence in
  `README.md` (the `check_github_page.py` validator requires the phrase,
  so change both in one commit) and the changelog.
