# Security Model

**Status:** Design baseline, not implemented  
**Target:** OWASP ASVS Level 2, with selected Level 3 controls for licensing and platform administration  
**Related:** [System architecture](../architecture/system-architecture.md) · [Licensing](../licensing/licensing-system.md) · [Database design](../database/database-design.md)

---

## 1. Assets

| Asset | Why it matters |
|---|---|
| Sales, payments, refunds, cash | Direct financial loss and fraud |
| Stock movements and recipes | Theft, shrinkage, incorrect costing |
| Customer PII | Privacy and legal exposure |
| Credentials, tokens, license keys | Account takeover and piracy |
| License signing keys | Forged licenses across all customers |
| Backups | Total business data loss |
| Local network and devices | Unattended POS terminals are physical attack surfaces |
| Audit logs | Dispute resolution and forensic evidence |

---

## 2. Trust boundaries

```mermaid
flowchart TB
    subgraph Untrusted["Untrusted"]
      Browser[Browser / POS UI]
      Mobile[Android device]
      LAN[POS LAN / guest Wi-Fi]
      Internet[Internet]
    end

    subgraph DMZ["Edge"]
      TLS[TLS termination / Nginx / WAF]
    end

    subgraph Trusted["Application trust zone"]
      API[API process]
      Worker[Background jobs]
      DB[(PostgreSQL)]
      Agent[Device agent]
    end

    subgraph Vendor["Vendor control plane"]
      License[License service]
      Admin[Platform admin]
      KMS[KMS/HSM]
    end

    Browser --> TLS
    Mobile --> TLS
    LAN --> TLS
    Internet --> TLS
    TLS --> API
    API --> DB
    API --> Agent
    Admin --> License
    License --> KMS
    API -->|signed token| License
```

Rules:

- Everything from a client is untrusted, including totals, prices, discounts, business IDs, and feature lists.
- The local LAN is untrusted: use TLS, device registration, scoped tokens, and rate limiting.
- The database is not exposed to clients or the internet.
- Hardware agents are local but still authenticate and validate input.
- Platform administration is a separate trust zone with separate accounts and paths.

---

## 3. Authentication

### Workspace resolution (before authentication)

- Password login, PIN login on an unregistered context, refresh, and activation must identify the tenant before a JWT exists. RLS hides tenant rows until context is set, so these endpoints use explicit, minimal lookup functions.
- The login form sends a workspace slug. SaaS stores it locally after the first successful login; local and single-tenant installs pin it from installer configuration and do not prompt.
- `SECURITY DEFINER` functions owned by a dedicated non-login role resolve the workspace, then look up the user by normalized email or the refresh token hash **inside that business only**. They expose only the fields the auth flow needs, set a fixed `search_path`, contain no dynamic SQL, and are callable only by the API role; the API role has no direct grant on the identity tables.
- There is no global email or token-hash search. A login attempt for an unknown workspace and a wrong password return the same `INVALID_CREDENTIALS` response with comparable timing.
- Lookup and login endpoints are rate-limited per IP and per workspace, and failures are audited without logging secrets.
- After authentication, `business_id` comes from the signed token. A request body can never select or change the tenant.

### Passwords

- Argon2id with calibrated memory/time parameters (start: 64 MiB, 3 iterations, parallelism 1; re-benchmark on reference hardware).
- Minimum length 10 for staff, 12 for owners/platform admins; block common passwords; no forced composition rules.
- Optional PIN for fast till login, hashed with Argon2id, scoped to a branch/device, rate-limited, and never a substitute for a password on privileged actions.
- Password reset tokens are single-use, short-lived, hashed at rest.
- Failed attempts are rate-limited and locked with exponential delay; events are audited.

### Sessions

- Short-lived access JWT (10–15 minutes) with `sub`, `business_id`, `session_id`, `device_id`, `auth_time`, `amr`, and permission/role version.
- Refresh token is opaque, rotating, stored hashed, bound to a device, and expires (for example 30 days; shorter for platform admins).
- Refresh reuse revokes the whole token family and raises a security event.
- Logout revokes the session; device revocation invalidates all its tokens.
- JWT signing keys rotate with `kid`; no secret in the frontend bundle.
- Platform admins require TOTP MFA; owners are strongly encouraged and can be enforced per business.
- Access tokens are kept in memory in the SPA. In a browser, refresh uses an HttpOnly, Secure, SameSite cookie; in the Tauri desktop shell, refresh uses OS-protected native storage (Tauri stronghold/credential store) because cross-origin cookie behavior in WebView2 is not reliable. Never store refresh tokens in `localStorage`.

### Device authentication

- Devices register through a one-time pairing code and receive a device credential/token.
- Device tokens are scoped to business/branch/device and can be revoked.
- A stolen device cannot silently register a replacement.
- Hardware fingerprint is a signal, not the sole authenticator.

---

## 4. Authorization

### Model

```
User → user_roles (optionally branch-scoped) → roles → permissions
User → user_branch_access → allowed branches
Business → license → entitlements (features + limits)
```

Checks are additive but independent:

- **Permission** (may this user act?)
- **Entitlement** (did the business buy it?)
- **Branch access** (is this branch allowed?)
- **Record scope** (does this row belong to the tenant/branch?)
- **State/approval** (is the order open? is a manager approval required?)

### Enforcement

- Guards at the HTTP/WebSocket boundary.
- Use-case checks for sensitive operations and multi-step workflows.
- Repository/tenant transaction scope for data access.
- UI hiding is cosmetic only.
- Deny by default: a new route without an explicit permission and feature declaration must fail closed in development and production.

### Sensitive actions requiring approval or step-up

- Refunds above a configurable amount.
- Manual discounts above a threshold.
- Stock adjustments and count postings.
- Cash in/out above a threshold.
- Voiding a finalized sale.
- Changing roles/permissions.
- License changes and device slot release.
- Exporting full customer data.

Approvals store `approved_by`, reason, and audit context. A user cannot approve their own high-risk action unless explicitly configured and audited.

### Tenant isolation

- `business_id` on every tenant row; `branch_id` where branch-scoped.
- RLS with transaction-local `app.business_id`.
- Composite foreign keys prevent cross-tenant references.
- Application DB role has no `BYPASSRLS`.
- Platform admin uses a separate connection and audited workflows.
- The only pre-context cross-tenant code is the auth lookup function set; it is reviewed separately, returns auth fields only, and is never reused by feature repositories.
- Cross-tenant tests run in CI for every repository and API module.
- Cache keys include `business_id`; no shared cache entries without tenant scope.

---

## 5. Input, output, and API security

- Zod validation on every request; unknown fields rejected; size limits.
- Parameterized SQL only; no string-built queries.
- Output encoding by Angular; avoid `innerHTML`; sanitize any rich text.
- Strict CSP for web/desktop; no inline scripts; allowlisted origins.
- CORS allowlist per deployment; no wildcard with credentials.
- Rate limits: auth, refresh, activation, checkout, payment, export, sync, public endpoints.
- Idempotency keys on financial commands to prevent duplicate charges.
- File uploads: MIME sniffing, size limits, random storage names, no execution, virus scan in cloud.
- WebSocket: authenticated handshake, room authorization, message size limits, heartbeat, origin check.
- Error responses do not reveal stack traces, SQL, tenant existence, or license internals.
- HTTP security headers: HSTS, `X-Content-Type-Options`, `Referrer-Policy`, frame restrictions.

---

## 6. Local installation security

| Control | Requirement |
|---|---|
| TLS | Locally generated CA; server certificate; installer trusts it on the server; devices onboard explicitly |
| Database | `127.0.0.1` only; dedicated least-privilege role; SCRAM auth; random password |
| Services | Dedicated Windows service accounts; no LocalSystem for the API |
| Secrets | DPAPI-protected config; ACL-restricted files |
| Firewall | Only API port opened, private network scope |
| Bootstrap | One-time token, expires quickly, exchanged for admin setup |
| Updates | Signed manifests and installers; signature verified before execution |
| Backups | Encrypted; access restricted; restore tested |
| Uninstall | Preserves data by default; destructive option requires explicit confirmation and final backup |
| Diagnostics | Redacted by default; no customer financial data unless explicitly included |
| Physical | Recommend locked server closet, screen lock, restricted USB ports, BIOS password |
| Network | POS VLAN separate from guest Wi-Fi; no port forwarding of the local API |

### Local CA compromise

The CA private key stays on the branch server, protected by DPAPI/ACL. If compromised, regenerate the CA and re-onboard devices. Device tokens remain independently revocable.

### No direct database access

No client, report tool, or integration connects directly to PostgreSQL. All access goes through the API with authorization, audit, and validation.

---

## 7. Secrets and key management

| Secret | Local | Cloud |
|---|---|---|
| JWT signing keys | Generated at install, DPAPI-protected, rotatable | KMS/secret manager, rotation |
| DB credentials | DPAPI/ACL | Secret manager, rotation |
| License token | Encrypted at rest | Encrypted at rest |
| License signing private key | Never local | KMS/HSM only |
| Branch sync credentials | DPAPI, hashed in cloud | Hashed, rotatable |
| Backup encryption key | DPAPI + offline recovery escrow | KMS |
| SMTP/API keys | DPAPI | Secret manager |

Rules:

- No secrets in Git, frontend bundles, logs, crash reports, or diagnostic bundles.
- Redaction is default-on for tokens, passwords, authorization headers, license keys, and PII.
- Key rotation has a documented procedure and overlap window.
- Access to production secrets is least-privilege and audited.

---

## 8. Audit logging

Append-only records for:

- Login success/failure, MFA changes, password/PIN changes.
- Role/permission changes.
- Refunds, voids, discounts above threshold.
- Stock adjustments, counts, waste, transfers.
- Cash open/close, cash in/out, expenses, differences.
- Price/tax changes.
- License activation/renewal/upgrade/downgrade/revocation/device slots.
- Data export, backup, restore, uninstall.
- Platform support access and cross-tenant actions.
- Sync auth failures and conflict resolutions.

Each record includes actor, tenant, branch, action, entity, before/after (redacted), reason where required, timestamp, IP/device, and correlation ID.

Controls:

- No update/delete permission for the application role.
- Periodic hash chaining or signed batches for tamper evidence (cloud).
- Retention per legal policy.
- Audit writes participate in the same transaction as the sensitive change where feasible.

---

## 9. Data protection

- TLS in transit for all clients, sync, backups, and cloud services.
- Encryption at rest: disk encryption recommended; backups always encrypted.
- PII minimization: only customer name/phone/email/tax ID when needed.
- No card PAN/CVV storage. Payment references are opaque; card processing is out of scope until a certified adapter.
- Customer anonymization workflow preserves legally required sale snapshots.
- Exports are access-controlled, time-limited, and audited.
- Logs avoid PII; where needed, mask phone/email.
- Data residency is a cloud deployment concern; document the chosen region.

---

## 10. Rate limiting and abuse resistance

| Endpoint group | Limit strategy |
|---|---|
| Login/PIN | Per IP + per account, exponential backoff, lockout |
| Refresh | Per session/device; reuse detection |
| Activation | Per IP + per key, strict |
| Checkout/payment | Per device/user, idempotency |
| Search | Per user, cached |
| Export/report | Per user/business, queued |
| Sync push/pull | Per node, batch size and bandwidth limits |
| Platform admin | IP allowlist/VPN, MFA, strict limits |

Cloud edge limits plus application limits; local limits protect against a compromised LAN device.

---

## 11. Threat model (STRIDE summary)

| Threat | Example | Mitigation |
|---|---|---|
| Spoofing | Stolen cashier token used from another device | Device binding, short access tokens, refresh reuse detection, audited revocation |
| Tampering | Client changes price/total/discount | Server recomputes from catalog and rules; ignores client totals |
| Repudiation | Cashier denies a refund | Append-only audit with actor, approval, reason |
| Information disclosure | Tenant A queries Tenant B's sale ID | RLS, composite FKs, tenant transaction, cross-tenant tests |
| Denial of service | Flood login/checkout | Rate limits, lockouts, local operation unaffected by cloud outage |
| Elevation of privilege | Waiter calls manager endpoint | Permission + entitlement + branch checks; deny-by-default |
| License forgery | Edited local DB unlocks modules | Signed token verification, revision, audit |
| Supply chain | Malicious npm package | Lockfile, provenance, dependency scanning, SBOM, review |
| Insider platform access | Support browses tenant data | Separate admin path, consent, time-boxing, audit |
| Physical device theft | Unattended POS | Auto-lock, PIN, device revocation, disk encryption recommendation |
| Backup theft | Copy of DB dump | Encryption, ACLs, offsite key custody |
| Sync injection | Forged branch event | Branch credentials, HMAC, tenant binding, replay window |

---

## 12. Secure development and release

- TypeScript strict mode; lint rules for dangerous patterns.
- Dependency pinning, lockfile review, automated vulnerability scanning, SBOM per release.
- Code review for auth, licensing, money, stock, and sync changes.
- SAST/DAST in CI where practical; secret scanning on every push.
- Signed commits/tags for releases; signed installers and update manifests.
- Migration review for locking and data safety.
- Penetration test before commercial launch and after major auth/licensing changes.
- Security regression tests for tenant isolation, feature gates, idempotency, and rate limits.

---

## 13. Incident response

1. Detect via alerts, audit anomalies, or customer report.
2. Contain: revoke tokens/devices, disable a license key, block an IP, roll back a release, rotate keys if needed.
3. Preserve evidence: export audit logs, snapshots, sync logs (chain of custody).
4. Eradicate and recover: patch, restore, re-key.
5. Notify affected customers according to contractual/legal obligations.
6. Post-incident review with corrective actions and tests.

Runbooks required for: license key compromise, JWT key compromise, tenant data exposure, backup loss, ransomware, payment fraud, sync corruption.

---

## 14. Compliance posture

- Do not claim GDPR/PCI/ISO certification until independently assessed.
- Design supports data export, retention, and minimization.
- PCI scope is avoided in MVP by not storing card data and by recording card payments manually.
- Fiscal/legal invoice requirements are market-specific and require local counsel.
- Accessibility target: WCAG 2.1 AA for back office; large touch targets and high contrast in POS.

---

## 15. Security acceptance checklist

- [ ] Cross-tenant API and repository tests fail closed.
- [ ] Feature-gated endpoints denied when not entitled, even with a valid token.
- [ ] Permission-gated endpoints deny by default.
- [ ] Password/PIN hashing verified with calibrated parameters.
- [ ] Refresh rotation and reuse detection tested.
- [ ] Idempotency prevents duplicate sale/payment/refund.
- [ ] Local DB not reachable from LAN.
- [ ] TLS enforced; no plaintext credentials.
- [ ] Secrets absent from logs, bundles, and diagnostics.
- [ ] Audit records created for all sensitive actions.
- [ ] Rate limits verified under load.
- [ ] Backup encryption and restore tested.
- [ ] License token forgery/expiry/renewal tested.
- [ ] Dependency and secret scans clean.
- [ ] Penetration test completed before launch.
