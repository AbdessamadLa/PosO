# Phase 2 Spikes and Go/No-Go

**Last updated:** 2026-12-20  
**Status:** Foundation spikes passed; Flutter platform-channel spike proven with a mock bridge; Tauri packaging builds locally; Windows installer artifact compiles but is not clean-VM validated; printer and legal spikes remain open  
**Related:** [Current progress](current-progress.md) · [Roadmap](roadmap.md) · [Windows installation](../deployment/windows-installation.md) · [Hardware](../hardware/printer-compatibility.md)

---

## 1. Decision summary

| Area | Decision | Basis |
|---|---|---|
| Monorepo and foundation | **Go** | Builds, tests, lint, typecheck, and Playwright smoke tests pass locally |
| PostgreSQL migration and RLS | **Go** | Clean PostgreSQL 17 migration and 7 automated cross-tenant tests |
| Windows installer | **Conditional go — artifact compiled** | Inno Setup installer compiles with bundled Node/PostgreSQL/WinSW/API/web assets; no clean-VM install/start/backup/uninstall evidence yet |
| Tauri packaging | **Conditional go — local build proven** | Rust/MSVC/WebView2 toolchain installed locally; `tauri build` produced an EXE and NSIS/MSI bundles; no clean install/update/signing evidence yet |
| Flutter Android | **Conditional go — mock spike proven** | Flutter app + mock platform channel build/test on Android toolchain; no real device or vendor SDK evidence |
| Printer/cash drawer/scanner | **No-go for compatibility claims** | No real device is available; no receipt has been printed |
| Fiscal/e-invoicing | **Open — legal review required** | Moroccan requirements are unresolved; receipts and VAT only for now |

**Overall Phase 2 exit:** **not approved**. The foundation is proven, but the Phase 2 exit criteria include a working installer spike and a printer test receipt. Neither exists yet. The correct decision is to continue spike work, not to declare the local architecture fully proven.

---

## 2. Spike status

| ID | Spike | Status | Evidence |
|---|---|---|---|
| S-01 | Nx + pnpm workspace, strict TypeScript, lint/format, CI definition | **Complete** | 11/11 projects build, test, lint, and typecheck locally |
| S-02 | NestJS API skeleton with health endpoint | **Complete** | API builds; 2 unit tests pass |
| S-03 | Angular application shells and shared UI | **Complete** | Three production builds; 3 shell tests; 4 Playwright tests |
| S-04 | Prisma baseline + clean-database migration | **Complete** | Migration applied to clean PostgreSQL 17; 26 tables |
| S-05 | RLS and tenant transaction wrapper | **Complete** | 7 integration tests: cross-tenant reads/writes/updates/deletes blocked |
| S-06 | Inno Setup + bundled PostgreSQL + WinSW on a clean VM | **Artifact compiled (not clean-VM validated)** | `installer/build-installer.ps1` + `installer/pos.iss` compile `installer/output/pos-platform-setup.exe` (SHA256 `2209c2d8...6ddc`); no clean-VM install/start/backup/uninstall evidence |
| S-07 | Tauri 2 Windows shell around the POS Angular app | **Local build proven** | `apps/pos-desktop/src-tauri` builds a Windows EXE plus NSIS/MSI bundles; no signing/update/clean-machine install evidence |
| S-08 | Flutter skeleton + one platform channel | **Spike proven (mock bridge)** | `flutter analyze`/`flutter test` pass; debug APK builds; no real Android device/vendor SDK tested |
| S-09 | ESC/POS test receipt on a real printer | **Blocked** | No printer, cash drawer, scanner, or Android POS available |
| S-10 | Moroccan fiscal/e-invoicing review | **Blocked** | Deferred pending legal review; no compliance claim |

---

## 3. Spike definitions and acceptance evidence

### S-06 — Windows installer (highest risk)

**Goal:** Prove that a non-technical installer can install the local branch stack on a clean Windows machine without Docker or developer tools.

**Scope:**

- Inno Setup EXE.
- Bundled PostgreSQL binaries and a dedicated service account.
- WinSW-managed API service (and any local worker service).
- Generated local TLS certificate/CA for the LAN.
- First-run setup for workspace, administrator, branch, currency, and licence import.
- Windows Firewall rules for the LAN API only.
- Start, stop, repair, upgrade, and uninstall paths.
- Pre-migration backup and a documented restore path.

**Acceptance evidence:**

1. A clean Windows 11 VM or physical machine with no Node.js, PostgreSQL, Docker, or build tools.
2. The installer completes without manual database commands.
3. PostgreSQL and the API services are running after reboot.
4. `GET /health` succeeds from the local machine.
5. The POS shell can reach the local API and complete a first-run setup.
6. A backup is created before the first migration and can be restored.
7. Uninstall removes services and binaries but does not delete business data without explicit confirmation.
8. Screenshots or a short recording of each step, plus installer and service logs.

**Current blockers:** No clean Windows 11 VM install has been executed. The compiled installer has not been run end-to-end by this spike because it installs services and requires admin on the target machine. Backup/restore, repair, firewall, TLS onboarding, and signed-binary flows are still missing.

**Evidence (2026-12-20, local Windows machine):**

- Machine: Windows 11, Inno Setup 6.7.3 (`C:\Users\abdessamad\AppData\Local\Programs\Inno Setup 6\ISCC.exe`).
- Payloads staged with SHA256 verification: Node `v24.24.0` win-x64 zip, PostgreSQL `17.12-4` Windows x64 binaries zip, WinSW `v2.15.0` x64.
- Build command: `powershell -NoProfile -ExecutionPolicy Bypass -File installer/build-installer.ps1`.
- Artifact: `installer/output/pos-platform-setup.exe` (290,036,263 bytes, SHA256 `2209c2d896dd929ce9cf8054cc8c00f8e15b6eea79f56bb78c36f8b6b4146ddc`).
- Bundled contents: portable Node/PostgreSQL, WinSW, `apps/api/dist` main bundle, web/POS/kitchen browser builds, Tauri `POS Platform.exe`, Prisma migrations, `app-role.sql`, installer role/grant SQL, generated seed SQL (Argon2id hash for default owner `owner@pos.local` / `ChangeMe123!`).
- Explicit limitation: compile/staging evidence only. Do not claim clean-VM install, service startup after reboot, backup/restore, or uninstall safety until executed on a disposable VM.

**Fallback if it fails:** A supported appliance image (pre-installed mini-PC) or a guided service + database installation package. Do **not** silently replace the local architecture with Docker on customer Windows machines; that contradicts the approved local deployment decision.

---

### S-07 — Tauri packaging

**Goal:** Prove that the POS Angular application can be shipped as a normal Windows application with a controlled webview and a path to device integration.

**Scope:**

- Tauri 2 project around the built `pos-desktop` assets.
- WebView2 runtime detection and installation/error path.
- Local API base URL and TLS trust configuration.
- Window sizing, kiosk/full-screen behavior, and update/version metadata.
- A stub command bridge for the future local device agent.
- Unsigned development build first; signing is a release gate, not a spike blocker.

**Acceptance evidence:**

1. `pnpm build` produces the Angular assets.
2. A Tauri build produces a runnable Windows executable.
3. The executable loads the POS shell and reaches the local API health endpoint.
4. The app survives closing/reopening and does not expose Node.js APIs to page content.
5. A written decision on updater strategy and code-signing ownership.

**Current blockers:** No clean-machine install/start validation of the packaged app against a real local API service was recorded beyond build artifacts. Code signing, updater strategy, and WebView2 bootstrap behavior are not yet proven.

**Evidence (2026-12-20, local Windows machine):**

- Machine: Windows 11 `10.0.26200`, WebView2 runtime `159.0.4402.72`, Rustup 1.29.4 / rustc 1.100.1 / cargo 1.100.1, Visual Studio BuildTools 2022 17.14.47 with VCTools + Windows 11 SDK.
- Repo changes: `apps/pos-desktop/src-tauri` (Tauri 2 config/Rust shell), root dev deps `@tauri-apps/cli@2.13.1` and `@tauri-apps/api@2.13.0`.
- Build commands:
  - `pnpm.cmd exec nx build pos-desktop --skip-nx-cache --output-style=static`
  - `$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"; pnpm.cmd exec tauri build --no-bundle --ci` (from `apps/pos-desktop`)
  - `$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"; pnpm.cmd exec tauri build --bundles nsis --ci`
  - `$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"; pnpm.cmd exec tauri build --bundles msi --ci`
- Artifacts:
  - `apps/pos-desktop/src-tauri/target/release/pos-desktop.exe` (8,364,032 bytes)
  - `apps/pos-desktop/src-tauri/target/release/bundle/nsis/POS Platform_0.0.1_x64-setup.exe` (1,931,734 bytes)
  - `apps/pos-desktop/src-tauri/target/release/bundle/msi/POS Platform_0.0.1_x64_en-US.msi` (2,834,432 bytes)
- Explicit limitation: build/packaging evidence only. No signed installer, no updater, and no clean-machine runtime validation recorded.

**Fallback if it fails:** A hardened WebView2 host application around the same Angular bundle. Avoid an Electron fallback unless the extra footprint and security review are accepted.

---

### S-08 — Flutter skeleton and platform channel

**Goal:** Prove that the Android waiter application can be created, built, and extended with a native hardware bridge without committing to a full UI.

**Scope:**

- Flutter project under `apps/waiter-mobile` (outside the Nx build graph).
- One screen that calls the API or a mock endpoint.
- One platform channel for a fake printer/scanner action.
- French/Arabic/RTL smoke check.
- Build an APK or app bundle for one Android target.
- Document the vendor SDK adapter boundary.

**Acceptance evidence:**

1. `flutter analyze` and `flutter test` pass.
2. A debug APK builds.
3. The app can switch French/Arabic and render RTL.
4. The platform channel invokes a native method and returns a result.
5. No claim of printer/scanner compatibility is made from a mock channel.

**Evidence (2026-12-20, local Windows machine):**

- Machine: Windows 11 `10.0.26200`, Flutter `3.50.0` stable / Dart `3.14.0`, Android SDK `36.0.0`, JDK bundled with Android Studio (`OpenJDK 25.0.4`).
- Artifact: `apps/waiter-mobile` (Flutter app, Android-only) with mock `WaiterEndpoint`, FR/AR RTL switch, and `com.posapp/waiter_device` method channel.
- Commands passed: `flutter analyze` (no issues), `flutter test` (5 tests passed), `flutter build apk --debug` (built `build/app/outputs/flutter-apk/app-debug.apk`).
- Native bridge proof: Android `MainActivity.kt` handles `probeDevice` and `sendTestJob`; Dart tests invoke the channel through Flutter's mock binary messenger and assert mapped results.
- Explicit limitation: no Android device/emulator was attached during this spike; the channel is a mock and does not send bytes to any printer, scanner, or cash drawer. No hardware compatibility is claimed.

**Remaining blockers:** No real Android POS/printer/scanner/cash drawer device or vendor SDK is available. Generic Android order-capture can continue, but device compatibility remains blocked until real hardware evidence exists.

**Fallback if it fails:** Keep the Flutter app as the product path but narrow the first release to order capture on a generic Android device. Hardware claims remain blocked until a real device and vendor SDK are tested.

---

### S-09 — Printer and device spike

**Goal:** Produce one real test receipt and verify the failure modes that affect checkout.

**Scope:**

- At least one real ESC/POS receipt printer over USB or Ethernet.
- Raw text receipt, totals, VAT lines, French/Arabic text, and a raster fallback for Arabic.
- Cash-drawer kick (if the device supports it).
- Paper-out and cover-open behavior.
- Reprint and print-failure handling that does not affect sale finalization.
- A documented device model, firmware, connection, and driver.

**Acceptance evidence:**

1. A test receipt is printed from the local API/device-agent path.
2. Arabic text is readable (text mode or raster fallback).
3. The cash drawer opens if the tested device supports it.
4. A disconnected printer produces a recoverable error and a queued/failed print job, not a duplicated sale.
5. The exact model/firmware is recorded in the compatibility matrix.

**Current blockers:** No real printer, cash drawer, scanner, or Android POS is available. This cannot be simulated into a compatibility claim.

**Fallback:** Certify one printer model with the pilot customer; publish a narrow supported matrix. Do not advertise universal ESC/POS support.

---

### S-10 — Moroccan fiscal/legal review

**Goal:** Separate what can launch now from what needs legal or certified-provider work.

**Scope:**

- VAT rates and receipt mandatory fields.
- ICE and business identifiers.
- Invoice numbering and retention.
- E-invoicing scope and timeline.
- Whether local offline issuance is permitted and what records must be retained.
- Data residency and cloud-sync implications.

**Current decision:** Launch with configurable VAT and receipts; defer e-invoicing until legal review. No compliance claim is made in this repository.

**Acceptance evidence:** A written legal/accounting review or a documented decision to launch with a clearly labelled non-e-invoicing receipt.

**Fallback:** Sell the local POS with receipts now and add e-invoicing through a certified provider when required.

---

## 4. Phase 2 exit checklist

| Exit criterion | Result |
|---|---|
| `pnpm build` green | **Pass** |
| `pnpm test` green | **Pass** |
| `pnpm lint` green | **Pass** |
| `pnpm typecheck` green | **Pass** |
| CI workflow exists | **Pass** (remote run pending) |
| Migration runs on a clean database | **Pass** |
| RLS blocks cross-tenant access automatically | **Pass** |
| Installer starts API + database on a clean VM | **Pending** (artifact compiled; no clean-VM run) |
| Printer prints a test receipt | **Blocked** |
| Tauri spike | **Pass (local build/packaging evidence)** |
| Flutter/platform-channel spike | **Pass (mock bridge, no real device)** |
| Documented go/no-go | **This document** |

---

## 5. Recommendation

**Proceed with the remaining technical spikes before Phase 3 feature work.** The foundation is strong enough to support them, but it is not honest to call the local architecture proven without clean-VM installer evidence and a real print path. Tauri packaging and installer compilation are now locally proven; the next review should be a short, evidence-based Phase 2 gate focused on S-06 clean-VM execution and S-09 real hardware.

If the installer spike fails, revise the local deployment architecture before building authentication, catalog, or sales features. If only the printer is unavailable, proceed with software work while keeping hardware claims explicitly blocked.

---

## 6. Evidence log template

When a spike completes, append:

```markdown
### Spike result — <ID and name>

- Date:
- Machine/device model and firmware:
- Operating system and version:
- Artifact/commit:
- Steps performed:
- Expected result:
- Actual result:
- Logs/screenshots:
- Defects found:
- Decision: pass / pass with conditions / fail
- Follow-up owner and date:
```
