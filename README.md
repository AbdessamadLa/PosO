# POS Platform

A commercial, modular, multi-business Point of Sale platform with independently sellable editions:

- **Coffee Shop Edition**
- **Restaurant Edition**
- **Minimarket Edition**

All editions share one backend, one database architecture, one catalog, one inventory engine, one sales/payment engine, one licensing system, and one synchronization engine. Editions are **entitlement packages**, not separate codebases or forks.

> **Status: Phase 2 foundation is green; Phase 2 risk spikes are still open.**
> The workspace, API skeleton, Angular shells, shared libraries, Prisma baseline, RLS tests, design tokens, and browser smoke tests exist. The Windows installer, Tauri packaging, Flutter skeleton, and real printer test are not done. No feature-complete POS exists yet, and no hardware compatibility is claimed.

Working product name: **POS Platform** (branding to be decided before commercial release).

---

## 1. Product summary

| Area               | Decision                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------ |
| Architecture       | Modular monolith, deployable as local branch server, local + cloud, or SaaS                |
| Backend            | Node.js + NestJS + TypeScript, REST + WebSockets                                           |
| Database           | PostgreSQL + Prisma, UUIDs, SQL migrations, row-level tenant isolation                     |
| Management web app | Angular standalone components, signals, reactive forms                                     |
| Windows POS        | Angular UI packaged with Tauri 2                                                           |
| Android waiter app | Flutter + Dart, native Kotlin/Java hardware bridges                                        |
| Printing           | Local device agent + ESC/POS/vendor SDK abstraction; no universal compatibility claims     |
| Licensing          | Signed offline-capable license tokens + online activation/renewal/revocation               |
| Sync               | Transactional outbox, idempotent event replication, checkpoints, no table copying          |
| Monorepo           | Nx + pnpm, with the Flutter app kept in the same repository but outside the Nx build graph |
| Launch market      | Morocco; French/Arabic/RTL; MAD; configurable VAT                                          |

---

## 2. Current status

| Area                                         | Status                                          |
| -------------------------------------------- | ----------------------------------------------- |
| Phase 0 documentation                        | Complete                                        |
| Phase 1 architecture/MVP approval            | Complete                                        |
| Nx + pnpm workspace and CI definition        | Complete                                        |
| NestJS API skeleton                          | Complete (health endpoint and error envelope)   |
| Angular web, POS, and kitchen shells         | Complete                                        |
| Shared libraries                             | Complete placeholders + database/UI foundations |
| Prisma baseline and first migration          | Complete (26 tables)                            |
| RLS cross-tenant integration tests           | Passing                                         |
| Design tokens and French/Arabic RTL skeleton | Complete                                        |
| Playwright smoke tests                       | Passing locally with the Chrome channel         |
| Windows installer spike                      | Not started                                     |
| Tauri packaging spike                        | Not started                                     |
| Flutter skeleton/platform channel            | Not started                                     |
| Real printer / hardware spike                | Blocked: no device                              |

Detailed evidence and gaps: [current-progress.md](docs/project/current-progress.md) and [phase-2-spikes.md](docs/project/phase-2-spikes.md).

---

## 3. Documentation index

| Document                                                                                   | Purpose                                                                         |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| [docs/architecture/system-architecture.md](docs/architecture/system-architecture.md)       | System context, modules, request lifecycle, NFRs, technology baseline           |
| [docs/architecture/edition-architecture.md](docs/architecture/edition-architecture.md)     | Editions, modules, feature entitlements, limits, upgrade/downgrade rules        |
| [docs/architecture/hybrid-deployment.md](docs/architecture/hybrid-deployment.md)           | Local-only, local + cloud, and SaaS topologies; authority and degradation rules |
| [docs/architecture/synchronization.md](docs/architecture/synchronization.md)               | Outbox protocol, idempotency, ordering, conflict handling, recovery             |
| [docs/architecture/decision-log.md](docs/architecture/decision-log.md)                     | Architecture decisions and explicit compromises                                 |
| [docs/database/database-design.md](docs/database/database-design.md)                       | Tenancy, schema domains, ERDs, invariants, indexes, transactions, retention     |
| [docs/database/data-dictionary.md](docs/database/data-dictionary.md)                       | Table-by-table data dictionary and key constraints                              |
| [docs/licensing/licensing-system.md](docs/licensing/licensing-system.md)                   | License types, token format, activation, offline validation, revocation         |
| [docs/security/security-model.md](docs/security/security-model.md)                         | Assets, trust boundaries, authentication, authorization, hardening, audit       |
| [docs/api/api-documentation.md](docs/api/api-documentation.md)                             | API conventions, planned endpoint map, WebSocket channels, error model          |
| [docs/deployment/windows-installation.md](docs/deployment/windows-installation.md)         | Windows installer, services, PostgreSQL, first-run setup, update, uninstall     |
| [docs/deployment/local-deployment.md](docs/deployment/local-deployment.md)                 | Local branch installation profile                                               |
| [docs/deployment/cloud-deployment.md](docs/deployment/cloud-deployment.md)                 | SaaS/cloud deployment profile                                                   |
| [docs/mobile/android-integration.md](docs/mobile/android-integration.md)                   | Flutter app, offline behavior, printer/scanner HAL, vendor SDK strategy         |
| [docs/hardware/printer-compatibility.md](docs/hardware/printer-compatibility.md)           | Printing protocols, certification process, tested-device matrix policy          |
| [docs/project/mvp.md](docs/project/mvp.md)                                                 | First sellable release scope and acceptance criteria                            |
| [docs/project/roadmap.md](docs/project/roadmap.md)                                         | Phase plan, exit criteria, estimates, dependencies                              |
| [docs/project/discovery-and-risk-register.md](docs/project/discovery-and-risk-register.md) | Missing requirements, assumptions, risks, open questions                        |
| [docs/project/current-progress.md](docs/project/current-progress.md)                       | Phase 2 status, verification evidence, gaps, and report template                |
| [docs/project/phase-2-spikes.md](docs/project/phase-2-spikes.md)                           | Installer/Tauri/Flutter/printer spike definitions and go/no-go                  |
| [docs/project/phase-1-approval.md](docs/project/phase-1-approval.md)                       | Approved architecture/MVP decisions and Phase 2 authorization                   |

---

## 4. Repository layout

```
pos/
├── apps/
│   ├── api/                  # NestJS API (local / cloud / hybrid profiles)
│   ├── web/                  # Angular management + back office
│   ├── pos-desktop/          # Angular POS UI packaged by Tauri
│   └── kitchen-display/      # Angular KDS/bar screen
├── libs/
│   ├── domain/               # Pure TypeScript business logic
│   ├── contracts/            # DTOs, event contracts, validation schemas
│   ├── database/             # Prisma wrapper, tenant transaction, RLS tests
│   ├── licensing-core/       # Token verification, entitlements, fingerprint
│   ├── sync-core/            # Outbox envelope, retry, checkpoint logic
│   ├── ui/                   # Design tokens, i18n/RTL primitives, UI kit
│   └── testing/              # Fixtures, factories, isolation harness
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── sql/                  # RLS and application-role SQL
├── e2e/                      # Playwright smoke tests
├── tools/                    # Static server used by the browser tests
├── docs/
├── .github/workflows/ci.yml
├── pnpm-workspace.yaml
├── nx.json
└── package.json
```

Planned but not yet created: `apps/device-agent`, `apps/waiter-mobile`, `infrastructure/`, and the Tauri `src-tauri` project. The Flutter app will live in the repository but outside the Nx build graph.

Module boundaries and dependency rules are in [system-architecture.md](docs/architecture/system-architecture.md).

---

## 5. Getting started

### Prerequisites

- Node.js 24 (pinned in `.nvmrc` and `.node-version`).
- pnpm 10.34.10 (`corepack enable`, then `corepack prepare pnpm@10.34.10 --activate`).
- Docker Desktop for the Testcontainers RLS integration test.
- PostgreSQL 17 for manual database work, or use a container.
- Google Chrome or Microsoft Edge for the local Playwright run. Playwright's bundled browser is optional.

On this machine, PowerShell blocks `.ps1` shims. Use `pnpm.cmd`, `npm.cmd`, or `.\node_modules\.bin\nx.cmd` if the un-suffixed command is rejected.

### Install and configure

```powershell
pnpm install
Copy-Item .env.example .env
# Edit DATABASE_URL. Migrations need the database owner; the application
# runtime should use the restricted pos_app role defined in prisma/sql/app-role.sql.
pnpm db:generate
pnpm db:migrate      # development: create/apply migrations
# or, for an existing database:
pnpm db:deploy
```

### Run the applications

Run each target in its own terminal:

```powershell
pnpm exec nx serve api              # http://localhost:3333/api
pnpm exec nx serve web              # http://localhost:4200
pnpm exec nx serve pos-desktop      # http://localhost:4210
pnpm exec nx serve kitchen-display  # http://localhost:4220
```

The API health endpoint is `GET http://localhost:3333/api/health`. The Angular dev servers proxy `/api` to port 3333.

### Verify

| Command             | Purpose                                                                      |
| ------------------- | ---------------------------------------------------------------------------- |
| `pnpm build`        | Build every project                                                          |
| `pnpm test`         | Unit and integration tests; the database suite starts PostgreSQL with Docker |
| `pnpm lint`         | ESLint across the workspace                                                  |
| `pnpm typecheck`    | TypeScript checks for apps and libraries                                     |
| `pnpm format:check` | Prettier check                                                               |
| `pnpm db:deploy`    | Apply committed migrations to a database                                     |
| `pnpm db:studio`    | Open Prisma Studio                                                           |

### Browser smoke tests

```powershell
pnpm build
$env:PLAYWRIGHT_CHANNEL = 'chrome'
pnpm exec playwright test
# or install Playwright's Chromium once:
pnpm e2e:install
pnpm e2e
```

The Playwright tests serve the production Angular bundles on ports 4300, 4310, and 4320. They cover all three shells and the French-to-Arabic RTL switch.

### Database and RLS tests

```powershell
pnpm exec nx run database:test
```

The suite starts `postgres:17-alpine` through Testcontainers, applies the committed migration, and verifies that a second tenant cannot read, insert, update, or delete another tenant's rows.

---

## 6. Non-negotiable engineering rules

1. The backend is authoritative for prices, taxes, discounts, totals, permissions, and entitlements.
2. Every tenant-owned row carries `business_id`; branch-owned rows also carry `branch_id`.
3. Financial and inventory operations run inside database transactions and write an outbox event.
4. No feature is deleted when a license or edition changes; access is gated and data is preserved.
5. Local sales must continue during internet or cloud outages.
6. Hardware compatibility is claimed only after testing the exact device model and firmware.
7. Every schema change is a migration; no manual production schema edits.
8. Documentation is updated in the same phase as the code it describes.

---

## 7. Environment findings

Checked on 2026-12-14:

| Item                        | Result                                                        | Action                                                     |
| --------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------- |
| Repository                  | Git repository on `main`; Phase 2 baseline is being committed | Commit and verify CI                                       |
| Node.js                     | v26.14.0 installed; project pins Node 24                      | Install Node 24 with a version manager before release work |
| pnpm                        | 10.34.10 installed                                            | Matches `packageManager`                                   |
| npm/PowerShell              | `.ps1` shims blocked by execution policy                      | Use `pnpm.cmd`, `npm.cmd`, or `nx.cmd`                     |
| Git                         | 2.56.0                                                        | Ready                                                      |
| Docker                      | Available; used by Testcontainers                             | Required for the RLS integration suite                     |
| Port 3000                   | Occupied by Docker/WSL on this machine                        | API defaults to port 3333; keep proxies in sync            |
| PostgreSQL                  | Verified via the `postgres:17-alpine` container               | Clean migration applied                                    |
| Chrome/Edge                 | Installed                                                     | Used for local Playwright runs                             |
| Flutter/Android toolchain   | Not confirmed                                                 | Phase 2 spike                                              |
| Rust/Tauri toolchain        | Not confirmed                                                 | Phase 2 spike                                              |
| Printer/cash drawer/scanner | Not available                                                 | Hardware claims blocked                                    |

---

## 8. Phase gate

Phase 2 is **not approved yet**. The foundation gate is green, but the phase exit still requires:

- A clean-VM installer spike that starts the API and database.
- A Tauri packaging spike.
- A Flutter skeleton/platform-channel spike.
- A real printer test receipt when hardware is available.
- A short evidence-based review against [phase-2-spikes.md](docs/project/phase-2-spikes.md).

Hardware compatibility remains blocked until real devices are tested. Moroccan e-invoicing remains deferred pending legal review; the project does not claim fiscal compliance.
