# Current Progress

**Last updated:** 2026-12-20  
**Current phase:** 2 in progress — monorepo/foundation proven; Flutter mock platform-channel spike proven; Tauri packaging builds locally; Windows installer artifact compiles but is not clean-VM validated; real hardware evidence still open  
**Status:** The local foundation is green and testable. Phase 2 is **not** ready for approval until a clean-VM installer run and real printer/hardware evidence exist. No feature-complete POS runtime exists yet.

**Related:** [Phase 1 approval](phase-1-approval.md) · [Phase 2 spikes](phase-2-spikes.md) · [Roadmap](roadmap.md) · [Risk register](discovery-and-risk-register.md)

---

## 1. Executive status

Phase 0 documentation and the Phase 1 approval baseline are complete. Phase 2 has produced a working Nx/pnpm workspace, NestJS API skeleton, three Angular shell applications, shared libraries, a PostgreSQL/Prisma baseline with Row-Level Security (RLS), shared design tokens and French/Arabic RTL primitives, and automated unit, integration, and browser smoke tests.

The following Phase 2 exit gates are proven locally:

| Gate | Status | Evidence |
|---|---|---|
| `pnpm build`, `pnpm test`, `pnpm lint` green | **Pass** | 11/11 projects for each target on 2026-12-14 |
| Type checking green | **Pass** | 11/11 projects |
| Migration runs on a clean database | **Pass** | `20261214000000_init` applied to PostgreSQL 17; 26 public tables |
| RLS blocks cross-tenant access automatically | **Pass** | 7 Testcontainers integration tests |
| Design tokens and i18n/RTL skeleton | **Pass** | Shared `libs/ui`; French/Arabic switch verified in Playwright |
| Browser smoke test | **Pass** | 4/4 Playwright tests using the installed Chrome channel |
| Installer starts API + DB on a clean VM | **Artifact compiled, not validated** | Inno Setup installer compiles with bundled Node/PostgreSQL/WinSW/API/web/Tauri payload; no clean-VM install/start/backup/uninstall run |
| Printer prints a test receipt | **Blocked** | No real receipt printer available |
| Tauri packaging spike | **Pass (local build/packaging evidence)** | `apps/pos-desktop/src-tauri` builds EXE + NSIS/MSI bundles on Windows 11; no clean-machine runtime/signing evidence |
| Flutter/platform-channel spike | **Pass (mock bridge, no real device)** | `apps/waiter-mobile` analyze/test/APK pass; mock channel only |

**Go/no-go:** foundation architecture is **provisionally go**; full Phase 2 exit is **no-go until the installer and hardware spikes are completed**. The fallback options are recorded in [phase-2-spikes.md](phase-2-spikes.md).

---

## 2. Implemented in Phase 2

### Workspace and toolchain

- Git repository initialized on `main` with `.gitignore`, `.editorconfig`, `.prettierignore`, `.prettierrc`, `.nvmrc`, and `.node-version` (Node 24).
- pnpm 10.34.10 workspace with Nx 24.1.0.
- Root scripts for build, test, lint, typecheck, formatting, Prisma lifecycle, and Playwright.
- GitHub Actions CI workflow for install, format check, lint, test, build, and typecheck.
- Nx module-boundary rules for application/library type, scope, and domain tags; shared libraries are consumed as TypeScript source through path mappings.

### Applications

| Project | Current state |
|---|---|
| `apps/api` | NestJS 12 skeleton with a health endpoint, strict TypeScript, ESLint, Vitest, and Swagger-ready structure |
| `apps/web` | Angular 22 management/back-office shell |
| `apps/pos-desktop` | Angular 22 POS shell intended for Tauri packaging |
| `apps/kitchen-display` | Angular 22 kitchen-display shell with dark theme tokens |

The shells share branding, an offline badge, a French/Arabic language switch, and design-token styling.

### Shared libraries

`libs/contracts`, `libs/domain`, `libs/database`, `libs/ui`, `libs/licensing-core`, `libs/sync-core`, and `libs/testing` are generated, tagged, and buildable. `libs/database` contains the tenant transaction wrapper and the RLS integration suite. `libs/ui` contains design tokens, the light/dark themes, the French/Arabic dictionaries, `I18nService`, and the `LanguageSwitcher`.

### Database and tenancy

- Prisma 6.19.3 baseline schema with 26 tables covering tenancy, identity, and the licensing catalog.
- First migration `prisma/migrations/20261214000000_init/migration.sql`.
- Shared-schema tenancy with `business_id` and PostgreSQL RLS.
- `withTenantTransaction()` sets transaction-local `app.business_id` and `app.user_id` before tenant work.
- RLS predicates use `NULLIF(current_setting('app.business_id', true), '')::uuid`, so missing or empty context returns no rows instead of raising a cast error.
- `prisma/sql/app-role.sql` defines the non-owner `pos_app` role with DML-only tenant access, read-only global catalogs, and append-only audit/license events.
- Composite foreign keys, integrity checks, and partial unique indexes protect tenant-owned data.
- Application timestamps support both Prisma updates and raw SQL inserts.

### UI foundation

- CSS custom-property design tokens for brand, semantic colors, spacing, typography, radii, shadows, focus rings, touch targets, transitions, and layering.
- Light theme by default; `data-theme="dark"` for the kitchen display.
- Logical CSS properties (`padding-inline`, `margin-inline`, `inset-inline`) keep layout RTL-safe.
- French is the default locale; Arabic switches `html[lang="ar"]` and `html[dir="rtl"]`.
- The selected locale persists under `pos.locale`.
- MAD is formatted with `Intl.NumberFormat('fr-MA' | 'ar-MA')`.
- `LanguageSwitcher` is keyboard-accessible and exposes `aria-pressed` state.

### Test infrastructure

- Vitest 4 for shared libraries and the API; Angular uses the `@angular/build:unit-test` builder.
- The API Vitest setup uses `unplugin-swc` so NestJS decorator metadata is emitted correctly.
- Testcontainers starts PostgreSQL 17 for the RLS and migration tests.
- Playwright smoke tests serve the production Angular bundles from a small static server on ports 4300/4310/4320.
- The Playwright run covers all three shells and the French-to-Arabic RTL switch.

---

## 3. Verification evidence

All commands below were run on 2026-12-14 from the repository root unless stated otherwise.

| Command | Result |
|---|---|
| `pnpm build --skip-nx-cache` | **11/11 projects passed** |
| `pnpm test --skip-nx-cache` | **11/11 projects passed**; 25 unit/integration tests |
| `pnpm lint --skip-nx-cache` | **11/11 projects passed** |
| `pnpm typecheck --skip-nx-cache` | **11/11 projects passed** |
| `pnpm format:check` | Passes after formatting; `docs/`, lockfile, and build output are excluded |
| `$env:PLAYWRIGHT_CHANNEL='chrome'; pnpm exec playwright test` | **4/4 tests passed** |
| `prisma migrate deploy` against a clean `postgres:17-alpine` container | 1 migration applied; 26 public tables |

### Test breakdown

| Suite | Tests | Notes |
|---|---:|---|
| `api` | 2 | Controller and service skeleton |
| `contracts` | 3 | Tenant context and UUID validation |
| `database` | 10 | 3 tenant-transaction unit tests + 7 RLS integration tests |
| `domain` | 1 | Placeholder boundary check |
| `licensing-core` | 1 | Placeholder boundary check |
| `sync-core` | 1 | Placeholder boundary check |
| `testing` | 1 | Placeholder boundary check |
| `ui` | 3 | Locale recognition, direction mapping, dictionary labels |
| `web` | 1 | Shell renders the back-office context |
| `pos-desktop` | 1 | Shell renders the POS context |
| `kitchen-display` | 1 | Shell renders the kitchen context |
| **Total** | **25** | Plus 4 Playwright browser tests |

The RLS suite verifies that a second tenant cannot read, insert, update, or delete another tenant's rows; that missing context hides tenant rows; that audit/license events are append-only; and that global catalogs are read-only to the application role.

The clean-database check used the `postgres:17-alpine` image and applied the committed migration through `prisma migrate deploy`.

---

## 4. Database changes

- Added `prisma/schema.prisma`.
- Added `prisma/migrations/20261214000000_init/migration.sql`.
- Added RLS policies and helper SQL under `prisma/sql/`.
- Added the `pos_app` database role definition.
- Added composite tenant foreign keys, integrity checks, and partial unique indexes.

Domain aggregates for catalog, inventory, orders, sales, payments, and cash are deliberately deferred to Phases 5–10. The Phase 2 baseline proves tenancy, identity, licensing storage, migration, and RLS mechanics without pre-committing domain schema prematurely.

---

## 5. Known issues and accepted compromises

| Issue | Impact | Disposition |
|---|---|---|
| Buildable libraries cannot import another library's source without breaking their per-library `rootDir` | `libs/database` declares a local mirror of `TenantContext` instead of importing `contracts` | Accepted for Phase 2; revisit project references or a published-package build before cross-library domain code grows |
| No Nx TypeScript project references / `composite` | Angular generators rejected the Nx solution setup | Accepted; use path mappings and keep libraries self-contained |
| Playwright's bundled Chromium is not installed | Default `pnpm exec playwright test` cannot launch | Run with `PLAYWRIGHT_CHANNEL=chrome` locally or run `pnpm e2e:install` in CI |
| Remote CI has not run yet | Local commands are green, but the workflow is unproven on GitHub Actions | Push the Phase 2 baseline and verify the CI run |
| Node 26 is installed on the development machine | Not the pinned production LTS | Project pins Node 24 in `.nvmrc` / `.node-version`; install a version manager before release work |
| Prisma is pinned to 6.19.3 | Prisma 7/8 generator and driver-adapter changes are not evaluated | Intentional; upgrade only with a dedicated migration plan |
| Angular unit tests emit a `localStorage` warning under Node | Harmless; the i18n service guards storage access | Accepted; browser tests exercise real storage |
| API and UI runtime slices exist | Auth, admin, catalog, licensing, orders/sales, inventory, and receipts are implemented; Phase 2 sign-off is still separate | Continue Phase 3 hardening after the Phase 2 gate |
| No real printer, Android POS, cash drawer, or scanner | Hardware behavior is unverified | No compatibility claims permitted; see [phase-2-spikes.md](phase-2-spikes.md) |
| Tauri builds locally but is unproven on clean machine; installer compiles but is not clean-VM validated; Flutter S-08 is mock-only | The Phase 2 exit is incomplete | Clean-VM installer run + real hardware evidence remain blocking for Phase 2 approval |

---

## 6. Blockers and open decisions

### Phase 2 blockers

1. **Windows installer clean-VM validation.** An Inno Setup installer now compiles locally (`installer/output/pos-platform-setup.exe`, SHA256 recorded in [phase-2-spikes.md](phase-2-spikes.md)), but it has **not** been run on a clean Windows VM. Service startup after reboot, backup/restore, repair, firewall/TLS onboarding, and uninstall safety remain unproven.
2. **Tauri runtime/signing evidence.** The POS Angular shell now builds as a Tauri 2 Windows EXE and NSIS/MSI bundles on this machine, but no clean-machine install/start against a real local API service, code signing, or updater path has been validated.
3. **Flutter real-device/hardware spike.** S-08 is proven at mock level (`apps/waiter-mobile`: Flutter analyze/test pass, debug APK builds, FR/AR RTL switch, mock `com.posapp/waiter_device` channel). No Android POS device, printer, scanner, cash drawer, or vendor SDK has been tested, so no hardware compatibility is claimed.
4. **Printer/hardware spike.** No real receipt printer is available, so the ESC/POS test receipt and device matrix cannot be produced.
5. **Fiscal/legal review.** Moroccan e-invoicing, ICE, receipt fields, and retention rules remain unresolved and are deferred pending legal review.

### Product/business decisions still open

- Brand/product name and visual identity.
- Code-signing certificate and release signing process.
- Pilot customer candidates.
- Cloud provider and data region (Phase 17).
- Payment-terminal vendors (post-MVP).
- Team size and target launch date.

Full list: [discovery-and-risk-register.md](discovery-and-risk-register.md#6-decisions-required-from-the-product-owner).

---

## 7. Next step

1. Run the compiled Windows installer on a clean Windows 11 VM and record install/start/reboot/backup/restore/uninstall evidence.
2. Validate the packaged Tauri POS app on a clean machine against a running local API (and define signing/updater ownership).
3. Run the Flutter platform channel on a real Android device and one real peripheral/vendor SDK when hardware is available; keep claims blocked until then.
4. Run the printer spike as soon as a real device is available.
5. Review the spike results against [phase-2-spikes.md](phase-2-spikes.md) and request Phase 2 approval.
6. Continue Phase 3 hardening and domain work only after that review.

The next phase must not claim a sellable local product until the installer, licensing, authentication, catalog, sales, and hardware paths are proven with evidence.

### Phase 3 work already delivered (pending Phase 2 sign-off)

Authentication and administration runtime work has continued on `main` while the Phase 2 spikes remain unstarted:

- `5a89a8c`: `/api/auth/login|refresh|logout|me`, Argon2id, JWT access tokens, opaque rotating refresh tokens with reuse detection, workspace lookup, bootstrap CLI, DB-backed auth tests.
- `bc6736e`: permissions service/guard/decorator, `/api/auth/permissions`, `/api/authz/settings`, Angular auth client and web login, FR/AR auth translations.
- `33dc49a`: tenant-scoped admin API for users/roles, permission-catalog migration, audit records, self-suspension and system-role protections.
- `d395004`: guarded web admin users/roles screens with session restore and 401 refresh retry, permission catalog UI, Playwright smoke coverage.
- `7e75c9f`: DB-backed login lockout tests and expired-lock reset behavior, authenticated `POST /api/auth/change-password` (revokes other sessions).
- `483f0e3`: admin password reset, user edit, paginated user search, audit-log endpoint/UI, and FR/AR translations.
- `6f41284`: POS desktop session handling — guarded `/pos` terminal, login route, session restore/sign-out in the shell, and backend-permission display.
- `2c1ac58`: PIN quick sign-in — `POST /api/auth/pin/login`, authenticated `POST/DELETE /api/auth/pin`, Argon2id PIN hashing, lockout-compatible failed attempts, admin password reset clears PINs, POS PIN/quick-switch UI, and shared auth-client methods.
- `2596413`: auth login throttling — per-IP, per-route sliding window on `POST /api/auth/login` and `POST /api/auth/pin/login` with `Retry-After` and unit coverage.
- `4583e07`: product catalog slice - tenant-owned `products` table, RLS policy, `GET/POST/PATCH /api/products`, SKU uniqueness, active filtering, pagination/search, audit records, and guarded web back-office products screen.
- `949c273`: licensing entitlement slice - Coffee Shop Edition/module/feature seed, `EntitlementService` snapshot resolver with cache/version invalidation, expiry/grace/restricted policy, feature overrides, backend `FeatureGuard`, `/api/licensing/entitlements`, license bootstrap repair CLI, and web license status screen.
- `21e63ad`: orders and sales slice - tenant-scoped orders, immutable sale snapshots, append-only lines/payments, server-resolved tax-inclusive prices, full-payment checkout with idempotency, audit records, RLS policies, guarded APIs, and POS desktop quick-sale UI.
- `b0007e2`: back-office sales history - tenant-scoped `/api/sales` list/detail client, paginated sale table, immutable line/payment detail view, FR/AR translations, RTL-safe styling, and browser smoke coverage.
- `1331d30`: inventory stock slice - `StockLocation`/`StockBalance`/`StockMovement` models with composite FKs, checks, RLS and append-only grants, guarded inventory APIs behind `inventory.basic`, transactional sale-driven consumption with insufficient-stock rejection, back-office stock screen, and unit/integration/browser coverage.
- `447e6f5`: receipts slice - append-only `Receipt` snapshots with composite FKs, RLS, unique receipt numbers, and application grants; receipt generation inside checkout transactions; guarded tenant-scoped receipt API; print-friendly web receipt view linked from sale details; FR/AR copy and API/database/web/browser coverage.
- `a21806f`: database repair for existing workspaces - idempotent backfill migration grants `inventory.read` and `inventory.manage` to existing system owner roles, with a Testcontainers PostgreSQL integration test. Run `pnpm db:deploy` on older databases to apply it.
- `c84bf20`: daily sales report - guarded `GET /api/reports/daily-sales` aggregates completed sales and payment-method totals by the business timezone, with a back-office FR/AR screen and Testcontainers coverage for tenant isolation, local-day boundaries, and invalid dates.

Verification evidence: full repo `build/lint/typecheck/format:check/test` runs and Playwright smoke have been green locally after each slice (Playwright uses `PLAYWRIGHT_CHANNEL=chrome`). Commit `b984279` records the Tauri/installer unblocking work. The latest full run after that spike passed for 12 projects (129 tests), `pnpm format:check`, and 12/12 browser smoke tests on 2026-12-21. Product catalog, entitlement, sales, stock, receipt, and report isolation were also verified with Testcontainers-backed API and PostgreSQL RLS suites. Report local-day grouping uses a fixed UTC+1 zone in tests to avoid container tzdata drift; production reads `businesses.timezone`. Receipt rendering is print-ready HTML; no printer, cash-drawer, or scanner compatibility is claimed. This work is implementation progress, **not** Phase 2 exit approval or hardware evidence.

---

## 8. Phase report template

Every future phase report uses this structure:

```markdown
# Phase N Report — <name>

## Status
Complete / partial / blocked

## Implemented
- ...

## Files created
- ...

## Files modified
- ...

## Database changes
- migrations, RLS policies, indexes, seeds

## Tests executed
| Suite | Command | Result |

## Test results
- passed/failed/skipped, with failures explained

## Remaining issues
- blockers, majors, minors, accepted compromises

## Documentation updated
- ...

## Demo / verification steps
- ...

## Security, tenant, financial, inventory impact
- ...

## Next phase readiness
- ...
```

A phase is not approved if tenant isolation, financial/inventory invariants, entitlement enforcement, migration recovery, or documentation are incomplete.
