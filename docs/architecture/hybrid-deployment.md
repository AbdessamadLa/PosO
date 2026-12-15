# Hybrid Local/Cloud Deployment Architecture

**Status:** Design baseline, not implemented  
**Phase:** 0  
**Related:** [System architecture](system-architecture.md) · [Synchronization](synchronization.md) · [Windows installation](../deployment/windows-installation.md) · [Cloud deployment](../deployment/cloud-deployment.md)

---

## 1. Goals

- Daily operations never depend on internet connectivity.
- The local branch server is authoritative for its operational transactions.
- Cloud adds supervision, centralized reporting, backup, licensing, and remote configuration.
- All three deployment scenarios use the same API code and the same database schema.
- No PostgreSQL port is ever exposed to the internet.
- No table-level replication between local and cloud.

---

## 2. Deployment scenarios

| Scenario | Profile | Operational authority | Cloud role |
|---|---|---|---|
| Local only | `local` | Branch server | None |
| Local + cloud | `hybrid` | Branch server | Mirror, supervision, backup, sync |
| Cloud SaaS | `saas` | Cloud | Hosts operations and administration |

A business can start local-only and later enable `sync.cloud` without reinstalling or re-keying data. A SaaS tenant can later add a local branch server for offline resilience.

---

## 3. Topologies

### 3.1 Local only

```mermaid
flowchart LR
    POS[POS terminals] -->|HTTPS + WSS| API[Branch API]
    KDS[Kitchen display] --> API
    Web[Owner laptop] --> API
    Mobile[Android waiter] --> API
    API --> PG[(PostgreSQL 127.0.0.1)]
    API --> Agent[Device agent]
    Agent --> HW[Printers / drawer / scanner]
    API --> Backup[Encrypted local backups]
```

Characteristics:

- One Windows branch server (or small-form-factor PC).
- Local PostgreSQL bound to loopback only.
- Local TLS certificate and device onboarding.
- Manual or scheduled license validation, offline-capable.
- No cloud dependency for sales, orders, stock, kitchen, or cash.

### 3.2 Local + cloud

```mermaid
flowchart LR
    subgraph Branch
      POS[POS/KDS/Web/Mobile] --> API[Branch API]
      API --> PG[(Local PostgreSQL)]
      API --> Agent[Device agent]
      API --> Outbox[(Outbox)]
    end
    Outbox -->|mTLS + signed batches| Sync[Cloud sync API]
    Sync --> CDB[(Cloud PostgreSQL)]
    Sync --> Dash[Remote dashboard]
    Sync -->|catalog/config/entitlements| API
    License[License service] -->|signed token| API
```

Characteristics:

- Branch remains fully operable while the cloud is unreachable.
- Outbox events are queued locally with bounded disk usage and backpressure alerts.
- Cloud never blocks checkout, table operations, or kitchen tickets.
- Cloud-to-branch messages are limited to master data, configuration, entitlements, revocations, and remote commands.

### 3.3 Cloud SaaS

```mermaid
flowchart LR
    Client[POS/KDS/Web] -->|HTTPS/WSS| LB[Nginx / load balancer]
    LB --> API1[API instance]
    LB --> API2[API instance]
    API1 --> PG[(Managed PostgreSQL)]
    API2 --> PG
    API1 --> Cache[(Optional Redis)]
    API2 --> Cache
    API1 --> Obj[(Object storage: backups/exports)]
```

Characteristics:

- Multi-tenant shared database with `business_id` + RLS.
- Managed PostgreSQL with PITR and automated backups.
- Horizontal API scaling behind Nginx.
- Optional Redis only for rate limiting/queues if measured need exists.
- Platform administration separated from tenant API paths.
- Per-tenant quotas and rate limits protect noisy neighbors.

---

## 4. Authority matrix

| Data / operation | Local branch | Cloud | Conflict policy |
|---|---|---|---|
| Orders, order items, table sessions | **Authoritative** | Mirror/read model | Append-only; branch order wins |
| Sales, sale items, payments, refunds | **Authoritative** | Mirror/read model | Append-only; no merge |
| Cash sessions/movements/expenses | **Authoritative** | Mirror | Append-only |
| Stock movements | **Authoritative** | Mirror | Append-only; balances recomputed |
| Stock counts/transfers | **Authoritative** | Mirror | Append-only |
| Products, categories, prices | Configurable | Configurable | `catalog_authority` setting: `branch` (default local/hybrid) or `cloud` |
| Taxes, receipt templates | Branch default | Can push | Versioned; branch applies with audit |
| Users/roles | Branch | Mirror | Cloud can provision if `identity_authority=cloud` |
| Business settings | Branch | Push allowed | Version + audit; last-writer-wins only for non-financial settings |
| Customers | **Authoritative** | Mirror + merge queue | Deterministic merge by phone/email with audit |
| License/entitlements | Cached signed token | **Authoritative** | Cloud issues; branch validates offline |
| Devices | Branch registers | Mirror | Cloud cannot silently delete local device |
| Reports | Local read models | Aggregated | Recomputed, never authoritative |
| Audit logs | Local append-only | Aggregated | Append-only; no edits |

The authority for catalog can be changed, but never for financial facts. Cloud must not issue retroactive price changes to completed sales.

---

## 5. Component responsibilities

### Local branch server

- Authentication for local users and devices.
- Orders, tables, preparation tickets, sales, payments, refunds, cash.
- Inventory movements and balances.
- Local catalog and settings.
- Local reports and receipt printing.
- Licensing: offline validation, activation, heartbeat when online.
- Outbox persistence and sync client.
- Backup scheduling and restore tooling.
- Local health monitoring and diagnostics.

### Cloud

- SaaS subscription and billing state.
- License issuance, renewal, revocation, and entitlement overrides.
- Cross-branch business administration.
- Central reporting and remote supervision.
- Cloud backups and long-term retention.
- Sync hub: dedupe, acknowledge, fan-out, monitor lag.
- Remote configuration with audit.
- Platform health and tenant metrics.
- No direct SQL access from the public internet.

---

## 6. Connectivity and degradation

| Condition | Behavior |
|---|---|
| Internet down, LAN up | Full local operation; sync queues; UI shows "offline, syncing later" |
| Cloud API down | Same as internet down; no checkout impact |
| Local API down | POS shows clear failure; no offline sales on Windows POS in MVP; Android queues drafts |
| Local DB down | API fails health checks; service manager attempts restart; backup/restore guidance |
| Printer down | Sale completes; print job queued/failed; reprint available |
| License server unreachable | Continue within signed token validity + grace; show renewal warning |
| Disk nearly full | Warn and protect database; outbox/backup limits; no silent data loss |
| Clock skew | Warn; reject financial timestamps outside allowed skew; license uses highest-seen time |

### Backpressure

- Outbox has configurable max size and age.
- When thresholds are reached, alert locally and in cloud; continue operations.
- If disk is critically low, block new print-job payload storage first, then new media, never delete financial rows.
- Cloud can request a full resync if the outbox is corrupted or too far behind.

---

## 7. Network and security

### Local

- PostgreSQL listens on `127.0.0.1` only; no LAN exposure.
- API listens on LAN interface with TLS.
- Self-signed local CA generated at install; server certificate for `pos.local` and the LAN IP.
- Devices onboard by scanning a QR code containing server URL and one-time pairing code; they must trust the local CA.
- Windows Firewall rule opened only for the API port, scoped to private networks.
- Guest Wi-Fi must not reach the POS VLAN; document network guidance.
- No default passwords; bootstrap token is one-time and expires.
- Device tokens are scoped and revocable.

### Cloud

- TLS 1.2+ at the edge; HSTS.
- API behind Nginx/WAF; rate limiting at edge and application.
- PostgreSQL in a private subnet; only API security group access.
- Secrets in a managed secret store; no secrets in images.
- Sync uses mutual authentication: per-branch credentials + HMAC-signed payloads, replay window, and clock-skew checks.
- Backups encrypted at rest and in transit; restore access audited.

### Tenant separation in transit

Every sync batch is scoped to one business. The cloud rejects a batch whose `business_id` does not match the authenticated branch node. Cross-tenant event injection is tested explicitly.

---

## 8. Identifiers and time

- All entities use application-generated UUIDv7.
- Branch nodes have a stable `node_id`; device IDs are separate.
- Event envelopes include `occurred_at`, `received_at`, `business_day`, and `node_id`.
- Business day is computed locally from the branch timezone and cutoff.
- Cloud stores UTC and the original local business day; reports use the business day, not the cloud server's date.
- NTP is recommended; the installer warns on significant clock drift.

---

## 9. Backup and recovery

| Scope | Method | Frequency | Retention | Verification |
|---|---|---|---|---|
| Local DB | `pg_dump` custom format + optional WAL archive | Nightly + before upgrade | 30 daily, 12 monthly (configurable) | Automated restore into scratch DB weekly |
| Local config | Encrypted export of settings, license, device registry | On change + nightly | 30 days | Restore test in setup wizard |
| Print jobs/outbox | Included in DB backup | Continuous | Bounded | Integrity check |
| Cloud DB | Managed PITR + daily snapshot | Continuous / daily | 35 days (configurable) | Monthly restore drill |
| Object storage | Versioned bucket | Continuous | Per plan | Checksum audit |

- Backups are encrypted (AES-256-GCM) with keys protected by DPAPI locally and KMS in cloud.
- Backup files are never world-readable.
- Restore is available from the desktop app and from a recovery CLI.
- Uninstall preserves data by default; deletion requires explicit typed confirmation and a final backup.

---

## 10. Updates and maintenance

- Application updates are signed and verified before installation.
- Database migrations run with a mandatory pre-migration backup.
- Local updates use a maintenance window; the POS shows a clear unavailable state and blocks new sales, but allows closing open orders.
- Cloud updates use rolling deployment and backward-compatible migrations (expand/contract).
- Automatic updates are configurable: `auto`, `notify`, `manual` (local license terms may restrict update entitlement).
- Rollback is by restoring the pre-migration backup, not by down-migrations in production.
- Sync protocol is versioned; a branch may be one protocol version behind during rollout.

---

## 11. Observability and support

- Local dashboard: service status, DB size, last backup, sync lag, license status, printer status.
- Diagnostic bundle: versions, migration state, redacted config, logs, license status, sync checkpoints, recent errors.
- Optional remote support: time-boxed, consented, audited tunnel/agent; no standing backdoor.
- Cloud: per-tenant dashboards for sales, sync lag, errors, entitlement changes, license expirations.
- Alerts: sync lag > threshold, outbox growth, failed backups, license expiring, repeated print failures, disk pressure.

---

## 12. Deployment profiles in one codebase

Profile differences are configuration and module wiring, not forks:

| Concern | `local` | `hybrid` | `saas` |
|---|---|---|---|
| Auth issuer | Local | Local + cloud | Cloud |
| Tenant source | Single business | Single business + cloud link | JWT/tenant resolution |
| Sync | Disabled | Enabled | Disabled (global aggregation) |
| Billing | Disabled | Optional | Enabled |
| Platform admin | Disabled | Limited | Enabled |
| License issuance | Disabled | Disabled | Enabled |
| Backups | Local scheduler | Local + cloud | Managed |
| Redis | Not required | Not required | Optional |

At startup, the API validates that required modules for the profile are configured and refuses to start in a half-configured state rather than silently degrading.

---

## 13. Failure-mode decisions

| Failure | Decision |
|---|---|
| Cloud unavailable | Never blocks local sales; queue and retry |
| License server unavailable | Use signed token until expiry + grace; never revoke locally without signed evidence |
| Local disk full | Protect DB integrity; stop non-essential writes; alert; do not delete financial data |
| Sync conflict on financial row | Reject merge; preserve both, flag for reconciliation; never overwrite a sale |
| Duplicate event | Deduplicate by `event_id`; return prior acknowledgment |
| Branch restored from old backup | Cloud detects sequence regression; branch re-registers and replays; cloud flags possible duplicates instead of silently accepting |
| Device stolen | Revoke device token; license slot released only by admin; data already local is a physical-security issue |
| Clock rollback | Warn, use highest-seen time for license, reject impossible financial ordering |

---

## 14. Open items

- Cloud provider and data residency (decision D-06).
- Whether hybrid catalog authority defaults to branch or cloud for pilot customers.
- WAL archiving on Windows: optional Phase 11 enhancement vs `pg_dump` only.
- Remote support transport (vendor-hosted relay vs customer VPN).
- Exact retention requirements for Moroccan fiscal records.
