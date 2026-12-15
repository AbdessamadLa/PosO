# Data Dictionary

**Status:** Design baseline, not implemented  
**Companion:** [Database design](database-design.md)  
**Convention:** Every table below also has `id uuid`, `created_at timestamptz`, `updated_at timestamptz` unless marked append-only/immutable. Tenant tables also have `business_id`; branch-scoped tables have `branch_id`. These columns are omitted from each row for readability.

---

## 1. Shared enumerations

| Enum | Values |
|---|---|
| `business_status` | `active`, `suspended`, `closed` |
| `branch_status` | `active`, `inactive` |
| `license_type` | `local_lifetime`, `local_annual`, `saas` |
| `license_status` | `active`, `grace`, `restricted`, `expired`, `revoked` |
| `subscription_status` | `trialing`, `active`, `past_due`, `canceled`, `paused` |
| `order_type` | `dine_in`, `takeaway`, `counter`, `delivery` |
| `order_status` | `draft`, `placed`, `in_preparation`, `partially_ready`, `ready`, `served`, `completed`, `cancelled` |
| `order_item_status` | `draft`, `sent`, `accepted`, `preparing`, `ready`, `served`, `cancelled` |
| `sale_status` | `completed`, `voided`, `partially_refunded`, `refunded` |
| `payment_status` | `pending`, `captured`, `failed`, `voided` |
| `refund_status` | `pending_approval`, `approved`, `rejected`, `completed` |
| `cash_session_status` | `open`, `closed`, `reconciled` |
| `stock_movement_type` | `opening_balance`, `purchase_receipt`, `sale_consumption`, `sale_reversal`, `return_restock`, `waste`, `adjustment`, `count_adjustment`, `transfer_out`, `transfer_in`, `reservation_release` |
| `stock_count_status` | `draft`, `counting`, `posted`, `cancelled` |
| `transfer_status` | `draft`, `requested`, `in_transit`, `received`, `cancelled` |
| `print_job_status` | `queued`, `printing`, `printed`, `failed`, `cancelled` |
| `sync_event_status` | `pending`, `in_flight`, `acknowledged`, `retry_wait`, `dead_letter` |

Enums are PostgreSQL enum types managed by migrations. Adding values is a forward-compatible migration; removing values requires a new type and data migration.

---

## 2. Platform and identity

### `platform_users`

Vendor staff, isolated from tenant users.

| Column | Type | Notes |
|---|---|---|
| `email_normalized` | `text` | Unique |
| `password_hash` | `text` | Argon2id |
| `display_name` | `text` | |
| `mfa_secret_enc` | `bytea` | Encrypted TOTP secret |
| `status` | `text` | `active`, `disabled` |
| `last_login_at` | `timestamptz` | |

### `platform_roles`, `platform_user_roles`

Platform RBAC. Permission keys are a separate global list; no tenant role reuse.

### `businesses`

| Column | Type | Notes |
|---|---|---|
| `slug` | `text` | Unique workspace identifier for SaaS login and routing |
| `name` | `text` | Display name |
| `legal_name` | `text` | Optional |
| `country_code` | `char(2)` | |
| `currency_code` | `char(3)` | Default `MAD` is seed data, not hardcoded in logic |
| `timezone` | `text` | IANA zone, e.g. `Africa/Casablanca` |
| `locale` | `text` | `fr`, `ar`, `en` |
| `status` | `business_status` | |
| `entitlement_version` | `integer` | Incremented on license/override change |
| `data_region` | `text` | Cloud residency hint |
| `onboarded_at` | `timestamptz` | |

Constraints: `UNIQUE (id)` is implicit; add `UNIQUE (id, currency_code)` only if needed for composite references. `UNIQUE (slug)`.

`slug` is the only pre-authentication tenant identifier. Login and refresh lookups resolve it through narrowly scoped `SECURITY DEFINER` functions, because the application role has no tenant context yet and RLS would otherwise hide every row:

| Function | Returns | Caller |
|---|---|---|
| `auth_resolve_workspace(slug)` | `business_id`, `slug`, `name`, `status`, `locale`; resolves current and alias slugs | Login submission, activation |
| `auth_lookup_user(business_id, email_normalized)` | `user_id`, `password_hash`, `status`, `mfa_secret_enc` | Password login |
| `auth_lookup_refresh(business_id, token_hash)` | `user_id`, `session_id`, `device_id`, `expires_at`, `revoked_at` | Token refresh |

Rules:

- Functions are owned by a dedicated non-login role used only for these lookups; that role has no API access, and the API role has no direct table grant on `users` or `refresh_tokens`.
- Functions set a fixed `search_path`, use typed parameters, and return fixed columns. They are reviewed and tested separately from feature repositories.
- They return the minimum fields needed and never list or search across tenants by email or token hash.
- The API rate-limits them and audits failures; they are not a general cross-tenant read path.
- The slug is immutable once issued. Renaming is a post-MVP platform-admin operation that keeps the old slug as an alias; it is a routing hint, not a secret.
- A wrong slug and a wrong password produce the same `INVALID_CREDENTIALS` response, so workspace existence is not disclosed.
- Local and single-tenant installs pin `business_id` from installation configuration and skip the slug prompt entirely.

### `business_slug_aliases` (post-MVP)

`business_id`, `slug`, `retired_at`. Unique `(slug)`. Created only by a platform-admin rename; resolves old workspace links without allowing the old slug to be reused.

### `branches`

| Column | Type | Notes |
|---|---|---|
| `code` | `text` | Unique per business |
| `name` | `text` | |
| `address_line1`, `city`, `postal_code`, `country_code` | `text` | |
| `timezone` | `text` | Defaults to business |
| `business_day_cutoff` | `time` | Default `04:00` |
| `status` | `branch_status` | |
| `phone` | `text` | |

Constraints: `UNIQUE (business_id, code)`, `UNIQUE (business_id, id)` for composite FKs.

### `business_settings`, `branch_settings`

| Column | Type | Notes |
|---|---|---|
| `key` | `text` | Stable setting key |
| `value` | `jsonb` | Zod-validated |
| `updated_by` | `uuid` | User |

Unique `(business_id, key)` and `(business_id, branch_id, key)`. Critical financial settings also have typed snapshots or dedicated columns (currency, tax mode, rounding).

### `users`

| Column | Type | Notes |
|---|---|---|
| `email_normalized` | `text` | Unique per business |
| `display_name` | `text` | |
| `password_hash` | `text` | Argon2id; nullable if PIN-only |
| `pin_hash` | `text` | Argon2id; never plaintext |
| `status` | `text` | `invited`, `active`, `suspended` |
| `mfa_secret_enc` | `bytea` | Optional |
| `failed_login_count`, `locked_until` | | |
| `last_login_at` | `timestamptz` | |

Constraints: `UNIQUE (business_id, email_normalized)`, partial unique for PIN per branch if PINs are branch-scoped.

Email uniqueness is per business, so login must resolve the workspace first. An email is never looked up globally, and two businesses may have the same staff email.

### `roles`, `permissions`, `role_permissions`, `user_roles`

| Table | Key columns / constraints |
|---|---|
| `roles` | `business_id`, `code`, `name`, `is_system`; unique `(business_id, code)` |
| `permissions` | `key`, `description`; global; key is PK-like unique |
| `role_permissions` | `role_id`, `permission_key`; unique pair |
| `user_roles` | `user_id`, `role_id`, `branch_id nullable`; unique triple |

`branch_id = null` means business-wide. Role assignments are tenant-scoped by composite FKs.

### `user_branch_access`

`user_id`, `branch_id`, `can_manage` boolean. Unique `(user_id, branch_id)`. Owners may bypass, but managers/cashiers are explicit.

### `refresh_tokens`

| Column | Type | Notes |
|---|---|---|
| `user_id` | `uuid` | |
| `session_id` | `uuid` | Session/family identifier; repeated across rotated tokens |
| `token_hash` | `text` | SHA-256 of opaque token; unique |
| `device_id` | `uuid` | |
| `expires_at` | `timestamptz` | |
| `revoked_at` | `timestamptz` | |
| `replaced_by_id` | `uuid` | Rotation chain |
| `reuse_detected_at` | `timestamptz` | Triggers family revocation |
| `ip`, `user_agent` | `text` | Redacted/limited |

Refresh resolution happens inside a tenant: the client presents the workspace slug (stored locally after the first login), and `auth_lookup_refresh` searches only that business. A token hash is never queried across tenants. The refresh token envelope is opaque; the slug is routing context, not an authenticator.

### `devices`

| Column | Type | Notes |
|---|---|---|
| `branch_id` | `uuid` | |
| `name` | `text` | Terminal name |
| `type` | `text` | `windows_pos`, `android_handheld`, `kds`, `back_office`, `printer_agent` |
| `fingerprint_hash` | `text` | Stable hardware/installation fingerprint hash |
| `app_version` | `text` | |
| `status` | `text` | `pending`, `active`, `disabled`, `revoked` |
| `last_seen_at` | `timestamptz` | |
| `registered_by` | `uuid` | |

Unique `(business_id, fingerprint_hash)` where status != `revoked` (partial index, migration).

### `device_pairing_codes`

`code_hash`, `branch_id`, `expires_at`, `used_at`, `created_by`. Short-lived, one-time, rate-limited.

### `audit_logs` (append-only)

| Column | Type | Notes |
|---|---|---|
| `business_id` | `uuid` | Nullable only for platform events |
| `branch_id` | `uuid` | Nullable |
| `actor_user_id` / `actor_platform_user_id` | `uuid` | One set |
| `action` | `text` | e.g. `sale.refund`, `inventory.adjust`, `license.change` |
| `entity_type`, `entity_id` | `text`, `uuid` | |
| `before`, `after` | `jsonb` | Redacted where needed |
| `reason` | `text` | Required for sensitive actions |
| `ip`, `device_id` | | |
| `created_at` | `timestamptz` | Indexed |

No update/delete grants to the application role.

### `attachments`

`business_id`, `entity_type`, `entity_id`, `storage_key`, `mime_type`, `byte_size`, `checksum_sha256`, `created_by`. Bytes live in local filesystem or object storage, not in Postgres.

---

## 3. Licensing

### `editions`, `modules`, `features`

| Table | Columns |
|---|---|
| `editions` | `code` (unique), `name`, `description`, `status`, `sort_order` |
| `modules` | `code` (unique), `name`, `description`, `status` |
| `features` | `key` (unique), `name`, `description`, `kind` (`boolean`), `is_essential`, `deprecated_at` |

### `module_features`, `edition_modules`

`module_code` + `feature_key` unique pair; `edition_code` + `module_code` unique pair, plus `included_by_default` boolean.

### `plans`, `plan_modules`, `plan_limits`

`plans`: `code`, `name`, `edition_code`, `billing_period` (`monthly`, `annual`), `price`, `currency`, `is_active`.
`plan_limits`: `plan_code`, `limit_key`, `limit_value`.

### `licenses`

| Column | Type | Notes |
|---|---|---|
| `business_id` | `uuid` | |
| `edition_code` | `text` | FK to editions |
| `license_type` | `license_type` | |
| `status` | `license_status` | Cached status; token is authoritative |
| `valid_from`, `valid_to` | `timestamptz` | `valid_to` null for lifetime |
| `grace_days` | `integer` | Default from policy |
| `max_branches`, `max_devices`, `max_users`, `max_stations`, `max_registers` | `integer` | |
| `purchased_modules` | `text[]` | Validated against module catalog |
| `token_jti` | `uuid` | Unique |
| `token_kid` | `text` | Signing key id |
| `signed_token_ref` | `text` | Storage reference or token text (compressed/encrypted) |
| `issued_at`, `activated_at`, `revoked_at` | `timestamptz` | |
| `source` | `text` | `vendor`, `reseller`, `migration`, `trial` |
| `version` | `integer` | Optimistic concurrency |

Constraints: one current license per business (partial unique where status in active/grace), `UNIQUE (token_jti)`.

### `license_activations`

`license_id`, `installation_id`, `device_fingerprint_hash`, `activation_type` (`online`, `offline_challenge`), `activated_at`, `last_validated_at`, `status`, `deactivated_at`, `deactivation_reason`.

### `licensed_devices`

`license_id`, `device_id`, `slot_number`, `status` (`assigned`, `released`, `revoked`), `assigned_at`, `released_at`.
Constraint: `UNIQUE (license_id, slot_number)` where status = `assigned`; `UNIQUE (license_id, device_id)`.

### `business_entitlements`

| Column | Type | Notes |
|---|---|---|
| `business_id` | `uuid` | One current row |
| `license_id` | `uuid` | |
| `entitlement_version` | `integer` | Matches business |
| `edition_code` | `text` | |
| `status` | `license_status` | |
| `write_policy` | `text` | `full` or `drain_only` |
| `features` | `text[]` | Effective set |
| `limits` | `jsonb` | Effective limits |
| `computed_at` | `timestamptz` | |
| `warnings` | `jsonb` | Expiry/grace messages |

`UNIQUE (business_id)`; history is preserved in `license_events` and audit logs.

### `feature_overrides`

`business_id`, `feature_key`, `mode` (`add`, `remove`), `reason`, `expires_at`, `created_by`, `revoked_at`, `revoked_by`.

### `license_events` (append-only)

`license_id`, `business_id`, `event_type` (`issued`, `activated`, `renewed`, `upgraded`, `downgraded`, `revoked`, `grace_started`, `expired`, `device_assigned`, `device_released`), `payload` jsonb, `actor`, `created_at`.

### `license_revocations`

`token_jti`, `license_id`, `reason`, `revoked_at`, `signed_payload`, `expires_at`.

### `subscriptions`, `subscription_events`

`subscriptions`: `business_id`, `plan_code`, `status`, `current_period_start/end`, `cancel_at_period_end`, `past_due_since`, `external_ref`, `version`.
`subscription_events`: append-only billing lifecycle.

### `billing_invoices`

Platform billing documents; separate from tenant `sales`. Never mix vendor receivables with customer sales.

---

## 4. Catalog

### `categories`

`business_id`, `parent_id nullable`, `name`, `sort_order`, `color`, `image_attachment_id`, `is_active`, `deleted_at`.
Constraint: no cycles (application), unique `(business_id, parent_id, name)` where not deleted.

### `products`

| Column | Type | Notes |
|---|---|---|
| `category_id` | `uuid` | |
| `name` | `text` | |
| `description` | `text` | |
| `product_type` | `text` | `sellable`, `ingredient`, `both` |
| `tax_rate_id` | `uuid` | |
| `base_unit_id` | `uuid` | |
| `image_attachment_id` | `uuid` | |
| `is_active` | `boolean` | |
| `deleted_at` | `timestamptz` | |

### `product_variants`

`product_id`, `name`, `sku`, `is_default`, `is_active`, `base_unit_id`, `cost`, `deleted_at`.
Unique `(business_id, sku)` where `sku is not null and deleted_at is null`.
Every product has at least one variant; the default variant carries the primary price.

### `product_barcodes`

`variant_id`, `barcode`, `barcode_type` (`ean13`, `ean8`, `upc`, `internal`), `is_primary`.
Unique `(business_id, barcode)`.

### `price_lists`, `product_prices`

`price_lists`: `business_id`, `name`, `is_default`, `currency`.
`product_prices`: `variant_id`, `price_list_id`, `price`, `tax_inclusive`, `valid_from`, `valid_to`, `created_by`.
Partial unique active price per `(variant_id, price_list_id)` where `valid_to is null`. Checkout resolves the current price and caches it per catalog version.

### `tax_rates`

`business_id`, `name`, `rate numeric(7,4)`, `is_inclusive`, `is_default`, `valid_from`, `valid_to`, `is_active`.
Tax rates are never hardcoded. Historical sales store the applied rate.

### `units`

`business_id`, `code`, `name`, `dimension` (`count`, `mass`, `volume`, `length`), `factor_to_base`, `is_base`.
Examples: `g` factor 1, `kg` factor 1000; `ml` factor 1, `l` factor 1000.

### `modifier_groups`, `modifiers`, `product_modifier_groups`

| Table | Columns |
|---|---|
| `modifier_groups` | `name`, `min_select`, `max_select`, `is_required`, `sort_order` |
| `modifiers` | `group_id`, `name`, `price_delta`, `station_id nullable`, `sort_order`, `is_active` |
| `product_modifier_groups` | `product_id`, `group_id`, `sort_order`; unique pair |

### `preparation_stations`

`branch_id`, `name`, `type` (`bar`, `kitchen`, `juice`, `dessert`, `other`), `color`, `printer_device_id`, `sort_order`, `is_active`.

### `product_station_routes`

`target_type` (`product`, `variant`, `category`), `target_id`, `station_id`, `priority`.
Resolution order: variant route → product route → category route → default station. Multiple stations per target are allowed for split preparation.

### `receipt_templates`

`business_id`, `name`, `type` (`customer_receipt`, `kitchen_ticket`, `report`), `template` (JSON/HTML with version), `paper_width_mm`, `is_default`, `version`.

---

## 5. Inventory and purchasing

### `inventory_items`

| Column | Type | Notes |
|---|---|---|
| `kind` | `text` | `raw_material`, `resale_good`, `supply`, `prepared` |
| `name` | `text` | |
| `sku` | `text` | Optional internal code |
| `base_unit_id` | `uuid` | |
| `product_variant_id` | `uuid` | Optional link; unique where not null |
| `is_stock_tracked` | `boolean` | |
| `valuation_method` | `text` | `weighted_average` initially |
| `reorder_point` | `numeric(19,6)` | |
| `is_active` | `boolean` | |

### `inventory_locations`

`branch_id`, `name`, `type` (`main`, `kitchen`, `bar`, `fridge`, `sales_floor`, `other`), `is_default`, `is_active`.

### `inventory_balances`

| Column | Type | Notes |
|---|---|---|
| `branch_id` | `uuid` | |
| `location_id`, `item_id` | `uuid` | Unique pair |
| `quantity` | `numeric(19,6)` | Current on-hand |
| `reserved_quantity` | `numeric(19,6)` | For open orders |
| `avg_unit_cost` | `numeric(19,6)` | Weighted average |
| `version` | `integer` | Optimistic checks |

### `stock_movements` (append-only)

| Column | Type | Notes |
|---|---|---|
| `branch_id` | `uuid` | |
| `location_id`, `item_id` | `uuid` | |
| `movement_type` | `stock_movement_type` | |
| `quantity_delta` | `numeric(19,6)` | Signed |
| `unit_cost` | `numeric(19,6)` | Cost at movement time |
| `value_delta` | `numeric(19,4)` | Signed value |
| `reference_type`, `reference_id` | `text`, `uuid` | Sale item, receipt line, count, transfer, etc. |
| `recipe_version_id` | `uuid` | For consumption/reversal |
| `transfer_id` | `uuid` | |
| `occurred_at` | `timestamptz` | |
| `business_day` | `date` | |
| `created_by` | `uuid` | |
| `idempotency_key` | `text` | Unique per business when set |
| `note` | `text` | |

Indexes: `(business_id, branch_id, item_id, occurred_at desc)`, `(business_id, reference_type, reference_id)`.

### `stock_reservations`

`branch_id`, `location_id`, `item_id`, `quantity`, `reference_type`, `reference_id`, `status` (`active`, `released`, `consumed`, `expired`), `expires_at`. Unique active reservation per reference/item.

### `recipes`, `recipe_versions`, `recipe_items`

| Table | Columns |
|---|---|
| `recipes` | `business_id`, `product_variant_id`, `name`, `active_version_id`, `is_active` |
| `recipe_versions` | `recipe_id`, `version`, `effective_from`, `effective_to`, `yield_quantity`, `yield_unit_id`, `status`, `created_by` |
| `recipe_items` | `recipe_version_id`, `inventory_item_id`, `quantity`, `unit_id`, `waste_percent`, `sort_order` |

Unique `(recipe_id, version)`; only one active version per recipe at a time (partial unique).

### `stock_counts`, `stock_count_lines`

`stock_counts`: `branch_id`, `location_id`, `status`, `started_at`, `closed_at`, `business_day`, `created_by`, `approved_by`, `notes`.
`stock_count_lines`: `count_id`, `item_id`, `system_quantity`, `counted_quantity`, `variance`, `unit_cost`, `movement_id`.

### `stock_transfers`, `stock_transfer_lines`

`stock_transfers`: `from_branch_id`, `to_branch_id`, `status`, `requested_at`, `shipped_at`, `received_at`, `created_by`, `received_by`.
`stock_transfer_lines`: `transfer_id`, `item_id`, `quantity`, `unit_cost`, `out_movement_id`, `in_movement_id`.

### `waste_records`

`branch_id`, `location_id`, `item_id`, `quantity`, `reason`, `recorded_by`, `business_day`, `stock_movement_id`.

### `suppliers`

`business_id`, `name`, `contact_name`, `phone`, `email`, `tax_id`, `address`, `payment_terms`, `is_active`, `notes`.

### `purchase_orders`, `purchase_order_lines`

`purchase_orders`: `branch_id`, `supplier_id`, `po_number`, `status` (`draft`, `ordered`, `partially_received`, `received`, `cancelled`), `ordered_at`, `expected_at`, `subtotal`, `tax_total`, `total`, `created_by`.
`purchase_order_lines`: `purchase_order_id`, `item_id`, `ordered_quantity`, `received_quantity`, `unit_cost`, `tax_rate`, `line_total`.

### `goods_receipts`, `goods_receipt_lines`

`goods_receipts`: `branch_id`, `supplier_id`, `purchase_order_id nullable`, `receipt_number`, `received_at`, `received_by`, `status`.
`goods_receipt_lines`: `goods_receipt_id`, `purchase_order_line_id nullable`, `item_id`, `quantity`, `unit_cost`, `stock_movement_id`.

Receiving always creates stock movements; a receipt without movements is a bug.

---

## 6. Ordering, tables, preparation

### `dining_areas`

`branch_id`, `name`, `sort_order`, `is_active`.

### `restaurant_tables`

| Column | Type | Notes |
|---|---|---|
| `branch_id`, `dining_area_id` | `uuid` | |
| `name` | `text` | e.g. T01 |
| `seats` | `integer` | |
| `shape` | `text` | UI hint |
| `position_x`, `position_y`, `width`, `height` | `numeric` | Floor plan |
| `status` | `text` | Cached: `available`, `occupied`, `awaiting_payment`, `reserved`, `inactive` |
| `current_session_id` | `uuid` | Nullable |
| `is_active` | `boolean` | |

Unique `(branch_id, name)`. Cached status is derived; the session row is authoritative.

### `table_sessions`

`branch_id`, `table_id`, `status` (`open`, `awaiting_payment`, `closed`, `merged`), `guest_count`, `opened_by`, `opened_at`, `closed_at`, `merged_into_session_id`, `notes`.

### `orders`

| Column | Type | Notes |
|---|---|---|
| `branch_id` | `uuid` | |
| `order_number` | `text` | Per branch/day sequence |
| `order_type` | `order_type` | |
| `status` | `order_status` | |
| `table_session_id` | `uuid` | Nullable |
| `customer_id` | `uuid` | Nullable |
| `opened_by` | `uuid` | |
| `opened_at`, `placed_at`, `closed_at` | `timestamptz` | |
| `business_day` | `date` | |
| `guest_count` | `integer` | |
| `subtotal`, `discount_total`, `tax_total`, `total` | `numeric(19,4)` | Cached; sale recomputes |
| `paid_total` | `numeric(19,4)` | Captured payments applied to this order, including pre-sale deposits; derived from allocations |
| `currency` | `char(3)` | |
| `notes` | `text` | |
| `version` | `integer` | |

`paid_total` is a projection for the floor/checkout UI, never a revenue figure. Revenue exists only when a sale is finalized.

Index `(business_id, branch_id, status, opened_at)`.

### `order_items`

| Column | Type | Notes |
|---|---|---|
| `order_id` | `uuid` | |
| `product_variant_id` | `uuid` | |
| `product_name_snapshot`, `sku_snapshot` | `text` | |
| `quantity` | `numeric(19,6)` | |
| `unit_price`, `tax_rate`, `tax_amount`, `discount_amount`, `line_total` | numeric | Cached |
| `status` | `order_item_status` | |
| `station_id` | `uuid` | Resolved station |
| `recipe_version_id` | `uuid` | Snapshot at acceptance |
| `course_number` | `integer` | Restaurant |
| `notes` | `text` | Kitchen notes |
| `parent_order_item_id` | `uuid` | Future combos |
| `sent_at`, `accepted_at`, `ready_at`, `served_at`, `cancelled_at` | `timestamptz` | |

### `order_item_modifiers`

`order_item_id`, `modifier_id`, `name_snapshot`, `price_delta`, `quantity`, `station_id`.
Snapshots keep history if the modifier is renamed or deleted.

### `order_events` (append-only)

`order_id`, `event_type`, `from_status`, `to_status`, `actor_id`, `payload`, `created_at`.

### `table_operations`

`table_id`, `session_id`, `operation` (`transfer`, `merge`, `split`, `reopen`), `from_table_id`, `to_table_id`, `actor_id`, `reason`, `created_at`.

### `kitchen_tickets`, `kitchen_ticket_items`

`kitchen_tickets`: `branch_id`, `order_id`, `station_id`, `ticket_number`, `status` (`queued`, `accepted`, `preparing`, `ready`, `served`, `cancelled`), `sequence`, `printed_at`, `started_at`, `ready_at`.
`kitchen_ticket_items`: `ticket_id`, `order_item_id`, `quantity`, `status`, `notes`.
Unique `(branch_id, ticket_number)`; index `(station_id, status, created_at)`.

---

## 7. Sales, payments, refunds

### `sales`

| Column | Type | Notes |
|---|---|---|
| `branch_id` | `uuid` | |
| `sale_number` | `text` | Per branch document sequence |
| `order_id` | `uuid` | Nullable for direct counter sale |
| `split_group_id` | `uuid` | Nullable; groups sibling sales from one split-bill checkout |
| `split_label` | `text` | Nullable; human label such as "Guest 2" or "Items 1–3" |
| `cash_session_id` | `uuid` | Nullable for non-cash/back-office? Required in MVP for POS |
| `status` | `sale_status` | |
| `business_day` | `date` | |
| `currency` | `char(3)` | |
| `subtotal`, `discount_total`, `service_charge`, `tax_total`, `rounding_adjustment`, `total`, `paid_total`, `change_total` | `numeric(19,4)` | Server-computed |
| `customer_id` | `uuid` | |
| `customer_snapshot` | `jsonb` | Name/tax id at sale time |
| `sold_by` | `uuid` | |
| `finalized_at` | `timestamptz` | |
| `voided_at`, `void_reason`, `voided_by` | | Voids are audited |
| `original_sale_id` | `uuid` | For re-issues/exchanges |
| `version` | `integer` | |

Unique `(business_id, branch_id, sale_number)`; index `(business_id, branch_id, business_day, finalized_at)`; index `(business_id, order_id)`.

**Split bill vs split payment:**

- **Split bill by item/guest** creates two or more sibling sales from one order in one transaction. They share `split_group_id`, each has a distinct `split_label`, and each owns a disjoint set of `sale_items` linked to distinct `order_items`. No order item quantity is sold twice.
- **Split payment by amount** creates one sale with several `payments` (cash + card, for example). It does not create sibling sales.
- All sibling sales in a split group are finalized atomically. Either the whole split succeeds or none of it does.
- Sibling totals must reconcile: `sum(sales.total) = order.total` after discounts/rounding are allocated, within the configured rounding tolerance. Unallocated order items block finalization.
- A direct counter sale has `order_id = null`; it never has a `split_group_id` without an order.
- A split group is immutable after finalization. Corrections use refunds or exchanges, never editing or merging sales.

### `sale_items`

`business_id`, `sale_id`, `order_item_id nullable`, `product_variant_id`, `product_name_snapshot`, `sku_snapshot`, `quantity`, `unit_price`, `discount_amount`, `tax_rate`, `tax_amount`, `line_total`, `unit_cost_snapshot`, `recipe_version_id`, `restockable`, `refunded_quantity`.

`refunded_quantity` is a guarded projection; refunds lock the line and validate remaining quantity.

Across sibling sales from one order, quantities per `order_item_id` never exceed the order item quantity, and no unit is sold twice. The checkout transaction validates this before inserting sales.

### `sale_item_modifiers`

`sale_item_id`, `modifier_id nullable`, `name_snapshot`, `price_delta`, `quantity`.

### `discounts`

`business_id`, `name`, `scope` (`order`, `item`), `type` (`percent`, `fixed`), `value`, `requires_approval`, `max_amount`, `is_active`, `valid_from`, `valid_to`.

### `order_discounts`, `sale_discounts`

`discount_id nullable`, `type`, `value`, `amount`, `reason`, `applied_by`, `approved_by`, `created_at`.
Manual discounts without a catalog entry are allowed with permission and audit.

### `payment_methods`

`business_id`, `code` (`cash`, `card`, `other`), `name`, `kind` (`cash`, `card`, `other`), `opens_drawer`, `requires_reference`, `is_active`, `sort_order`.

### `payments`

| Column | Type | Notes |
|---|---|---|
| `branch_id` | `uuid` | |
| `cash_session_id` | `uuid` | |
| `order_id` | `uuid` | Nullable; set when the payment is taken against an open order (deposit or partial pre-payment) |
| `payment_method_id` | `uuid` | |
| `amount` | `numeric(19,4)` | Applied amount; allocations sum to this value |
| `tendered_amount` | `numeric(19,4)` | Physical/cash tender received; equals `amount` for non-cash |
| `change_amount` | `numeric(19,4)` | Tendered minus applied; zero for non-cash |
| `currency` | `char(3)` | |
| `status` | `payment_status` | |
| `reference` | `text` | Terminal/auth reference; never PAN |
| `received_by` | `uuid` | |
| `captured_at` | `timestamptz` | |
| `idempotency_key` | `text` | Unique per business |
| `metadata` | `jsonb` | |

`UNIQUE (business_id, idempotency_key)`.

`amount` is the **applied** value. `tendered_amount - change_amount = amount`, and per-payment allocations sum to `amount`; change is never allocated and never counts as revenue. Cash drawer expectations use the net applied cash, not the physical notes handed over.

A payment captured against an open order is a **customer deposit**: it reduces the order balance, is recorded as tender in the cash drawer, but is not revenue until a sale exists. At finalization the payment is allocated to the resulting sale(s). A deposit may be voided before any sale is finalized (`status = voided` plus a reversing cash movement and audit); after finalization, normal sale refunds apply. An order with captured deposits cannot be cancelled until every deposit is voided or converted into a sale.

### `payment_allocations`

| Column | Type | Notes |
|---|---|---|
| `payment_id` | `uuid` | |
| `order_id` | `uuid` | Nullable; set when the payment is against an order, null for a direct counter sale |
| `sale_id` | `uuid` | Nullable while held against an open order; set at finalization |
| `amount` | `numeric(19,4)` | Positive; allocation share of the payment |

Rules:

- At capture against an open order: one row with `order_id` set and `sale_id = null`.
- At finalization, rows are rewritten to point at the resulting sale(s), including multiple split sales; `order_id` stays for traceability, the total per payment never changes, and a `payment.allocated` event is recorded.
- A direct counter sale has no order: its allocation row has `order_id = null` and `sale_id` set.
- Check `num_nonnulls(order_id, sale_id) >= 1` and `amount > 0`.
- Partial unique indexes: `(payment_id, sale_id) WHERE sale_id IS NOT NULL` and `(payment_id, order_id) WHERE sale_id IS NULL AND order_id IS NOT NULL`. Index `(sale_id)`, `(order_id)`.
- Sum of allocations equals `payments.amount` for every captured payment; a payment with a remaining unapplied balance has a row with `sale_id = null`, not a gap.
- When an order closes, no captured allocation may remain unapplied. Any excess deposit is voided/refunded before finalization; it is never silently retained.
- Allocations to a voided or cancelled sale are forbidden; corrections go through refunds.

Prepayments are a liability, not revenue, until a sale exists. Reports separate "deposits held" from "sales revenue".

### `refunds`

`branch_id`, `sale_id`, `refund_number`, `status`, `reason`, `total`, `refunded_by`, `approved_by`, `cash_session_id`, `business_day`, `created_at`, `completed_at`.
Unique `(business_id, branch_id, refund_number)`.

Refunds always reference a finalized sale. A deposit voided before finalization is not a refund row; it is a voided payment plus a reversing cash movement, so the deposit never appears as revenue or as a refunded sale.

### `refund_items`

`refund_id`, `sale_item_id`, `quantity`, `amount`, `restock` boolean, `unit_cost_snapshot`.
Constraint: sum by sale item ≤ `sale_items.quantity - refunded_quantity`.

### `refund_payments`

`refund_id`, `payment_method_id`, `amount`, `reference`, `cash_movement_id nullable`. Cash refunds create cash movements.

### `customers`

`business_id`, `name`, `phone`, `phone_normalized`, `email`, `email_normalized`, `tax_id`, `notes`, `credit_limit`, `is_active`, `deleted_at`.
Unique normalized phone/email where not null and not deleted.

### `customer_ledger` (future credit)

`customer_id`, `entry_type`, `amount`, `reference_type`, `reference_id`, `balance_after`, `created_by`. Append-only. Not used in MVP.

### `cash_registers`

`branch_id`, `name`, `code`, `device_id nullable`, `is_active`.
Unique `(branch_id, code)`.

### `cash_sessions`

| Column | Type | Notes |
|---|---|---|
| `branch_id` | `uuid` | |
| `cash_register_id` | `uuid` | |
| `status` | `cash_session_status` | |
| `opened_by`, `closed_by` | `uuid` | |
| `opened_at`, `closed_at` | `timestamptz` | |
| `business_day` | `date` | |
| `opening_balance`, `expected_cash`, `counted_cash`, `difference` | `numeric(19,4)` | |
| `difference_reason` | `text` | Required if non-zero |
| `notes` | `text` | |

Partial unique: one open session per register. Index `(business_id, branch_id, business_day)`.

### `cash_movements` (append-only)

`cash_session_id`, `type` (`opening`, `sale`, `refund`, `cash_in`, `cash_out`, `drop`, `expense`, `adjustment`), `amount`, `currency`, `reason`, `reference_type`, `reference_id`, `created_by`, `occurred_at`.
Index `(cash_session_id, occurred_at)`.

### `expenses`

`branch_id`, `cash_session_id`, `category`, `amount`, `currency`, `payment_method_id`, `description`, `receipt_attachment_id`, `created_by`, `business_day`, `cash_movement_id`.

### `document_sequences`

`business_id`, `branch_id`, `doc_type` (`order`, `sale`, `refund`, `purchase_order`, `goods_receipt`, `z_report`), `period` (`YYYYMMDD` or `YYYY`), `prefix`, `next_value`, `padding`, `version`.
Unique `(business_id, branch_id, doc_type, period)`. Locked with `FOR UPDATE`.

### `print_jobs`

| Column | Type | Notes |
|---|---|---|
| `branch_id` | `uuid` | |
| `type` | `text` | `customer_receipt`, `kitchen_ticket`, `report`, `test` |
| `reference_type`, `reference_id` | | |
| `printer_device_id` | `uuid` | |
| `payload` | `text` | ESC/POS bytes or rendered document reference |
| `payload_hash` | `text` | Dedupe/verification |
| `status` | `print_job_status` | |
| `attempts`, `last_error` | | |
| `idempotency_key` | `text` | Unique per business |
| `reprint_of_id` | `uuid` | Audited reprint |
| `created_by`, `printed_at` | | |

Unique `(business_id, idempotency_key)`.

---

## 8. Synchronization and operations

### `sync_nodes`

`business_id`, `branch_id nullable`, `node_type` (`branch`, `cloud`, `device`), `node_key`, `status`, `protocol_version`, `credential_hash`, `last_sequence`, `last_seen_at`, `last_push_at`, `last_pull_at`.
Unique `(business_id, node_key)`.

### `outbox_events` (append-only)

| Column | Type | Notes |
|---|---|---|
| `business_id`, `branch_id` | `uuid` | |
| `node_id` | `uuid` | FK sync_nodes |
| `event_id` | `uuid` | Unique per business |
| `event_type`, `event_version` | `text`, `integer` | |
| `aggregate_type`, `aggregate_id`, `aggregate_version` | | |
| `sequence` | `bigint` | Per node |
| `occurred_at`, `business_day` | | |
| `payload` | `jsonb` | |
| `status` | `sync_event_status` | |
| `attempts`, `next_attempt_at`, `last_error_code`, `last_error_message` | | |
| `acknowledged_at` | `timestamptz` | |

Unique `(business_id, event_id)`; unique `(node_id, sequence)`. Partial index on pending/retry.

### `processed_events`

`business_id`, `event_id`, `node_id`, `processed_at`, `result` (`applied`, `duplicate`, `rejected`), `error_code`.
Unique `(business_id, event_id)`.

### `sync_batches`, `sync_logs`

`sync_batches`: `node_id`, `direction`, `event_count`, `first_sequence`, `last_sequence`, `status`, `started_at`, `completed_at`, `error_summary`.
`sync_logs`: append-only detailed entries with redacted payload hashes.

### `sync_checkpoints`

`node_id`, `direction` (`push`, `pull`), `stream` (`events`, `catalog`, `config`), `cursor`, `sequence`, `updated_at`.
Unique `(node_id, direction, stream)`.

### `conflict_records`

`business_id`, `entity_type`, `entity_id`, `local_version`, `remote_version`, `local_payload_hash`, `remote_payload_hash`, `status` (`open`, `resolved_local`, `resolved_remote`, `merged`, `ignored`), `resolved_by`, `resolution_note`, `created_at`, `resolved_at`.

### `idempotency_records`

`business_id`, `scope`, `key`, `request_hash`, `response_status`, `response_body`, `expires_at`, `created_at`.
Unique `(business_id, scope, key)`. Expired records purged; financial results retained long enough for client retries.

### `jobs`, `job_runs`

`jobs`: `business_id`, `branch_id`, `type` (`backup`, `report_refresh`, `sync_push`, `stock_reconcile`, `license_refresh`, `cleanup`), `status`, `scheduled_at`, `started_at`, `finished_at`, `attempts`, `last_error`, `payload`.
`job_runs`: append-only execution history with duration/result.

---

## 9. Invariants (must be enforced by code and tested)

1. Sum of `payment_allocations.amount` for a sale equals `sales.paid_total`; overpayment is stored as change, not allocation.
2. `sale_items.refunded_quantity` never exceeds `sale_items.quantity`.
3. A refund's tender totals equal its item totals (within rounding policy).
4. Every `stock_movement` updates exactly one balance row in the same transaction.
5. `inventory_balances.quantity` equals the sum of movements for that item/location (verified by reconciliation).
6. Recipe consumption references the recipe version recorded on the order/sale item.
7. A finalized sale has at least one payment allocation, unless it is a zero-total comp with explicit approval.
8. A cash session's expected cash equals opening + cash movements; closing cannot precede opening.
9. No two open cash sessions for one register.
10. Document numbers are unique per branch/type/period.
11. A table has at most one open session.
12. A disabled feature never deletes its rows.
13. Every outbox event belongs to the same business/branch as its aggregate.
14. No cross-tenant foreign key is possible (composite FKs + RLS).
15. Money fields are non-negative where required (quantities may be negative by policy; totals may not).
16. Every sensitive action has an audit row with actor and reason where required.
17. Sibling sales in a split group own disjoint order items; their totals reconcile to the order total; all siblings finalize atomically.
18. For every captured payment, the sum of its allocations equals its amount; an unapplied balance is an explicit allocation row with `sale_id = null`, never a missing row.
19. An order's captured deposits never exceed its total before finalization; cash over-tender at finalization is change, not allocation.
20. A payment cannot be allocated to a sale outside its business, branch, or originating order when one exists; composite FKs and use-case checks enforce this.
21. Deposits and deposit voids never change revenue; revenue is recognized only when a sale is finalized.
22. `payments.tendered_amount - payments.change_amount = payments.amount`; allocations sum to the applied amount, never to the physical tender.
23. An order cannot reach `completed` or `cancelled` while any captured allocation for it has `sale_id = null`; excess deposits are voided or refunded first.

---

## 10. Query patterns to support

| Query | Index / strategy |
|---|---|
| Product search by name/SKU | trigram GIN or prefix index; cached catalog |
| Barcode lookup | unique `(business_id, barcode)` |
| Open tables with totals | partial index on sessions/orders by status; cached projection |
| Station queue | `(station_id, status, created_at)` on tickets |
| Today's sales | `(business_id, branch_id, business_day, finalized_at)` |
| Sale by number | unique `(business_id, branch_id, sale_number)` |
| Unpaid balance | allocations aggregation; index `(sale_id)` |
| Open order with deposits held | `(order_id)` on allocations where `sale_id IS NULL`; cached `orders.paid_total` |
| Split sales for an order | `(business_id, order_id)` on sales, then group by `split_group_id` |
| Stock availability | `(location_id, item_id)` unique balance |
| Movement history | `(item_id, occurred_at desc)` |
| Outbox pending | partial index on pending/retry |
| Customer by phone | unique normalized phone |
| Audit by entity | `(business_id, entity_type, entity_id, created_at desc)` |
| License expiry | `(status, valid_to)` partial |
