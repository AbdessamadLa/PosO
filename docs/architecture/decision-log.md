# Architecture Decision Log

**Status:** Accepted as design baseline; review at each phase gate  
**Format:** lightweight ADR index. A decision is changed only by adding a new entry, not by editing history.

| ID | Decision | Rationale | Consequences / compromise |
|---|---|---|---|
| ADR-001 | Modular monolith (NestJS) with explicit module boundaries, not microservices | Local installation must be simple, transactional, and supportable; distributed systems would multiply failure modes | Must enforce boundaries with Nx tags/code review; extraction later is possible but not free |
| ADR-002 | One API codebase with `local`, `hybrid`, and `saas` profiles | Prevents divergent business logic across deployment models | Profile wiring and configuration validation must be rigorous |
| ADR-003 | PostgreSQL everywhere; SQLite only for mobile/local caches | LAN concurrency, transactions, RLS, reporting, and durability | Windows installer must manage a PostgreSQL service |
| ADR-004 | Shared schema multi-tenancy with `business_id` + RLS + composite FKs | Operationally efficient SaaS; strong isolation defense in depth | Requires tenant transaction wrapper and isolation test suite; enterprise dedicated DB is a future tier |
| ADR-005 | Editions are data-driven entitlement packages | Sell editions independently without forks or reinstalls | Feature catalog and entitlement resolver become critical infrastructure |
| ADR-006 | Backend enforces entitlements at routes, use cases, sockets, jobs, and limits | Frontend route hiding is not security | Every new gated endpoint needs a matrix test |
| ADR-007 | Feature disablement never deletes data; read/export remain for owners | Contractual fairness and data preservation | Some disabled features still expose historical reads; UI must explain this |
| ADR-008 | Offline-capable signed license tokens + online renewal/revocation | Local operation must not depend on permanent connectivity | Determined piracy is mitigated, not prevented; grace policy is configurable |
| ADR-009 | Orders and sales are separate aggregates | Table/kitchen workflow precedes payment; supports split/partial flows | More states and events to model and test |
| ADR-010 | Append-only stock movements with projected balances | Auditability, sync safety, historical reconstruction | Balance repair jobs and reconciliation reports are required |
| ADR-011 | Unify ingredients and saleable goods as inventory items linked optionally to product variants | One stock engine; supports "sold and used as ingredient" | Naming deviates from the literal `ingredients` table in the specification; documented mapping |
| ADR-012 | `numeric(19,4)` money, `numeric(19,6)` quantities, decimal.js in code | No floating-point money errors; exact totals | Slightly more verbose code; serialization as strings |
| ADR-013 | Application-generated UUIDv7 identifiers | Distributed creation, sync, time-ordered indexes | Requires centralized ID utility; no DB-generated business IDs |
| ADR-014 | Transactional outbox + domain events; no table replication | Semantic, idempotent, tenant-safe sync | Event contracts and replay tooling must be maintained |
| ADR-015 | Branch is authority for operational facts; cloud for licensing/aggregation | Offline resilience and financial correctness | Bidirectional catalog/settings flows need authority settings and conflict UI |
| ADR-016 | Windows local install uses bundled PostgreSQL + WinSW services + Inno Setup, not Docker | A normal Windows installation without Docker Desktop | Installer is a first-class product; dedicated spike and clean-VM testing |
| ADR-017 | Tauri 2 shell around Angular; hardware through a local device agent | Native integration and updater without Electron weight | Extra process to install, monitor, and secure |
| ADR-018 | Print jobs are persisted separately and are idempotent | Printer failure must never duplicate or cancel a sale | Reprint and print-status UI required; storage bounded |
| ADR-019 | Flutter + drift + vendor SDK platform channels for Android | Native POS hardware access and offline queueing | Hardware matrix and per-vendor adapters; no universal support claim |
| ADR-020 | Angular standalone components, signals, Transloco, design tokens | Modern, maintainable, RTL-ready UI shared across apps | Team familiarity and discipline required |
| ADR-021 | OpenAPI generated from Zod-backed contracts | One source of truth for Angular and API; typed client | Flutter contract coverage requires generated or tested equivalents |
| ADR-022 | No Redis in local installs | Fewer services on customer PCs | Cloud may add Redis only when metrics justify it |
| ADR-023 | Recorded card payments in MVP; terminal integration later | Avoids certification blocking first sale | Must clearly label payments as recorded, not captured |
| ADR-024 | No offline card payments | Duplicate/chargeback risk exceeds benefit | Android offline mode is order capture only in MVP |
| ADR-025 | Inno Setup EXE as primary installer | Reliable service/DB/firewall orchestration | MSI channel may require a later WiX wrapper |
| ADR-026 | Windows-first MVP, Flutter immediately after | Desktop POS is revenue-critical and testable sooner | Android cannot be promised at initial launch |
| ADR-027 | Local TLS with a generated CA and QR onboarding | POS LAN is untrusted; no plaintext credentials | Device trust onboarding must be simple and documented |
| ADR-028 | Essential operations drain window after entitlement/limit loss | Prevents stranded open orders and cash sessions | Status transitions and drain rules must be explicit in licensing |
| ADR-029 | Migrations forward-only in production; rollback by backup restore | Down-migrations are unsafe with real financial data | Requires disciplined migration review and pre-upgrade backups |
| ADR-030 | Documentation and phase reports are part of "done" | Commercial maintainability and honest progress | Adds work to every phase; enforced at phase gate |
| ADR-031 | Tenant resolution precedes authentication on identity endpoints via workspace slug + scoped `SECURITY DEFINER` lookups | RLS needs `business_id` before any tenant row can be read, and login must not scan all tenants | Auth functions need separate review, rate limits, and uniform errors; slug becomes a routing identifier that must be stable |
| ADR-032 | One order may produce multiple sibling sales for a split bill, linked by `split_group_id`, with disjoint item ownership and one atomic checkout | Supports split-by-item/guest without editing financial documents | Checkout must validate full allocation and reconcile totals; reports must group siblings explicitly |
| ADR-033 | Payments may be captured against an open order as deposits; allocation to sale(s) happens at finalization | Real cafés take deposits/pre-payments, and revenue must not be recognized early | Adds an order-level allocation state, void-before-sale flow, and deposit reconciliation reporting |
| ADR-034 | Use a classic TypeScript setup with path mappings and per-library `rootDir`, not Nx project references/`composite` | Angular generators rejected the Nx solution setup; the classic layout keeps generators and builds working | Buildable libraries must remain self-contained; `libs/database` mirrors `TenantContext` instead of importing `contracts`. Revisit before cross-library domain code grows |
| ADR-035 | Pin Vitest 4 and use `unplugin-swc` for NestJS API tests; Angular apps use `@angular/build:unit-test` | Vitest's default transform does not emit NestJS decorator metadata; SWC preserves dependency injection | Extra test configuration and version alignment; Angular and Node suites use different runners internally |
| ADR-036 | Pin Prisma 6.19.3 with the generated client and `DATABASE_URL`; defer Prisma 7/8 | Stable NestJS runtime behavior for the baseline; Prisma 7/8 changes generators and driver adapters | Upgrade requires a dedicated planning and migration task; no automatic major upgrades |
| ADR-037 | RLS runtime contract: transaction-local `app.business_id`/`app.user_id`, `NULLIF` predicates, restricted `pos_app` role, append-only audit/license events | Defense in depth for shared-schema tenancy; missing context must fail closed, not raise cast errors | Every repository/use case must receive the tenant transaction client; migrations run as the owner while the API runs as `pos_app` |
| ADR-038 | Phase 2 ships a typed French/Arabic dictionary and RTL service; Transloco adoption is deferred until message extraction/plural workflows are needed | Keeps the shell dependency-free, testable, and RTL-correct now without premature catalog tooling | Supersedes the Transloco-specific part of ADR-020; a later migration must preserve keys, locale persistence, and RTL behavior |
| ADR-039 | Playwright smoke tests serve built static bundles through `tools/static-server.mjs`, with an optional installed Chrome channel | Deterministic tests without dev-server startup races; the same bundles are tested in CI and locally | `pnpm e2e` requires a build first; CI must install Playwright's browser or use an available Chrome channel |
| ADR-040 | The Phase 2 database baseline covers tenancy, identity, and the licensing catalog only; catalog/order/sale/stock aggregates are deferred | Avoids locking financial and inventory schema before the vertical feature slices are designed | Later phases add migrations for domain aggregates; the baseline is intentionally not feature-complete |

## Deferred decisions

| Topic | Needed by | Notes |
|---|---|---|
| Cloud provider and region | Phase 17 | Architecture is provider-neutral; data residency may force a choice earlier |
| MSI/WiX channel | Phase 11 | Only if a distribution partner requires MSI |
| Payment terminal vendors | Phase 10/13 | Adapter interface first; certification per vendor |
| Moroccan e-invoicing integration | Before regulated launch | Requires legal review and possibly a certified provider |
| Enterprise dedicated-database tier | After SaaS traction | Shared schema is the default |
| Remote support transport | Phase 11 | Consented, time-boxed, audited |
