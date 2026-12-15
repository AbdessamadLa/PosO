# Development Roadmap

**Status:** Proposed, pending approval  
**Reference:** Master specification phases 1–18, with Phase 0 added for discovery  
**Related:** [MVP](mvp.md) · [Risk register](discovery-and-risk-register.md) · [Current progress](current-progress.md)

---

## 1. Planning assumptions

- One senior full-stack developer plus AI assistance for the base plan; a second developer (mobile/hardware) can compress Phases 12–13.
- Estimates are indicative and refined at each phase gate; they are not commercial commitments.
- Phases are **thematic**, not a waterfall. Each phase delivers a tested vertical increment and leaves the repo runnable.
- A phase is not complete until its exit criteria, tests, documentation, and phase report are done.
- No phase starts before the previous phase review, except explicitly parallel workstreams.
- The Windows installer and hardware integration are treated as products, not packaging chores.

---

## 2. Phase overview

| Phase | Name | Indicative duration | Depends on |
|---|---|---|---|
| 0 | Architecture and documentation | 1 week | — |
| 1 | Architecture review and approval | 1 week | 0 |
| 2 | Monorepo, foundation, risk spikes | 3 weeks | 1 |
| 3 | Authentication and multi-tenancy | 3 weeks | 2 |
| 4 | Edition and licensing management | 3 weeks | 3 |
| 5 | Product catalog | 2.5 weeks | 4 |
| 6 | Ingredients, recipes, inventory | 3.5 weeks | 5 |
| 7 | Coffee Shop POS core | 4 weeks | 6 |
| 8 | Tables and waiter workflows | 3 weeks | 7 |
| 9 | Bar/kitchen preparation | 2.5 weeks | 8 |
| 10 | Sales, payments, receipts, cash | 4.5 weeks | 9 |
| 11 | Windows packaging and MVP hardening | 5 weeks | 10 |
| — | MVP-1 pilot gate | 4–6 weeks | 11 |
| 12 | Flutter Android waiter app | 6–7 weeks | 10 (API stable) |
| 13 | Printer and hardware certification | 3–4 weeks | 12, hardware |
| 14 | Restaurant Edition | 4 weeks | 10 |
| 15 | Reporting and management dashboards | 3 weeks | 10 |
| 16 | Local/cloud synchronization | 6–8 weeks | 10, 14 optional |
| 17 | SaaS deployment and subscriptions | 6 weeks | 16, 4 |
| 18 | Minimarket Edition | 6 weeks | 10, 16 optional |

Base MVP-1 (Phases 2–11 + pilot): **28–34 weeks** for one developer, excluding holidays and major hardware surprises. The full platform is a multi-quarter program.

Duration figures assume focused implementation, not calendar time with interruptions.

---

## 3. Phase details and exit criteria

### Phase 0 — Architecture and documentation (current)

Deliverables:

- System, edition, hybrid, sync, database, licensing, security, API, deployment, mobile, and hardware documents.
- MVP definition, roadmap, risk register, decision log.
- Empty-repo and toolchain findings.

Exit criteria:

- Documents reviewed.
- Open decisions assigned.
- Approval to proceed.

Status: **complete; approved 2026-12-13** ([approval record](phase-1-approval.md)).

---

### Phase 1 — Architecture review and approval

Deliverables:

- Review meeting notes and accepted/rejected decisions.
- Updated ADRs for any changes.
- Confirmed MVP cut line and launch market.
- Confirmed hardware/test budget and pilot candidate.

Exit criteria:

- Product owner signs off on MVP, stack, installer approach, and licensing policy.
- No unresolved blocker decision for Phase 2.

Status: **complete** — decisions recorded in [phase-1-approval.md](phase-1-approval.md).

---

### Phase 2 — Monorepo, foundation, risk spikes (current)

Deliverables:

- Git repository, Nx + pnpm workspace, strict TypeScript, lint/format, CI.
- `apps/api` NestJS skeleton with config, health, logging, error model.
- `apps/web`, `apps/pos-desktop`, `apps/kitchen-display` Angular skeletons.
- Shared libs: `contracts`, `domain`, `database`, `ui`, `licensing-core`, `sync-core` placeholders.
- PostgreSQL + Prisma baseline, first migration, tenant transaction wrapper.
- RLS spike with cross-tenant tests.
- Tauri "hello world" installer spike on Windows.
- Inno Setup + bundled PostgreSQL + WinSW spike on a clean VM.
- Printer raw ESC/POS spike on one real device.
- Flutter project skeleton + platform-channel spike (no full UI).
- Design tokens and i18n/RTL skeleton.
- Test infrastructure (unit, integration, Playwright, Testcontainers).

Exit criteria:

- `pnpm build`, `pnpm test`, `pnpm lint` green in CI.
- Migrations run on a clean database.
- RLS blocks cross-tenant access in an automated test.
- Installer spike starts API + DB on a clean VM.
- Printer spike prints a test receipt.
- Documented go/no-go for the local architecture; fallback options if a spike fails.

> This is the most important risk-reduction phase. If the installer or RLS spike fails, revise the architecture before building features.

Status: **in progress.** Workspace, API/UI shells, Prisma/RLS, design tokens/i18n, and browser smoke tests are green. Installer, Tauri, Flutter, and printer spikes are still open, so the phase is not approved. See [current-progress.md](current-progress.md) and [phase-2-spikes.md](phase-2-spikes.md).

---

### Phase 3 — Authentication and multi-tenancy

Deliverables:

- Login, refresh rotation, logout, PIN login, password reset.
- Pre-auth workspace resolution: slug + scoped `SECURITY DEFINER` lookups; no global email/token scans.
- Argon2id hashing, rate limits, lockouts, audit of auth events.
- Users, roles, permissions, branch access, system roles.
- Tenant context, RLS enforcement, composite FKs.
- Device registration/pairing primitives.
- Auth tests, tenant isolation suite, permission matrix.
- Angular auth shell, guards, session handling.

Exit criteria:

- Cross-tenant reads/writes fail with a valid token.
- Permission-denied tests for every role.
- Refresh reuse detection works.
- No secrets in frontend bundles or logs.

---

### Phase 4 — Edition and licensing management

Deliverables:

- Editions/modules/features catalog and seeds.
- License tables, token verification, activation (online/offline), limits.
- Entitlement resolver, caching, version invalidation.
- Feature guards + write policy + matrix tests.
- License admin UI (status, device usage, renewal/import).
- Data-preservation and downgrade tests.
- License service skeleton for issuance (cloud profile, later hardened in Phase 17).

Exit criteria:

- Coffee Shop Edition feature set resolves correctly.
- Disabled features are denied by the API, not just hidden.
- Device/branch/user limits hold under concurrency.
- Expiry → grace → restricted → renewal works offline.
- No feature disablement deletes data.

---

### Phase 5 — Product catalog

Deliverables:

- Categories, products, variants, barcodes, prices, tax rates, units.
- Modifier groups/modifiers, product assignment.
- Preparation stations and routing.
- Product images/attachments.
- Search and barcode lookup.
- Server-side price/tax resolution.
- Catalog management UI.
- Validation, permissions, audit for price/tax changes.

Exit criteria:

- A cashier can find products quickly on a touch screen.
- Price/tax changes do not alter historical sale snapshots (verified later).
- Catalog tests and permission tests pass.

---

### Phase 6 — Ingredients, recipes, inventory

Deliverables:

- Inventory items/locations/balances/movements.
- Recipe versions and unit conversions.
- Consumption on station acceptance, reversal on cancellation.
- Waste, adjustments, counts, purchasing/receiving basics.
- Low-stock alerts and reconciliation job.
- Inventory management UI.
- Financial/inventory invariant tests.

Exit criteria:

- Balance equals sum of movements in all tests.
- Recipe version is snapshotted.
- Negative-stock policy works.
- Reversal produces exactly opposite movements.
- Unit conversion tests pass (kg/g, l/ml).

---

### Phase 7 — Coffee Shop POS core

Deliverables:

- Touch POS layout: categories, product grid, images, search.
- Cart, quantities, modifiers, notes, discounts (permissioned).
- Counter/takeaway order creation.
- Server-authoritative totals.
- Print receipt/ticket baseline.
- POS UI states, offline/unavailable messaging, error handling.
- Playwright E2E for a simple sale.

A minimal cash checkout slice is implemented here so the POS is usable; Phase 10 completes payment, refund, cash-session, and receipt depth.

Exit criteria:

- A basic cash sale works end to end in the dev environment.
- No client-supplied total is trusted.
- UI usable at 1366×768 and 1920×1080 touch.
- French/Arabic UI strings and RTL verified.

---

### Phase 8 — Tables and waiter workflows

Deliverables:

- Dining areas, tables, floor plan editor.
- Table sessions, guest count, multiple orders.
- Transfer, merge, split bill into sibling sales with disjoint item ownership.
- Order modification after submission and audit.
- Waiter-oriented order flow.
- Table status realtime updates.

Exit criteria:

- Concurrent waiter/table operations do not corrupt state.
- Transfer/merge/split preserve item ownership and totals.
- Table has at most one open session.
- Permissions and audit cover transfers/merges.

---

### Phase 9 — Bar/kitchen preparation

Deliverables:

- Station routing and ticket generation.
- KDS app: queue, ticket details, modifiers, notes.
- Accept/start/ready/served/cancel transitions.
- WebSocket realtime with reconnect/poll fallback.
- Kitchen ticket printing.
- Stock consumption at acceptance.
- Cancellation notices.

Exit criteria:

- Ticket appears < 2 s p95 on LAN.
- Reconnect does not duplicate or lose tickets.
- KDS cannot perform unauthorized actions.
- Stock consumption matches accepted items, not placed items.

---

### Phase 10 — Sales, payments, receipts, cash

Deliverables:

- Sale finalization, immutable snapshots, numbering.
- Cash/card/other payments, split payments, and order deposits/pre-payments.
- Deposit allocation at finalization and deposit void before sale.
- Discounts with approval thresholds.
- Refunds/partial refunds with restock rules.
- Cash registers/sessions, X/Z, cash in/out, expenses, differences.
- Receipt templates and print jobs (idempotent, reprint audit).
- Idempotency and concurrency tests.
- Basic daily sales and payment reports.

Exit criteria:

- End-to-end scenario (order → kitchen → payment → stock → receipt → cash close) passes.
- Duplicate submission cannot create two sales/payments.
- Cash expected/counted reconciles.
- Refund cannot exceed sold quantity.
- Deposits never count as revenue before finalization and allocate exactly once.
- Print failure does not affect the sale.

---

### Phase 11 — Windows packaging and MVP hardening

Deliverables:

- Production Inno Setup installer with PostgreSQL, services, TLS, firewall, backups.
- First-run wizard complete.
- Tauri app packaging, WebView2 check, signing.
- Update mechanism (manual/notify acceptable), pre-migration backup.
- Uninstall/repair/restore/diagnostics.
- Certified printer(s), kitchen printer, drawer.
- Performance tuning, 72-hour soak, power-loss tests.
- Security checklist, tenant isolation, backup restore drill.
- Pilot onboarding pack.

Exit criteria:

- Clean-VM install and full service offline.
- Restore drill within RTO.
- No blocker/major security or financial defect.
- Signed artifacts and release notes.
- MVP acceptance scenario passes.

---

### MVP-1 pilot gate

Not a coding phase; a commercial validation gate.

- 2–3 coffee shops, parallel run, 2 clean weeks.
- Zero duplicate/lost sales; cash differences within tolerance.
- Support load acceptable; blockers fixed.
- Go/no-go for commercial sale.

---

### Phase 12 — Flutter Android waiter app

Deliverables:

- Login, device pairing, table selection, catalog, cart, modifiers, notes.
- Active orders, preparation status, bill request.
- Offline drafts and command queue with idempotency.
- Print job queue and receipt rendering.
- HAL for printer/scanner/drawer with generic ESC/POS.
- French/Arabic/RTL, tablet/phone layouts.
- Automated tests and a real-device pilot.

Exit criteria:

- No duplicate orders after network loss/retry.
- "Queued" is clearly distinguished from "sent/accepted."
- App works on at least one phone and one tablet.
- Security review of token storage and TLS.

---

### Phase 13 — Printer and hardware certification

Deliverables:

- Vendor SDK adapters for selected handhelds.
- Build flavors per vendor where needed.
- Supported matrix with evidence.
- Cash drawer, scanner, paper-out/cover-open handling.
- Arabic raster receipts validated.
- 8-hour shift soak tests.
- Support guide and known limitations.

Exit criteria:

- At least 2 receipt printers, 1 kitchen printer, 1 Android handheld certified.
- Matrix published; no unverified marketing claims.
- Failure modes tested.

---

### Phase 14 — Restaurant Edition

Deliverables:

- Courses and course sequencing.
- Advanced table operations: move items, merge/split sessions, per-guest split bills.
- Multi-station routing at restaurant scale.
- Restaurant entitlements and UI defaults.
- Edition upgrade path from Coffee.

Exit criteria:

- Restaurant feature set resolves without a fork.
- Coffee data remains intact after edition change.
- Restaurant E2E scenario passes.

---

### Phase 15 — Reporting and management dashboards

Deliverables:

- Dashboard metrics, date filters, branch comparison.
- Sales by product/category/employee/payment.
- Table/station performance.
- Inventory valuation and stock alerts.
- Async exports (CSV/PDF).
- Read models/materialized views and refresh strategy.

Exit criteria:

- Reports reconcile with sales/cash ledgers.
- Checkout latency unaffected by report load.
- Export permissions and audit work.

---

### Phase 16 — Local/cloud synchronization

Deliverables:

- Branch credentials, signed push, dedupe, checkpoints.
- Pull for catalog/config/entitlements.
- Replay, conflicts, dead letters, reconciliation.
- Sync dashboard and alerts.
- Chaos/offline tests, tenant security tests.
- Cloud mirror schema/read models.

Exit criteria:

- 7-day offline queue drains without duplicates.
- Financial/stock invariants hold after replay.
- Cloud outage does not affect local sales.
- Cross-tenant sync injection is rejected.

---

### Phase 17 — SaaS deployment and subscriptions

Deliverables:

- Cloud deployment (Nginx, managed PostgreSQL, object storage, observability).
- Plans, subscriptions, billing webhooks, grace.
- Tenant provisioning, platform admin, license issuance/revocation.
- Central reporting and supervision.
- Backups/PITR, tenant export/offboarding.
- Load/security testing.

Exit criteria:

- Tenant isolation in production configuration.
- PITR restore drill within RTO.
- Subscription lifecycle and entitlements correct.
- Platform admin MFA and audit.

---

### Phase 18 — Minimarket Edition

Deliverables:

- Barcode-first checkout, variants, multiple barcodes.
- Fast search/scan, quantity/weight items.
- Purchasing, suppliers, receiving, returns.
- Cash register, customer management.
- Retail reporting, stock turnover.
- Minimarket entitlements/UI defaults.

Exit criteria:

- Retail E2E scenario passes.
- Scales/barcode hardware certified where claimed.
- Shared sales/inventory engines reused without duplication.

---

## 4. Parallel workstreams

These run across phases, not as afterthoughts:

| Workstream | Cadence |
|---|---|
| Testing | Every phase; no phase exits without tests |
| Documentation | Updated in the same PR/phase |
| Security | Threat review for auth, licensing, money, sync |
| i18n/RTL | Strings added with features, not retrofitted |
| Accessibility | Touch targets and keyboard paths reviewed per UI phase |
| Release engineering | CI artifacts from Phase 2; signed builds from Phase 11 |
| Performance | Query budgets and load checks from Phase 7 |
| Backup/restore | Tested from Phase 3, drilled in Phase 11 |

---

## 5. Critical path and parallelization

```mermaid
flowchart LR
    P0[0 Architecture] --> P1[1 Approval]
    P1 --> P2[2 Foundation + spikes]
    P2 --> P3[3 Auth/tenancy]
    P3 --> P4[4 Licensing]
    P4 --> P5[5 Catalog]
    P5 --> P6[6 Inventory]
    P6 --> P7[7 POS core]
    P7 --> P8[8 Tables]
    P8 --> P9[9 KDS]
    P9 --> P10[10 Sales/payments/cash]
    P10 --> P11[11 Windows + MVP]
    P11 --> PILOT[MVP-1 pilot]
    P10 --> P12[12 Flutter]
    P12 --> P13[13 Hardware]
    P10 --> P14[14 Restaurant]
    P10 --> P15[15 Reporting]
    P10 --> P16[16 Sync]
    P16 --> P17[17 SaaS]
    P10 --> P18[18 Minimarket]
```

With two developers, the highest-value split after Phase 10 is:

- Developer A: Windows installer/hardening (11) + sync (16) + SaaS (17).
- Developer B: Flutter (12) + hardware (13) + Restaurant (14) / Minimarket (18).
- Reporting (15) can follow either.

Do not parallelize before the foundation and licensing are stable; divergent assumptions cost more than they save.

---

## 6. Phase gate checklist

Every phase report must include:

- Implemented features.
- Files created/modified.
- Database changes (migrations, RLS, indexes).
- Tests executed and results.
- Known issues and compromises.
- Documentation updated.
- Demo steps or screenshots.
- Security/tenant/financial impact.
- Updated estimate and next-phase readiness.

A phase is not approved if:

- Cross-tenant tests fail.
- Financial/inventory invariants are untested.
- Entitlements rely on UI hiding.
- Migrations lack a backup/restore plan.
- Documentation is stale.
- A hardware claim lacks evidence.

---

## 7. Commercial milestones

| Milestone | Phase | Outcome |
|---|---|---|
| Architecture approved | 1 | Build authorized |
| Local technical foundation proven | 2 | Go/no-go on installer/RLS |
| Coffee Shop feature-complete (dev) | 10 | Internal demo, E2E |
| First sellable Windows build | 11 | Pilot-ready |
| Pilot accepted | gate | First commercial sales |
| Android waiter released | 13 | Higher-value coffee/restaurant deployments |
| Restaurant Edition released | 14 | New market segment |
| Cloud + SaaS released | 17 | Subscription revenue, multi-branch supervision |
| Minimarket released | 18 | Retail segment |

---

## 8. Schedule risks and contingencies

| Risk | Contingency |
|---|---|
| Installer spike fails | Fall back to a supported container/service architecture, or ship server appliance image; revisit before Phase 11 |
| Printer/Android SDK surprises | Narrow initial device matrix; certify per pilot customer device; avoid universal claims |
| Licensing complexity delays | Ship lifetime local license first; defer annual/revocation portal if needed, keep architecture |
| Sync takes longer | Sell local-only first; enable hybrid after pilot; no checkout dependency |
| Scope creep from pilot | Change control: only blocker/major fixes, backlog everything else |
| Single-developer illness/absence | Documentation and phase reports are the continuity plan; no undocumented decisions |
| Legal/fiscal requirements | Start localization review during Phase 10; do not claim compliance early |
| Hardware unavailable | Rent/buy before Phase 13; mark features unverified |

---

## 9. Next step

Upon approval of this roadmap and the MVP definition:

1. Initialize Git, Nx/pnpm, and CI.
2. Pin toolchain versions (Node 24 LTS, pnpm via Corepack).
3. Run the Phase 2 risk spikes before building feature breadth.
4. Report Phase 2 results and request review before Phase 3.
