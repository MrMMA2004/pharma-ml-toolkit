# Desktop Release Checklist

- [ ] Tauri config, capabilities, and sidecar handshake reviewed.
- [ ] `PHARMAML-READY` token/port/pid validation and redaction checked.
- [ ] Backend health `/api/v1/health`, events WebSocket, shutdown verified.
- [ ] Kill-on-close/no orphan process behavior checked on Windows.
- [ ] App data directories and permissions verified.
- [ ] PyInstaller specs exclude dev-only `skills/`.
- [ ] Version carriers aligned (`VERSION`, Cargo, package.json).
- [ ] Installer EXE/MSI built from Windows workflow, clean install tested.
- [ ] Core workflow smoke, close, uninstall, leftover file/process check done.
- [ ] Untested platform items clearly marked not runtime tested.
