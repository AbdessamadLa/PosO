# API Documentation (Design Baseline)

**Status:** No endpoints are implemented. This document defines conventions and the planned surface for Phase 1+.
**Base URL:** `https://<host>/api/v1`  
**Related:** [System architecture](../architecture/system-architecture.md) · [Database design](../database/database-design.md) · [Security model](../security/security-model.md)

---

## 1. Conventions

| Topic | Decision |
|---|---|
| Protocol | HTTPS, HTTP/2 where available |
| Format | JSON only; UTF-8 |
| Timestamps | ISO-8601 UTC (`2026-12-13T14:05:11.123Z`) |
| Dates | `YYYY-MM-DD` business day |
| Money | Decimal strings (`"12.50"`), never JSON floats |
| Quantities | Decimal strings (`"0.250000"`) |
| IDs | UUID strings |
| Naming | `camelCase` JSON, REST resource paths in plural kebab-case |
| Null vs absent | `null` for explicit empty; omitted fields are not updated |
| Versioning | URL major version `/api/v1`; additive changes preferred |
| OpenAPI | Generated; committed artifact checked in CI |
| Validation | Zod schemas shared with Angular |
| Tenant | Authenticated: from token; login/refresh: from workspace slug before authentication; branch from `X-Branch-Id` or route; never trusted from body |
| CORS | Explicit origin allowlist per deployment |
| Compression | Enabled for JSON above threshold |

### Required headers

| Header | When |
|---|---|
| `Authorization: Bearer <access token>` | All authenticated endpoints |
| `X-Branch-Id: <uuid>` | Branch-scoped operations when not in the path |
| `X-Workspace: <slug>` | Login/refresh and other unauthenticated tenant-scoped calls; resolved before authentication |
| `Idempotency-Key: <uuid>` | Checkout, payment, refund, stock, cash, sync commands |
| `If-Match: "<version>"` | Mutable master data updates |
| `X-Device-Id` | Device-bound clients (also encoded in token) |
| `X-Request-Id` | Optional correlation ID; server generates if absent |

---

## 2. Authentication

| Endpoint | Purpose |
|---|---|
| `POST /auth/login` | Workspace slug + email/password (+ optional TOTP) → access token + refresh cookie |
| `POST /auth/pin` | PIN login on a registered device; device credential carries the workspace |
| `POST /auth/refresh` | Rotate refresh token; workspace slug required |
| `POST /auth/logout` | Revoke current session |
| `POST /auth/logout-all` | Revoke all sessions/devices |
| `POST /auth/password/forgot` | Start reset |
| `POST /auth/password/reset` | Complete reset |
| `POST /auth/mfa/setup`, `/verify`, `/disable` | TOTP lifecycle |
| `GET /auth/session` | Current principal, permissions, branches |
| `GET /me/capabilities` | Edition, features, limits, write policy, warnings |

Access tokens are short-lived; refresh tokens are HttpOnly cookies or secure native storage depending on client. A refresh reuse revokes the family.

Tenant resolution precedes authentication: the client sends the workspace slug, the API resolves it through a minimal lookup function, and the password/refresh check is scoped to that business. An unknown workspace and a wrong credential return the same `401 INVALID_CREDENTIALS` response. Once authenticated, `business_id` comes from the token and the slug is ignored. Local installs pin the workspace and hide the field. A browser profile keeps one active workspace session at a time; switching workspace re-authenticates. Native clients key stored credentials by workspace.

---

## 3. Error model

`application/problem+json`:

```json
{
  "type": "https://pos.example/errors/feature-not-entitled",
  "title": "Feature not entitled",
  "status": 403,
  "code": "FEATURE_NOT_ENTITLED",
  "detail": "The Coffee Shop Edition does not include restaurant.delivery.",
  "instance": "/api/v1/orders",
  "requestId": "…",
  "errors": []
}
```

Stable codes (non-exhaustive):

| Code | HTTP | Meaning |
|---|---|---|
| `VALIDATION_FAILED` | 400 | Schema validation |
| `UNAUTHENTICATED` | 401 | Missing/expired token |
| `INVALID_CREDENTIALS` | 401 | Wrong workspace/password/PIN; deliberately indistinguishable |
| `ACCOUNT_LOCKED` | 401 | Locked after repeated failures |
| `SESSION_REVOKED` | 401 | Device/session invalid |
| `FORBIDDEN` | 403 | Permission denied |
| `FEATURE_NOT_ENTITLED` | 403 | Entitlement missing |
| `LICENSE_RESTRICTED` | 403 | Write policy blocks new operations |
| `BRANCH_FORBIDDEN` | 403 | User not assigned to branch |
| `BUSINESS_SUSPENDED` | 403 | Tenant suspended; read/export only per policy |
| `NOT_FOUND` | 404 | Resource absent or out of tenant scope |
| `VERSION_CONFLICT` | 409 | Optimistic concurrency failure |
| `IDEMPOTENCY_CONFLICT` | 409 | Same key, different request |
| `LIMIT_EXCEEDED` | 409 | Branch/device/user/station limit |
| `INSUFFICIENT_STOCK` | 409 | Stock policy blocks |
| `ORDER_STATE_INVALID` | 409 | Invalid transition |
| `PAYMENT_TOTAL_MISMATCH` | 409 | Client totals inconsistent (server rejects) |
| `RATE_LIMITED` | 429 | Too many requests |
| `INTERNAL` | 500 | Unexpected error, no internals leaked |

Do not return different errors for "not found" vs "other tenant" when that would leak existence.

---

## 4. Pagination, filtering, sorting

- Cursor pagination: `?limit=50&cursor=<opaque>`.
- Response: `{ "data": [...], "meta": { "nextCursor": "…", "hasMore": true } }`.
- Default limit 50, max 200 (reports may use async export).
- Date filters use `businessDayFrom`/`businessDayTo` (inclusive).
- Sorting allowlisted fields only.
- Large exports are asynchronous jobs with a download URL.

---

## 5. Idempotency and concurrency

### Idempotency

- Required for financial commands.
- Key scoped by business + route/scope.
- Same key + same request hash → replay stored response.
- Same key + different request hash → `409 IDEMPOTENCY_CONFLICT`.
- Records expire after a configurable window; financial results are retained long enough for retries (at least 24h, preferably 7 days).

### Optimistic concurrency

- Mutable aggregates expose `version`.
- Updates require `If-Match` or body `version`; mismatch returns `409 VERSION_CONFLICT` with current state.
- Financial transitions do not use last-writer-wins.

---

## 6. Planned endpoint map

### Business and identity

```
GET    /businesses/current
PATCH  /businesses/current
GET    /branches
POST   /branches
GET    /branches/{id}
PATCH  /branches/{id}
GET    /settings
PUT    /settings/{key}
GET    /users
POST   /users/invite
PATCH  /users/{id}
GET    /roles
POST   /roles
PUT    /roles/{id}/permissions
GET    /devices
POST   /devices/pairing-code
POST   /devices/register
POST   /devices/{id}/revoke
GET    /audit-logs
```

### Licensing

```
GET    /licensing/status
POST   /licensing/activate
POST   /licensing/import-activation-file
POST   /licensing/renew
GET    /licensing/entitlements
GET    /licensing/devices
POST   /licensing/devices/{id}/release
```

### Catalog

```
GET    /categories
POST   /categories
PATCH  /categories/{id}
GET    /products?query=&categoryId=&cursor=
POST   /products
GET    /products/{id}
PATCH  /products/{id}
DELETE /products/{id}                 # soft delete
POST   /products/{id}/variants
PATCH  /variants/{id}
POST   /variants/{id}/barcodes
GET    /modifier-groups
POST   /modifier-groups
GET    /tax-rates
POST   /tax-rates
GET    /units
```

### Inventory and purchasing

```
GET    /inventory/items
POST   /inventory/items
GET    /inventory/balances?locationId=
GET    /inventory/movements?itemId=&cursor=
POST   /inventory/adjustments
POST   /inventory/waste
GET    /inventory/locations
POST   /inventory/locations
GET    /recipes
POST   /recipes
POST   /recipes/{id}/versions
GET    /stock-counts
POST   /stock-counts
POST   /stock-counts/{id}/post
GET    /suppliers
POST   /suppliers
GET    /purchase-orders
POST   /purchase-orders
POST   /purchase-orders/{id}/receive
```

### Tables and orders

```
GET    /dining-areas
POST   /dining-areas
GET    /tables
POST   /tables
PATCH  /tables/{id}
POST   /tables/{id}/open
POST   /tables/{id}/close
POST   /tables/{id}/transfer
POST   /tables/{id}/merge
GET    /orders?status=&tableId=&cursor=
POST   /orders
GET    /orders/{id}
PATCH  /orders/{id}
POST   /orders/{id}/items
PATCH  /orders/{id}/items/{itemId}
DELETE /orders/{id}/items/{itemId}
POST   /orders/{id}/place
POST   /orders/{id}/cancel
POST   /orders/{id}/split-bill
POST   /orders/{id}/payments            # deposit / partial pre-payment
GET    /orders/{id}/payments
POST   /orders/{id}/payment-request
```

### Preparation

```
GET    /stations
POST   /stations
GET    /kitchen/tickets?stationId=&status=
POST   /kitchen/tickets/{id}/accept
POST   /kitchen/tickets/{id}/start
POST   /kitchen/tickets/{id}/ready
POST   /kitchen/tickets/{id}/cancel
POST   /kitchen/tickets/{id}/reprint
```

### Sales, payments, refunds

```
POST   /sales/checkout                  # Idempotency-Key required; supports split bill + split payment
GET    /sales?businessDayFrom=&cursor=
GET    /sales/{id}
POST   /sales/{id}/void
POST   /payments/{id}/void              # deposit void before finalization only
POST   /refunds                          # Idempotency-Key required
GET    /refunds/{id}
POST   /refunds/{id}/approve
GET    /customers
POST   /customers
PATCH  /customers/{id}
```

### Cash

```
GET    /cash/registers
POST   /cash/registers
POST   /cash/sessions/open
GET    /cash/sessions/current?registerId=
POST   /cash/sessions/{id}/movements
POST   /cash/sessions/{id}/close
GET    /cash/sessions/{id}/x-report
GET    /cash/sessions/{id}/z-report
GET    /expenses
POST   /expenses
```

### Reporting

```
GET    /reports/dashboard?businessDay=
GET    /reports/sales?from=&to=&groupBy=
GET    /reports/products?from=&to=
GET    /reports/payments?from=&to=
GET    /reports/employees?from=&to=
GET    /reports/inventory/valuation?asOf=
POST   /reports/exports
GET    /reports/exports/{id}
```

### Sync and platform

```
POST   /sync/push
GET    /sync/pull?cursor=
POST   /sync/replay
GET    /sync/status
POST   /sync/conflicts/{id}/resolve
GET    /health
GET    /platform/businesses              # platform admin only
POST   /platform/licenses
POST   /platform/licenses/{id}/renew
POST   /platform/licenses/{id}/revoke
POST   /platform/entitlement-overrides
```

Endpoint names may change before implementation; contracts and OpenAPI are authoritative once created.

---

## 7. WebSocket API

### Connection

```
wss://<host>/ws?ticket=<single-use-short-lived-ticket>
```

The client obtains a one-time WebSocket ticket over REST, then connects. Do not put long-lived access/refresh tokens in URLs; URLs are logged by proxies. Alternatively pass the ticket via `Sec-WebSocket-Protocol` if a client/proxy supports it. The gateway validates the ticket, device, tenant, and branch.

### Rooms

| Room | Membership |
|---|---|
| `business:{businessId}` | Owner/manager with business scope |
| `branch:{branchId}` | Authorized branch users |
| `station:{stationId}` | Kitchen/bar staff or KDS device |
| `user:{userId}` | Personal notifications |
| `table:{tableId}` | Waiters assigned/authorized |
| `register:{registerId}` | Cashiers on that register |

Clients cannot join arbitrary rooms; the server derives allowed rooms from the principal.

### Event shape

```json
{
  "eventId": "…",
  "type": "kitchen.ticket.ready",
  "businessId": "…",
  "branchId": "…",
  "aggregateType": "kitchen_ticket",
  "aggregateId": "…",
  "aggregateVersion": 4,
  "sequence": 1032,
  "occurredAt": "2026-12-13T14:05:11.123Z",
  "payload": { "orderId": "…", "tableName": "T04" }
}
```

Planned events:

- `order.opened`, `order.placed`, `order.updated`, `order.cancelled`
- `kitchen.ticket.created`, `kitchen.ticket.accepted`, `kitchen.ticket.ready`
- `table.status.changed`
- `sale.finalized`, `refund.completed`
- `cash.session.opened`, `cash.session.closed`
- `entitlements.changed`
- `sync.status.changed`
- `device.revoked`

Events are hints. Clients reconcile by refetching authoritative state after reconnect or a missed sequence gap.

---

## 8. Money and pricing contract

- Clients send product/variant IDs, quantities, modifier IDs, and discount intent.
- Server resolves price, tax, discount eligibility, and totals.
- If a client sends totals (for display/confirmation), the server ignores them and returns authoritative values.
- Price changes between cart and checkout: server uses checkout-time price, returns a price-change warning, and requires confirmation if configured.
- All monetary fields are strings; API rejects NaN/Infinity/floats.

Example checkout request (illustrative):

```json
{
  "orderId": "…",
  "payments": [
    { "methodId": "cash-uuid", "amount": "50.00", "reference": null },
    { "methodId": "card-uuid", "amount": "22.50", "reference": "AUTH-123" }
  ],
  "discounts": [
    { "type": "percent", "value": "10", "reason": "Staff meal", "approvedBy": "…" }
  ],
  "customerId": null,
  "printReceipt": true,
  "splitBill": null,
  "depositPaymentIds": []
}
```

For a split bill, `splitBill.groups[]` lists each sibling's `label` and disjoint `orderItemId`/`quantity` claims. Split payment is simply several `payments[]` entries on one sale. Captured order deposits are applied automatically, or explicitly listed in `depositPaymentIds` for confirmation. `payments[].amount` is the applied value; an optional `tenderedAmount` drives cash change.

Response includes sale ID(s)/number(s) or split group, authoritative totals, payment status, change, print job ID/status, and version.

---

## 9. Rate limits

| Group | Example limit |
|---|---|
| Login/PIN | 5/min/IP, 10/hour/account, exponential lockout |
| Refresh | 30/min/session |
| Catalog reads | 600/min/user |
| Checkout/payment | 60/min/device |
| Exports | 5/hour/business |
| Activation | 10/min/IP, 20/day/key |
| Sync | 60 batches/min/node |

Limits are deployment-configurable. Responses use `429` with `Retry-After`.

---

## 10. Health and diagnostics

```
GET /health/live      # process up
GET /health/ready     # DB, migrations, license, disk thresholds
GET /health/details   # authenticated admin; redacted diagnostics
```

Readiness fails if migrations are pending or the database is unreachable. License grace is reported as a warning, not a readiness failure for local operations.

---

## 11. Documentation and testing

- OpenAPI generated from controllers/Zod; published with each release.
- Contract tests validate request/response schemas and error codes.
- Every financial endpoint has idempotency and concurrency tests.
- Every tenant endpoint has a cross-tenant denial test.
- Every feature-gated endpoint is in the entitlement matrix.
- WebSocket authorization tests cover room escape attempts.
- Flutter consumes a generated subset with contract fixtures; breaking changes require versioning.
