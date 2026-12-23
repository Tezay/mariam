# Security Policy

## Supported Versions

Only the latest released version is actively supported with security fixes.

| Version | Supported |
|---------|-----------|
| latest | Yes |
| earlier | No |

## Reporting a Vulnerability

**Do not open a public GitHub issue for security vulnerabilities.**

Report it privately from the repository's Security tab ("Report a vulnerability"), or send a
report to **contact@mariam.app**, with:
- A description of the vulnerability
- Steps to reproduce
- Potential impact assessment
- Any suggested fix (optional)

## Scope

The following areas are in scope:

- **Authentication & session management:** server-side sessions, MFA/TOTP, Passkeys/WebAuthn
- **Authorization:** role enforcement (supervisor / admin / editor), route access control
- **Tenant isolation:** data of one organization or site reachable from another
- **File uploads:** MIME type validation, storage isolation
- **Public API data exposure:** ensuring draft menus and private data are never visible anonymously
- **Rate limiting:** bypass or circumvention of brute-force protections

Out of scope: social engineering, phishing, issues in third-party dependencies without a proof-of-concept exploit against this application.