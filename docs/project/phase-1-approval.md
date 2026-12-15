# Phase 1 — Architecture Approval Record

**Date:** 2026-12-13  
**Status:** Approved  
**Decision owner:** Product owner  
**Prepared by:** Architecture/implementation agent  

---

## 1. Scope of approval

The product owner approved the Phase 0 design baseline:

- System architecture and module boundaries.
- Edition, module, feature, and limit model.
- Local, hybrid, and SaaS deployment model.
- Synchronization and outbox protocol.
- Database tenancy, money, stock, order, sale, payment, and transaction model.
- Licensing, grace, restricted-mode, and data-preservation policy.
- Security model, API conventions, Windows installation design, and Android/printer strategy.
- MVP-1 scope, acceptance scenario, roadmap, and risk register.

Approval authorizes Phase 2 (monorepo, foundation, and risk spikes). It does **not** authorize bypassing phase gates or making unverified hardware claims.

---

## 2. Confirmed decisions

| Topic | Decision |
|---|---|
| Launch market | Morocco |
| Currency and locale | MAD default; French, Arabic, and RTL are first-class |
| Tax | Configurable VAT and receipt fields for launch; e-invoicing/ICE integration deferred pending legal review |
| First sellable release | Windows 11, local, Coffee Shop Edition, single branch |
| Android | After the first sellable release (Phase 12), not part of MVP-1 |
| Cloud/sync | After MVP-1; architecture and contracts remain compatible |
| Restaurant/Minimarket | After MVP-1; entitlement packages, not forks |
| Windows installer | Inno Setup EXE + bundled PostgreSQL + WinSW services |
| Hardware available | None confirmed yet; no compatibility claims until real devices are tested |
| Brand | Working title only; commercial branding remains open |

Resolved product-owner decisions: D-01, D-02, D-05.  
Hardware risk remains open: D-04 — acquire at least one 58 mm printer, one 80 mm printer, and one Android POS/handheld before Phase 13. Cash drawer and scanner testing remain required for the hardware matrix.

---

## 3. Accepted compromises

- Shared-schema multi-tenancy with `business_id`, RLS, and composite FKs; dedicated databases remain a future enterprise option.
- Offline-capable signed license tokens mitigate but do not eliminate determined piracy.
- Recorded card payments ship before certified terminal integration.
- Windows 10 22H2 with ESU is a secondary best-effort target; Windows 11 is primary.
- Android offline mode captures orders, not card payments.
- E-invoicing is not a launch feature, but the schema preserves tax and document snapshots needed to add it.
- Installer and printer work are first-class product work, not afterthoughts.

---

## 4. Phase 2 authorization

Phase 2 may create:

- Git repository and ignore rules.
- Nx + pnpm workspace, strict TypeScript, lint/format, CI skeleton.
- NestJS API skeleton, Angular app skeletons, and shared library placeholders.
- Prisma baseline, first migration, tenant transaction wrapper, and RLS tests.
- Tauri and Inno Setup spikes; printer spike when hardware is available.
- Flutter skeleton and platform-channel spike.
- Test infrastructure and design-token/i18n/RTL skeleton.

Phase 2 must stop and report if the RLS, installer, or printer spike invalidates a core assumption.

---

## 5. Open items (not Phase 2 blockers)

| Item | Needed by | Owner |
|---|---|---|
| Brand name, logo, edition names | Before commercial release | Product owner |
| Code-signing certificate | Phase 11 | Product owner |
| Pilot customer candidates | Phase 11 | Product owner |
| Cloud provider and data region | Phase 17 | Product owner |
| Payment terminal vendors | Phase 10/13 | Product owner |
| Exact fiscal retention and invoice fields | Before regulated launch | Product owner + legal |
| Team size and target launch date | Phase 2 planning | Product owner |
| Real printer/Android/cash-drawer/scanner hardware | Phase 13 | Product owner |

---

## 6. Sign-off

> “I approve the architecture, MVP cut line, and documentation baseline, and authorize Phase 2 to begin under the phase gates and constraints in this record.”

Approved by: Product owner  
Recorded by: Architecture/implementation agent  
Date: 2026-12-13
