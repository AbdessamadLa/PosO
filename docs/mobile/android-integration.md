# Android Waiter Application and Hardware Integration

**Status:** Design baseline, no hardware has been tested  
**Phase:** 12 (application), 13 (hardware certification)  
**Stack:** Flutter, Dart, Kotlin/Java platform channels, vendor printer SDKs  
**Related:** [System architecture](../architecture/system-architecture.md) · [Printer compatibility](../hardware/printer-compatibility.md) · [API documentation](../api/api-documentation.md)

---

## 1. Purpose

A Flutter application for waiters on Android phones, tablets, and handheld POS terminals with integrated thermal printers.

Primary workflows:

- Login and device registration.
- Table selection and status.
- Category/product browsing, search, modifiers, notes.
- Cart review and order submission.
- Active orders and preparation status.
- Payment request/handoff to cashier.
- Receipt printing (where the device is permitted/configured).
- Settings, printer selection, diagnostics, logout.

The app talks only to the **local branch API** (or cloud API in SaaS). It never talks directly to PostgreSQL or the printer vendor cloud.

---

## 2. Supported targets

| Target | Notes |
|---|---|
| Android tablets | 8–11", Wi-Fi |
| Android phones | Waiter personal/shared devices |
| Handheld POS terminals | Integrated printer, scanner, sometimes cash drawer |
| Android version | 10+ (API 29+), arm64-v8a primary |
| RAM | 2 GB minimum, 3 GB recommended |
| Screen | 720p minimum; touch-friendly layout |

Do not claim support for a device model until it is in the tested matrix. Vendor POS devices often run customized Android with non-standard printer/scanner APIs.

---

## 3. Application architecture

```mermaid
flowchart TB
    UI[Flutter UI: screens/widgets] --> State[Riverpod state / controllers]
    State --> Domain[Domain use cases]
    Domain --> API[API client - dio]
    Domain --> Local[Local store - drift]
    Domain --> HAL[Hardware abstraction layer]
    HAL --> Bridge[Kotlin platform channels]
    Bridge --> Vendor[Vendor SDK / ESC-POS / Bluetooth / USB]
    Local --> Outbox[Draft + command outbox]
    Outbox --> API
```

### Packages

| Concern | Choice |
|---|---|
| State | Riverpod |
| Routing | go_router |
| HTTP | dio with interceptors (auth, retry, idempotency) |
| Local DB | drift (SQLite) |
| Models | freezed + json_serializable |
| Secure storage | flutter_secure_storage backed by Android Keystore |
| Printing | custom HAL + bitmap rendering |
| Scanning | camera plugin + vendor broadcast/intent bridge |
| i18n | flutter_localizations + ARB files (fr/ar/en), RTL |
| Logging | structured local logs, redacted |

### Layer rules

- Widgets do not call HTTP or vendor SDKs directly.
- Use cases enforce command idempotency and state transitions.
- The local store is a cache/queue, never the authoritative financial ledger.
- The API client uses generated/shared contracts with contract tests.

---

## 4. Device provisioning and trust

### Pairing

A QR code displayed by the back office contains:

```json
{
  "serverUrl": "https://192.168.1.10:8443",
  "pairingCode": "one-time-code",
  "certSha256": "…",
  "businessHint": "Café Example"
}
```

The app:

1. Validates the URL scheme/format.
2. Pins the server certificate fingerprint from the QR for the pairing exchange.
3. Registers the device (name, model, Android version, app version, fingerprint).
4. Receives a device credential/token bound to business/branch/device.
5. Stores credentials in Android Keystore-backed secure storage.
6. Completes license slot assignment through the server.

### Local CA problem

Android apps do not trust user-installed CAs by default on modern versions. Do not ask users to install certificates as the primary mechanism.

Preferred approaches, in order:

1. **Certificate pinning to the server certificate fingerprint** provided during pairing, using a custom trust configuration in the native HTTP stack. Support rotation by accepting a signed new fingerprint from the server.
2. A bundled/onboarded CA used by a network security config scoped to the app.
3. Managed device/MDM trust store for enterprise deployments.

Never disable TLS validation globally.

### Session security

- Access token in memory; refresh token in Keystore-backed storage.
- Device revocation invalidates tokens.
- Optional app PIN/biometric lock for shared devices.
- Screenshot protection for sensitive screens where supported.
- Remote logout from the back office.
- No credentials in logs or crash reports.

---

## 5. Offline behavior

### What is cached

- Catalog snapshot: categories, products, variants, prices, modifiers, tax display, images (bounded).
- Tables and floor plan.
- Active orders assigned to the device (bounded).
- User profile, permissions, capabilities snapshot.
- Settings and printer configuration.

### What can be done offline

| Action | Offline behavior |
|---|---|
| Browse catalog | Yes (cached) |
| Create/edit a draft order | Yes, locally |
| Submit order to kitchen | Queued; UI shows **Queued – not sent** until server ack |
| Receive preparation updates | No while offline; reconcile on reconnect |
| Finalize sale / take payment | **No** in MVP; requires server confirmation |
| Print receipt | Only after sale is confirmed by the server |
| Reprint a prior printed receipt | Yes from local cached copy if available, audited locally and synced |
| Cash payment | Queued intent only after reconnect; no offline success state |

This is a deliberate financial-integrity compromise: offline order capture is valuable; offline payment finalization risks duplicate or uncollected money.

### Command outbox

- Each mutation gets a client-generated UUID (`clientCommandId`) and idempotency key.
- Queue entries: type, payload, attempts, next attempt, status, last error.
- Exponential backoff with jitter; manual retry.
- On reconnect, flush in order per order aggregate.
- Server returns the original result for duplicate keys.
- If the server rejects (order closed, price changed, stock blocked), the app marks the command failed and shows a resolution UI.
- Never claim "sent to kitchen" until the server acknowledges.

### Conflict and stale data

- Catalog version/ETag; refresh on reconnect.
- If an order changed on another device, fetch and merge only draft items; submitted items are not silently overwritten.
- If a table was closed, prompt the waiter to choose another table or create a new session (permission-dependent).
- Local drafts have an expiry and are never auto-posted without user confirmation.

---

## 6. Hardware abstraction layer

Dart interfaces (illustrative):

```dart
abstract interface class PrinterDiscovery {
  Future<List<PrinterDevice>> discover({Duration timeout});
}

abstract interface class ReceiptPrinter {
  Future<PrinterCapabilities> capabilities(PrinterDevice device);
  Future<PrintResult> print(PrinterDevice device, PrintDocument document);
  Future<PrinterStatus> status(PrinterDevice device);
  Future<void> openCashDrawer(PrinterDevice device);
}

abstract interface class ScannerService {
  Stream<ScanEvent> get scans;
  Future<void> start();
  Future<void> stop();
}

abstract interface class ReceiptRenderer {
  Future<PrintDocument> renderSaleReceipt(SaleReceipt receipt, PaperWidth width, ReceiptLocale locale);
  Future<PrintDocument> renderKitchenTicket(KitchenTicket ticket, PaperWidth width);
}
```

### Device capabilities

`PrinterCapabilities` includes:

- paper widths (58/80 mm),
- columns,
- codepage/ESC-POS support,
- graphics/raster support,
- Arabic shaping requirement,
- cutter,
- cash drawer kick,
- status reporting,
- connection type.

The UI adapts to capabilities; it does not assume 80 mm or Arabic support.

### Adapter strategy

| Adapter | Use |
|---|---|
| `EscPosNetworkPrinter` | TCP 9100 / raw socket |
| `EscPosBluetoothPrinter` | Bluetooth SPP/BLE where supported |
| `EscPosUsbPrinter` | USB OTG/host on supported devices |
| `SunmiPrinterAdapter` | Sunmi integrated printer SDK/AIDL |
| `IminPrinterAdapter` | iMin SDK |
| `TelpoPrinterAdapter` | Telpo SDK |
| `PaxPrinterAdapter` | PAX where applicable |
| `NewlandPrinterAdapter` | Newland where applicable |

Vendor SDK adapters are implemented with Kotlin/Java and exposed over a stable platform channel. Each adapter declares its capabilities and limitations.

### Build flavors

Vendor SDKs can conflict (duplicate classes, AIDL packages, minSdk differences). Recommended:

- A **generic** flavor with ESC/POS network/Bluetooth support.
- Per-vendor certified flavors (for example `sunmi`, `imin`, `telpo`) that bundle only that vendor's SDK.
- One Play Store/internal distribution artifact per certified vendor family, or a single app with runtime detection only if conflicts are proven absent.

Do not ship every vendor SDK in one APK without testing size, class conflicts, and license terms.

### Scanner integration

- **Keyboard wedge** (most USB/Bluetooth scanners): capture as fast keystrokes ending with Enter; do not require focus in a text field.
- **Vendor scanner broadcast/intent**: register a receiver for the device's documented action; parse the barcode.
- **Camera**: fallback for phones/tablets; slower and less ergonomic.
- Debounce duplicate scans; support quantity/weight entry; prevent scanning into payment screens accidentally.

### Cash drawer

- Usually opened by an ESC/POS kick command through the receipt printer.
- The app must not open the drawer for non-cash payments unless configured.
- Drawer opening is audited (user, sale/register, reason).
- If the printer is offline, show a clear manual-open procedure; never report a false successful open.

---

## 7. Printing pipeline

```mermaid
flowchart LR
    Sale[Confirmed sale] --> Render[Render receipt/ticket]
    Render --> Doc[PrintDocument: text/raster + paper width]
    Doc --> Queue[Local print queue]
    Queue --> Adapter[Selected printer adapter]
    Adapter --> Device[Thermal printer]
    Adapter -->|status/error| Queue
```

Rules:

1. The sale is committed on the server **before** printing.
2. Print jobs are separate records with idempotency keys.
3. A print failure never cancels or duplicates the sale.
4. Retries are safe; reprints are explicit and audited.
5. The receipt shows the sale number and a reprint marker if applicable.
6. Arabic/French text:
   - Prefer printer-native codepages only after testing the exact model.
   - For reliable Arabic shaping/RTL, render the receipt to a bitmap and print as raster.
   - Test diacritics, mixed French/Arabic, currency symbols, and long names.
7. Paper width is configurable (58/80 mm); layouts adapt to columns.
8. Logo printing uses raster; keep payload size bounded.
9. Network printers: connection timeout, retry, and no indefinite blocking of the UI.
10. Printer status (paper out, cover open, overheating) is surfaced to the waiter.

### Print job states

`queued → printing → printed`, with `failed` and `cancelled`. The local queue persists across app restarts.

---

## 8. API interaction

- All requests authenticated; device token scoped.
- Use `Idempotency-Key` for order submission, payment intent, refund intent, and print/reprint.
- Handle `FEATURE_NOT_ENTITLED`, `LICENSE_RESTRICTED`, `VERSION_CONFLICT`, `ORDER_STATE_INVALID`, `INSUFFICIENT_STOCK` with specific UX.
- WebSocket for realtime; on reconnect, fetch active orders/tables rather than replaying UI state.
- Backend is authoritative for totals, availability, and permissions.
- Never store prices as floating point; use decimal strings and a decimal package.

### Payment flow

The waiter app may:

- request the bill,
- show the total,
- hand off to a cashier/terminal,
- record a payment only if permission and policy allow.

In MVP, final sale/payment occurs on the server with confirmation; the handheld does not finalize offline.

---

## 9. UX requirements

- Large touch targets (minimum 48 dp, 56+ dp for primary actions).
- Table-first navigation for dine-in; quick category access for counter/takeaway.
- Cart always visible or one tap away; item count badge.
- Clear pending/queued/failed states for offline commands.
- Preparation status colors and text, not color alone.
- RTL layout for Arabic; mirrored navigation where appropriate.
- French/Arabic/English strings; no hardcoded text.
- Currency/locale formatting from server settings.
- Works on 5" phone screens and 10" tablets.
- Minimal taps: table → category → product → modifier (if any) → add → send.
- Prevent accidental double submission.
- Printer errors do not block taking the next order.

---

## 10. Security

- TLS with certificate pinning/onboarding as described.
- Device registration and revocation.
- Android Keystore for tokens.
- No card data storage.
- No customer PII in logs.
- App signature verified; tamper detection optional (Play Integrity) but not a substitute for server authorization.
- Remote configuration cannot enable unentitled features.
- Lost device: revoke from back office; tokens invalidated at next API call.
- Screen lock/PIN and auto-logout after inactivity.
- Sideloaded APKs signed with the release key; updates verified.

---

## 11. Testing strategy

### Automated

- Unit: cart calculations display, command queue, retry/backoff, receipt rendering.
- Widget: RTL, large text, offline banners, conflict resolution.
- Integration: login, tables, order submission, duplicate key replay, reconnect flush.
- Contract: API fixtures for errors and version conflicts.
- Local DB migration tests.

### Manual / hardware

- Real device matrix: at least one phone, one tablet, one integrated-printer handheld.
- Printer: 58/80 mm, Arabic/French, logo, cutter, drawer, paper-out, cover-open, disconnect/reconnect.
- Scanner: 1D/2D, keyboard wedge, vendor broadcast, duplicate scans.
- Network: Wi-Fi drop during send, server restart, TLS certificate rotation, captive portal.
- Power: app kill during order submission, device reboot with queued commands.
- Print failure after sale: no duplicate sale, reprint works.
- 8-hour shift soak test.

No device is marked supported without a recorded test result (model, firmware, Android version, app version, date, tester).

---

## 12. Release and distribution

- Signed release builds; separate keys per environment/vendor flavor if needed.
- Internal distribution (MDM/APK) for POS terminals; Play Store for generic phones/tablets where policy allows.
- Version compatibility check with the server; block outdated clients that cannot sync safely.
- OTA app updates on managed devices; user-initiated updates on personal devices.
- Crash reporting opt-in, redacted.
- Remote diagnostics bundle from the app.

---

## 13. Open items

- Exact handheld models and vendor SDK documentation.
- Whether the first release ships one generic ESC/POS flavor or vendor-specific flavors.
- Arabic receipt strategy per printer (native codepage vs raster).
- Payment terminal integration on handhelds.
- Offline cash payment policy after pilot feedback.
- MDM/distribution model for customer devices.
