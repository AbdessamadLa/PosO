# Local Deployment Profile

**Status:** Design baseline, not implemented  
**Profile:** `local`  
**Related:** [Windows installation](windows-installation.md) · [Hybrid deployment](../architecture/hybrid-deployment.md) · [System architecture](../architecture/system-architecture.md)

---

## 1. When to use

A business buys a local license and runs the platform on its own premises with no required cloud dependency. This is the primary launch scenario for Coffee Shop Edition.

Suitable for:

- Single-branch cafés, restaurants, and minimarkets.
- Sites with unreliable internet.
- Customers who refuse subscriptions.
- Pilot installations before hybrid/cloud adoption.

Not suitable for:

- Multi-region centralized reporting without sync.
- Businesses that need remote supervision from day one (use `hybrid`).
- Customers without a Windows PC or local network.

---

## 2. Topology

```
POS terminals / KDS / waiter devices / owner laptop
                 │ HTTPS + WSS (LAN)
                 ▼
        Branch API (NestJS, Windows service)
          │                    │
          ▼                    ▼
 Local PostgreSQL        Device agent
 (127.0.0.1 only)        (printers, drawer, scanner)
```

Single branch server. Optional additional terminals install only the Tauri app and connect to the server.

---

## 3. Installation

Follow [windows-installation.md](windows-installation.md). Summary:

1. Run signed `POSPlatformSetup.exe` as administrator.
2. Choose **Server + POS**, **Server only**, or **Terminal only**.
3. Select data path, API port, database port.
4. Installer initializes PostgreSQL, applies migrations, seeds catalogs, installs services, generates TLS, configures firewall/backups.
5. First-run wizard configures business, administrator, branch, tax, receipt, license, devices.
6. Health check and optional training sale.

No Docker, Node.js, or PostgreSQL experience is required.

---

## 4. Configuration

| Setting | Location | Notes |
|---|---|---|
| API port, DB port, paths | Installer/config file | Validated at startup |
| Business/regional/tax settings | Database via first-run wizard | Editable |
| Currency | Business setting | Default MAD is seed data |
| Timezone/cutoff | Branch setting | Business day calculation |
| License | Local DB, encrypted token | Offline validation |
| Backups | Local admin UI | Encrypted, scheduled |
| Device registry | Local DB | Pairing codes, revocation |
| Printer routing | Station/device settings | Per station/terminal |

Secrets are DPAPI-protected and ACL-restricted. They are not stored in the Angular bundle.

---

## 5. Service management

- Windows services auto-start: PostgreSQL → API → device agent.
- Restart on failure with backoff.
- Local admin page shows service health, last backup, disk usage, license status, sync status.
- A service failure is visible in the POS with a clear message and support bundle path; it does not silently drop to offline mode.

---

## 6. Local network

- Server: static DHCP reservation recommended; document IP.
- POS/KDS/waiter devices on the same private LAN/VLAN.
- Guest Wi-Fi isolated from the POS VLAN.
- API exposed only on the private interface; PostgreSQL loopback only.
- TLS with local CA; devices onboard via QR and one-time pairing code.
- Firewall rule scoped to Private profile.
- No port forwarding from the internet.

### Device onboarding

1. Owner opens **Devices** and generates a pairing code/QR.
2. Device scans/enters the URL and code.
3. Device trusts the local CA (guided).
4. Device fingerprint is registered, a license slot is consumed, a device token is issued.
5. Owner can rename/revoke devices; revocation invalidates tokens.

---

## 7. Backups and recovery

- Nightly encrypted `pg_dump` plus pre-upgrade backup.
- Config and license backed up separately.
- Weekly restore verification (automated if resources allow, otherwise a checklist).
- Backup destination: local disk and an external/USB or network path; cloud optional.
- Restore wizard stops services, verifies checksum, restores, migrates if needed, runs health checks.
- Uninstall preserves data by default.

RPO target: 24 hours (WAL archiving optional later). RTO target: 4 hours.

---

## 8. Licensing

- Activation online or via offline activation file.
- Lifetime or annual license; signed token validated locally.
- No permanent cloud dependency.
- Grace and restricted policies apply as documented.
- Device/branch limit usage shown in the admin page.
- Renewal/replacement does not require reinstall.

---

## 9. Updates

- Signed update packages.
- Modes: auto within maintenance window, notify, manual.
- Mandatory pre-migration backup.
- Maintenance mode blocks new sales but allows closing open orders/cash.
- Failed update restores previous version and data.
- Update entitlement may differ from operational license.

---

## 10. Operations checklist

Daily:

- [ ] Cash session opened/closed per register.
- [ ] Printer paper/status checked.
- [ ] Sync status checked if hybrid.
- [ ] Backup success indicator green.

Weekly:

- [ ] Restore verification completed.
- [ ] Disk space and log rotation checked.
- [ ] License expiry/device usage reviewed.
- [ ] Windows updates scheduled outside service hours.

Monthly:

- [ ] Full restore drill (or documented automated result).
- [ ] User/role review.
- [ ] Audit log spot check.
- [ ] Hardware cleaning/inspection.

---

## 11. Limitations

- No centralized multi-branch reporting without hybrid sync.
- No remote supervision without hybrid.
- No automatic failover: if the branch server dies, terminals cannot sell until it is restored or a replacement is provisioned.
- Local physical security is the customer's responsibility.
- Support requires diagnostics export or remote assistance; no standing remote access.

---

## 12. Acceptance criteria

- [ ] Clean Windows VM install succeeds without manual commands.
- [ ] POS, KDS, and back office work over LAN with TLS.
- [ ] A full sale, preparation, payment, receipt, and cash close succeeds offline.
- [ ] Restart/power-loss recovery leaves no partial sale.
- [ ] Backup restores to a working system.
- [ ] Uninstall preserves data and reinstall recovers it.
- [ ] License activation works online and offline.
- [ ] Device limit and revocation behave correctly.
- [ ] Installer and diagnostics are understandable to a non-technical operator.
