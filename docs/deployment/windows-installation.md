# Windows Installation and Distribution

**Status:** Design baseline, not implemented  
**Phase:** 2 (installer spike), 11 (production packaging)  
**Related:** [Hybrid deployment](../architecture/hybrid-deployment.md) · [Local deployment](local-deployment.md) · [Security model](../security/security-model.md)

---

## 1. Goal

The customer installs the product like a normal commercial Windows program. They must never open a terminal, install Node.js, install PostgreSQL manually, run Docker, or edit configuration files to get a working POS.

The install must be repeatable, supportable, recoverable, and safe for existing business data.

---

## 2. Supported environment

| Item | Minimum | Recommended |
|---|---|---|
| OS | Windows 11 23H2+ x64 (primary); Windows 10 22H2 with ESU (secondary, best-effort) | Windows 11 24H2+ |
| CPU | 4 cores | 6+ cores |
| RAM | 8 GB | 16 GB |
| Disk | 20 GB free, SSD | 100 GB SSD |
| Display (POS terminal) | 1366×768 | 1920×1080 touchscreen |
| Network | IPv4 LAN; internet optional | Wired LAN + UPS |
| Runtime | WebView2 (installed if missing) | Evergreen WebView2 |
| Privileges | Local administrator for install | Dedicated local admin for installer |
| Domain | Workgroup or domain | Either; service accounts local |

Not supported in MVP: Windows Server as a POS terminal, ARM64 Windows, Windows 7/8, macOS/Linux installers. The API can run on Linux in cloud.

> Windows 10 reached end of mainstream support in October 2025. Commercial POS hardware often remains on Windows 10 with Extended Security Updates; the installer may support it as a secondary target, but Windows 11 is the primary certified platform.

---

## 3. Installed components

| Component | Location (default) | Runs as |
|---|---|---|
| PostgreSQL 17 binaries | `C:\Program Files\POS Platform\pgsql` | `POSPostgreSQL` service |
| PostgreSQL data | `C:\ProgramData\POS\pgdata` | Service account |
| API application | `C:\Program Files\POS Platform\api` | `POSApi` service via WinSW |
| Node.js runtime | `C:\Program Files\POS Platform\node` | Used by API service |
| Device agent | `C:\Program Files\POS Platform\agent` | `POSDeviceAgent` service/WinSW |
| Tauri POS app | `C:\Program Files\POS Platform\pos` | Interactive user |
| Management web assets | Served by API | Browser |
| Configuration | `C:\ProgramData\POS\config` | ACL-restricted |
| Logs | `C:\ProgramData\POS\logs` | Rotated |
| Backups | `C:\ProgramData\POS\backups` (configurable) | Scheduler |
| CA/certs | `C:\ProgramData\POS\pki` | DPAPI/ACL |
| Recovery tools | Start menu + install directory | Admin |

Paths are configurable at install time but defaults are stable. No business data is stored under the user profile.

---

## 4. Network defaults

All ports are configuration values, not constants in code. Defaults:

| Service | Bind | Default port |
|---|---|---|
| PostgreSQL | `127.0.0.1` only | 5433 (avoids conflicting with an existing 5432) |
| API | LAN interface + loopback | 8443 HTTPS |
| Device agent | `127.0.0.1` only | 17601 |
| Tauri app | Outbound to API | — |

- PostgreSQL is never exposed to the LAN.
- API port is opened in Windows Firewall for the Private profile only.
- If the API port is occupied, the installer selects/asks for another and records it.
- Local hostname: `pos.local` mapped via hosts file or mDNS guidance; QR onboarding uses the current LAN IP and certificate SAN.
- The certificate includes `pos.local`, `localhost`, `127.0.0.1`, and the detected LAN IP. If the IP changes, the installer/repair tool regenerates the certificate.

---

## 5. Installer technology decision

**Primary:** Inno Setup EXE, code-signed with an EV certificate.

Why not only Tauri's NSIS output:

- The installer must orchestrate PostgreSQL initialization, Windows services, firewall rules, certificates, ACLs, scheduled backups, and first-run setup.
- Inno Setup provides reliable pre/post-install scripting, logging, silent install, and rollback handling.
- Tauri's bundle is packaged inside the Inno Setup payload; the Tauri app is not responsible for installing the server.

MSI via WiX is optional later if a distribution partner requires it. It is not the primary path because MSI custom actions for database/service orchestration are harder to support safely.

---

## 6. Installer flow

```mermaid
flowchart TD
    A[Launch setup.exe] --> B[Preflight checks]
    B --> C[License agreement]
    C --> D[Install mode: Server or Terminal]
    D --> E[Paths, ports, network]
    E --> F[Copy files]
    F --> G[Install WebView2 / VC++ if needed]
    G --> H[Initialize PostgreSQL cluster]
    H --> I[Create least-privilege DB role]
    I --> J[Run migrations + seed]
    J --> K[Install and start services]
    K --> L[Generate local CA + cert]
    L --> M[Firewall rules]
    M --> N[Scheduled backup task]
    N --> O[Launch first-run setup wizard]
```

### 6.1 Preflight

- Windows version/architecture.
- Administrator privileges.
- Disk space and write access.
- Existing POS installation/version.
- Port availability (configurable).
- Existing PostgreSQL service detection.
- WebView2 presence.
- Antivirus/EDR warning if it blocks service installation (informational).
- Time zone and system clock sanity.
- Long path support warning.
- Reboot pending check.

Failures are explained in plain language with a recommended action and a log file path.

### 6.2 Install modes

| Mode | Installs | Use |
|---|---|---|
| **Server + POS** | PostgreSQL, API, agent, Tauri app | Single PC or server also used as a till |
| **Server only** | PostgreSQL, API, agent | Dedicated branch server |
| **Terminal only** | Tauri app (+ optional agent) | Additional POS PC on the LAN |

Terminal-only install asks for the server URL and a pairing code, or discovers the server via QR.

### 6.3 Database initialization

- `initdb` with UTF-8, locale appropriate to the OS, SCRAM auth.
- Random superuser password generated, stored only in DPAPI-protected config.
- Application role `pos_app`: no DDL, no `BYPASSRLS`, limited to the application schema.
- Migration role used only during install/upgrade, credentials not persisted longer than needed.
- Database name `pos`.
- `pg_hba.conf`: local connections only, SCRAM.
- Tuning profile for small business hardware (shared_buffers, work_mem, checkpoint settings) based on detected RAM.
- Seed migrations: editions, features, permissions, system roles, units, default settings.
- Migration status recorded and shown in diagnostics.

**No Docker** is required or installed.

### 6.4 Services

Use WinSW (or a small signed service host) to run:

1. `POSPostgreSQL` — database.
2. `POSApi` — NestJS API with bundled Node runtime; automatic restart on failure.
3. `POSDeviceAgent` — hardware bridge; localhost only.

Properties:

- Automatic (delayed) start.
- Restart on failure with backoff.
- Log rotation and size caps.
- Dependency order: API depends on PostgreSQL; agent independent.
- Service accounts: dedicated virtual/local accounts with least privilege; API not LocalSystem.
- Recovery actions configured; no interactive desktop dependency.

### 6.5 TLS and onboarding

- Generate a local root CA and server certificate at install.
- Install the CA into the server's Trusted Root store.
- API serves HTTPS with the server cert.
- Devices onboard by scanning a QR that includes server URL + one-time pairing code and instructions to trust the CA.
- Provide a `POS Platform Certificate` export for managed devices.
- Do not disable certificate validation to "make it work."

### 6.6 Scheduled tasks

- Nightly encrypted `pg_dump` backup.
- Weekly restore verification into a scratch database (or documented manual check if resources are limited).
- Log/diagnostic rotation.
- Sync retry/health check (hybrid).
- License heartbeat (when online).

Tasks run under a dedicated account and are visible in the local admin UI.

---

## 7. First-run setup wizard

Launched by the installer and available later from the app.

### Required steps

1. **Welcome** — edition detected from license, version, support link.
2. **Business** — legal/display name, type (coffee/restaurant/minimarket), address, phone, tax identifier (optional).
3. **Regional** — country, currency (default MAD from seed), timezone (default Africa/Casablanca), language (fr/ar/en), receipt language.
4. **Tax** — default rate(s), inclusive/exclusive, rounding policy. Do not hardcode legal rates.
5. **Administrator** — owner name, email, strong password, optional MFA setup.
6. **Branch** — branch name/code, address, business-day cutoff.
7. **Devices** — name this terminal, register it, show license device usage.
8. **Receipt** — paper width (58/80mm), header/footer, tax/legal fields, test print (optional).
9. **License** — enter key or import offline activation file; show edition, modules, limits, expiry.
10. **Backup** — destination, schedule, encryption key acknowledgment, run first backup.
11. **Network** — show server URL/QR for terminals and handhelds, certificate onboarding.
12. **Finish** — health check, test sale in training mode (optional), open POS.

The wizard is resumable; partial setup is persisted and can be completed by the owner. It must not require internet except for online license activation (offline file supported).

### Data seeded

- System roles and permissions.
- Default payment methods (cash/card), editable.
- Default units, tax placeholders (0% until configured), receipt template.
- Sample categories? Optional "training mode" data, clearly separated and resettable.

---

## 8. Upgrades

### Update channel

- Signed manifest: version, minimum OS, migrations, checksums, release notes, required downtime.
- Update modes: `auto`, `notify`, `manual`, controlled by license/update entitlement and business settings.
- Never install an unsigned or checksum-mismatched package.

### Server update sequence

1. Check update entitlement and compatibility.
2. Download and verify signature/checksum.
3. Take a pre-migration backup and verify it.
4. Enter maintenance mode: block new sales, allow closing open orders/cash.
5. Stop API and agent (database remains).
6. Install new binaries.
7. Run `prisma migrate deploy` and seed updates.
8. Start services; run health checks.
9. Leave maintenance mode; show release notes.
10. On failure: stop, restore backup, reinstall previous version, verify, and report.

### Tauri app update

- Tauri updater with signed artifacts, or installer-driven update for managed sites.
- App and server API versions must be compatible; the app checks a minimum API version and shows a clear message.
- Major upgrades are never silent.

### Rollback policy

Production rollback is restore-from-backup. Down-migrations are not used on financial data. A failed migration must leave the system in maintenance mode with data intact, never partially upgraded and selling.

---

## 9. Uninstall, repair, and recovery

### Uninstall

Default behavior:

- Stop and remove services.
- Remove application binaries and shortcuts.
- Remove firewall rules and local CA trust (optional prompt).
- **Preserve** `C:\ProgramData\POS` including database, config, license, logs, and backups.
- Show a clear summary of what was kept and how to reinstall/restore.

Destructive uninstall:

- Requires typing a confirmation phrase.
- Requires a final backup to a chosen location or explicit acknowledgment.
- Deletes data only after the backup completes or the user confirms the risk.
- Logs the action.

### Repair

- Reinstall files, re-register services, reapply ACLs/firewall/certificate, keep data.
- Verify database connectivity and migrations.
- Show a health report.

### Recovery

- Restore from backup wizard (select file, verify checksum, stop services, restore, migrate if needed, health check).
- Configuration backup/restore separate from database.
- License reactivation/transfer flow.
- "Database won't start" diagnostics with log excerpts and support bundle export.
- Emergency read-only mode if the API cannot start: show data location, backup status, and support instructions.

---

## 10. Configuration and secrets

- `C:\ProgramData\POS\config\app.env` (or JSON) with ACLs limited to service account + Administrators.
- Secrets encrypted with DPAPI machine scope; a backup/restore on another machine requires re-entering or restoring the key material.
- No credentials in the Tauri/Angular bundle.
- Configuration changes are validated on startup; invalid config fails with a readable error, not a silent default.
- A `config export` excludes secrets; a `config backup` includes encrypted secrets and is itself encrypted.

---

## 11. Logging and diagnostics

- API logs: JSON lines, rotation by size/day, retention 30–90 days.
- Installer log: verbose, timestamped, stored in `C:\ProgramData\POS\logs\install`.
- Service logs: stdout/stderr captured by WinSW.
- Diagnostic bundle: OS/versions, services, ports, migration status, license status, config (redacted), recent logs, disk/DB size, printer list.
- No customer sales export by default.
- Support can request an extended bundle with explicit consent.

---

## 12. Security hardening checklist

- [ ] Services run under least-privilege accounts.
- [ ] PostgreSQL bound to loopback only.
- [ ] API TLS enabled; HTTP redirect/disabled.
- [ ] Local CA private key protected; no world-readable files.
- [ ] Firewall rule scoped to Private network.
- [ ] Bootstrap token one-time and expiring.
- [ ] No default passwords.
- [ ] Installer and binaries code-signed.
- [ ] Update manifests signed.
- [ ] Backups encrypted and access-controlled.
- [ ] Uninstall preserves data by default.
- [ ] Logs redact secrets and PII.
- [ ] WebView2 kept updated.
- [ ] Antivirus exclusions documented narrowly (data/log directories only, never the whole disk).

---

## 13. Test matrix

### Installer

| Scenario | Expected |
|---|---|
| Clean Windows 10 22H2 VM | Successful install, health check passes |
| Clean Windows 11 VM | Successful install |
| Existing PostgreSQL on 5432 | No conflict; uses 5433 or chosen port |
| Port 8443 occupied | Installer asks/selects another; app config updated |
| Non-admin user | Clear elevation requirement |
| Interrupted install | Rollback or resumable; no half-configured selling state |
| Antivirus blocking service | Actionable message and log |
| No internet | Offline activation path; local operation |
| French/Arabic Windows locale | Correct encoding and paths |
| Domain vs workgroup | Services start and authenticate correctly |
| Disk nearly full | Preflight blocks or warns clearly |
| Reboot pending | Warns and handles |

### Operations

| Scenario | Expected |
|---|---|
| Upgrade with open orders | Maintenance mode, drain, backup, successful migration |
| Failed migration | Restore previous version and data |
| Restore backup | Data and license restored; health check passes |
| Repair install | Data preserved; services re-registered |
| Uninstall default | Data preserved; reinstall works |
| Destructive uninstall | Confirmation + final backup |
| Server IP change | Cert regenerated or guidance; devices re-onboard |
| Device limit reached | Clear error, no silent slot theft |
| Printer offline | Sale completes; print job queued; retry/reprint |
| Power loss during sale | No partial sale; DB recovers |
| 72-hour soak | Stable memory/disk/service health |

### Terminal-only

- Pairing code expiry and reuse rejection.
- Server certificate trust.
- API URL change without reinstall where possible.
- Version compatibility check.

---

## 14. Code signing and release artifacts

- EV code-signing certificate for installer and executables.
- Timestamped signatures.
- SHA-256 checksums published with the release.
- SBOM and third-party license notices included.
- Installer versioning: semantic `MAJOR.MINOR.PATCH`; DB schema version separate.
- Release notes list migrations, downtime, and rollback requirements.
- Download page and update manifest served over HTTPS.

---

## 15. Open items

- Final choice of service wrapper (WinSW vs custom signed host).
- Whether WAL archiving is offered in Phase 11 or later.
- Managed installer for partners (silent flags, preconfigured tenant).
- Hardware requirements validation on the target low-end POS PC.
- Antivirus vendor testing (Defender, third-party EDR).
- Whether MSI is required by any reseller.
