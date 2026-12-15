# Synchronization Architecture

**Status:** Design baseline, not implemented  
**Phase:** 0 (design) / Phase 16 (implementation)  
**Related:** [Hybrid deployment](hybrid-deployment.md) · [Database design](../database/database-design.md) · [Security model](../security/security-model.md)

---

## 1. Goals and non-goals

### Goals

- Replicate branch operational facts to the cloud without losing or duplicating them.
- Keep the branch fully operational during cloud outages.
- Make every event idempotent, versioned, ordered per aggregate, and replayable.
- Support master-data and configuration flow from cloud to branch where configured.
- Detect and surface conflicts instead of silently overwriting money or stock.
- Provide checkpoints, logs, acknowledgments, retries, and recovery.

### Non-goals

- Copying PostgreSQL tables, WAL, or dumps between cloud and branch.
- Real-time bidirectional editing of the same financial aggregate.
- Offline conflict-free merging of two divergent stock quantities.
- Using the cloud as a requirement for checkout.
- Generic database replication across tenants.

---

## 2. Why not table replication

Table replication would propagate foreign-key order, schema differences, local-only rows, partial transactions, and tenant data without business-level validation. It also cannot resolve semantic conflicts such as "the same sale was replayed" or "two devices adjusted stock." The platform replicates **domain events**, and each side applies them through the owning module.

---

## 3. Event model

### Envelope

```json
{
  "event_id": "0192f4c1-7a2b-7c3d-8e9f-0123456789ab",
  "event_type": "sale.finalized",
  "event_version": 1,
  "business_id": "…",
  "branch_id": "…",
  "node_id": "branch-01",
  "aggregate_type": "sale",
  "aggregate_id": "…",
  "aggregate_version": 7,
  "sequence": 1042,
  "occurred_at": "2026-12-13T14:05:11.123Z",
  "business_day": "2026-12-13",
  "actor_id": "…",
  "correlation_id": "…",
  "causation_id": "…",
  "idempotency_key": "…",
  "payload": { "…": "…" }
}
```

Rules:

- `event_id` is UUIDv7 and globally unique.
- `sequence` is monotonic per `(node_id)`, assigned inside the same transaction that writes the business rows.
- `aggregate_version` is monotonic per aggregate and used to detect gaps/out-of-order application.
- `event_version` versions the payload schema independently of the application version.
- `business_id` and `branch_id` are mandatory and validated against the authenticated node.
- Payloads contain the minimum facts needed to apply the event; they are not full row dumps.
- Events are immutable. Corrections are new events.

### Event types (initial)

| Event | Producer | Cloud effect |
|---|---|---|
| `order.opened` | ordering | Mirror order |
| `order.placed` | ordering | Mirror + station metrics |
| `order.item_accepted` | preparation | Mirror + stock consumption confirmation |
| `order.item_ready` | preparation | Mirror status |
| `order.cancelled` | ordering | Mirror + reversal reference |
| `sale.finalized` | sales | Mirror sale/items/totals; siblings share `split_group_id` |
| `payment.captured` | payments | Mirror payment + allocation |
| `payment.deposit_captured` | payments | Mirror deposit held against an open order |
| `payment.allocated` | payments | Apply the deposit to the resulting sale(s); no new tender |
| `payment.voided` | payments | Mirror void + reversing cash movement |
| `refund.approved` | sales | Mirror refund |
| `cash.session_opened` | cash | Mirror session |
| `cash.session_closed` | cash | Mirror reconciliation |
| `cash.movement_recorded` | cash | Mirror movement |
| `stock.movement_recorded` | inventory | Mirror movement; recompute cloud balance |
| `stock.count_posted` | inventory | Mirror count adjustment |
| `catalog.product_upserted` | catalog | Mirror or push depending on authority |
| `customer.upserted` | customers | Mirror/merge |
| `license.changed` | licensing | Informational; cloud is issuer |
| `device.registered` | devices | Mirror |

A detailed event catalog belongs in `libs/contracts` and must be versioned with tests.

---

## 4. Local outbox

### Write path

1. Begin tenant transaction.
2. Apply business changes.
3. Allocate node sequence (`SELECT ... FOR UPDATE` on `sync_nodes`).
4. Insert `outbox_events` with payload and metadata.
5. Commit.
6. After-commit notifier wakes the sync worker.

If the transaction rolls back, no event exists. If the event insert fails, the business transaction fails. There is no window where a sale exists without its event.

### Outbox states

```
pending → in_flight → acknowledged
                    ↘ retry_wait → in_flight
                    ↘ dead_letter (manual/automated recovery)
```

- `attempts`, `next_attempt_at`, `last_error_code`, `last_error_message`.
- Batch size configurable (default 100–200 events).
- Ordered per aggregate; parallel across aggregates is allowed.
- Disk/age thresholds raise alerts and backpressure; they never delete unacknowledged financial events.

### Retention

- Acknowledged events retained locally for a configurable period (default 90 days) for audit/replay, then archived or purged.
- Dead-letter events require explicit resolution or a documented discard action with audit.

---

## 5. Push protocol (branch → cloud)

```mermaid
sequenceDiagram
    participant B as Branch sync worker
    participant C as Cloud sync API
    participant D as Cloud DB

    B->>C: POST /sync/push {node_id, batch, signature}
    C->>C: authenticate branch, verify HMAC, check replay window
    C->>D: transaction: dedupe by event_id, validate tenant/branch
    alt all accepted
      C->>D: insert events + apply projections + checkpoint
      C-->>B: 200 {acked: [event_id], server_cursor}
      B->>B: mark acknowledged
    else duplicate
      C-->>B: 200 {duplicate: [event_id]}
      B->>B: mark acknowledged (idempotent)
    else rejected (validation/conflict)
      C-->>B: 409 {rejected: [{event_id, code, detail}]}
      B->>B: mark dead_letter / conflict, alert
    end
```

Requirements:

- Batch is signed with the branch's sync credential (HMAC-SHA256 over canonical payload + timestamp + nonce).
- Cloud rejects timestamps outside a configurable window (for example ±10 minutes) to prevent replay; duplicate `event_id` is still handled idempotently beyond that.
- Cloud validates that all events belong to the authenticated `business_id`/`branch_id`/`node_id`.
- Cloud applies events in one transaction per batch where possible; partial acceptance is explicit, never implicit.
- Cloud stores `processed_events` or relies on a unique `(business_id, event_id)` constraint; both are acceptable if tested.
- Acknowledgment includes the cloud cursor so the branch can reconcile.

### Retry policy

- Exponential backoff with jitter: 5 s, 15 s, 1 min, 5 min, 15 min, capped at 1 hour.
- Retry on network, 5xx, and transient DB errors.
- Do not retry validation failures; route to dead letter with a stable error code.
- Circuit breaker after repeated failures; local operations continue.

---

## 6. Pull protocol (cloud → branch)

Pull carries only allowed master data/configuration/commands, never financial facts from other branches.

```http
GET /sync/pull?cursor=<opaque>&limit=200
Authorization: Branch <credential>
```

Response:

```json
{
  "changes": [
    {
      "entity": "product",
      "entity_id": "…",
      "operation": "upsert",
      "version": 12,
      "updated_at": "…",
      "payload": { "…": "…" }
    }
  ],
  "next_cursor": "…",
  "has_more": true,
  "protocol_version": 1
}
```

Rules:

- Cursor is opaque, signed, and scoped to the branch.
- Branch stores `sync_checkpoints` per direction and entity stream.
- Applying a change validates tenant, entity existence, version, and dependency order (for example category before product).
- Applying is transactional and idempotent (`entity_id` + `version`).
- If the branch has local changes to the same entity under branch authority, it records a conflict; it does not overwrite blindly.
- Cloud pushes are rate-limited and size-limited.

### Authority selection

`catalog_authority` and `identity_authority` settings determine direction:

| Setting | Behavior |
|---|---|
| `branch` (default local/hybrid) | Branch edits catalog; cloud mirrors; cloud edits are suggestions |
| `cloud` | Cloud edits catalog; branch applies with audit; branch local edits rejected or queued for approval |
| `saas` | Cloud is authoritative by definition |

Financial entities are always branch-authoritative in local/hybrid and cloud-authoritative in SaaS. There is no mode where the cloud edits completed sales.

---

## 7. Idempotency

Three layers:

1. **Client command idempotency** — checkout/payment/refund commands require `Idempotency-Key`; result is stored in `idempotency_records` and replayed on retry.
2. **Event identity** — unique `(business_id, event_id)`; duplicate application returns the prior acknowledgment.
3. **State transition guards** — for example, a sale can only transition to `completed` once; a payment can only be captured once per idempotency key.

Android/mobile clients generate a UUID for the order/payment intent before sending. If the response is lost, the retry reuses the same key and receives the original result.

Additional database constraints:

- unique `(business_id, sale_number)`.
- unique `(sale_id, idempotency_key)` on payments.
- unique `(business_id, scope, key)` on idempotency records.
- unique `(business_id, event_id)` on outbox mirror/processed events.

---

## 8. Ordering and gaps

- `sequence` per node gives a total order of local events for checkpointing.
- Cloud tracks the highest contiguous acknowledged sequence per node.
- If a gap appears (event 1043 arrives before 1042), cloud can:
  - buffer briefly, or
  - accept out of order and request a replay from the branch.
- Per-aggregate `aggregate_version` detects missing earlier states; cloud rejects an event that references an unknown aggregate unless the event is self-contained and marked `create`.
- Replay is explicit: `POST /sync/replay {from_sequence, to_sequence}` for an authenticated branch, audited.
- Branch restore from backup is detected by sequence regression; cloud opens a reconciliation case rather than silently accepting duplicates.

---

## 9. Conflict handling

| Entity class | Conflict policy |
|---|---|
| Sales/payments/refunds/cash/stock movements | No merge. Immutable facts. Duplicate detection by event/ID; discrepancies flagged |
| Stock balances | Never overwrite. Recompute from movements; surface negative/unknown anomalies |
| Orders | Branch authoritative; cloud rejects conflicting edits |
| Catalog | Authority setting; version conflict stored in `conflict_records` with both values |
| Customers | Deterministic merge candidate by normalized phone/email; owner resolves duplicates |
| Settings | Version + updated_at; last-writer-wins only for non-financial settings, with audit |
| Devices | Branch registers; cloud mirrors; cloud cannot delete local |
| License/entitlements | Cloud signs; branch validates and applies; conflict impossible without signature failure |

Conflict record contains: entity, local version/payload hash, remote version/payload hash, detection time, resolution status, resolver, resolution note. Unresolved conflicts appear in the owner dashboard.

---

## 10. Schema evolution

- Every event has `event_version`; consumers support the current and previous version during a rollout window.
- Additive fields are safe; semantic changes require a new event type or a major event version.
- Cloud rejects unsupported versions with a stable error code; branch upgrades are prioritized.
- The sync protocol has its own `protocol_version`; branch and cloud negotiate the minimum supported.
- Database migrations use expand/contract so old and new app versions can coexist during cloud rolling deploys.
- Branch offline for a long time: cloud remains backward-compatible for at least one minor release; after that, the branch must update before sync resumes. Local operations still work.

---

## 11. Security

- Branch sync credential is unique per installation, rotatable, stored hashed in cloud, protected locally with DPAPI.
- HMAC signature over method, path, timestamp, nonce, and body hash.
- mTLS optional for higher-assurance deployments; HMAC is mandatory.
- Replay window and nonce cache in cloud.
- Cloud enforces tenant/branch binding on every batch and every event.
- Sync endpoints are rate-limited and separately monitored.
- Payloads are minimized; customer PII is limited to what reporting requires.
- Sync logs redact tokens and sensitive fields.
- License/entitlement messages are signed by the license service, not merely by the branch.

---

## 12. Checkpoints and recovery

| Checkpoint | Meaning |
|---|---|
| `outbox_ack_sequence` | Highest local sequence acknowledged by cloud |
| `cloud_pull_cursor` | Last cloud change stream position applied locally |
| `cloud_applied_sequence` | Highest contiguous sequence applied per branch |
| `last_successful_push_at` | Health metric |

Recovery procedures:

- **Cloud restored from backup:** branch detects cursor behind, replays from checkpoint; duplicates are deduped by event ID.
- **Branch restored from older backup:** cloud detects sequence regression; branch receives a reconciliation token; cloud flags possible lost interval; owner confirms replay or accepts gap with audit.
- **Corrupted outbox:** rebuild from append-only domain tables where possible (sales, payments, stock movements) into a recovery outbox; otherwise escalate.
- **Dead letters:** inspect, fix data, replay one event or a range; never hand-edit financial rows without an audit record.

---

## 13. Monitoring

Metrics:

- Outbox depth, age, and growth rate.
- Push success/failure rate and p95 latency.
- Ack lag per branch.
- Dead-letter count and age.
- Pull cursor lag.
- Duplicate rate (should be near zero except during retries).
- Conflict count by entity.
- Reconciliation cases.

Alerts:

- Outbox oldest event > 1 hour (cloud reachable) or > 24 hours.
- Dead letter > 0 for financial events.
- Branch sequence regression.
- Protocol version unsupported.
- Sync auth failures.

---

## 14. Testing strategy

1. Unit: envelope validation, signature, dedupe, sequence, retry/backoff.
2. Integration: real PostgreSQL, batch push, duplicate delivery, partial failure, replay.
3. Chaos: kill network mid-batch, cloud 500s, branch restart, cloud restore, clock skew.
4. Financial invariants: replaying the same sale 100 times yields one sale and one payment.
5. Stock invariants: replaying stock movements does not change balances, and a missing movement is detected.
6. Tenant security: a branch credential cannot push to another business; a forged `business_id` is rejected.
7. Long-offline: 7-day queue drains without duplicates; disk thresholds behave.
8. End-to-end scenario from the specification: offline sale during outage, reconnect, cloud sync, no duplicate sales or movements.

---

## 15. Implementation phases

| Phase | Scope |
|---|---|
| 4–10 | Domain events + transactional outbox written locally, with no sync consumer yet |
| 11 | Cloud sync endpoint skeleton and branch credential provisioning |
| 16 | Full push/pull, checkpoints, conflicts, replay, monitoring |
| 17 | Cross-branch aggregation, tenant dashboards, license/entitlement push |

The outbox is designed and written from the first financial transaction, so Phase 16 does not require retrofitting event history.
