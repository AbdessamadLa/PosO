# Printer and Peripheral Compatibility

**Status:** Research/design only. **No printer or peripheral has been tested yet.**  
**Phase:** 13  
**Related:** [Windows installation](../deployment/windows-installation.md) · [Android integration](../mobile/android-integration.md)

---

## 1. Policy

Do not claim universal printer support. A device is listed as supported only when:

1. The exact model and firmware are recorded.
2. The connection method (USB, serial, network, Bluetooth, integrated) is documented.
3. Receipts, kitchen tickets, Arabic/French text, logo, cutter, and cash drawer (where applicable) were tested.
4. Failure modes (paper out, cover open, disconnect, reconnect) were tested.
5. The test date, app version, driver/SDK version, and tester are recorded.
6. Known limitations are published.

Until then, the status is **unverified**.

---

## 2. Supported protocols and interfaces

| Interface | Typical use | Notes |
|---|---|---|
| USB (virtual COM / vendor driver / Windows spooler) | Windows receipt and kitchen printers | Driver-dependent; raw ESC/POS preferred where available |
| Ethernet (TCP 9100 raw) | Kitchen/bar printers | Network configuration and timeouts required |
| Serial RS-232 | Legacy POS printers | Port/baud configuration; adapter cables vary |
| Bluetooth SPP/BLE | Android/Windows mobile printing | Pairing, reconnection, and throughput issues |
| Integrated printer SDK | Android handheld POS | Vendor-specific AIDL/SDK; no universal API |
| Windows spooler | A4/laser invoices, reports | Not for ESC/POS receipts |
| Cash drawer kick via printer | RJ-11/RJ-12 drawer | Pinout and voltage vary; verify per device |
| Customer display | Future | Serial/USB/network; not in MVP |

### ESC/POS baseline

Support a conservative common subset:

- text, bold, underline, alignment,
- double width/height,
- line feeds, cut, drawer kick,
- raster image,
- barcodes/QR where supported,
- codepage selection.

Do not rely on vendor-specific extensions for core receipts. Feature-detect capabilities.

---

## 3. Receipt widths and layouts

| Width | Columns (typical) | Use |
|---|---|---|
| 58 mm | 32 characters at font A | Handheld, small receipts |
| 80 mm | 42–48 characters at font A | Counter/kitchen |

Layouts must be templates, not hardcoded strings:

- header: business name, address, phone, tax ID,
- order/sale number, date/time, cashier/waiter, table,
- items, quantity, unit price, modifiers, discounts,
- subtotal, tax breakdown, service charge, total,
- payments, change,
- footer/legal text, QR (optional),
- reprint marker.

Arabic:

- Native codepage support varies by model/firmware.
- Default safe path: shape and render Arabic text to a bitmap in the app, print as raster.
- Test mixed Arabic/French, diacritics, numerals, and currency.
- Keep bitmap height bounded; long receipts may need multiple raster bands.

---

## 4. Candidate device categories

| Category | Examples (not yet verified) | Priority |
|---|---|---|
| 80 mm network kitchen printer | Epson TM-T88/TM-m30 family, Star TSP100/TSP650, generic ESC/POS | High |
| 58 mm USB receipt printer | Xprinter/Gooj/printer brands common in the market | High |
| Android handheld with integrated printer | Sunmi, iMin, Telpo, PAX, Newland | High |
| Bluetooth mobile printer | Star SM-series, Zebra/other ESC/POS | Medium |
| Cash drawer | Vendor-specific, triggered by printer | High |
| Barcode scanner | Keyboard wedge + vendor SDK | High |
| Customer display | Future | Low |

Brand names are listed for planning only; they are not compatibility claims. Vendor SDK licenses and availability must be reviewed before bundling.

---

## 5. Windows printing architecture

```mermaid
flowchart LR
    API[API] --> Job[print_jobs table]
    POS[POS/KDS] --> Agent[Local device agent]
    Agent --> Job
    Job --> Router[Printer router]
    Router --> USB[USB/Serial/Spooler]
    Router --> NET[Network TCP 9100]
    Router --> Drawer[Cash drawer kick]
```

- Print jobs are persisted before execution.
- The agent claims a job with a lease, attempts printing, and records status/attempts.
- Idempotency key prevents duplicate jobs for the same sale/reprint intent.
- Reprints create a new job with `reprint_of_id` and audit.
- A failed print never rolls back the sale.
- Routing rules map station/terminal/document type to a printer.
- Fallback printer is configurable; failure is visible in the POS and local admin.

### Agent security

- Loopback only, authenticated with a per-installation token.
- No arbitrary file/print APIs exposed to the LAN.
- Validate document size/type; no shell execution.
- Log printer errors without receipt contents.

---

## 6. Android printing architecture

- Flutter renders a `PrintDocument` (text commands or raster bitmap).
- Vendor adapter or ESC/POS transport executes it.
- Capability detection decides paper width, raster support, cutter, drawer.
- Print queue is local and persisted; sale confirmation comes from the server first.
- Bluetooth: handle pairing loss, reconnection, and slow writes with timeouts.
- Network: validate reachability, use timeouts, do not block the UI thread.
- Integrated: use the vendor SDK only in its build flavor to avoid class conflicts.

See [android-integration.md](../mobile/android-integration.md).

---

## 7. Certification process

For each candidate device:

1. Record model, hardware revision, firmware, Android/Windows version.
2. Document connection and driver/SDK versions.
3. Run the test checklist below.
4. Capture sample receipts (French, Arabic, mixed, long, discounts, modifiers).
5. Record pass/fail and limitations.
6. Add to the supported matrix with date and app version.
7. Re-test after major firmware/SDK/app changes.
8. Keep a known-issues entry and support guidance.

### Test checklist

- [ ] Install/pair/connect from a clean state.
- [ ] Print a short receipt and a long receipt (50+ items).
- [ ] Print Arabic, French, and mixed text.
- [ ] Print logo/image and barcode/QR.
- [ ] Print kitchen ticket with modifiers and notes.
- [ ] Cut paper (if supported).
- [ ] Open cash drawer (if connected).
- [ ] Paper out → error surfaced → reload → retry succeeds.
- [ ] Cover open → error surfaced.
- [ ] Power cycle printer → reconnect works.
- [ ] Network disconnect/reconnect → queued job behavior correct.
- [ ] Duplicate print request does not duplicate the sale.
- [ ] Reprint is marked and audited.
- [ ] 8-hour shift with 200+ receipts.
- [ ] Throughput acceptable (receipt < 3 s typical).
- [ ] No blocked UI during printing.
- [ ] Encoding/currency symbols correct.
- [ ] Printer does not require admin rights or insecure drivers.

---

## 8. Supported matrix (template)

| Model | Interface | OS/Client | Firmware | SDK/Driver | Receipt | Arabic | Kitchen | Drawer | Status | Tested | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| — | — | — | — | — | — | — | — | — | Unverified | — | No devices tested yet |

This table must be updated only with real test evidence. Marketing materials must link to the current matrix.

---

## 9. Known limitations and risks

- Cheap ESC/POS printers vary in codepage, raster handling, and buffer size.
- Some integrated Android printers only work through a vendor SDK, not raw ESC/POS.
- Vendor SDKs may conflict when bundled together; use build flavors.
- Bluetooth printing is slower and less reliable than USB/network; design for retries.
- Cash drawer pinouts/voltages differ; incorrect cables can damage hardware.
- Windows drivers may require admin installation; prefer raw USB/network where possible.
- Arabic native support is inconsistent; bitmap rendering is the safe default.
- Printer discovery on LAN can be blocked by network isolation/VLANs; allow manual IP entry.
- Antivirus/EDR may block the device agent; document narrow exclusions.
- Firmware updates can change behavior; re-certify.

---

## 10. Support policy

- Publish the tested matrix and known limitations.
- Provide a test-print and diagnostics function.
- Collect printer model/firmware/connection in diagnostics.
- Do not promise a device works because it "speaks ESC/POS."
- For unsupported devices, offer best-effort guidance, not a compatibility guarantee.
- Track failures by model to prioritize certification.
