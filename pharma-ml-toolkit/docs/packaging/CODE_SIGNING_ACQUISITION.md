# Acquiring a Windows code-signing certificate (the owner's lane)

The release pipeline's signing lane (steps 20b/20c in the repository
root's `.github/workflows/windows-release.yml`, documented in
[`packaging/windows/TAURI_RELEASE_PIPELINE.md`](../../packaging/windows/TAURI_RELEASE_PIPELINE.md))
is fully wired and waits only on two repository secrets. Until they
exist, every release ships the honest `signing-status.json` verdict
(`"signed": false`) alongside `SHA256SUMS.txt` so users can verify
digests manually. This page is the acquisition path — the one step of
the lane a machine cannot do for you.

## What kind of certificate

| | OV (Organization Validated) | EV (Extended Validation) |
| --- | --- | --- |
| Identity shown | your organization's registered name | same, plus the strictest vetting |
| SmartScreen reputation | builds slowly with downloads | near-instant (hardware-key reputation) |
| Private key storage | PFX file (exportable) or cloud HSM | **hardware token or cloud HSM only** (cannot export a PFX) |
| Issuance time | ~1–5 days after org vetting | ~1–3 weeks plus legal-entity checks |
| Approximate cost (2026 market) | ~US$80–300 / year | ~US$250–700 / year |
| Pipeline fit | **direct** — upload the base64 PFX as a secret | needs a cloud-signing service or an HSM-backed KSP; the plain `signtool sign` lane needs adapting |

**Recommendation for this pipeline as built:** an **OV certificate
on a token you can export to PFX** (Sectigo, SSL.com, GlobalSign,
DigiCert and Certum all sell them). The workflow's secret contract
(`WINDOWS_SIGNING_CERT_B64` = base64 PFX) matches exactly that shape.

## The acquisition steps

1. **Prepare the legal identity** the CA will vet: the registrant
   name and address you will use must match government/registry
   records (for personal accounts that is the individual's legal
   name; for organizations, the incorporation record).
2. **Buy an OV code-signing certificate** from a CA that allows
   **software publishers / individual developers** (many resellers
   sell "Code Signing Certificate — OV"). Choose the PFX/token
   delivery option, not a strictly-HSM EV product.
3. Complete the CA's vetting (phone or callback verification is
   typical).
4. **Export the certificate with its private key to a PFX** and
   record the export password somewhere safe (a password manager;
   the password never goes into the repository).
5. Base64-encode the PFX:
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("cert.pfx")) | Set-Clipboard
   ```
6. Add the two repository secrets (Settings → Secrets and variables
   → Actions):
   - `WINDOWS_SIGNING_CERT_B64` — the base64 blob from step 5;
   - `WINDOWS_SIGNING_CERT_PASSWORD` — the export password.
7. Optionally set the workflow variable `WINDOWS_TIMESTAMP_URL`
   (default `http://timestamp.digicert.com`, an RFC-3161 server).
8. Fire the release lane (tag push). The next run signs EXE + MSI,
   verifies with `signtool verify /pa`, and the release carries
   `signing-status.json` with `"signed": true` plus the certificate
   subject and timestamp server.

## What the lane does NOT need

- No Azure account, no cloud KSP — the pipeline signs with plain
  `signtool` on the GitHub Windows runner.
- No change to the build: signing happens after packaging, before
  the digest table is computed, so `SHA256SUMS.txt` always covers the
  SIGNED bytes.

## Revocation and renewal

Code-signing certificates expire (usually 1–3 years). Thirty days
before expiry, the CA sends a renewal notice — repeat steps 2–7 with
the renewed PFX. A released installer keeps its signature validly
verifiable through its embedded RFC-3161 timestamp even after the
certificate expires.

## Honest limits

- Until the secrets exist, releases remain unsigned with the visible
  verdict; that is the documented default, not an error state.
- EV certificates on hardware tokens cannot ride this exact lane
  without a cloud-signing adapter; if you later choose EV, open an
  issue first so the lane can be adapted deliberately.
