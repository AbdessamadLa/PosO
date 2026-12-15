-- ---------------------------------------------------------------------------
-- Baseline integrity constraints, partial indexes, and RLS policies.
-- This file is appended to the generated Prisma migration.
-- ---------------------------------------------------------------------------

-- Baseline integrity constraints
-- ---------------------------------------------------------------------------

ALTER TABLE "businesses" ADD CONSTRAINT "businesses_locale_check" CHECK ("locale" IN ('fr', 'ar', 'en'));
ALTER TABLE "plans" ADD CONSTRAINT "plans_billing_period_check" CHECK ("billing_period" IN ('monthly', 'annual'));
ALTER TABLE "licenses" ADD CONSTRAINT "licenses_valid_range_check" CHECK ("valid_to" IS NULL OR "valid_to" > "valid_from");
ALTER TABLE "business_entitlements" ADD CONSTRAINT "business_entitlements_write_policy_check" CHECK ("write_policy" IN ('full', 'drain_only'));
ALTER TABLE "license_activations" ADD CONSTRAINT "license_activations_activation_type_check" CHECK ("activation_type" IN ('online', 'offline_challenge'));
ALTER TABLE "licensed_devices" ADD CONSTRAINT "licensed_devices_status_check" CHECK ("status" IN ('assigned', 'released', 'revoked'));

-- Partial unique indexes (Prisma cannot express these).
CREATE UNIQUE INDEX "licenses_current_business_uq" ON "licenses" ("business_id") WHERE "status" IN ('active', 'grace');
CREATE UNIQUE INDEX "devices_fingerprint_active_uq" ON "devices" ("business_id", "fingerprint_hash") WHERE "status" <> 'revoked';
CREATE UNIQUE INDEX "user_roles_business_scope_uq" ON "user_roles" ("business_id", "user_id", "role_id") WHERE "branch_id" IS NULL;
CREATE UNIQUE INDEX "user_roles_branch_scope_uq" ON "user_roles" ("business_id", "user_id", "role_id", "branch_id") WHERE "branch_id" IS NOT NULL;
CREATE UNIQUE INDEX "licensed_devices_assigned_slot_uq" ON "licensed_devices" ("license_id", "slot_number") WHERE "status" = 'assigned';

-- ---------------------------------------------------------------------------
-- Row-level security
--
-- app.business_id is set transaction-locally by the API before any tenant
-- query. current_setting(..., true) returns NULL when the context is missing,
-- so an unset transaction sees no tenant rows.
-- ---------------------------------------------------------------------------

ALTER TABLE "businesses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "businesses" FORCE ROW LEVEL SECURITY;
CREATE POLICY "businesses_tenant_isolation" ON "businesses"
  FOR ALL
  USING ("id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK ("id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "branches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "branches" FORCE ROW LEVEL SECURITY;
CREATE POLICY "branches_tenant_isolation" ON "branches"
  FOR ALL
  USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "business_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "business_settings" FORCE ROW LEVEL SECURITY;
CREATE POLICY "business_settings_tenant_isolation" ON "business_settings"
  FOR ALL
  USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "users" FORCE ROW LEVEL SECURITY;
CREATE POLICY "users_tenant_isolation" ON "users"
  FOR ALL
  USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "roles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "roles" FORCE ROW LEVEL SECURITY;
CREATE POLICY "roles_tenant_isolation" ON "roles"
  FOR ALL
  USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "role_permissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "role_permissions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "role_permissions_tenant_isolation" ON "role_permissions"
  FOR ALL
  USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "user_roles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_roles" FORCE ROW LEVEL SECURITY;
CREATE POLICY "user_roles_tenant_isolation" ON "user_roles"
  FOR ALL
  USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "user_branch_access" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_branch_access" FORCE ROW LEVEL SECURITY;
CREATE POLICY "user_branch_access_tenant_isolation" ON "user_branch_access"
  FOR ALL
  USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "refresh_tokens" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "refresh_tokens" FORCE ROW LEVEL SECURITY;
CREATE POLICY "refresh_tokens_tenant_isolation" ON "refresh_tokens"
  FOR ALL
  USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "devices" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "devices" FORCE ROW LEVEL SECURITY;
CREATE POLICY "devices_tenant_isolation" ON "devices"
  FOR ALL
  USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

-- Platform-wide audit events (business_id IS NULL) are intentionally invisible
-- to the tenant application role. They are written and read by the platform role.
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_logs" FORCE ROW LEVEL SECURITY;
CREATE POLICY "audit_logs_tenant_isolation" ON "audit_logs"
  FOR ALL
  USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "licenses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "licenses" FORCE ROW LEVEL SECURITY;
CREATE POLICY "licenses_tenant_isolation" ON "licenses"
  FOR ALL
  USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "license_activations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "license_activations" FORCE ROW LEVEL SECURITY;
CREATE POLICY "license_activations_tenant_isolation" ON "license_activations"
  FOR ALL
  USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "licensed_devices" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "licensed_devices" FORCE ROW LEVEL SECURITY;
CREATE POLICY "licensed_devices_tenant_isolation" ON "licensed_devices"
  FOR ALL
  USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "business_entitlements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "business_entitlements" FORCE ROW LEVEL SECURITY;
CREATE POLICY "business_entitlements_tenant_isolation" ON "business_entitlements"
  FOR ALL
  USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "feature_overrides" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "feature_overrides" FORCE ROW LEVEL SECURITY;
CREATE POLICY "feature_overrides_tenant_isolation" ON "feature_overrides"
  FOR ALL
  USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "license_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "license_events" FORCE ROW LEVEL SECURITY;
CREATE POLICY "license_events_tenant_isolation" ON "license_events"
  FOR ALL
  USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);
