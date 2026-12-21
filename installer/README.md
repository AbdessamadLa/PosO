# Windows Installer Spike

This directory contains a **Phase 2 installer spike** for the local Windows stack. It compiles an Inno Setup installer that stages:

- portable Node.js runtime
- portable PostgreSQL 17 binaries
- WinSW service wrapper
- NestJS API build (`apps/api/dist`)
- Angular web/POS/kitchen static builds
- the Tauri POS desktop executable
- Prisma migrations and installer SQL scripts

## What this proves

- The installer payload can be staged reproducibly with SHA256-verified downloads.
- Inno Setup can compile a single Windows installer (`installer/output/pos-platform-setup.exe`).
- The staged install flow is scripted: initialize PostgreSQL data dir, apply migrations, apply grants, seed a demo workspace/license, install/start WinSW services.

## What this does NOT prove

- No clean Windows 11 VM install was executed by this spike.
- No reboot/startup validation was executed.
- No backup/restore/repair/uninstall validation was executed on a real install.
- No printer/cash drawer/scanner compatibility is claimed.
- No fiscal/legal/compliance claim is made.

## Build

From the repo root:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File installer/build-installer.ps1
```

Prerequisites on the build machine:

- Node.js + pnpm workspace dependencies
- Inno Setup 6 (`ISCC.exe`)
- Rust toolchain only if rebuilding the Tauri executable
- Internet access for first-time runtime payload downloads

The script downloads and verifies:

- Node `v24.24.0` win-x64 zip (SHA256 pinned in script)
- PostgreSQL `17.12-4` Windows binaries zip (SHA256 pinned in script)
- WinSW `v2.15.0` x64 executable (SHA256 pinned in script)

## Install behavior (spike)

- Installs files under `C:\Program Files\POS Platform` by default.
- Creates data/log dirs under `C:\ProgramData\POS Platform`.
- Initializes PostgreSQL on `127.0.0.1:5433` with local trust auth for the spike.
- Creates `pos_app` (NOLOGIN) and `pos_app_login` (LOGIN) roles.
- Applies Prisma migrations in order, then `prisma/sql/app-role.sql`.
- Seeds a demo workspace (`pos-demo`) and owner (`owner@pos.local` / `ChangeMe123!`) only when the workspace does not exist.
- Installs and starts `POSPostgreSQL` and `POSApi` WinSW services.

## Security/production gaps

- The installer writes a generated `DATABASE_URL` and `JWT_ACCESS_SECRET` to `config/installer.env` on the installed machine; production packaging must move secrets to a protected store/ACL flow.
- PostgreSQL is initialized with `-A trust` for local bootstrap simplicity; production must use SCRAM and hardened `pg_hba.conf`.
- The seeded owner password is a development default and must be changed during first-run setup.
- The installer does not yet provide first-run wizard, TLS/LAN onboarding, firewall rules, scheduled backup, repair, or signed binaries.
- Run and validate on a clean VM before any customer-facing claim.
