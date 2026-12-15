# Discovery, Missing Requirements, and Risk Register

**Phase:** 0 — Architecture  
**Date:** 2026-12-13  
**Status:** Design baseline; no implementation yet

This document records what the master specification leaves underspecified, the assumptions used in the architecture, the risks that could invalidate the plan, and the decisions required from the product owner.

---

## 1. What the specification gets right

- One shared foundation with edition-specific entitlement packages is the correct way to avoid three divergent codebases.
- Separating orders from sales is essential. It allows table/kitchen workflows to exist before money is taken.
- Stock movements plus balances is the only auditable inventory model.
- Local-first operation is mandatory for restaurants and coffee shops; a cloud-only POS loses sales during internet outages.
- Licensing must be enforced server-side, not by hiding Angular routes.
- Windows and Android hardware integration must be treated as separate engineering work, not as a packaging afterthought.

---

## 2. Assumptions

| ID | Assumption | Consequence if wrong |
|---|---|---|
| A-01 | Primary launch market is Morocco, with French and Arabic UI/receipts and MAD default currency | Tax/invoice localization may need a dedicated compliance phase |
| A-02 | Single currency per business at launch | Multi-currency adds ledger and payment complexity |
| A-03 | Coffee Shop Edition is the first sellable product | Roadmap priority changes if a pilot customer demands minimarket first |
| A-04 | A branch has up to ~20 devices, 5 preparation stations, and ~10,000 orders/day at design target | Larger chains need partitioning/read replicas earlier |
| A-05 | Card payments are recorded manually in MVP; payment-terminal integration is a later adapter | If integrated card payments are mandatory, add 3–6 weeks and vendor certification |
| A-06 | Local installations use bundled PostgreSQL, not Docker | Installer must manage a database service and upgrades |
| A-07 | The local branch server is the authority for its operational transactions | Cloud-first designs would conflict with offline requirements |
| A-08 | SaaS uses a shared database with `business_id` + RLS, not one database per tenant | Enterprise isolation may require a dedicated-database tier later |
| A-09 | The product owner can supply real printers and Android POS devices for certification | Hardware compatibility remains unverified |
| A-10 | The first release is installed and supported by the vendor/partner, not by end users running commands | Installer and diagnostics must be polished before sale |

---

## 3. Missing or underspecified requirements

These are not necessarily MVP features. They are decisions the source specification does not make, which the architecture must accommodate.

| ID | Gap | Why it matters | Proposed decision | MVP |
|---|---|---|---|---|
| MR-01 | **Fiscal invoicing and legal numbering** (e.g., Moroccan ICE, VAT declarations, e-invoicing) | A POS receipt may be a legal document; gaps can make the product unsellable | Configurable tax engine + gapless per-branch document sequences + invoice snapshot fields; localization module later. Never hardcode legal formats | Partial |
| MR-02 | **Tax-inclusive vs tax-exclusive pricing, rounding, cash rounding** | Wrong rounding creates daily cash differences | Business/branch setting; decimal arithmetic; line-level and invoice-level rounding policy; store rounding adjustment | Yes |
| MR-03 | **Business day and timezone/cutoff** | Reports and cash sessions that cross midnight are ambiguous | `business_day` computed from branch timezone + configurable cutoff; stored on sales/cash sessions | Yes |
| MR-04 | **Negative stock policy** | Recipe consumption can drive stock below zero | Per-business policy: block, warn, or allow with audit; default warn for ingredients | Yes |
| MR-05 | **Stock valuation method** | Inventory value affects reporting and purchasing | Weighted average cost in MVP; FIFO/lot tracking later behind a valuation strategy | Yes (WAVG) |
| MR-06 | **Returns without receipt / restock rules** | Fraud and inventory accuracy | Manager-approved no-receipt return; per-item restock flag; refund reason required | Yes |
| MR-07 | **Tips and service charge** | Common in restaurants; affects payroll and reporting | Separate `service_charge` and `tip` lines; distribution rules deferred | Later |
| MR-08 | **Payment terminal integration** | "Card" may mean integrated terminal, not manual record | Payment adapter interface; MVP records card payments with reference; certified integrations later | No |
| MR-09 | **Customer display / self-order QR** | Upsell and queue reduction | Future client of the same API; design WebSocket channels now | No |
| MR-10 | **Loyalty, gift cards, store credit** | Customer credit is explicitly optional | Ledger-based customer credit later; do not fake it with discounts | No |
| MR-11 | **Delivery platforms and drivers** | Restaurant add-on | Delivery module with external order source and status mapping later | No |
| MR-12 | **Employee timeclock, payroll, tip pooling** | Staff management may imply scheduling | Keep HR-lite (users, roles, PIN, sales attribution); timeclock/payroll later | No |
| MR-13 | **Purchasing approvals and supplier invoices** | Three-way match is accounting-grade work | MVP: purchase order + goods receipt + supplier; invoice matching later | Partial |
| MR-14 | **Scale/weighing integration** | Minimarket items sold by weight | Unit-of-measure engine now; serial scale adapter later | No |
| MR-15 | **Barcode label printing** | Retail operations | Separate print-job type; not shelf-label design software | Later |
| MR-16 | **Data import/export from another POS** | Switching cost blocks sales | CSV import framework + documented mapping; no automatic competitor migration claims | Later |
| MR-17 | **Backup restore verification** | A backup that cannot restore is worthless | Scheduled backup + restore test command + quarterly restore drill | Yes |
| MR-18 | **Upgrade rollback** | Migrations can fail in the field | Pre-migration backup, forward-only migrations, documented restore rollback, maintenance mode | Yes |
| MR-19 | **Support diagnostics and remote assistance** | Local installs fail in ways logs must explain | One-click diagnostic bundle, structured logs, opt-in remote support, audited support access | Yes |
| MR-20 | **RTL, Arabic shaping, Arabic numerals** | Arabic UI and printed receipts | Logical CSS properties, Transloco, receipt rendered as bitmap for printer safety, numeral preference setting | Yes |
| MR-21 | **LAN device discovery and pairing** | Kitchen displays and waiter devices need to find the server | QR code with server URL + one-time pairing code; local CA trust flow; no unauthenticated discovery | Yes |
| MR-22 | **Offline payment on handhelds** | Risk of duplicate or uncollected payments | MVP: offline order capture only; payments require server confirmation. Revisit offline cash with reconciliation | Yes |
| MR-23 | **Local network security** | A POS LAN is often shared with customers | TLS, device registration, rate limiting, no DB exposure, separate guest network guidance | Yes |
| MR-24 | **Clock tampering** | License expiry and business day depend on time | Highest-seen timestamp, NTP guidance, signed heartbeats, warnings rather than destructive lockout | Yes |
| MR-25 | **Kitchen display offline behavior** | Tickets must still reach the bar if the cloud is down | KDS talks to the local server, never to the cloud; local WebSocket + polling fallback | Yes |
| MR-26 | **Print routing and duplicate prevention** | A retry must not print two receipts or create two sales | Print jobs separated from sales, idempotent job IDs, reprint audit, routing rules | Yes |
| MR-27 | **Data retention and privacy** | Customer data and legal retention conflict | Retention policy per document type; anonymize customers while retaining financial snapshots | Yes (policy) |
| MR-28 | **Platform support access to tenant data** | Needed for support, dangerous if unlogged | Time-boxed, consented, audited impersonation; no silent cross-tenant browsing | Later |
| MR-29 | **Hardware certification matrix** | "Supports printers" is meaningless without models | Public tested matrix with model, firmware, interface, driver, test date, known limitations | Yes |
| MR-30 | **Local telemetry** | Vendor needs failure visibility without violating trust | Opt-in, privacy-filtered, queued diagnostics; no customer/product data by default | Later |
| MR-31 | **License revocation offline** | Revocation cannot reach an offline store immediately | Signed revocation list with max age; contractual/grace handling; never remote-wipe data | Yes |
| MR-32 | **Disaster recovery objectives** | Backup frequency and acceptable loss are undefined | Local RPO 24h (WAL optional), cloud RPO 15 min, RTO 4h local / 1h cloud | Yes |
| MR-33 | **Demo/sandbox mode** | Sales demos need realistic data without polluting production | Seeded demo business, reset command, enforced non-production flag | Later |
| MR-34 | **Promotions engine** | Retail discounts are more than a percentage | MVP manual discounts; rule-based promotions (BOGO, bundles, schedules) later | No |
| MR-35 | **Receipt templates per edition/business** | Branding and legal text differ | Template + settings model; no code edits per customer | Yes |
| MR-36 | **Audit immutability** | Sensitive actions must be defensible | Append-only audit table, no update/delete permissions for app role, periodic hash chain | Yes |
| MR-37 | **Tenant export/offboarding** | SaaS customers may leave | Full business export + retention window + deletion workflow with legal holds | Later |
| MR-38 | **Multi-branch stock transfers** | Chains need replenishment | Design entities now; implement after single-branch MVP | Later |
| MR-39 | **Device replacement and license slot recovery** | Broken tablets otherwise consume licenses forever | Admin deactivation, stale-device release, audited replacement flow | Yes |
| MR-40 | **Accessibility** | Touch POS used by diverse staff | WCAG 2.1 AA target for management UI; large touch targets; keyboard support for back office | Yes (target) |

---

## 4. Architectural risks

| ID | Risk | Impact | Likelihood | Mitigation | Phase |
|---|---|---|---|---|---|
| R-01 | **Scope explosion**: 18 phases, three editions, two native platforms | Product never reaches sellable state | High | Vertical-slice MVP; Coffee Shop first; editions share engines; hard exit criteria | All |
| R-02 | **Offline sync duplicates or loses financial events** | Wrong revenue, double stock consumption, lost trust | Medium | Append-only facts, UUIDv7, idempotency keys, per-aggregate sequencing, replay tests, reconciliation reports | 16 |
| R-03 | **Licensing blocks legitimate operations** | Customer cannot sell during outage/renewal | Medium | Signed offline tokens, grace periods, degraded-not-dead mode, open-order drain, data export always allowed | 4 |
| R-04 | **Windows installer + PostgreSQL + services is harder than the app** | Cannot ship a "normal Windows program" | High | Dedicated installer spike in Phase 2; Inno Setup + bundled PostgreSQL + WinSW; clean-VM test matrix | 2, 11 |
| R-05 | **Printer/Android hardware fragmentation** | Unsupported devices at customer sites | High | HAL, vendor SDK adapters, tested matrix, no universal claims, pilot device certification | 12–13 |
| R-06 | **Prisma + PostgreSQL RLS complexity** | Tenant leak or queries bypassing policy | Medium | Transaction-scoped `app.business_id`, composite FKs, centralized tenant wrapper, isolation test suite, SQL lint | 3 |
| R-07 | **Toolchain drift** (Node 26, Angular/Nest/Prisma/Nx compatibility) | Build breaks and wasted days | Medium | Pin Node 24 LTS, pin all versions, Corepack, CI matrix, Renovate with approval | 1 |
| R-08 | **Reporting slows checkout** | POS latency and lost sales | Medium | Separate read models/materialized views, indexes, async refresh, query budgets | 15 |
| R-09 | **Local LAN API exposure** | Credential theft or data breach | Medium | TLS, device registration, scoped tokens, rate limits, firewall defaults, no DB port exposure | 3, 11 |
| R-10 | **SaaS noisy neighbor / tenant scale** | One business degrades others | Medium | Per-tenant rate/quota, indexes, partitioning, later dedicated DB tier | 17 |
| R-11 | **Tax/legal localization** | Product cannot be legally invoiced | Medium | Configurable engine, versioned tax rates, document snapshots, localization module | 10, 15 |
| R-12 | **No real hardware during development** | "Tested" claims are false | High | Acquire at least one 58mm, one 80mm, one Android POS; otherwise mark unverified | 13 |
| R-13 | **Tauri/WebView2 differences** | POS behaves differently on client PCs | Medium | Pin WebView2 runtime, installer check, Playwright + manual Windows matrix | 7, 11 |
| R-14 | **Flutter offline duplicate submissions** | Duplicate orders/payments | Medium | Client UUID + server idempotency, optimistic UI marked "queued", no false kitchen acceptance | 12 |
| R-15 | **Data loss during edition/version changes** | Contractual and reputational damage | Low | Soft-gating, migrations with backups, no destructive downgrade, restore drills | 4, 11 |
| R-16 | **License signing key compromise** | Pirated or forged licenses | Low | KMS/HSM, key rotation with `kid`, revocation list, offline token short validity, audit | 4, 17 |
| R-17 | **Release engineering overload** | Slow, error-prone releases | High | CI pipelines, signed artifacts, semantic versioning, one-command release, SBOM | 2, 11 |
| R-18 | **Estimate optimism** | Missed commercial deadlines | High | Phase gates, MVP cut line, buffer, report progress honestly | All |
| R-19 | **Silent feature disablement on downgrade** | Customer loses access to historical data | Medium | Read/export always allowed; only creation gated; explicit migration notices | 4 |
| R-20 | **Cloud cost and operational burden** | SaaS margin erosion | Medium | Right-sized infrastructure, retention policies, per-tenant metrics, cost alerts | 17 |
| R-21 | **Pre-auth lookup bypasses RLS** | Cross-tenant identity data exposure | Low | Minimal column projection, dedicated non-login owner, fixed `search_path`, no dynamic SQL, rate limits, dedicated auth-isolation tests | 3 |
| R-22 | **Split bills and deposits mis-reconcile** | Revenue, cash, or stock mismatch | Medium | Atomic sibling finalization, disjoint item claims, allocation-sum invariants, no unapplied balance at close, reconciliation queries and tests | 8, 10 |

---

## 5. Explicit non-goals for the first sellable release

- Microservices, Kubernetes, event streaming platforms.
- Native iOS application.
- Integrated card-terminal certification.
- E-invoicing government integration.
- Loyalty, gift cards, customer credit, delivery aggregators.
- Multi-currency accounting.
- Full accounting/general ledger or payroll.
- One database per tenant.
- Universal printer support.
- Offline card payments.

These are deferred deliberately, not forgotten.

---

## 6. Decisions required from the product owner

| # | Decision | Recommended default |
|---|---|---|
| D-01 | Is Morocco the launch market, and is e-invoicing/ICE legally required at launch? | Launch with configurable VAT and receipt fields; add localization before first regulated customer |
| D-02 | Is the first sellable MVP Windows-only Coffee Shop, or must it include the Android waiter app? | Windows-only Coffee Shop first; Android immediately after (Phase 12) |
| D-03 | Are integrated card payments required for the first customer? | Recorded card payments in MVP; adapter interface ready |
| D-04 | Which real printers and Android POS devices are available for testing? | Purchase/borrow at least 3 devices before Phase 13 |
| D-05 | Preferred installer technology: Inno Setup EXE or WiX MSI? | Inno Setup EXE for reliability with services/PostgreSQL; MSI optional later |
| D-06 | Cloud provider and data residency for SaaS | Decide before Phase 17; architecture is provider-neutral |
| D-07 | Brand name, logo, and commercial edition naming | Use working name until branding is supplied |
| D-08 | Team size and target launch date | Plan assumes one senior full-stack developer + AI assistance; adjust roadmap after approval |
| D-09 | Existing customer data to migrate from another POS? | No automatic migration in MVP; CSV import later |
| D-10 | Support model (vendor direct, reseller, on-site) | Design diagnostics and remote-support hooks now; finalize before Phase 11 |

---

## 7. Review checklist for every phase

- [ ] Scope of the phase was respected; no edition was silently expanded.
- [ ] Tenant isolation tests pass.
- [ ] Financial and inventory invariants are covered by tests.
- [ ] Migrations are reversible by restore, and a backup was taken before upgrade.
- [ ] Feature entitlements are enforced by the backend, not only the UI.
- [ ] Documentation reflects the actual code.
- [ ] No hardware compatibility claim was made without a test record.
- [ ] Known limitations and compromises are written down.
