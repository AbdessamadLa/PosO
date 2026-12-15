# Licensing and Activation System

**Status:** Design baseline, not implemented  
**Phase:** 4 (local/offline licensing), 17 (SaaS subscription issuance)  
**Related:** [Edition architecture](../architecture/edition-architecture.md) · [Security model](../security/security-model.md) · [Database design](../database/database-design.md)

---

## 1. Objectives

- Sell Coffee Shop, Restaurant, and Minimarket editions independently.
- Sell add-on modules without reinstalling.
- Support one-time local lifetime licenses, annual local licenses, and SaaS subscriptions.
- Allow a locally licensed business to operate without permanent internet.
- Enforce entitlements on the backend and in the desktop/local service.
- Preserve customer data through renewal, expiry, upgrade, downgrade, and revocation.
- Make license operations auditable and commercially defensible.

Non-goal: perfect DRM. A determined attacker with control of the hardware and binaries can patch them. The goal is to make legitimate compliance easy and casual piracy inconvenient, without harming paying customers.

---

## 2. License types and behavior

| Type | Validity | Connectivity | Expiry behavior | Update entitlement |
|---|---|---|---|---|
| `local_lifetime` | No operational expiry | Offline validation; optional heartbeat | Never expires; limits remain | Configurable `updates_until` |
| `local_annual` | `valid_to` date | Offline validation + heartbeat when online | Grace, then `restricted` (drain/export only) | Included until `updates_until` |
| `saas` | Subscription period | Online; short offline grace | Grace, then `restricted` | Plan-dependent |

### Statuses

| Status | Operational writes | Historical read/export | Other behavior |
|---|---|---|---|
| `active` | Allowed per entitlements | Yes | Normal |
| `grace` | Allowed | Yes | Warning banner; renewal action |
| `restricted` | Drain-only whitelist | Yes | No new orders/sales; close open orders/cash; backup/export allowed |
| `expired` | Drain-only whitelist | Yes | Stronger renewal banner; same data guarantees |
| `revoked` | Drain-only whitelist | Yes | Reason shown; contact vendor; export/backup allowed |

`restricted`/`expired` do **not** delete, hide, or encrypt data. They block new operational transactions outside a drain whitelist:

- settle or close an open order, including allocating deposits captured before restriction;
- complete an approved refund for a sale finalized before restriction;
- close a cash session;
- print/reprint a receipt for an existing sale;
- backup, export, diagnostics;
- license reactivation/renewal;
- owner/manager login and settings read.

No new table sessions, no new sales, no catalog/stock edits, no new devices or branches.

### Grace policy

Configurable per license and overridable by the vendor:

| Situation | Default |
|---|---|
| Temporary internet outage | No operational impact; signed token remains valid |
| Annual license near expiry | Warning at 60/30/7/1 days |
| Annual license past `valid_to` | `grace` for 30 days, then `restricted` |
| SaaS `past_due` | 7-day grace, then `restricted` |
| Revocation for cause | Effective at next validation; drain/export remains |
| Clock rollback detected | Warning; use highest-seen time; do not immediately brick |

An emergency extension can be issued as a signed token update without changing the binary.

---

## 3. License token

### Format

Compact JWS (`EdDSA` / Ed25519), base64url encoded, with a `kid` header. The payload is canonical JSON. Public verification keys are embedded in the application per release; private keys live in a KMS/HSM and are never present on branch servers.

### Claims

```json
{
  "iss": "pos-license-service",
  "sub": "business-uuid",
  "jti": "license-uuid",
  "kid": "2026-01",
  "iat": 1797000000,
  "nbf": 1797000000,
  "exp": 1828536000,
  "license_type": "local_annual",
  "edition": "coffee_shop",
  "modules": ["core", "catalog", "pos", "tables", "prep", "inventory", "cash", "reporting"],
  "limits": {
    "branches": 1,
    "devices": 5,
    "users": 15,
    "stations": 4,
    "registers": 1
  },
  "installation_id": "uuid",
  "fingerprint_hash": "sha256:…",
  "grace_days": 30,
  "updates_until": 1828536000,
  "support_until": 1828536000,
  "features_add": [],
  "features_remove": [],
  "customer": { "name": "Business name" },
  "issued_by": "vendor",
  "revision": 3
}
```

Rules:

- `exp` is absent for lifetime licenses; `nbf`/`iat` remain.
- `installation_id` + `fingerprint_hash` bind the token to one installation. A replacement requires reactivation.
- `features_add`/`features_remove` are exceptional overrides; normal composition comes from edition/modules.
- Tokens contain no secrets, passwords, or sensitive customer PII.
- Token size is small enough to store in the local DB and show in diagnostics (redacted).
- `revision` prevents rollback to an older token after an upgrade.

### Verification

At startup and periodically:

1. Parse and verify signature with an embedded public key matching `kid`.
2. Reject unknown `kid`, invalid signature, `nbf` in the future, malformed claims.
3. Verify `sub` matches the local business, `installation_id`/fingerprint matches, and `revision` is not older than the stored revision.
4. Check `exp` against **highest-seen time**, not only the current clock.
5. Resolve edition/modules/features through the entitlement resolver.
6. Record a license event only on meaningful state changes, not every check.

If verification fails unexpectedly, the system enters a safe diagnostic state: owner login, logs, backup/export, and re-activation remain available; sales do not start with an invalid license unless a previously valid signed token is still within its grace policy.

---

## 4. Activation flows

### 4.1 Online activation (local installation)

```mermaid
sequenceDiagram
    participant I as Installer / setup wizard
    participant L as Local API
    participant S as License service
    participant D as Local DB

    I->>L: license key + business + installation info
    L->>L: generate installation_id + fingerprint hash
    L->>S: POST /activate {key, edition, installation, fingerprint, app_version}
    S->>S: validate key, entitlement, device/branch limits, business
    S-->>L: signed license token + revision
    L->>D: store token encrypted, license row, activation row
    L->>D: resolve entitlements, bump version
    L-->>I: activation success + edition summary
```

The license key is entered once. It is not the token and is not stored in plaintext after activation.

### 4.2 Offline activation

For air-gapped or connectivity-restricted sites:

1. Installer displays an **activation request file** containing installation ID, fingerprint hash, business info, and a nonce.
2. Customer sends the file to the vendor.
3. Vendor validates and returns a signed **activation file** (token) bound to that installation.
4. Customer imports it; the local API verifies the signature and stores it.

The request/response is signed and single-use; replay of another installation's response fails fingerprint binding.

### 4.3 Device activation (branch license)

Devices do not each need a separate vendor license key; they consume slots under the branch license.

1. Owner/manager opens Devices in the back office.
2. A one-time pairing code/QR is generated (short TTL, rate-limited).
3. The device connects over TLS, proves the pairing code, and registers its fingerprint.
4. The local API assigns a license slot if available; otherwise the request is rejected with `DEVICE_LIMIT_REACHED`.
5. A device token is issued; the license service is informed when online.
6. Replacing a device requires deactivating the old slot (audited) or using a documented stale-slot recovery flow.

### 4.4 SaaS subscription

1. Business signs up; control plane creates a trial/paid subscription and a license row.
2. Plan → edition/modules/limits resolution.
3. Cloud API issues short-lived access tokens and a longer-lived signed entitlement token cached for offline resilience in hybrid mode.
4. Billing webhooks update subscription status; entitlement version increments.
5. `past_due` starts grace; `canceled` follows the restriction policy at period end.
6. SaaS tenants normally remain online; a local hybrid branch keeps working from its last signed token + grace.

---

## 5. Offline validation and clock handling

- Store the license token encrypted at rest locally (DPAPI-backed key).
- Validate at boot, every 24 hours, on entitlement access if the cache is stale, and before license-related operations.
- Maintain `highest_seen_utc` persisted and protected; use `max(system_clock, highest_seen_utc)` for expiry checks.
- If the system clock moves backwards by more than a tolerance (for example 10 minutes), record an event, warn the owner, and continue using the highest-seen time.
- If the clock is far in the future, warn; do not corrupt financial timestamps — use the server clock for transactions and an NTP warning.
- Revocation lists are signed and have a `max_age`. If offline longer than `max_age`, continue operations within the license's own validity; show a "validation overdue" warning. Do not brick sales solely because the revocation list is stale.
- Annual license expiry is independent of internet: it is enforced from the signed token.

### Why not phone-home-only?

A phone-home-only license would break the core requirement that local sales continue without internet. Signed tokens + periodic heartbeat + revocation lists are the compromise.

---

## 6. Limits

### Branch limit

- Enforced at branch creation/activation with a transaction-level lock.
- Lowering the limit makes excess branches read-only, never deleted.
- Moving a branch to another business is not supported without a vendor migration.

### Device limit

- Enforced at registration/activation, not at every login.
- Active sessions are not kicked mid-sale when the limit changes; new registrations are blocked.
- Stale devices can be released after a configurable period with an audit record.
- A lost/stolen device is revoked; its refresh tokens and device tokens are invalidated.
- The license slot is released only by an authorized owner/manager action.

### User limit

- Enforced on inviting/activating users.
- Suspended users do not consume a slot; historical attribution remains.
- Lowering the limit does not delete users; excess users become read-only or suspended by the owner.

### Station/register limits

- Enforced at creation; excess entities become read-only.

All limit checks happen in the database transaction that creates the entity and are covered by concurrency tests.

---

## 7. Upgrades, add-ons, renewals, downgrades

### Upgrade/add-on

1. Vendor issues a new license token (or updates subscription) with a higher `revision`.
2. Installation verifies and replaces the token atomically.
3. Entitlement version increments; resolver adds modules/features.
4. UI refreshes without reinstall or restart.
5. Existing data is untouched.

### Renewal

- New `exp` and `revision` issued.
- Grace/restricted state clears immediately after validation.
- Renewal does not change historical data or numbering.
- Update entitlement (`updates_until`) can differ from operational entitlement; an expired update entitlement blocks new versions, not sales.

### Downgrade/removal

- New token with lower revision (higher revision number, lower entitlement).
- Effective date honored; a drain window allows open orders/cash sessions to close.
- Excess branches/devices/users become read-only.
- No tables, rows, or history are deleted.
- Owner sees a clear notice and retains export access.

### Edition change

- Coffee → Restaurant (or bundle) is an entitlement change.
- Shared catalog/inventory/sales remain.
- Edition-specific tables remain empty until used.
- No data migration is required; if a future edition needs new tables, normal migrations apply.

### Revocation

- For non-payment, fraud, or contract termination, vendor signs a revocation for the token `jti`.
- Online installations learn at next heartbeat; offline installations learn when connectivity returns or via an imported revocation file.
- Behavior is `revoked` → drain/export, never data destruction or remote wipe.
- Revocation reasons and actor are stored in `license_events`; disputes can be audited.

---

## 8. Entitlement resolution integration

The license service is an input to the entitlement resolver:

```
signed license → verified claims → edition/modules/limits/overrides
              → business_entitlements snapshot → guards
```

- The resolver never trusts the UI or a client-provided feature list.
- `business_entitlements` is versioned; caches key on version.
- License changes bump the version in the same transaction as the license row update.
- Feature dependency validation runs after resolution (see edition architecture).
- Expired/restricted licenses keep the feature set for read/drain but set `write_policy = drain_only`.

---

## 9. Revocation list

- Vendor publishes a signed list of revoked `jti`s with `issued_at`, `next_update_by`, and `max_age`.
- Installations fetch it at heartbeat and cache it.
- If a token is revoked, the installation switches to `revoked` on next successful validation.
- If offline beyond `max_age`, the installation continues within the signed token and shows a warning; it does not invent a revocation.
- List size is bounded; expired entries can be pruned.

---

## 10. Security and key management

| Control | Requirement |
|---|---|
| Signing algorithm | Ed25519 (`EdDSA`) |
| Private key | KMS/HSM, never in application code, never on branch servers |
| Key rotation | `kid` header; multiple public keys embedded during overlap |
| Token storage | Encrypted at rest; DPAPI local, KMS cloud |
| License key storage | Hash only on server; never log full key |
| Activation endpoint | Authenticated, rate-limited, audited |
| Admin issuance | Platform admin MFA; dual control for high-value/enterprise licenses |
| Audit | Every issue/renew/upgrade/downgrade/revoke/activation/device slot action |
| Replay | `jti`, revision, installation binding, nonce for activation |
| Tamper evidence | Signed tokens, audit logs, integrity checks |
| Support access | Time-boxed and audited |

### Threat model

| Threat | Mitigation | Residual risk |
|---|---|---|
| Forged token | Ed25519 signature | Key compromise |
| Copied license to another PC | installation/fingerprint binding, device slots | Hardware spoofing |
| Clock rollback to extend expiry | highest-seen time, signed heartbeat | Offline tampering can delay detection |
| DB edit to unlock features | signature revalidation, entitlement recompute, audit | Patched binary |
| Patched client bypasses checks | server-side enforcement where cloud is used; code signing | Fully local determined attacker |
| License server outage | offline tokens, grace | Revocation delay |
| Stolen laptop/device | device revocation, token revocation, backup encryption | Local data exposure if disk unencrypted |
| Key leakage | KMS/HSM, rotation, revocation, audit | Operational discipline |

**Explicit compromise:** local-only software cannot be made unbreakable. The product relies on signed entitlements, auditability, support contracts, and honest customer relationships rather than punitive DRM.

---

## 11. User experience

- Setup wizard: enter key / import activation file, show edition and limits, then continue.
- License page: edition, modules, status, expiry, device/branch usage, renewal button, export/import activation file.
- Warnings: 60/30/7/1 days before expiry, grace start, restricted mode, device limit reached.
- Restricted mode: clear banner, list of allowed actions, data export/backup buttons, support contact.
- No modal traps that prevent the owner from exporting data or closing a shift.
- Renewal never requires re-entering the business or losing local data.

---

## 12. Data model mapping

See [data dictionary](../database/data-dictionary.md#3-licensing). Key tables:

`editions`, `modules`, `features`, `licenses`, `license_activations`, `licensed_devices`, `business_entitlements`, `feature_overrides`, `license_events`, `license_revocations`, `subscriptions`.

Append-only: `license_events`, `license_revocations`.
Mutable with version: `licenses`, `subscriptions`.
Snapshot: `business_entitlements`.

---

## 13. Testing requirements

### Unit

- Token signature, `kid`, expiry, `nbf`, revision, fingerprint binding.
- Resolver: edition + modules + overrides + limits + dependencies.
- Status transitions: active → grace → restricted → active after renewal.
- Clock rollback logic.

### Integration

- Online activation, offline activation file, duplicate activation, wrong installation.
- Device limit concurrency: 20 parallel registrations for 5 slots → exactly 5.
- Branch limit; user limit.
- Upgrade/downgrade preserves rows and blocks/permits correctly.
- Revocation list applied; offline stale list does not brick.
- Restricted mode allows closing orders/cash, export, backup; denies new sales.
- Entitlement version invalidation propagates to guards and WebSocket rooms.

### Security

- Forged token rejected.
- Activation replay rejected.
- Cross-business token rejected.
- License key never appears in logs.
- Rate limiting on activation/heartbeat.

### End-to-end

1. Install with trial/lifetime license.
2. Sell, close cash, back up.
3. Expire annual license (test clock/token), verify grace then restricted.
4. Renew, verify full operation resumes with data intact.
5. Upgrade Coffee → Restaurant, verify new features and old data.
6. Downgrade, verify read/export and drain behavior.
7. Offline for 60 days, verify no sales interruption within token validity and correct warnings.
