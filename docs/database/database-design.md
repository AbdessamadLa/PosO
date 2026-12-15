# Database Design

**Status:** Design baseline, not implemented  
**Database:** PostgreSQL 17 (local and cloud)  
**ORM:** Prisma for schema and typed access; raw SQL migrations for RLS, constraints, indexes, views, and triggers  
**Related:** [Data dictionary](data-dictionary.md) · [Edition architecture](../architecture/edition-architecture.md) · [Synchronization](../architecture/synchronization.md)

---

## 1. Design goals

1. Strict tenant isolation at the row level.
2. Auditable, append-only financial and inventory facts.
3. Correct monetary arithmetic with explicit rounding.
4. Historical snapshots so later catalog changes do not rewrite history.
5. Distributed-safe identifiers for local/cloud synchronization.
6. Fast touch-screen reads and checkout writes.
7. Safe schema evolution with real customer data.

---

## 2. Conventions

| Concern | Convention |
|---|---|
| Table names | `snake_case`, plural |
| Primary key | `id uuid` (UUIDv7, application-generated) |
| Tenant columns | `business_id uuid not null`; branch-scoped rows also `branch_id uuid not null` |
| Timestamps | `created_at`, `updated_at` as `timestamptz` UTC; `deleted_at` nullable |
| Version | `version integer not null default 1` on mutable aggregates |
| Money | `numeric(19,4)`, serialized as strings; never float |
| Quantity | `numeric(19,6)` |
| Currency | `char(3)` ISO code stored on financial rows |
| Enumerations | PostgreSQL enums for stable state machines; `text + check` for open lists |
| JSON | `jsonb` only for flexible snapshots/settings, validated by Zod before write |
| Deletion | `restrict` on financial references; soft delete for master data; never cascade financial deletes |
| IDs | No sequential IDs exposed; document numbers are separate |
| Time zone | Store UTC; store `business_day date` computed from branch timezone + cutoff |
| Text search | `pg_trgm` for product/customer search where needed |

### Why UUIDv7

Time-ordered UUIDs reduce index fragmentation, allow clients/servers to create IDs offline, and carry no tenant information. UUIDv4 is acceptable only for non-ordered opaque tokens.

### Why not floats

`0.1 + 0.2` errors are unacceptable in cash reconciliation. All calculations use `decimal.js` in the domain layer and `numeric` in PostgreSQL. Serialization uses strings.

---

## 3. Tenancy model

```
platform
  └── business (tenant root)
        ├── branch
        │     ├── devices, cash registers, tables, stations, inventory locations
        │     └── orders, sales, cash sessions, stock movements
        ├── users, roles, catalog, suppliers, customers, settings
        └── licenses, entitlements, audit
```

### Structural rules

- Every tenant table carries `business_id`.
- Every branch-scoped table carries both `business_id` and `branch_id`.
- Foreign keys that cross tenant boundaries are composite, e.g.:

```sql
ALTER TABLE sales
  ADD CONSTRAINT sales_branch_fk
  FOREIGN KEY (business_id, branch_id)
  REFERENCES branches (business_id, id);
```

This requires `UNIQUE (business_id, id)` on the parent. It makes cross-tenant references impossible even if application code is wrong.

- `business_id` on a child must equal the parent's `business_id`; this is enforced by composite FKs, not trust.
- Global catalog tables (`features`, `editions`, `modules`, `permissions`, `plans`) have no `business_id` and are read-only to tenants.
- Platform administration uses separate tables and a separate database role.

### Row-Level Security

```sql
ALTER TABLE sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales FORCE ROW LEVEL SECURITY;

CREATE POLICY sales_tenant_isolation ON sales
  USING (business_id = current_setting('app.business_id', true)::uuid)
  WITH CHECK (business_id = current_setting('app.business_id', true)::uuid);
```

- The application role is not the table owner and does not have `BYPASSRLS`.
- Every request opens a tenant transaction and sets:

```ts
await prisma.$transaction(async (tx) => {
  await tx.$executeRaw`SELECT set_config('app.business_id', ${businessId}, true)`;
  await tx.$executeRaw`SELECT set_config('app.user_id', ${userId}, true)`;
  // all tenant queries through tx
});
```

- `set_config(..., true)` is transaction-local, so pooled connections cannot leak tenant context.
- Repositories accept the transaction client, never the global Prisma client, for tenant tables.
- A static check rejects direct `prisma.*` access from controllers/use cases.
- Integration tests attempt cross-tenant reads/writes with a valid token and must fail.

### Connection pooling note

If PgBouncer transaction pooling is introduced in cloud, `SET LOCAL`/`set_config(..., true)` remains scoped to the transaction. Verify with a dedicated isolation test; otherwise use session pooling or direct connections for tenant transactions. Local installations connect directly.

---

## 4. Schema domains

### 4.1 Platform and identity

| Table | Purpose |
|---|---|
| `platform_users` | Vendor staff accounts, separate from tenants |
| `platform_roles`, `platform_user_roles` | Platform RBAC |
| `businesses` | Tenant root: slug, name, legal name, country, currency, timezone, locale, status, entitlement_version |
| `business_slug_aliases` | Retired workspace slugs after a rename (post-MVP) |
| `branches` | Branch: code, name, address, timezone, business-day cutoff, status |
| `business_settings`, `branch_settings` | Typed key/value settings validated by Zod |
| `users` | Tenant users: email_normalized, password_hash, PIN hash, status, MFA |
| `roles`, `permissions`, `role_permissions`, `user_roles` | Tenant RBAC |
| `user_branch_access` | Branch scoping for users |
| `refresh_tokens` | Hashed rotating refresh tokens, device binding, reuse detection |
| `devices` | Registered terminals, fingerprint, type, app version, last_seen, status |
| `device_pairing_codes` | One-time LAN enrollment codes |
| `audit_logs` | Append-only sensitive-action record |
| `attachments` | Metadata for images/receipts/exports; bytes in filesystem/object storage |

### 4.2 Licensing

| Table | Purpose |
|---|---|
| `editions`, `modules`, `features` | Global catalog |
| `module_features`, `edition_modules` | Composition |
| `plans`, `plan_modules`, `plan_limits` | SaaS packaging |
| `licenses` | Tenant license: type, edition, status, validity, limits, token metadata |
| `license_activations` | Installation activation and fingerprint |
| `licensed_devices` | Consumed device slots |
| `business_entitlements` | Effective feature/limit snapshot, versioned |
| `feature_overrides` | Audited add/remove exceptions |
| `license_events` | Append-only lifecycle audit |
| `license_revocations` | Signed revocation entries |
| `subscriptions`, `subscription_events` | SaaS billing state |
| `billing_invoices` | Platform-issued invoices (not tenant sales) |

### 4.3 Catalog

| Table | Purpose |
|---|---|
| `categories` | Hierarchical product categories |
| `products` | Commercial product master |
| `product_variants` | SKU-level sellable unit |
| `product_barcodes` | Multiple barcodes per variant, unique per business |
| `price_lists` | Default/future price lists |
| `product_prices` | Effective price history per variant/list |
| `tax_rates` | Configurable rates, inclusive/exclusive, effective dates |
| `units` | Count/mass/volume/length with factor to base unit |
| `modifier_groups`, `modifiers` | Product options and price deltas |
| `product_modifier_groups` | Product-to-group assignment |
| `preparation_stations` | Branch stations |
| `product_station_routes` | Product/variant/category routing |
| `receipt_templates` | Per-business receipt/ticket templates |

### 4.4 Inventory and purchasing

| Table | Purpose |
|---|---|
| `inventory_items` | Stock-tracked item; optional link to a product variant |
| `inventory_locations` | Main store, bar, kitchen, fridge, sales floor |
| `inventory_balances` | Current quantity/reserved/value projection per item/location |
| `stock_movements` | Append-only movements with references and cost |
| `stock_reservations` | Reserved quantities for open orders |
| `recipes`, `recipe_versions`, `recipe_items` | Versioned consumption rules |
| `stock_counts`, `stock_count_lines` | Physical counts and variances |
| `stock_transfers`, `stock_transfer_lines` | Branch/location transfers |
| `waste_records` | Waste with reason and movement reference |
| `suppliers` | Supplier master |
| `purchase_orders`, `purchase_order_lines` | Ordering |
| `goods_receipts`, `goods_receipt_lines` | Receiving, linked to movements |

### 4.5 Ordering, tables, preparation

| Table | Purpose |
|---|---|
| `dining_areas` | Floor sections |
| `restaurant_tables` | Table layout and current session |
| `table_sessions` | Guest session lifecycle |
| `orders` | Operational order aggregate |
| `order_items` | Lines with snapshots and preparation status |
| `order_item_modifiers` | Selected modifiers with price snapshots |
| `order_events` | Append-only lifecycle transitions |
| `table_operations` | Transfers/merges audit |
| `kitchen_tickets`, `kitchen_ticket_items` | Station tickets |

### 4.6 Sales, payments, cash

| Table | Purpose |
|---|---|
| `sales` | Finalized financial document |
| `sale_items` | Snapshot lines |
| `sale_item_modifiers` | Snapshot modifiers |
| `discounts` | Defined discount policies |
| `order_discounts`, `sale_discounts` | Applied discounts with approval |
| `payment_methods` | Business-configured methods |
| `payments` | Captured payments and order deposits |
| `payment_allocations` | Payment-to-order (pre-sale) and payment-to-sale allocation |
| `refunds`, `refund_items`, `refund_payments` | Refund documents and tender |
| `customers` | Customer master |
| `customer_ledger` | Future store credit/ledger |
| `cash_registers` | Physical registers |
| `cash_sessions` | Shift open/close and reconciliation |
| `cash_movements` | Append-only cash in/out/sale/refund/drop/expense |
| `expenses` | Paid-out expenses |
| `document_sequences` | Per-branch document numbering |
| `print_jobs` | Idempotent printer work queue |

### 4.7 Synchronization and operations

| Table | Purpose |
|---|---|
| `sync_nodes` | Branch/cloud node identity, credentials, sequence counters |
| `outbox_events` | Local append-only event queue |
| `processed_events` | Cloud dedupe/apply ledger |
| `sync_batches`, `sync_logs` | Batch tracking and diagnostics |
| `sync_checkpoints` | Push/pull cursors |
| `conflict_records` | Conflicts requiring resolution |
| `idempotency_records` | Command replay protection |
| `jobs` | Local background jobs (backup, export, report refresh) |
| `job_runs` | Job execution history |

---

## 5. Entity relationship diagrams

### 5.1 Tenancy, identity, licensing

```mermaid
erDiagram
  BUSINESSES ||--o{ BRANCHES : has
  BUSINESSES ||--o{ BUSINESS_SLUG_ALIASES : renamed
  BUSINESSES ||--o{ USERS : has
  BUSINESSES ||--o{ ROLES : defines
  ROLES ||--o{ ROLE_PERMISSIONS : grants
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : in
  USERS ||--o{ USER_ROLES : assigned
  ROLES ||--o{ USER_ROLES : includes
  USERS ||--o{ USER_BRANCH_ACCESS : scoped
  BRANCHES ||--o{ USER_BRANCH_ACCESS : permits
  BRANCHES ||--o{ DEVICES : registers
  BUSINESSES ||--o{ BUSINESS_SETTINGS : configures
  BUSINESSES ||--o{ AUDIT_LOGS : records
  EDITIONS ||--o{ EDITION_MODULES : includes
  MODULES ||--o{ EDITION_MODULES : in
  MODULES ||--o{ MODULE_FEATURES : grants
  FEATURES ||--o{ MODULE_FEATURES : in
  BUSINESSES ||--o{ LICENSES : owns
  EDITIONS ||--o{ LICENSES : edition
  LICENSES ||--o{ LICENSE_ACTIVATIONS : activated
  LICENSES ||--o{ LICENSED_DEVICES : limits
  BUSINESSES ||--o{ BUSINESS_ENTITLEMENTS : resolves
  BUSINESSES ||--o{ FEATURE_OVERRIDES : exceptions
  LICENSES ||--o{ LICENSE_EVENTS : audits
```

### 5.2 Catalog, recipes, inventory

```mermaid
erDiagram
  BUSINESSES ||--o{ CATEGORIES : owns
  CATEGORIES ||--o{ CATEGORIES : parent
  CATEGORIES ||--o{ PRODUCTS : groups
  PRODUCTS ||--o{ PRODUCT_VARIANTS : sells
  PRODUCT_VARIANTS ||--o{ PRODUCT_BARCODES : scans
  PRODUCT_VARIANTS ||--o{ PRODUCT_PRICES : prices
  TAX_RATES ||--o{ PRODUCTS : taxes
  UNITS ||--o{ PRODUCT_VARIANTS : unit
  PRODUCTS ||--o{ PRODUCT_MODIFIER_GROUPS : offers
  MODIFIER_GROUPS ||--o{ MODIFIERS : contains
  PRODUCT_VARIANTS ||--o{ INVENTORY_ITEMS : stocks
  BRANCHES ||--o{ INVENTORY_LOCATIONS : has
  INVENTORY_ITEMS ||--o{ INVENTORY_BALANCES : balances
  INVENTORY_LOCATIONS ||--o{ INVENTORY_BALANCES : at
  INVENTORY_ITEMS ||--o{ STOCK_MOVEMENTS : moves
  INVENTORY_LOCATIONS ||--o{ STOCK_MOVEMENTS : from
  PRODUCT_VARIANTS ||--o{ RECIPES : recipe
  RECIPES ||--o{ RECIPE_VERSIONS : versions
  RECIPE_VERSIONS ||--o{ RECIPE_ITEMS : consumes
  INVENTORY_ITEMS ||--o{ RECIPE_ITEMS : ingredient
  BRANCHES ||--o{ PREPARATION_STATIONS : has
  PRODUCTS ||--o{ PRODUCT_STATION_ROUTES : routes
  PREPARATION_STATIONS ||--o{ PRODUCT_STATION_ROUTES : receives
```

### 5.3 Ordering, preparation, sales, payments

```mermaid
erDiagram
  BRANCHES ||--o{ DINING_AREAS : has
  DINING_AREAS ||--o{ RESTAURANT_TABLES : contains
  RESTAURANT_TABLES ||--o{ TABLE_SESSIONS : opens
  TABLE_SESSIONS ||--o{ ORDERS : groups
  ORDERS ||--o{ ORDER_ITEMS : contains
  ORDER_ITEMS ||--o{ ORDER_ITEM_MODIFIERS : selected
  ORDERS ||--o{ ORDER_EVENTS : logs
  ORDERS ||--o{ KITCHEN_TICKETS : sends
  KITCHEN_TICKETS ||--o{ KITCHEN_TICKET_ITEMS : contains
  PREPARATION_STATIONS ||--o{ KITCHEN_TICKETS : queue
  ORDERS ||--o{ SALES : finalizes
  ORDERS ||--o{ PAYMENTS : deposits
  SALES ||--o{ SALE_ITEMS : contains
  SALE_ITEMS ||--o{ SALE_ITEM_MODIFIERS : selected
  SALES ||--o{ SALE_DISCOUNTS : discounts
  SALES ||--o{ PAYMENT_ALLOCATIONS : paid_by
  PAYMENTS ||--o{ PAYMENT_ALLOCATIONS : allocates
  CASH_SESSIONS ||--o{ PAYMENTS : contains
  CASH_REGISTERS ||--o{ CASH_SESSIONS : opens
  CASH_SESSIONS ||--o{ CASH_MOVEMENTS : records
  SALES ||--o{ REFUNDS : refunded
  REFUNDS ||--o{ REFUND_ITEMS : contains
  REFUNDS ||--o{ REFUND_PAYMENTS : pays
  CUSTOMERS ||--o{ SALES : buys
  BUSINESSES ||--o{ DOCUMENT_SEQUENCES : numbers
```

### 5.4 Synchronization and outbox

```mermaid
erDiagram
  BUSINESSES ||--o{ SYNC_NODES : links
  BRANCHES ||--o{ SYNC_NODES : node
  SYNC_NODES ||--o{ OUTBOX_EVENTS : produces
  SYNC_NODES ||--o{ SYNC_CHECKPOINTS : tracks
  SYNC_NODES ||--o{ SYNC_BATCHES : batches
  SYNC_BATCHES ||--o{ SYNC_LOGS : logs
  BUSINESSES ||--o{ PROCESSED_EVENTS : dedupes
  BUSINESSES ||--o{ CONFLICT_RECORDS : detects
  BUSINESSES ||--o{ IDEMPOTENCY_RECORDS : replays
```

---

## 6. Key modeling decisions

### 6.1 Orders vs sales

- An **order** is operational: table session, courses, preparation, modifications, cancellation.
- A **sale** is financial: immutable totals, payments, refunds, receipt, fiscal numbering.
- An order may produce one sale or several sibling sales for a split bill. Sibling sales share `split_group_id`, each owns a disjoint set of order items, and all finalize in one transaction.
- **Split payment** is different: one sale paid by several tenders. It never creates extra sales.
- A payment taken before finalization is an order **deposit**. It is tendered and audited immediately but recognized as revenue only when a sale exists; at finalization it is allocated to the sale(s).
- Sale items snapshot product name, SKU, price, tax rate, discount, unit cost, and recipe version.
- Cancelling an order before payment creates no sale. Voiding a finalized sale is a refund/void document, never a deletion.

### 6.2 Inventory items unify ingredients and goods

The specification lists `ingredients`; the implementation uses `inventory_items` with:

- `kind`: `raw_material`, `resale_good`, `supply`, `prepared`.
- optional `product_variant_id`: a saleable product can also be stock-tracked and consumed by recipes.
- `base_unit_id` and valuation method.

This supports the required case: packaged milk sold in a minimarket and consumed as an ingredient in a coffee shop, without duplicating the item master.

Recipes consume `inventory_items`, not product variants directly, so unit conversion and yield are explicit.

### 6.3 Stock movements plus balances

- `stock_movements` is the source of truth (append-only).
- `inventory_balances` is a transactionally maintained projection for fast availability checks.
- Every movement updates the matching balance in the same transaction with `SELECT ... FOR UPDATE`.
- A nightly job verifies `balance = sum(movements)` per location/item and reports drift; it never silently "fixes" without an adjustment document.
- Negative stock is controlled by policy: `block`, `warn`, or `allow_with_audit`.

Movement types:

```
purchase_receipt, sale_consumption, sale_reversal, return_restock,
waste, adjustment, count_adjustment, transfer_out, transfer_in,
reservation_release, opening_balance
```

### 6.4 Recipe versioning

- A recipe can have multiple versions with effective dates.
- At order-item acceptance, the active version is selected and stored on `order_items.recipe_version_id`.
- Consumption writes movements referencing that version.
- Later recipe edits never change historical cost or consumption.
- Cancellation reverses the exact movements created for that item, not a recomputed recipe.

### 6.5 Payments, deposits, and allocations

- A payment records tender captured at a register/cash session.
- `payments.order_id` is set when tender is taken against an open order; this is a deposit or partial pre-payment, not yet revenue.
- `payment_allocations` links a payment to an order while it is held, and to one or more sales at finalization. `order_id` is set for order-based flows and null for a direct counter sale; `sale_id` is null until a sale exists. At least one target must be present.
- A split payment produces one sale and several payments. A split bill produces several sibling sales with disjoint line ownership.
- Sale totals are computed server-side; `payments` never trust client totals.
- `payments.amount` is the applied amount; `tendered_amount - change_amount = amount`. Allocations sum to the applied amount, and change never counts as revenue.
- A payment has an idempotency key unique per business.
- Refunds have their own tender records; they do not mutate the original payment.
- A deposit may be voided before finalization with a reversing cash movement. After finalization, use the normal refund flow. An order with captured deposits cannot be cancelled until each deposit is voided or converted to a sale.
- Payment status: `pending`, `captured`, `failed`, `voided`.
- Core invariants: allocations sum to the payment amount; deposits never exceed the order total; an order closes with no unapplied deposit; allocations cannot cross tenant/branch/order boundaries; revenue appears only on finalized sales.

### 6.6 Cash sessions

- A `cash_session` belongs to one register and one cashier shift.
- Expected cash is derived from opening balance + cash movements, not from a mutable column typed by the cashier.
- Closing stores counted cash and the difference; differences require a reason and audit.
- Cash sessions never span business days silently; a cutoff policy warns or forces closure.
- X reports are read-only snapshots; Z closes the session.

### 6.7 Document numbering

- `document_sequences` holds `(business_id, branch_id, doc_type, period, prefix, next_value, padding, version)`.
- Allocation uses `SELECT ... FOR UPDATE` inside the transaction.
- Gapless numbering is configurable for legally required documents; failed transactions roll back the consumed number only for non-gapless types.
- Numbers are unique per branch and document type; no reuse after deletion because financial rows are never deleted.
- Client-supplied numbers are ignored.

### 6.8 Price, tax, and discount snapshots

- Checkout re-resolves current price/tax/discount rules server-side.
- Sale rows store the applied values and rates, so later changes do not alter history.
- Tax calculation supports inclusive and exclusive pricing; line and document rounding are explicit.
- Discounts requiring approval store `approved_by` and the reason.

### 6.9 Business day

- `business_day` is a date computed from the branch timezone and cutoff (for example, 04:00 local).
- Sales, orders, cash sessions, stock counts, and reports carry it.
- Cloud reports group by business day, not by UTC date.
- A sale finalized at 01:30 local with a 04:00 cutoff belongs to the previous business day.

---

## 7. Transaction boundaries

### 7.1 Checkout / finalize sale

```text
BEGIN
  tenant context
  lock cash session (if cash) / validate open
  lock order and its captured deposit payments
  allocate sale number(s) (document_sequences FOR UPDATE)
  validate order state, items, quantities, prices, taxes server-side
  validate split plan: sales own disjoint items, no item left unallocated, totals reconcile
  insert sale(s) + sale_items (+ modifiers, discounts, snapshots)
  insert newly captured payments
  rewrite deposit allocations to the sale(s); insert new payment allocations
  verify each payment allocation sum equals its payment amount
  insert cash movements for net cash tender and change
  consume recipe stock: insert stock_movements + update balances FOR UPDATE
  update order paid_total and status, table session if applicable
  insert outbox events (sale.finalized, payment.allocated, stock.*)
  insert audit log for discounts/refunds/overrides/deposit use
  store idempotency result
COMMIT
```

All steps succeed or none do, including every sibling sale in a split bill. Printing is **after** commit and is never part of the transaction.

### 7.2 Capture order deposit / partial pre-payment

```text
BEGIN
  tenant context
  lock order; validate status allows payment and total is not exceeded by paid_total + amount
  lock open cash session if tender is cash
  insert payment (order_id set, captured)
  insert payment_allocations row with order_id set and sale_id null
  insert cash movement for net cash tender and change
  update order.paid_total
  insert outbox event (payment.deposit_captured)
  insert audit log
  store idempotency result
COMMIT
```

A deposit void before finalization reverses the allocation, inserts a reversing cash movement, marks the payment `voided`, decreases `order.paid_total`, and is audited. No sale or refund row is created.

### 7.3 Accept order item at preparation station

```text
BEGIN
  lock order item and ticket item
  validate status transition (pending → accepted)
  select active recipe version (snapshot if first acceptance)
  for each ingredient: lock balance, insert movement, update balance
  update order item / ticket status
  insert outbox events
COMMIT
```

### 7.4 Refund

```text
BEGIN
  lock sale and relevant refundable quantities
  validate refund does not exceed sold/refunded quantity
  allocate refund number
  insert refund + items + refund tender
  reverse stock only for items marked restock
  insert cash movement if cash refund
  update sale refund status
  insert audit + outbox
COMMIT
```

### 7.5 Cash close

```text
BEGIN
  lock cash session
  compute expected = opening + cash sales - cash refunds + cash in - cash out - expenses
  store counted, difference, reason
  close session; mark Z snapshot
  insert outbox + audit
COMMIT
```

### 7.6 Stock count

```text
BEGIN
  lock count and lines
  for each variance: insert count_adjustment movement + update balance
  mark count posted
  insert outbox + audit
COMMIT
```

### Concurrency rules

- Use `READ COMMITTED` plus targeted row locks; use `SERIALIZABLE` only where measured and justified.
- Always lock rows in a deterministic order (location, item) to avoid deadlocks.
- Unique constraints are the final defense against duplicates.
- Never perform network calls (printing, cloud, payment terminal) inside a database transaction.

---

## 8. Indexing and performance

Baseline indexes:

```sql
CREATE INDEX sales_branch_day_idx ON sales (business_id, branch_id, business_day, finalized_at);
CREATE INDEX orders_branch_status_idx ON orders (business_id, branch_id, status, opened_at);
CREATE UNIQUE INDEX products_business_sku_active_uq ON product_variants (business_id, sku) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX barcodes_business_value_uq ON product_barcodes (business_id, barcode);
CREATE INDEX stock_movements_item_time_idx ON stock_movements (business_id, branch_id, item_id, occurred_at DESC);
CREATE UNIQUE INDEX balances_location_item_uq ON inventory_balances (business_id, location_id, item_id);
CREATE UNIQUE INDEX payments_idempotency_uq ON payments (business_id, idempotency_key);
CREATE INDEX sales_order_idx ON sales (business_id, order_id);
CREATE INDEX payment_allocations_sale_idx ON payment_allocations (business_id, sale_id);
CREATE UNIQUE INDEX payment_allocations_sale_uq ON payment_allocations (business_id, payment_id, sale_id) WHERE sale_id IS NOT NULL;
CREATE UNIQUE INDEX payment_allocations_open_order_uq ON payment_allocations (business_id, payment_id, order_id) WHERE sale_id IS NULL AND order_id IS NOT NULL;
CREATE UNIQUE INDEX outbox_event_uq ON outbox_events (business_id, event_id);
CREATE INDEX outbox_pending_idx ON outbox_events (status, next_attempt_at) WHERE status IN ('pending','retry_wait');
CREATE UNIQUE INDEX customers_phone_uq ON customers (business_id, phone_normalized) WHERE deleted_at IS NULL AND phone_normalized IS NOT NULL;
```

Additional practices:

- `pg_trgm` GIN indexes for product name/SKU search if `ILIKE` search is insufficient.
- BRIN indexes on append-only time-series tables when they grow large.
- Partial indexes for active rows (`deleted_at IS NULL`, status filters).
- Monthly partitioning for `stock_movements`, `audit_logs`, `outbox_events`, `sync_logs` once thresholds are crossed (for example > 50M rows).
- Materialized views for reporting, refreshed asynchronously and never on the checkout path.
- Query budgets and `EXPLAIN` review for report queries.

---

## 9. Reporting read models

Initial materialized views:

| View | Content |
|---|---|
| `mv_sales_daily` | Revenue, discounts, tax, count, average ticket by business/branch/day |
| `mv_product_sales_daily` | Quantity/revenue by product/variant/day |
| `mv_payment_daily` | Payment method totals/day |
| `mv_employee_sales_daily` | Sales by user/waiter/cashier |
| `mv_inventory_valuation` | Quantity × weighted-average cost by item/location |

Refresh strategy:

- Local: on demand or every few minutes after sale commit; report freshness indicator.
- Cloud: scheduled refresh and incremental aggregates; long-range reports may query read replica later.
- Never block checkout on materialized view refresh.

---

## 10. Retention, deletion, and anonymization

| Data | Default retention | Deletion |
|---|---|---|
| Sales, payments, refunds, cash | 10 years (configurable) | Never hard-deleted by app |
| Stock movements | 10 years | Never hard-deleted |
| Audit logs | 10 years | Append-only; no update/delete role |
| Order operational data | 2 years (configurable) | Archive, then purge with audit |
| Sync logs/outbox acked | 90–180 days | Purge after checkpoint |
| Sessions/tokens | 30 days after expiry | Automated cleanup |
| Print jobs | 30 days | Payload purge, metadata retained |
| Customer PII | Per policy | Anonymize while keeping sale snapshots |

Rules:

- No cascading deletes from business/branch to financial data.
- Business offboarding uses export + retention hold + explicit deletion workflow with audit.
- Anonymization replaces customer name/phone/email on the master record; historical sales keep the legally required snapshot.
- Backups follow their own retention and are not edited.

---

## 11. Prisma and migration strategy

- `prisma/schema.prisma` defines models and relations for typed access.
- SQL migrations add what Prisma cannot express: RLS policies, composite FKs, partial/expression indexes, materialized views, triggers, extensions, partitioning.
- Migration workflow: `prisma migrate dev` locally, reviewed SQL in PR, `prisma migrate deploy` in CI/production.
- Every migration is reviewed for lock duration and data backfill safety.
- Destructive changes use expand/contract across releases:
  1. add nullable column/new table,
  2. dual-write/backfill,
  3. switch reads,
  4. remove old field in a later release.
- Production rollback is restore-from-backup; no down-migrations with financial data.
- Seed migrations create editions, modules, features, permissions, system roles, and units.
- Feature catalog changes are migrations, never manual admin edits.
- `updated_at` is maintained by a trigger or explicit repository update (choose one and enforce it).

Prisma-specific cautions:

- Prisma does not model RLS; raw SQL is required and tested.
- Avoid `$queryRawUnsafe`; use parameterized queries.
- Interactive transactions have timeouts; checkout work must be short and contained.
- Do not use `prisma db push` in any shared environment.

---

## 12. Security constraints

- Application DB role: DML on tenant tables, no DDL, no `BYPASSRLS`, no direct audit updates/deletes.
- Migration role is separate and used only by deploy tooling.
- Backup role is read-only and audited.
- Cloud platform-admin role uses a separate connection and path; every access is logged.
- Database network access:
  - local: loopback only;
  - cloud: private subnet, security group restricted to API;
  - never publicly exposed.
- Connection strings stored in secret stores; local secrets protected with DPAPI.
- PII columns are minimized; no card numbers or CVV are ever stored.
- Payment references are opaque; no PAN storage.

---

## 13. Capacity and scale assumptions

| Metric | MVP target | Growth path |
|---|---|---|
| Businesses per cloud DB | 500 | Partition/read replica; dedicated DB tier |
| Branches per business | 10 | No schema change |
| Devices per branch | 20 | Connection/index tuning |
| Products per business | 100,000 | Trigram search, pagination |
| Orders per branch/day | 10,000 | Partitioning, read models |
| Sale items per year | 10M per large tenant | Monthly partitions, archive |
| Concurrent POS devices | 20/branch | Direct Postgres handles this comfortably |

Measure before optimizing. The design avoids premature microservices and sharding.

---

## 14. Open database decisions

- Exact fiscal retention period and legal invoice fields for Morocco.
- Weighted average vs FIFO at launch (WAVG recommended).
- Whether customer credit is a ledger table or an external accounting integration.
- Cloud read replica timing for advanced reports.
- Partitioning thresholds and archival storage.
- Whether `orders` operational data is purged or archived after N years.
