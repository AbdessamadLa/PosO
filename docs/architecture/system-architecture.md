# System Architecture

**Status:** Design baseline, not implemented  
**Phase:** 0  
**Related:** [Edition architecture](edition-architecture.md) · [Hybrid deployment](hybrid-deployment.md) · [Synchronization](synchronization.md) · [Database design](../database/database-design.md) · [Security model](../security/security-model.md)

---

## 1. Context and goals

The platform is a commercial POS product sold as independently licensed editions. It must run:

1. Entirely on a business's local infrastructure (no internet required for daily operation).
2. Locally with optional cloud synchronization and remote supervision.
3. Fully hosted as SaaS.

One codebase serves all three. The differences are deployment profile, configuration, license, and entitlements — not separate backends or forked editions.

### Primary quality attributes

| Attribute | Target |
|---|---|
| Correctness of money and stock | Every financial/inventory change is transactional and auditable |
| Offline resilience | Sales, orders, tables, kitchen tickets, and cash continue without internet |
| Tenant isolation | A business can never read or mutate another business's data |
| Touch performance | Local p95 API < 150 ms for cart operations; checkout commit < 500 ms |
| Learnability | Cashier can complete a sale with minimal taps; waiter flow is table-first |
| Deployability | Windows installer on a clean PC; one-command cloud deployment |
| Evolvability | New edition/module adds features and routes without rewriting shared engines |
| Security | OWASP ASVS Level 2 target; local LAN is treated as untrusted |

### Design principles

1. **Modular monolith first.** Modules have explicit boundaries and can be extracted later if scale demands it.
2. **Local authority.** The branch server owns operational transactions. Cloud is a supervisor and aggregator, not a dependency for checkout.
3. **Entitlements are data, not branches in code.** One code path, feature-gated.
4. **Orders are not sales.** Operational workflow and financial records are separate aggregates.
5. **Facts are append-only.** Payments, stock movements, cash movements, audit entries, and outbox events are never updated in place.
6. **The backend computes money.** Clients submit intent (product, quantity, modifiers, discounts), never trusted totals.
7. **Tenant scope is structural.** Every tenant table has `business_id`; RLS and composite foreign keys provide defense in depth.
8. **Hardware is behind an abstraction.** No business logic imports a printer SDK.

---

## 2. System context

```mermaid
flowchart LR
    Owner[Business owner / manager] --> Web[Angular management app]
    Cashier[Cashier] --> POS[Windows POS - Angular + Tauri]
    Waiter[Waiter] --> POS
    Waiter --> Mobile[Flutter Android waiter app]
    Kitchen[Kitchen / bar staff] --> KDS[Kitchen display]
    Admin[Platform administrator] --> AdminApp[Platform admin app]

    POS --> API[Branch / cloud API - NestJS]
    Web --> API
    KDS --> API
    Mobile --> API
    AdminApp --> CloudAPI[Cloud control plane API]

    API --> DB[(PostgreSQL)]
    API --> Agent[Local device agent]
    Agent --> Printer[Thermal printer]
    Agent --> Drawer[Cash drawer]
    Agent --> Scanner[Barcode scanner]
    API <-->|signed events| Cloud[Cloud sync + supervision]
    CloudAPI --> CloudDB[(Cloud PostgreSQL)]
    Cloud <--> CloudDB
    API -.->|license heartbeat| License[License service]
    License -.->|signed token / revocation list| API
```

External actors: business staff, platform staff, optional cloud, optional payment terminal, optional local hardware.

---

## 3. Deployment profiles

One NestJS application, three profiles selected by configuration. Modules that make no sense in a profile are disabled at bootstrap, not compiled out.

| Profile | Runs where | Database | Enabled concerns |
|---|---|---|---|
| `local` | Windows branch server | Local PostgreSQL | Operations, local users, license, local reports, backup |
| `hybrid` | Branch server + cloud | Local PostgreSQL + cloud PostgreSQL | Everything in local + outbox sync + cloud dashboard |
| `saas` | Cloud | Managed PostgreSQL | Multi-tenant operations, subscriptions, centralized reporting, platform admin |

```mermaid
flowchart TB
    subgraph Local["Scenario 1: Local only"]
      L1[POS / KDS / Web] --> L2[Branch API]
      L2 --> L3[(Local PostgreSQL)]
      L2 --> L4[Device agent]
    end

    subgraph Hybrid["Scenario 2: Local + cloud"]
      H1[POS / KDS / Web] --> H2[Branch API]
      H2 --> H3[(Local PostgreSQL)]
      H2 --> H4[Outbox sync]
      H4 --> H5[Cloud API]
      H5 --> H6[(Cloud PostgreSQL)]
      H5 --> H7[Remote dashboard]
    end

    subgraph SaaS["Scenario 3: Cloud SaaS"]
      S1[POS / KDS / Web] --> S2[Cloud API]
      S2 --> S3[(Cloud PostgreSQL)]
    end
```

In SaaS, the same API runs with `profile=saas`; a browser or Tauri client points at the cloud. A SaaS tenant can later add a local branch server for offline resilience using the hybrid profile.

Details: [hybrid-deployment.md](hybrid-deployment.md).

---

## 4. Logical architecture

```mermaid
flowchart TB
    subgraph Clients
      Angular[Angular apps]
      Flutter[Flutter app]
      Tauri[Tauri shell]
    end

    subgraph API["NestJS API"]
      HTTP[REST controllers + WebSocket gateways]
      Guard[Auth / tenant / entitlement / permission guards]
      UseCases[Application use cases]
      Domain[Domain services and policies]
      Repos[Repositories / Prisma adapters]
      Outbox[Transactional outbox]
      Jobs[Background jobs]
    end

    subgraph Data
      PG[(PostgreSQL)]
    end

    Angular --> HTTP
    Flutter --> HTTP
    Tauri --> Angular
    HTTP --> Guard --> UseCases --> Domain --> Repos --> PG
    UseCases --> Outbox --> PG
    Jobs --> PG
    Outbox --> Jobs
```

### Layer rules

- **Controllers/gateways** only translate transport to use-case input. No business rules.
- **Application use cases** orchestrate authorization, transactions, domain services, persistence, and outbox.
- **Domain** is pure TypeScript: entities, value objects, policies, calculations. No NestJS, Prisma, HTTP, or Angular imports.
- **Repositories** are interfaces owned by the domain/application layer; Prisma implementations live in infrastructure.
- **Contracts** (Zod schemas, DTOs, event payloads) are shared by API and Angular; Flutter has generated equivalents or a hand-maintained subset with contract tests.
- **UI** never computes authoritative totals, taxes, or availability.

### Module boundaries

| Module | Owns | Depends on | Exposes |
|---|---|---|---|
| `identity` | users, roles, permissions, sessions, refresh tokens, devices | business | auth, user administration, permission checks |
| `business` | businesses, branches, settings, locales, currencies | identity | tenant/branch context, settings |
| `licensing` | editions, modules, features, licenses, subscriptions, entitlements, overrides | business | entitlement checks, limits, license events |
| `catalog` | categories, products, variants, barcodes, prices, taxes, modifiers, units | business | product lookup, price resolution |
| `inventory` | inventory items, locations, balances, movements, recipes, counts, transfers, waste | catalog | stock availability, consumption, valuation |
| `purchasing` | suppliers, purchase orders, goods receipts | inventory, catalog | receiving, supplier management |
| `ordering` | orders, order items, order events, table sessions, tables, dining areas | catalog, tables | order lifecycle, split/merge/transfer |
| `tables` | dining areas, tables, sessions, layout | business | table state |
| `preparation` | stations, routing, kitchen tickets, ticket items | ordering, catalog | ticket lifecycle, station queues |
| `sales` | sales, sale items, discounts, refunds, customers | ordering, catalog, inventory | checkout, refunds, history |
| `payments` | payments, allocations, payment methods | sales, cash | capture, deposits, split/partial payment |
| `cash` | cash registers, sessions, movements, expenses | payments, business | shift open/close, reconciliation |
| `receipts` | receipt templates, print jobs | sales, licensing | receipt rendering, print queue |
| `reporting` | read models, report queries, exports | sales, inventory, cash | dashboards, reports |
| `sync` | outbox, checkpoints, batches, conflicts, idempotency | all event producers | push/pull replication |
| `devices` | device registration, pairing, fingerprints, health | identity, licensing | device lifecycle |
| `audit` | audit log | all | append-only sensitive-action record |
| `notifications` | in-app/WebSocket notifications | ordering, preparation, sync | realtime events |
| `platform-admin` | cross-tenant administration, license issuance | licensing, business | platform operations (cloud only) |

Cross-module access is through exported application services, not by importing another module's repositories or tables.

---

## 5. Request lifecycle

```mermaid
sequenceDiagram
    participant C as Client
    participant G as Guards
    participant U as Use case
    participant T as Tenant transaction
    participant D as Domain
    participant P as PostgreSQL
    participant O as Outbox

    C->>G: HTTP request + JWT
    G->>G: authenticate, resolve business/branch
    G->>G: check entitlement + permission + limits
    G->>U: validated input (Zod)
    U->>T: begin transaction
    T->>P: SET LOCAL app.business_id / app.user_id
    U->>D: execute business rules
    D->>P: read/write via repository
    U->>O: append domain event(s)
    T->>P: COMMIT
    U-->>C: response (authoritative totals, version)
```

Guard order:

1. **Authentication** — access token validity, session state, device status.
2. **Tenant resolution** — business from the authenticated principal; branch from route/header (never an unverified body field) and verified against authorized branch access.
3. **Entitlement** — `@RequiresFeature('tables.layout')` and limit checks.
4. **Permission** — RBAC permission for the action, optionally branch-scoped.
5. **Validation** — Zod schema; unknown fields rejected.
6. **Idempotency** — required on financial and sync commands.

Route-level guards are not enough for multi-step commands. Use cases re-assert critical policies (for example, refund approval, discount thresholds, stock policy).

### Pre-authentication tenant resolution

Authenticated requests resolve the business from the token and then verify branch access. Identity endpoints cannot do that, because there is no token yet, and RLS hides tenant rows until `app.business_id` is set. These flows therefore reverse the order deliberately:

1. Resolve the workspace from an explicit slug in the login body or refresh request. Local installs pin it from configuration.
2. Look up only the fields needed for the flow through a narrowly scoped `SECURITY DEFINER` function (`auth_lookup_user`, `auth_lookup_refresh`), scoped to that `business_id`.
3. Verify password/PIN/refresh token and device state.
4. Issue a token carrying `business_id`; subsequent requests use the normal guard order and tenant transaction.

Rules: no global search by email or token hash; no dynamic SQL in lookup functions; rate-limit and audit failures; return the same `INVALID_CREDENTIALS` result for an unknown workspace and a wrong password; never accept `business_id` from a request body after login. The slug is a routing hint, not a secret.

Details: [security-model.md](../security/security-model.md) and [data-dictionary.md](../database/data-dictionary.md).

---

## 6. Multi-tenancy and authorization

Three independent axes, never conflated:

| Axis | Question | Enforced by |
|---|---|---|
| **Tenant** | Which business/branch owns this row? | `business_id`, `branch_id`, RLS, composite FKs, tenant transaction wrapper |
| **Entitlement** | Did this business buy this capability? | Licensing module, feature guard, limit checks |
| **Permission** | May this user perform this action? | RBAC + branch access + approval thresholds |

A user may have permission but no entitlement; a business may own an entitlement but a cashier lacks permission.

### Tenant isolation

- Every tenant table has `business_id uuid not null`.
- Branch-scoped tables also have `branch_id uuid not null`.
- Foreign keys are composite: `(business_id, branch_id) → branches(business_id, id)`.
- RLS policy on tenant tables: `business_id = current_setting('app.business_id')::uuid`.
- All tenant queries run inside `TenantTransaction`, which sets `app.business_id` and `app.user_id` transaction-locally.
- The application database role is not table owner and does not have `BYPASSRLS`.
- Platform administration uses a separate role/connection with audited access, never the tenant request path.
- SaaS allows shared schema; enterprise dedicated databases remain a future option.

Details and SQL: [database-design.md](../database/database-design.md).

### Authorization model

- Permissions are stable keys such as `sales.refund`, `inventory.adjust`, `cash.close`, `catalog.product.write`, `staff.role.assign`.
- Roles are business-scoped and editable, with system roles seeded: owner, branch manager, cashier, waiter, kitchen/bar, stock manager.
- Users can be assigned to roles globally or per branch (`user_branch_access`).
- Sensitive actions can require an approver (`approved_by`) even when the actor has permission.
- Backend is the authority; frontend only hides unavailable actions.

---

## 7. API and realtime contracts

### REST

- Base path `/api/v1`.
- JSON only; UTC ISO-8601 timestamps; money as decimal strings, never floats.
- Problem+JSON error shape with stable `code` values.
- Cursor pagination; no offset pagination for large ledgers.
- `Idempotency-Key` required for checkout, payment, refund, stock, cash, and sync commands.
- Optimistic concurrency via `version`/`If-Match` for editable master data.
- OpenAPI generated from NestJS + Zod contracts; Angular client generated from OpenAPI.

### WebSockets

- Namespace `/ws`, JWT in the connection handshake (not query string).
- Rooms scoped by `business:{id}`, `branch:{id}`, `station:{id}`, `user:{id}`.
- Server validates room membership; clients cannot subscribe to arbitrary rooms.
- Events are notifications, not authoritative state. Clients refetch after reconnect or missed sequence.
- Each event carries `event_id`, `sequence`, `occurred_at`, and aggregate version.

Planned endpoint map and events: [api-documentation.md](../api/api-documentation.md).

---

## 8. Data and transaction strategy

### Identifiers

- Application-generated **UUIDv7** for time-ordered distributed IDs.
- No auto-increment business identifiers exposed to clients.
- Human-readable document numbers are separate (`sale_number`, `order_number`) and generated per branch.

### Money and quantities

- PostgreSQL `numeric(19,4)` for money, `numeric(19,6)` for quantities.
- TypeScript uses `decimal.js` through a shared `Money`/`Quantity` value object.
- No floating-point arithmetic for financial values.
- Currency stored with each financial row; business default currency configurable.
- Rounding policy configured per business; adjustments stored explicitly.

### Transactions

- Interactive transactions with `READ COMMITTED` and explicit row locks (`SELECT ... FOR UPDATE`) for balances, sequences, and cash sessions.
- Unique constraints enforce idempotency and prevent duplicates.
- Every financial/inventory transaction writes domain event(s) to `outbox_events` **in the same transaction**.
- After-commit handlers may update read models or send WebSocket notifications; they must be retryable.

### Immutability

Append-only: `stock_movements`, `payments`, `cash_movements`, `refunds` (state transitions only), `audit_logs`, `outbox_events`, `license_events`, `order_events`.

Master data uses soft delete (`deleted_at`) and remains referenced by historical snapshots. Financial rows are never hard-deleted.

### Time

- Store `timestamptz` in UTC.
- Store `business_day date` computed from branch timezone and configured cutoff.
- Store the recipe version and price/tax snapshots used by each sale item.

---

## 9. Licensing integration

The licensing module resolves an **effective entitlement set** per business and exposes:

```ts
can(businessId, featureKey): boolean
require(featureKey): void            // throws FeatureNotEntitledException
limit(businessId, limitKey): number
status(businessId): LicenseStatus    // active | grace | restricted | expired
```

Enforcement points:

- HTTP guards and use cases.
- WebSocket room access and event emission.
- Background jobs (re-check before processing).
- Report exports.
- Device and branch creation (limits).

Frontend receives `GET /api/v1/me/capabilities` and uses it for routing, menus, and action visibility. This is UX only; the backend remains authoritative.

No feature disablement deletes data. Details: [edition-architecture.md](edition-architecture.md) and [licensing-system.md](../licensing/licensing-system.md).

---

## 10. Synchronization integration

- Branch server is authoritative for orders, sales, payments, refunds, cash, and stock movements.
- Each transaction appends an outbox event with a stable UUID, aggregate version, and idempotency key.
- Cloud consumer deduplicates by `event_id` and applies events to its mirror/read models.
- Cloud-to-branch messages handle catalog/settings pushes, entitlement changes, remote commands, and revocations.
- Conflict policy is per entity; financial facts are never merged or overwritten.

Details: [synchronization.md](synchronization.md).

---

## 11. Hardware integration

| Client | Mechanism |
|---|---|
| Windows POS | Tauri shell + Angular; invokes local device agent over authenticated loopback API |
| Device agent | Windows service/background app; ESC/POS, Windows spooler, serial/USB, cash drawer kick, scanner input; owns print job execution |
| Kitchen display | Browser/Angular on LAN; printing optional through agent on the KDS PC |
| Android waiter | Flutter platform channels to vendor SDKs for integrated printer, Bluetooth, network, scanner, drawer |

Print jobs are persisted and separated from sales. A failed print never rolls back or duplicates a sale. Reprints are audited.

Details: [android-integration.md](../mobile/android-integration.md) and [printer-compatibility.md](../hardware/printer-compatibility.md).

---

## 12. Security architecture (summary)

- Argon2id password hashing; password policy; optional TOTP MFA for owners and platform admins.
- Short-lived access JWT + rotating refresh token stored hashed; reuse detection; device binding.
- Permission and entitlement checks server-side on every request.
- RLS + composite FKs + tenant wrapper as defense in depth.
- TLS everywhere; local CA onboarding for LAN devices; no PostgreSQL exposure.
- Rate limiting on auth, checkout, license, and sync endpoints.
- Append-only audit log for refunds, discounts, stock adjustments, cash operations, permission changes, and license changes.
- Secrets never in frontend bundles; Windows secrets protected with DPAPI; cloud secrets in a managed secret store.
- Signed application updates and signed license tokens.
- Backups encrypted; restore tested.

Full model: [security-model.md](../security/security-model.md).

---

## 13. Observability

| Signal | Local | Cloud |
|---|---|---|
| Logs | Structured JSON, rotating files, redaction | Centralized (Loki/CloudWatch equivalent) |
| Metrics | Health endpoint, disk/DB/service status | OpenTelemetry metrics + dashboards |
| Traces | Optional, sampled | OpenTelemetry traces |
| Audit | Local DB, exported in diagnostics | Central append-only store |
| Alerts | Windows service/db/backup failures surfaced in app | Pager/alerting for API, DB, sync lag, license service |

A one-click diagnostic bundle includes versions, config redacted, logs, migration status, license status, and recent errors. It excludes customer financial data by default.

---

## 14. Non-functional targets

| Area | Target |
|---|---|
| Local API latency | p95 < 150 ms for catalog/cart reads, p95 < 300 ms for order writes |
| Checkout commit | < 500 ms on reference hardware, excluding printer |
| Realtime ticket delivery | < 2 s on LAN, p95 |
| Local availability | Operations continue with no internet; service auto-restart |
| Cloud availability | 99.9% monthly target (SaaS) |
| RPO | Local 24 h (optional WAL), cloud 15 min |
| RTO | Local 4 h, cloud 1 h |
| Scale per branch | 20 devices, 5 stations, 100k SKUs, 10k orders/day design target |
| Scale per SaaS cluster | 500 businesses initially, partitioned growth path |
| Data retention | Financial/audit configurable, default 10 years; operational logs shorter |
| Languages | French, Arabic (RTL), English; extensible |
| Browsers | Last two versions of Chromium/Firefox/Safari for management UI |
| Windows | Windows 11 23H2+ primary; Windows 10 22H2 with ESU secondary |
| Android | Android 10+ on supported arm64 POS devices |
| Accessibility | WCAG 2.1 AA target for back office; large touch targets in POS |

---

## 15. Technology baseline

Versions are pinned in Phase 1 after compatibility verification; the table is the intended baseline, not a claim about the latest release.

| Layer | Technology | Notes |
|---|---|---|
| Runtime | Node.js 24 LTS | Current machine has Node 26; use LTS for production |
| Package manager | pnpm 10 + Corepack | Lockfile committed; workspace protocol |
| Monorepo | Nx | Tags enforce module boundaries; affected builds |
| API | NestJS 11, TypeScript strict | REST + WebSockets |
| ORM | Prisma | Migrations as SQL; RLS via raw SQL migrations |
| Database | PostgreSQL 17 | Local bundled build; managed cloud instance |
| Validation | Zod | Shared contracts, OpenAPI generation |
| Web | Angular (current stable), standalone components, signals, reactive forms | Transloco for i18n |
| Desktop | Tauri 2 + Angular + WebView2 | MSI/EXE via installer wrapper |
| Android | Flutter 3.x, Dart, Kotlin/Java bridges | Riverpod, drift, go_router |
| Printing | ESC/POS + vendor SDK adapters | No universal claim |
| Cloud infra | Docker, Docker Compose, Nginx, managed PostgreSQL | Kubernetes not required initially |
| Observability | Pino, OpenTelemetry | Optional Sentry-compatible error reporting |
| Testing | Vitest/Jest, Testcontainers, Supertest, Playwright, Flutter test/integration_test | See roadmap |

Redis is **not** required for local installations. Cloud may use it for rate limiting/queues if measurements justify it; the transactional outbox is the source of truth.

---

## 16. Repository and dependency rules

### Nx tags

| Tag | Values |
|---|---|
| `type` | `app`, `lib`, `tool` |
| `scope` | `api`, `web`, `desktop`, `mobile`, `shared`, `infra` |
| `domain` | `identity`, `catalog`, `inventory`, `ordering`, `sales`, `licensing`, `sync`, `ui` |

Enforced rules:

- `scope:shared` cannot depend on `scope:api` or an app.
- `type:app` cannot be imported by a library.
- Domain libraries cannot import NestJS, Prisma, Angular, or Tauri.
- The Flutter app may consume generated API contracts but not TypeScript source directly.
- UI libraries cannot import database or domain-persistence code.

### Build and release

- CI: lint, typecheck, unit tests, integration tests, migration check, build all affected apps.
- Artifacts: API bundle, Angular builds, Tauri installer, Flutter APK/AAB, Docker images, SBOM, checksums.
- Releases are signed; update manifests are signed.
- Database migrations are forward-only in production and paired with a pre-migration backup.

---

## 17. Key compromises (explicit)

1. **Modular monolith instead of microservices.** Simpler local installation and transactions; module boundaries preserve a future extraction path.
2. **Shared schema + RLS instead of database-per-tenant.** Operationally sane SaaS at the target scale; dedicated DB tier can be added for enterprise.
3. **Bundled PostgreSQL service instead of SQLite/Docker locally.** SQLite cannot serve multiple LAN devices with the required concurrency; Docker is too heavy and fragile for a normal Windows install.
4. **Signed offline license with grace instead of always-online validation.** Meets the "no permanent internet" rule; determined piracy is mitigated, not eliminated.
5. **Recorded card payments in MVP instead of certified terminal integration.** Avoids vendor certification blocking the first release; adapter boundary is designed now.
6. **Windows desktop first, Android second.** The desktop POS is the revenue-critical path; Flutter follows with the same API.
7. **Inno Setup EXE rather than pure MSI.** Reliable orchestration of PostgreSQL, services, firewall rules, and first-run setup; MSI can be added if a channel requires it.
8. **No Redis locally.** Fewer moving parts on customer PCs; database-backed jobs and outbox are sufficient.
9. **No offline card payments.** Financial risk outweighs convenience in MVP.
10. **Shared Angular codebase for POS, KDS, and back office, with separate entry apps and route-level bundles.** Reuse without forcing one screen layout on every role.

---

## 18. Open architecture questions

Tracked in [discovery-and-risk-register.md](../project/discovery-and-risk-register.md#6-decisions-required-from-the-product-owner):

- Launch-market fiscal requirements.
- Android in first sellable MVP or immediately after.
- Installer format commitment.
- Cloud provider/data residency.
- Real hardware availability for certification.
