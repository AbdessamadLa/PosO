# MVP Definition — First Sellable Release

**Status:** Proposed, pending approval  
**Target:** Coffee Shop Edition, local Windows installation, single branch  
**Related:** [Roadmap](roadmap.md) · [Edition architecture](../architecture/edition-architecture.md) · [Windows installation](../deployment/windows-installation.md)

---

## 1. MVP principle

A restaurant or café must be able to run a real service for real money on this build, offline, on a clean Windows PC, with a signed installer, without the vendor remoting in to fix basic setup.

The MVP is a **vertical slice through every shared engine** — auth, tenancy, entitlements, catalog, inventory, orders, preparation, sales, payments, cash, receipts, reporting, audit, licensing, installation — not a broad set of half-finished features.

Android, cloud sync, Restaurant Edition, and Minimarket Edition are deliberately after the first sellable release. The architecture supports them from day one, but they do not block first revenue.

---

## 2. In scope (MVP-1)

### Platform and setup

- Windows 11 installer (Inno Setup EXE), signed; Windows 10 22H2 with ESU as secondary best-effort target.
- Bundled PostgreSQL, API, device agent, Tauri POS, management web app.
- First-run wizard: business, branch, currency, timezone, taxes, languages, administrator, receipt, license, devices, backup.
- Local only; no cloud dependency.
- Local TLS, LAN access, device pairing.
- Backup/restore, diagnostics, repair, uninstall with data preservation.

### Identity and access

- Owner, branch manager, cashier, waiter, kitchen/bar, stock manager roles.
- Configurable permissions; branch access.
- Password login + fast PIN login on registered devices.
- Device registration, revocation, and license slot usage.
- Audit log for sensitive actions.

### Licensing

- Coffee Shop Edition entitlement.
- Local lifetime and annual license tokens; online activation and offline activation file.
- Feature enforcement server-side.
- Device/branch/user limits.
- Grace and restricted (drain/export) behavior.
- No data deletion on expiry or downgrade.

### Catalog

- Categories, products, variants, prices, tax rates, units.
- Product images, search.
- Modifier groups and modifiers.
- Preparation station routing.
- Receipt templates (58/80 mm, French/Arabic).
- Server-authoritative price and tax calculation.

### Tables and orders

- Visual floor plan with available/occupied/awaiting-payment tables.
- Open table session, guest count, multiple orders per table.
- Dine-in, takeaway, counter orders.
- Add items after submission; modification tracking.
- Table transfer and merge (coffee edition includes them).
- Split bill by item and split payment by amount.
- Order notes and modifiers.
- Order history.
- Cancel item/order with permission and audit.

### Preparation

- Bar, kitchen, juice, dessert stations.
- Automatic station routing.
- KDS screens over LAN with realtime tickets.
- Accept/start/ready/served flow.
- Printed kitchen tickets.
- Cancellation notices.
- WebSocket updates with polling fallback.

### Inventory and recipes

- Inventory items, locations, balances, movements.
- Recipes with versions, units, waste percentage.
- Consumption at station acceptance.
- Reversal on valid cancellation.
- Waste recording.
- Adjustments with reason and approval.
- Stock counts (basic).
- Purchasing and goods receiving (basic).
- Low-stock alerts.

### Sales, payments, cash

- Server-computed totals, taxes, discounts, rounding.
- Cash and recorded card payments; configurable methods.
- Split/partial payments: deposits taken before checkout and multiple tenders within one checkout.
- Discounts with role thresholds and approval.
- Full/partial refunds with reason, approval, restock option.
- Receipt print and audited reprint.
- Cash registers and sessions; opening balance, X/Z, cash in/out, expenses, expected vs counted, difference reason.
- Idempotent checkout/payment/refund.

### Reporting

- Dashboard: revenue, sales count, average ticket, payment mix, top products, category revenue, stock alerts.
- Daily sales and operations reports.
- Sales by waiter/cashier.
- Table activity.
- Bar/kitchen performance (basic).
- Date filtering.
- Export: CSV for core reports (MVP may include only daily sales and product sales).

### Operations

- Health page: services, DB, disk, backup, license, printers.
- Structured logs and diagnostic bundle.
- Automatic nightly backup and manual backup.
- Restore wizard.
- Version/update check (manual update acceptable for MVP).

### Hardware baseline

- At least one certified 80 mm USB/network receipt printer on Windows.
- At least one certified kitchen ticket printer.
- Cash drawer kick through the receipt printer.
- Barcode scanner support for catalog/search (keyboard wedge) is desirable but not required for coffee MVP.
- Arabic receipt output via bitmap rendering on the certified printer.

No device is claimed supported without a recorded test.

---

## 3. Out of scope (MVP-1)

| Deferred | Target |
|---|---|
| Flutter Android waiter app | MVP-2 / Phase 12 |
| Local + cloud sync and remote dashboard | MVP-2 / Phase 16 |
| SaaS subscriptions and platform admin billing | Phase 17 |
| Restaurant Edition (courses, reservations, delivery) | Phase 14 |
| Minimarket Edition | Phase 18 |
| Integrated card terminal certification | After MVP |
| E-invoicing/government integration | Before regulated launch |
| Customer credit, loyalty, gift cards | Later |
| Delivery aggregators | Later |
| Multi-branch stock transfers and central catalog | Later |
| Multi-currency | Later |
| Offline card payments | Not planned initially |
| Self-order QR/customer display | Later |
| Payroll/timeclock | Later |
| Full accounting/general ledger | Out of product scope |

---

## 4. Personas and critical journeys

### Owner

Install → activate → configure tax/receipt → add staff → add products/recipes → open cash → sell → review day → close cash → back up.

### Cashier

Log in with PIN → select table/takeaway → add products/modifiers → send to bar/kitchen → take payment (cash + card split) → print receipt → close shift.

### Waiter

Log in → see floor plan → open table → add items → send → see ready status → add dessert → request bill → hand off/complete payment.

### Bar/kitchen

Open KDS → see tickets by station → accept → start → ready → serve; handle cancellation notices.

### Manager

Approve discount/refund → adjust stock with reason → review Z report → resolve cash difference → export daily sales.

---

## 5. End-to-end acceptance scenario

This is the release gate, run on the installed build, offline:

1. Waiter opens a table and creates an order.
2. Kitchen/bar receives the ticket on the KDS.
3. Station accepts; recipe stock is consumed.
4. Item is marked ready; waiter sees the notification.
5. Waiter adds a second item after submission; it routes correctly.
6. Customer pays with split cash + card; totals are server-computed.
7. Sale is finalized with a unique number.
8. Stock movements and cash movements are correct.
9. Receipt prints; a reprint is audited.
10. Cash session closes with expected vs counted.
11. Internet is disconnected (or was never connected); all local operations continue.
12. Server and POS are restarted; no duplicate sale, payment, or stock movement exists.
13. Backup runs; restore into a clean environment reproduces the sale and stock.
14. Tenant isolation tests and permission tests pass.
15. A deposit is captured on an open order, the bill is split by item into sibling sales, and the deposit is allocated exactly once with no early revenue and no unapplied balance.
16. A login attempt for a nonexistent workspace and a wrong password return the same error and comparable timing.

---

## 6. Non-functional acceptance

| Area | Criterion |
|---|---|
| Installer | Clean Windows 11 VM (primary) and Windows 10 ESU (secondary), no manual commands, < 30 min |
| Offline | Full service with no internet for 7 days |
| Performance | Catalog/cart p95 < 150 ms; checkout commit p95 < 500 ms on reference hardware |
| Realtime | Ticket appears on KDS < 2 s p95 on LAN |
| Reliability | 72-hour soak with repeated sales, no leak/crash |
| Financial integrity | Property tests: no duplicate sale/payment; totals reconcile |
| Inventory integrity | Balance = sum of movements after test suite |
| Recovery | Power loss during checkout leaves no partial sale |
| Backup | Restore drill within 4 hours |
| Security | Security checklist + tenant isolation suite pass |
| Localization | French and Arabic UI; Arabic receipt on certified printer |
| Accessibility | Large touch targets; keyboard navigation in back office |
| Documentation | Install, operate, backup, restore, troubleshoot |

---

## 7. MVP-1 deliverables

- Signed installer and release notes.
- Seeded Coffee Shop Edition entitlements.
- Database migrations and backup/restore tooling.
- POS, KDS, and management app.
- Local API with OpenAPI.
- Device agent with certified printer support.
- Test suite (unit, integration, E2E, isolation, financial invariants).
- Operations guide and support diagnostics.
- Pilot onboarding checklist and training material.

---

## 8. Pilot plan

1. Select 2–3 coffee shops with real service and manageable volume.
2. Run parallel with their current process for 3–5 days.
3. Train owner/manager and one cashier/waiter per shift.
4. Collect issues daily; classify as blocker, major, minor.
5. Blockers fixed before go-live; major within the pilot; minor backlogged.
6. Review metrics: sales accuracy, speed, printer reliability, cash differences, staff feedback.
7. Go/no-go for commercial sale after two consecutive clean weeks and zero financial discrepancies.

Success metrics:

- Zero duplicate or lost sales in the pilot.
- Cash difference within agreed tolerance.
- Checkout time not worse than the incumbent.
- < 1 blocking support incident per week per site.
- Owner would recommend the product.

---

## 9. Estimate and dependencies

Indicative effort for MVP-1 (one senior full-stack developer + AI assistance, assuming no major hardware surprises): **28–34 development weeks** after architecture approval, plus 4–6 weeks of pilot operation. A second developer focused on mobile/hardware can compress later phases but not the initial foundation. This is an estimate, not a commitment; the roadmap phase gates will refine it.

Critical dependencies:

- Real Windows test hardware and at least one receipt/kitchen printer.
- A decision on fiscal fields and tax behavior.
- A code-signing certificate before external distribution.
- A pilot customer for realistic feedback.
- A brand/name for installer and receipts (working name otherwise).

---

## 10. What "done" means

MVP-1 is done only when:

- The acceptance scenario passes on the installed build, offline.
- The installer works on a clean VM without developer intervention.
- Backup restores successfully.
- Entitlements and permissions are enforced by the API.
- No known blocker/major defect remains open without a written mitigation.
- Documentation matches the build.
- The pilot has run for two clean weeks.

Until then, it is not "complete," regardless of feature count.
