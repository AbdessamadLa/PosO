# Cloud / SaaS Deployment Profile

**Status:** Design baseline, not implemented  
**Profile:** `saas` (and cloud side of `hybrid`)  
**Phase:** 17  
**Related:** [Hybrid deployment](../architecture/hybrid-deployment.md) · [Synchronization](../architecture/synchronization.md) · [Security model](../security/security-model.md)

---

## 1. Scope

The cloud hosts:

- SaaS tenant operations and management web app.
- Platform administration (businesses, editions, licenses, subscriptions).
- License issuance and revocation.
- Sync hub for hybrid branches.
- Central reporting and remote supervision.
- Backups, retention, and observability.

The cloud does **not** sit in the checkout path for hybrid branches. A cloud outage must not stop local sales.

---

## 2. Topology

```mermaid
flowchart TB
    subgraph Edge
      DNS[DNS + TLS]
      LB[Nginx / WAF / rate limits]
    end

    subgraph App
      API1[API instance 1]
      API2[API instance 2]
      Worker[Worker: sync, reports, jobs]
      Admin[Platform admin app]
    end

    subgraph Data
      PG[(Managed PostgreSQL + PITR)]
      Redis[(Redis - optional)]
      Obj[(Object storage: backups, exports)]
    end

    subgraph Ops
      Obs[Logs / metrics / traces]
      Secret[Secret manager / KMS]
    end

    Clients[Clients / branch nodes] --> DNS --> LB
    LB --> API1
    LB --> API2
    Admin --> LB
    API1 --> PG
    API2 --> PG
    API1 --> Redis
    API2 --> Redis
    Worker --> PG
    API1 --> Obj
    Worker --> Obj
    API1 --> Secret
    API1 --> Obs
    API2 --> Obs
    Worker --> Obs
```

Minimum initial footprint: 2 API instances, 1 worker, managed PostgreSQL with PITR, object storage, Nginx/WAF, centralized logs/metrics. Redis is optional and only added when rate limiting/queues require it.

---

## 3. Multi-tenancy

- Shared PostgreSQL schema with `business_id` and RLS.
- Tenant context set transaction-locally from the authenticated principal.
- Platform admin uses a separate path/role, with audited, time-boxed access.
- Per-tenant quotas: requests/minute, export size, sync bandwidth, storage.
- No tenant-specific code branches.
- Enterprise dedicated-database tier is a future option, not an MVP requirement.

---

## 4. Deployment pipeline

1. Build immutable artifacts (API image, web assets, worker image, migrations).
2. Scan dependencies, secrets, and container image.
3. Run unit/integration/migration tests against a disposable PostgreSQL.
4. Deploy migrations with expand/contract compatibility.
5. Rolling deploy API instances behind the load balancer.
6. Run smoke tests (auth, catalog read, checkout sandbox, sync health).
7. Deploy worker.
8. Monitor error rate, latency, sync lag, DB saturation; roll back application if needed.

Migrations must be backward-compatible with the previous app version during a rolling deploy.

---

## 5. Environments

| Environment | Purpose | Data |
|---|---|---|
| Local dev | Developer machine | Synthetic |
| CI | Automated tests | Ephemeral |
| Staging | Pre-release validation | Synthetic/anonymized |
| Production | Customers | Real, encrypted, access-controlled |
| Demo | Sales demonstrations | Seeded, resettable |

No production data in dev/staging without anonymization and approval.

---

## 6. Configuration and secrets

- Environment variables for non-secret config; secret manager for credentials.
- No secrets in images or repositories.
- Per-environment database, storage, SMTP, license-signing references.
- Feature flags for staged rollout, separate from commercial entitlements.
- License signing private key only in KMS/HSM; API requests signing via a restricted service identity.
- Branch sync credentials hashed; rotation supported.

---

## 7. Backups and disaster recovery

| Control | Target |
|---|---|
| Automated backups | Daily full + continuous WAL/PITR |
| RPO | 15 minutes |
| RTO | 1 hour |
| Retention | 35 days (configurable) |
| Restore drills | Monthly |
| Cross-region copy | Recommended for production |
| Backup encryption | At rest and in transit; separate key custody |

Runbooks for: database loss, region outage, bad migration, secret compromise, license service outage, sync corruption.

---

## 8. Observability

- Structured logs with tenant ID (no PII/secrets), correlation IDs.
- Metrics: request rate/latency/errors, DB connections/locks, sync lag, outbox depth, job failures, license expirations, per-tenant usage.
- Traces for checkout and sync paths (sampled).
- Dashboards per service and per tenant health.
- Alerts: 5xx rate, p95 latency, DB saturation, replication/PITR lag, sync dead letters, failed backups, license service errors.
- Audit access to tenant data by platform staff.

---

## 9. Security controls

- WAF/edge rate limiting, TLS 1.2+, HSTS.
- API rate limits per IP, user, device, and tenant.
- MFA mandatory for platform admins; IP allowlist/VPN for admin surfaces.
- Private database subnet; no public DB endpoint.
- Least-privilege service identities.
- Encrypted object storage; signed, time-limited export URLs.
- Dependency/image scanning; SBOM; signed images.
- Periodic penetration testing.
- Tenant isolation tests in CI.
- Data deletion/export workflows with legal holds.

---

## 10. Subscription and licensing operations

- Plans map to editions/modules/limits.
- Billing provider webhooks update subscription status; signature verified.
- Past-due grace, cancellation, pause, and reactivation follow the licensing policy.
- Entitlement changes increment `entitlement_version` and notify connected clients.
- License issuance/renewal/revocation is audited with actor and reason.
- Trial abuse controls: business identity, payment method, rate limits (without over-collecting PII).

---

## 11. Sync hub (hybrid)

- Authenticates branch nodes, validates tenant binding, dedupes events, applies projections.
- Tracks per-branch checkpoints and lag.
- Exposes pull streams for catalog/config/entitlements.
- Handles replay and reconciliation requests.
- Stores dead letters for operational review.
- Never accepts direct financial edits from the cloud into a branch; financial authority stays local.

---

## 12. Capacity and scaling

Initial targets:

- 500 businesses per database cluster.
- 20 devices per branch; 10 branches per business.
- 10,000 orders/day per branch design target.
- 99.9% monthly availability target.

Scaling path:

1. Vertical DB scaling + indexing.
2. Read replicas for reporting.
3. Partition large tables.
4. Separate reporting database/warehouse.
5. Dedicated database tier for enterprise tenants.

Do not introduce Kubernetes or microservices before measurements justify them.

---

## 13. Tenant offboarding

1. Verify ownership and contractual status.
2. Offer full export (catalog, sales, inventory, customers, audit) in a documented format.
3. Apply a retention window and legal hold if required.
4. Revoke licenses/devices and sync credentials.
5. Delete tenant data and backups per policy, with an audit record.
6. Confirm deletion to the customer.

---

## 14. Acceptance criteria

- [ ] Rolling deploy with zero failed checkouts in smoke tests.
- [ ] Tenant isolation tests pass against the deployed configuration.
- [ ] PITR restore drill completed within RTO.
- [ ] Billing webhook signature and grace behavior tested.
- [ ] License issuance/revocation works with the signing service.
- [ ] Hybrid branch continues selling during a simulated cloud outage.
- [ ] Sync lag and dead letters visible in dashboards.
- [ ] Rate limits protect against noisy neighbors.
- [ ] Platform admin access is MFA-protected and audited.
- [ ] Tenant export/deletion runbook tested.
