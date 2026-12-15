# Edition and Feature Entitlement Architecture

**Status:** Design baseline, not implemented  
**Phase:** 0  
**Related:** [System architecture](system-architecture.md) · [Licensing system](../licensing/licensing-system.md) · [Database design](../database/database-design.md)

---

## 1. Purpose

Editions are commercial packages of capabilities. They are **not** separate applications, backends, repositories, or database schemas.

A business receives:

- an **edition** (Coffee Shop, Restaurant, Minimarket),
- optionally **add-on modules** (Android waiter, cloud sync, advanced inventory, delivery, etc.),
- **limits** (branches, devices, users, stations, registers),
- **feature overrides** for trials, migrations, or contractual exceptions.

The backend resolves these into an **effective entitlement set**. All layers — API, WebSockets, background jobs, exports, and UI — consult that set. Data is never deleted when an entitlement disappears.

---

## 2. Three independent control axes

| Axis | Question | Stored in | Enforced by |
|---|---|---|---|
| Entitlement | Did this business pay for the capability? | licenses, subscriptions, editions, modules, feature overrides | `EntitlementService` + feature guards |
| Permission | May this user perform the action? | roles, permissions, user assignments, branch access | `PermissionGuard` + policy checks |
| Configuration | How does this business want it to behave? | business/branch settings | Settings service + validated defaults |

A feature can be entitled but not permitted for a waiter. A user can be permitted but the business not entitled. Configuration never grants access.

---

## 3. Licensing entities

### Global catalog (managed by platform)

| Entity | Purpose |
|---|---|
| `editions` | `coffee_shop`, `restaurant`, `minimarket`, plus future editions |
| `modules` | Capability bundles such as `core`, `tables`, `inventory`, `sync_cloud`, `android_waiter` |
| `features` | Stable feature keys with type (`boolean`), description, and `is_essential` flag |
| `module_features` | Which features a module grants |
| `edition_modules` | Which modules an edition includes by default |
| `plans` | SaaS commercial plans mapped to editions/modules/limits |
| `plan_modules` / `plan_limits` | Plan composition |

### Tenant licensing

| Entity | Purpose |
|---|---|
| `licenses` | Edition, type, status, validity, limits, purchased modules, signed token metadata |
| `license_activations` | Installation/device activation records and fingerprints |
| `licensed_devices` | Device slots consumed by a license |
| `business_entitlements` | Materialized effective feature/limit snapshot with version |
| `feature_overrides` | Manual add/remove with reason, actor, expiry |
| `license_events` | Append-only lifecycle audit |
| `subscriptions` | SaaS billing state linked to a license |
| `license_revocations` | Signed revocation entries distributed to installations |

---

## 4. Feature key convention

Format: `<domain>.<capability>` using lower snake case for the capability.

Examples:

```
pos.checkout
pos.split_payment
tables.manage
pos.split_bill
prep.kds
inventory.recipes
cash.sessions
reports.advanced
sync.cloud
restaurant.delivery
minimarket.retail_checkout
```

Rules:

- Keys are immutable once shipped; rename by adding a new key and migrating entitlements.
- Keys describe a capability, not a screen or a role.
- Every gated API route/use case declares exactly one primary feature.
- Multi-capability commands may require several features explicitly.
- Feature keys are seeded by migration with descriptions and dependency metadata.

---

## 5. Feature catalog (initial)

Legend: **C** = Coffee Shop, **R** = Restaurant, **M** = Minimarket, **Add-on** = purchasable, **—** = not included by default.

### Core and business

| Feature | Module | C | R | M | Notes |
|---|---|---|---|---|---|
| `core.access` | core | ✅ | ✅ | ✅ | Always granted; cannot be removed |
| `core.users` | core | ✅ | ✅ | ✅ | Staff accounts |
| `core.roles` | core | ✅ | ✅ | ✅ | Role/permission management |
| `core.devices` | core | ✅ | ✅ | ✅ | Device registration |
| `core.audit` | core | ✅ | ✅ | ✅ | Sensitive-action audit trail |
| `business.multi_branch` | core | Add-on | Add-on | Add-on | Management of >1 branch; branch limit still applies |
| `staff.timeclock` | workforce | — | — | — | Future module |

### Catalog

| Feature | Module | C | R | M | Notes |
|---|---|---|---|---|---|
| `catalog.management` | catalog | ✅ | ✅ | ✅ | Categories, products, prices, taxes |
| `catalog.variants` | catalog | Add-on | Add-on | ✅ | Size/colour/pack variants |
| `catalog.barcodes` | catalog | — | — | ✅ | Multiple barcodes per variant |
| `catalog.modifiers` | catalog | ✅ | ✅ | — | Milk, sugar, extras |
| `catalog.images` | catalog | ✅ | ✅ | ✅ | Product images for touch UI |

### POS and service

| Feature | Module | C | R | M | Notes |
|---|---|---|---|---|---|
| `pos.checkout` | pos | ✅ | ✅ | ✅ | Core sale flow |
| `pos.search` | pos | ✅ | ✅ | ✅ | Search by name/SKU |
| `pos.counter` | pos | ✅ | ✅ | ✅ | Counter service |
| `pos.takeaway` | pos | ✅ | ✅ | — | Takeaway orders |
| `pos.discounts` | pos | ✅ | ✅ | ✅ | Permission-thresholded discounts |
| `pos.refunds` | pos | ✅ | ✅ | ✅ | Full/partial refunds with audit |
| `pos.split_payment` | pos | ✅ | ✅ | Add-on | Cash + card etc. |
| `pos.split_bill` | billing | ✅ | ✅ | — | Split by item/guest; split payment by amount |
| `pos.multi_register` | pos | Add-on | Add-on | Add-on | Multiple cash registers |
| `waiter.orders` | service | ✅ | ✅ | — | Table/takeaway order entry |
| `waiter.mobile` | android | Add-on | Add-on | — | Flutter handheld channel |
| `tables.layout` | tables | ✅ | ✅ | — | Visual floor plan |
| `tables.manage` | tables | ✅ | ✅ | — | Open/close/transfer/merge |
| `tables.transfer` | tables | ✅ | ✅ | — | Requires `tables.manage` |
| `tables.merge` | tables | ✅ | ✅ | — | Requires `tables.manage` |
| `restaurant.courses` | restaurant | — | ✅ | — | Course sequencing |

### Preparation

| Feature | Module | C | R | M | Notes |
|---|---|---|---|---|---|
| `prep.stations` | prep | ✅ | ✅ | — | Bar, kitchen, juice, dessert |
| `prep.routing` | prep | ✅ | ✅ | — | Product/category → station |
| `prep.kds` | prep | ✅ | ✅ | — | Kitchen/bar display |
| `prep.multi_station` | prep | Add-on | Add-on | — | More than four stations or station groups |
| `prep.tickets` | prep | ✅ | ✅ | — | Printed preparation tickets |

### Inventory and purchasing

| Feature | Module | C | R | M | Notes |
|---|---|---|---|---|---|
| `inventory.stock` | inventory | ✅ | ✅ | ✅ | Balances + movements |
| `inventory.recipes` | inventory | ✅ | ✅ | — | Recipe-based consumption |
| `inventory.purchasing` | purchasing | ✅ | ✅ | ✅ | Suppliers and purchase orders |
| `inventory.receiving` | purchasing | ✅ | ✅ | ✅ | Goods receipts |
| `inventory.counts` | inventory | ✅ | ✅ | ✅ | Stock counts |
| `inventory.waste` | inventory | ✅ | ✅ | Add-on | Waste recording |
| `inventory.transfers` | inventory | Add-on | Add-on | Add-on | Branch/location transfers |
| `inventory.valuation` | inventory | Add-on | Add-on | Add-on | Weighted-average valuation reports |
| `inventory.advanced` | inventory | Add-on | Add-on | Add-on | Lots, expiry, reorder automation |

### Money and reporting

| Feature | Module | C | R | M | Notes |
|---|---|---|---|---|---|
| `cash.sessions` | cash | ✅ | ✅ | ✅ | Open/close shifts, X/Z |
| `cash.expenses` | cash | ✅ | ✅ | ✅ | Paid-out expenses |
| `reports.basic` | reporting | ✅ | ✅ | ✅ | Daily sales, payment mix, top products |
| `reports.operations` | reporting | ✅ | ✅ | — | Tables, stations, waiter performance |
| `reports.advanced` | reporting | Add-on | Add-on | Add-on | Custom ranges, comparisons, valuation |
| `reports.export` | reporting | ✅ | ✅ | ✅ | Basic CSV export; advanced formats via `reports.advanced` |
| `customers.basic` | customers | Add-on | Add-on | ✅ | Customer records |
| `customers.credit` | customers | Add-on | Add-on | Add-on | Ledger-based store credit |

### Hardware and platform services

| Feature | Module | C | R | M | Notes |
|---|---|---|---|---|---|
| `hardware.printers` | hardware | ✅ | ✅ | ✅ | Receipt and ticket printing |
| `hardware.scanner` | hardware | Add-on | Add-on | ✅ | Barcode scanning |
| `hardware.cash_drawer` | hardware | ✅ | ✅ | ✅ | Drawer kick/association |
| `hardware.customer_display` | hardware | Add-on | Add-on | Add-on | Future |
| `sync.cloud` | sync | Add-on | Add-on | Add-on | Local + cloud |
| `platform.integrations` | integrations | Add-on | Add-on | Add-on | Webhooks/API keys (future) |

### Retail

| Feature | Module | C | R | M | Notes |
|---|---|---|---|---|---|
| `minimarket.retail_checkout` | minimarket | — | — | ✅ | Fast barcode-first checkout |
| `minimarket.scale_items` | minimarket | — | — | Add-on | Weight/unit selling |
| `minimarket.promotions` | minimarket | — | — | Add-on | Rule-based promotions |
| `minimarket.supplier_management` | minimarket | — | — | ✅ | Supplier and purchasing workflow |
| `minimarket.returns` | minimarket | — | — | ✅ | Retail returns with restock rules |

### Restaurant extensions

| Feature | Module | C | R | M | Notes |
|---|---|---|---|---|---|
| `restaurant.delivery` | delivery | — | Add-on | — | Delivery orders and statuses |
| `restaurant.reservations` | reservations | — | Add-on | — | Future module |
| `loyalty.program` | loyalty | Add-on | Add-on | Add-on | Future module |

> **Important:** Features marked Add-on are still resolved through the same entitlement engine. An add-on purchase activates them without reinstalling or changing the edition code.

---

## 6. Edition definitions (initial)

### Coffee Shop Edition

Positioning: cafés, coffee counters, tea rooms, small patisseries with table service and takeaway.

Included:

- POS checkout, search, counter, takeaway, modifiers, product images.
- Tables, table sessions, transfer, merge, split bills.
- Waiter ordering.
- Bar/kitchen stations, routing, KDS, preparation tickets.
- Recipes, ingredients, stock, waste, counts, purchasing, receiving.
- Cash sessions, expenses.
- Discounts, refunds, split payments.
- Receipts and printing.
- Basic and operational reporting.
- Staff, roles, devices, audit.
- Offline licensing.
- Up to 1 branch, 5 devices, 15 users, 4 stations, 1 register by default.

Not included by default:

- Kitchen courses, reservations, delivery.
- Android waiter app (add-on).
- Cloud sync (add-on).
- Advanced inventory/valuation (add-on).
- Barcode-first retail checkout, scales, promotions.
- Customer credit, loyalty.

### Restaurant Edition

Positioning: table-service restaurants, brasseries, mid-size kitchens.

Includes Coffee Shop operational foundations plus:

- Courses and course sequencing.
- Split bills, deposits, split payments, table merge/transfer.
- Multiple preparation stations and routing.
- Up to 1 branch, 8 devices, 20 users, 4 stations, 2 registers by default.
- Delivery/reservations as add-ons.

Does not include retail barcode checkout, scales, or minimarket promotions.

### Minimarket Edition

Positioning: minimarkets, convenience stores, small retail.

Included:

- Barcode-first checkout, product search, variants, multiple barcodes.
- Product management, prices, taxes, units.
- Purchasing, suppliers, receiving, stock counts, returns.
- Cash register/sessions, expenses.
- Customer management.
- Retail reporting.
- Receipts and printing.
- Up to 1 branch, 4 devices, 10 users, 1 register by default.

Not included by default:

- Tables, waiters, KDS, recipes, modifiers.
- Restaurant/delivery.
- Scales, promotions, advanced inventory (add-ons).

### Future editions

A future edition is a new `editions` row plus module composition. It must not require a fork. If a genuinely new engine is needed (for example, pharmacy prescriptions), it becomes a new module with its own tables and features, still sharing identity, catalog, inventory, sales, and payments.

---

## 7. Entitlement resolution

### Inputs

1. Active edition from the license or subscription.
2. Edition's default modules and features.
3. Purchased add-on modules.
4. Feature overrides (`add` / `remove`) with optional expiry.
5. License/subscription status and validity window.
6. Trial/demo flags, if any.

### Algorithm

```ts
function resolveEntitlements(businessId: string): EffectiveEntitlements {
  const license = licenseRepo.findCurrent(businessId); // signed, validated
  const edition = editionRepo.get(license.editionId);
  const modules = union(edition.modules, license.purchasedModules);
  let features = union(modules.flatMap(m => m.features));
  const overrides = featureOverrideRepo.active(businessId, now());

  for (const o of overrides) {
    if (o.mode === 'add') features.add(o.featureKey);
    if (o.mode === 'remove') features.delete(o.featureKey);
  }

  validateDependencies(features);       // e.g. split_bill requires tables.manage
  const status = licenseService.status(license); // active | grace | restricted | expired

  // Features remain resolvable for historical read/export, but write policy
  // blocks new operational transactions in restricted/expired mode.
  const writePolicy = (status === 'restricted' || status === 'expired')
    ? 'drain_only'
    : 'full';

  return {
    businessId,
    edition: edition.code,
    modules: modules.map(m => m.code),
    features,
    limits: mergeLimits(edition, license, overrides),
    status,
    writePolicy,                           // full | drain_only
    version: business.entitlementVersion,
    warnings: buildWarnings(license, status)
  };
}
```

### Caching and invalidation

- Effective entitlements are stored in `business_entitlements` as a versioned snapshot.
- `businesses.entitlement_version` increments on license, subscription, override, edition, or limit change.
- In-process cache key: `(businessId, entitlementVersion)`, TTL ≤ 60 seconds even if invalidation is missed.
- Entitlement changes publish an internal event; connected clients refresh capabilities over WebSocket.
- Never trust a client-provided edition, module list, or feature list.

### Dependencies

Feature dependencies are validated at edition/module definition time and at resolution time. Examples:

```
tables.transfer        → tables.manage
tables.merge           → tables.manage
pos.split_bill         → tables.manage
pos.split_payment      → pos.checkout
prep.kds               → prep.stations
prep.routing           → prep.stations
inventory.recipes      → inventory.stock
inventory.receiving    → inventory.purchasing
reports.advanced       → reports.basic
reports.export         → reports.basic
customers.credit       → customers.basic
waiter.mobile          → waiter.orders
minimarket.retail_checkout → catalog.barcodes
prep.multi_station     → prep.stations
```

If a dependency is missing, the feature is unavailable and the anomaly is logged; the resolver does not crash the till.

---

## 8. Enforcement layers

| Layer | Mechanism | Failure behavior |
|---|---|---|
| HTTP route | `@RequiresFeature(key)` guard | `403 FEATURE_NOT_ENTITLED` |
| Write policy | `@RequiresWritePolicy('full')` plus a drain whitelist | `403 LICENSE_RESTRICTED` |
| Use case | `entitlements.require(key)` for multi-step commands | same, before any writes |
| Limits | checked inside the creating transaction | `409 LIMIT_EXCEEDED` |
| WebSocket | room subscription and event emission filtered | connection remains, event suppressed |
| Background job | re-check before processing | event deferred/flagged |
| Export/report | feature + permission check | `403` |
| Device/branch creation | limit check with row lock | `409` |
| UI | capabilities manifest drives routes/menus/buttons | UX only, never trusted |

### Read vs write policy

When a feature is disabled:

- **Operational creation/update is blocked.**
- **Historical read is allowed** to owner/manager roles, so the business can view and export its data.
- **Open transactions must be drainable** (close order, settle payment, close cash session) for a configurable drain window.
- **Export and backup are always allowed.**

This avoids the unacceptable outcome where a downgrade hides or destroys prior sales.

### Endpoint matrix tests

Every feature must have a machine-readable mapping to at least one protected endpoint and one denied scenario. CI runs a table-driven test:

```
feature key → [allowed request, denied request, expected error code]
```

New gated routes without a mapping fail the build.

---

## 9. Limits

| Limit key | Default source | Enforced at |
|---|---|---|
| `max_branches` | edition + license | branch creation, activation |
| `max_devices` | edition + license | device registration/activation |
| `max_users` | edition + license | user invitation/activation |
| `max_stations` | edition + add-on | station creation |
| `max_registers` | edition + add-on | register creation |

Rules:

- A limit is a maximum, never a target. Lowering a limit does not delete rows.
- Exceeding a lowered limit puts the excess entities into read-only mode; the rest continue.
- Device slots are released explicitly by an owner/manager; stale slots can be auto-released after a configurable period only with audit.
- A device cannot free its own slot and immediately register a replacement without an audited replacement flow.
- Limit checks lock the counter row or use a serializable transaction to prevent concurrent over-allocation.

---

## 10. Upgrade, add-on, downgrade, and trial lifecycle

### Upgrade / add-on purchase

1. Platform issues a new signed license or updates the subscription.
2. Installation validates signature and persists the new license.
3. `entitlement_version` increments inside a transaction.
4. New modules/features appear without reinstall or restart.
5. UI refreshes capabilities; new routes/menus become available.
6. `license_events` records actor, old/new edition, modules, limits, timestamp.

### Downgrade / module removal

1. New license applies the reduced entitlement set.
2. UI shows an explicit notice with the effective date and affected capabilities.
3. New usage is blocked at the effective time; existing open orders get a drain window.
4. Data is retained; reports/read access and export remain available for owners.
5. Over-limit branches/devices become read-only rather than deleted.
6. No migration drops tables or columns.

### Trial

- A trial is a time-bound `feature_override` or a `trial` license status.
- Trials can enable a full edition but must show a visible trial banner.
- Trial expiry follows the same restricted-mode rules; no data deletion.
- Trials cannot be extended by changing the local clock (see licensing document).

### Edition change (Coffee → Restaurant)

- Changing edition is a license event, not a data migration.
- Shared tables remain; restaurant-only rows are empty until used.
- If both editions are owned, the license can include an edition bundle; the resolver uses the union.

---

## 11. UI capability contract

`GET /api/v1/me/capabilities` returns:

```json
{
  "businessId": "...",
  "edition": "coffee_shop",
  "status": "active",
  "writePolicy": "full",
  "modules": ["core", "catalog", "pos", "tables", "prep", "inventory", "cash", "reporting"],
  "features": ["pos.checkout", "tables.manage", "prep.kds", "..."],
  "limits": { "maxBranches": 1, "maxDevices": 5, "maxUsers": 15, "maxStations": 4 },
  "warnings": [],
  "version": 42
}
```

Angular uses it for:

- Lazy route guards.
- Navigation and menu visibility.
- Action buttons and upgrade prompts.
- Hiding data-entry forms for disabled capabilities.

Rules:

- No monetary or authorization decision depends on this payload.
- The payload is refreshed on login, reconnect, and entitlement-change events.
- Owners see upgrade prompts for unavailable modules; staff see a neutral "not available" state.

---

## 12. Data preservation guarantees

1. Disabling a feature never executes `DROP`, `TRUNCATE`, or cascade deletes.
2. Historical rows keep their `feature_source`/edition context where relevant.
3. Disabled modules remain queryable for owner export.
4. Devices/branches over limit become read-only, not deleted.
5. License expiration does not delete or encrypt customer data.
6. A reactivated feature sees its prior data intact.
7. Downgrade and upgrade are audited and reversible by restoring the prior license.

---

## 13. Commercial packaging notes

- Edition names and module composition are data, so sales can create bundles without engineering.
- A customer buying Coffee Shop + Android + Cloud Sync gets one license with purchased modules.
- A customer upgrading from Coffee to Restaurant keeps the same business, branches, catalog, and history.
- Feature overrides are for migrations, pilots, and contractual exceptions — not a shadow licensing system. Every override has a reason, actor, and expiry.
- Price lists, invoices, and quotations for editions are commercial data and out of scope for the runtime POS.

---

## 14. Testing requirements

- Resolver unit tests: edition defaults, add-ons, overrides, dependencies, expiry, status transitions.
- Backend feature-gate matrix tests for every protected route.
- Tenant isolation: business A cannot infer business B's entitlements or data.
- Limit concurrency: parallel branch/device/user creation cannot exceed the limit.
- Upgrade/downgrade: data remains, open orders can drain, over-limit devices become read-only.
- Offline license: expired/grace/revoked behavior matches policy without connectivity.
- UI: capabilities manifest drives routes; direct URL access still denied by API.
- Regression: removing a feature key fails seed/migration validation.
