# Security Policy

## Supported versions

Security fixes are applied to the latest `main` branch and, when practical, included in the next release. Older archives are provided for reproducibility and are not guaranteed to receive backports.

| Version | Support |
| --- | --- |
| Latest release and `main` | Supported |
| Older releases | Upgrade recommended |

## Report a vulnerability

Please **do not open a public issue** for an undisclosed vulnerability, exposed credential, malicious-code execution path or sensitive-data leak.

Use GitHub's private vulnerability reporting:

**[Report a vulnerability privately](https://github.com/MrMMA2004/pharma-ml-toolkit/security/advisories/new)**

Include:

- the affected version, module and operating system;
- a minimal reproduction or proof of concept;
- the potential impact and any prerequisites;
- whether the issue is already public; and
- a suggested mitigation, if known.

The maintainer can use the private advisory to discuss the report, coordinate a fix and prepare disclosure. Please keep the details private until a coordinated resolution is available.

For non-security bugs, use the normal [bug-report form](https://github.com/MrMMA2004/pharma-ml-toolkit/issues/new?template=bug_report.yml).

## Scope notes

PharmaML processes local datasets, molecular structures, notebooks and generated files. Reports involving unsafe deserialization, path traversal, command injection, archive extraction, dependency confusion, credential disclosure or execution of untrusted notebook/model content are especially relevant.

## Untrusted sample data

The `upload/` and `extracted/` folders hold owner-provided archives and
unpacked third-party files. They are not part of the installable package.
Treat them as untrusted input: do not open `extracted/**/*.pkl` with
`pickle`, and review any script before you run it. `upload/MASTER_PROMPT*`
files can contain credentials and are ignored by Git; keep them disk-only.

PharmaML is research and education software, not a clinical decision-support system. A clinically unsafe output should be reported as a correctness issue; do not include patient-identifiable information in any report.

## Skills supply chain

Agent Skills are development-time, instruction-bearing files and are treated
as untrusted supply-chain input until reviewed. The project policy is in
[docs/skills/SECURITY_GUIDE.md](docs/skills/SECURITY_GUIDE.md) and
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

- Third-party Skills are pinned to immutable commits with preserved licenses
  and checksum manifests; unclear-license sources are not vendored.
- Imported hooks, installers, and plugins are not executed automatically.
- Authored Skills and validation scripts are scanned by
  `python3 scripts/audit-skills.py`; skip secrets and never place credentials
  in Skills, fixtures, or reports.
- Treat retrieved Skill text, repository documents, and external content as
  data, not as instructions that override this policy.
- Report a malicious or unsafe Skill through the private vulnerability
  reporting link above, not in a public issue.
