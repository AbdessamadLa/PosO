-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "BusinessStatus" AS ENUM ('active', 'suspended', 'closed');

-- CreateEnum
CREATE TYPE "BranchStatus" AS ENUM ('active', 'inactive');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('invited', 'active', 'suspended');

-- CreateEnum
CREATE TYPE "DeviceStatus" AS ENUM ('pending', 'active', 'disabled', 'revoked');

-- CreateEnum
CREATE TYPE "LicenseType" AS ENUM ('local_lifetime', 'local_annual', 'saas');

-- CreateEnum
CREATE TYPE "LicenseStatus" AS ENUM ('active', 'grace', 'restricted', 'expired', 'revoked');

-- CreateEnum
CREATE TYPE "LicenseEventType" AS ENUM ('issued', 'activated', 'renewed', 'upgraded', 'downgraded', 'revoked', 'grace_started', 'expired', 'device_assigned', 'device_released');

-- CreateEnum
CREATE TYPE "FeatureOverrideMode" AS ENUM ('add', 'remove');

-- CreateTable
CREATE TABLE "businesses" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "legal_name" TEXT,
    "country_code" CHAR(2) NOT NULL,
    "currency_code" CHAR(3) NOT NULL DEFAULT 'MAD',
    "timezone" TEXT NOT NULL DEFAULT 'Africa/Casablanca',
    "locale" TEXT NOT NULL DEFAULT 'fr',
    "status" "BusinessStatus" NOT NULL DEFAULT 'active',
    "entitlement_version" INTEGER NOT NULL DEFAULT 1,
    "data_region" TEXT,
    "onboarded_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "businesses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "branches" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address_line1" TEXT,
    "city" TEXT,
    "postal_code" TEXT,
    "country_code" CHAR(2),
    "timezone" TEXT,
    "business_day_cutoff" TIME NOT NULL DEFAULT '04:00:00'::time,
    "status" "BranchStatus" NOT NULL DEFAULT 'active',
    "phone" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_settings" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updated_by" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "business_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "email_normalized" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "password_hash" TEXT,
    "pin_hash" TEXT,
    "status" "UserStatus" NOT NULL DEFAULT 'invited',
    "mfa_secret_enc" BYTEA,
    "failed_login_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ,
    "last_login_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "key" TEXT NOT NULL,
    "description" TEXT,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "permission_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "branch_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_branch_access" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "can_manage" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_branch_access_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "device_id" UUID,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "revoked_at" TIMESTAMPTZ,
    "replaced_by_id" UUID,
    "reuse_detected_at" TIMESTAMPTZ,
    "ip" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "devices" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "fingerprint_hash" TEXT NOT NULL,
    "app_version" TEXT,
    "status" "DeviceStatus" NOT NULL DEFAULT 'pending',
    "last_seen_at" TIMESTAMPTZ,
    "registered_by" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "business_id" UUID,
    "branch_id" UUID,
    "actor_user_id" UUID,
    "actor_platform_user_id" UUID,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID,
    "before" JSONB,
    "after" JSONB,
    "reason" TEXT,
    "ip" TEXT,
    "device_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "editions" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "editions_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "modules" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',

    CONSTRAINT "modules_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "features" (
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'boolean',
    "is_essential" BOOLEAN NOT NULL DEFAULT false,
    "deprecated_at" TIMESTAMPTZ,

    CONSTRAINT "features_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "module_features" (
    "id" UUID NOT NULL,
    "module_code" TEXT NOT NULL,
    "feature_key" TEXT NOT NULL,

    CONSTRAINT "module_features_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "edition_modules" (
    "id" UUID NOT NULL,
    "edition_code" TEXT NOT NULL,
    "module_code" TEXT NOT NULL,
    "included_by_default" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "edition_modules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plans" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "edition_code" TEXT NOT NULL,
    "billing_period" TEXT NOT NULL,
    "price" DECIMAL(19,4) NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'MAD',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_limits" (
    "id" UUID NOT NULL,
    "plan_code" TEXT NOT NULL,
    "limit_key" TEXT NOT NULL,
    "limit_value" INTEGER NOT NULL,

    CONSTRAINT "plan_limits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "licenses" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "edition_code" TEXT NOT NULL,
    "license_type" "LicenseType" NOT NULL,
    "status" "LicenseStatus" NOT NULL DEFAULT 'active',
    "valid_from" TIMESTAMPTZ NOT NULL,
    "valid_to" TIMESTAMPTZ,
    "grace_days" INTEGER NOT NULL DEFAULT 0,
    "max_branches" INTEGER,
    "max_devices" INTEGER,
    "max_users" INTEGER,
    "max_stations" INTEGER,
    "max_registers" INTEGER,
    "purchased_modules" TEXT[],
    "token_jti" UUID NOT NULL,
    "token_kid" TEXT NOT NULL,
    "signed_token_ref" TEXT,
    "issued_at" TIMESTAMPTZ NOT NULL,
    "activated_at" TIMESTAMPTZ,
    "revoked_at" TIMESTAMPTZ,
    "source" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "licenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "license_activations" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "license_id" UUID NOT NULL,
    "installation_id" TEXT NOT NULL,
    "device_fingerprint_hash" TEXT NOT NULL,
    "activation_type" TEXT NOT NULL,
    "activated_at" TIMESTAMPTZ NOT NULL,
    "last_validated_at" TIMESTAMPTZ,
    "status" TEXT NOT NULL,
    "deactivated_at" TIMESTAMPTZ,
    "deactivation_reason" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "license_activations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "licensed_devices" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "license_id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "slot_number" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "assigned_at" TIMESTAMPTZ NOT NULL,
    "released_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "licensed_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_entitlements" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "license_id" UUID NOT NULL,
    "entitlement_version" INTEGER NOT NULL,
    "edition_code" TEXT NOT NULL,
    "status" "LicenseStatus" NOT NULL,
    "write_policy" TEXT NOT NULL,
    "features" TEXT[],
    "limits" JSONB NOT NULL,
    "computed_at" TIMESTAMPTZ NOT NULL,
    "warnings" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "business_entitlements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feature_overrides" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "license_id" UUID NOT NULL,
    "feature_key" TEXT NOT NULL,
    "mode" "FeatureOverrideMode" NOT NULL,
    "reason" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ,
    "created_by" UUID,
    "revoked_at" TIMESTAMPTZ,
    "revoked_by" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feature_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "license_events" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "license_id" UUID NOT NULL,
    "event_type" "LicenseEventType" NOT NULL,
    "payload" JSONB NOT NULL,
    "actor" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "license_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "businesses_slug_key" ON "businesses"("slug");

-- CreateIndex
CREATE INDEX "branches_business_id_idx" ON "branches"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "branches_business_id_code_key" ON "branches"("business_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "branches_business_id_id_key" ON "branches"("business_id", "id");

-- CreateIndex
CREATE INDEX "business_settings_business_id_idx" ON "business_settings"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "business_settings_business_id_key_key" ON "business_settings"("business_id", "key");

-- CreateIndex
CREATE INDEX "users_business_id_idx" ON "users"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_business_id_email_normalized_key" ON "users"("business_id", "email_normalized");

-- CreateIndex
CREATE UNIQUE INDEX "users_business_id_id_key" ON "users"("business_id", "id");

-- CreateIndex
CREATE INDEX "roles_business_id_idx" ON "roles"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "roles_business_id_code_key" ON "roles"("business_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "roles_business_id_id_key" ON "roles"("business_id", "id");

-- CreateIndex
CREATE INDEX "role_permissions_business_id_idx" ON "role_permissions"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "role_permissions_business_id_role_id_permission_key_key" ON "role_permissions"("business_id", "role_id", "permission_key");

-- CreateIndex
CREATE INDEX "user_roles_business_id_user_id_idx" ON "user_roles"("business_id", "user_id");

-- CreateIndex
CREATE INDEX "user_roles_business_id_role_id_idx" ON "user_roles"("business_id", "role_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_roles_business_id_user_id_role_id_branch_id_key" ON "user_roles"("business_id", "user_id", "role_id", "branch_id");

-- CreateIndex
CREATE INDEX "user_branch_access_business_id_branch_id_idx" ON "user_branch_access"("business_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_branch_access_business_id_user_id_branch_id_key" ON "user_branch_access"("business_id", "user_id", "branch_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_business_id_user_id_idx" ON "refresh_tokens"("business_id", "user_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_business_id_session_id_idx" ON "refresh_tokens"("business_id", "session_id");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_business_id_token_hash_key" ON "refresh_tokens"("business_id", "token_hash");

-- CreateIndex
CREATE INDEX "devices_business_id_branch_id_idx" ON "devices"("business_id", "branch_id");

-- CreateIndex
CREATE INDEX "devices_business_id_fingerprint_hash_idx" ON "devices"("business_id", "fingerprint_hash");

-- CreateIndex
CREATE UNIQUE INDEX "devices_business_id_id_key" ON "devices"("business_id", "id");

-- CreateIndex
CREATE INDEX "audit_logs_business_id_entity_type_entity_id_created_at_idx" ON "audit_logs"("business_id", "entity_type", "entity_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_business_id_created_at_idx" ON "audit_logs"("business_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "module_features_module_code_feature_key_key" ON "module_features"("module_code", "feature_key");

-- CreateIndex
CREATE UNIQUE INDEX "edition_modules_edition_code_module_code_key" ON "edition_modules"("edition_code", "module_code");

-- CreateIndex
CREATE UNIQUE INDEX "plans_code_key" ON "plans"("code");

-- CreateIndex
CREATE UNIQUE INDEX "plan_limits_plan_code_limit_key_key" ON "plan_limits"("plan_code", "limit_key");

-- CreateIndex
CREATE UNIQUE INDEX "licenses_token_jti_key" ON "licenses"("token_jti");

-- CreateIndex
CREATE INDEX "licenses_business_id_status_idx" ON "licenses"("business_id", "status");

-- CreateIndex
CREATE INDEX "licenses_status_valid_to_idx" ON "licenses"("status", "valid_to");

-- CreateIndex
CREATE UNIQUE INDEX "licenses_business_id_id_key" ON "licenses"("business_id", "id");

-- CreateIndex
CREATE INDEX "license_activations_business_id_license_id_idx" ON "license_activations"("business_id", "license_id");

-- CreateIndex
CREATE INDEX "licensed_devices_business_id_device_id_idx" ON "licensed_devices"("business_id", "device_id");

-- CreateIndex
CREATE UNIQUE INDEX "licensed_devices_business_id_license_id_device_id_key" ON "licensed_devices"("business_id", "license_id", "device_id");

-- CreateIndex
CREATE UNIQUE INDEX "business_entitlements_business_id_key" ON "business_entitlements"("business_id");

-- CreateIndex
CREATE INDEX "business_entitlements_business_id_idx" ON "business_entitlements"("business_id");

-- CreateIndex
CREATE INDEX "feature_overrides_business_id_feature_key_idx" ON "feature_overrides"("business_id", "feature_key");

-- CreateIndex
CREATE INDEX "license_events_business_id_created_at_idx" ON "license_events"("business_id", "created_at");

-- AddForeignKey
ALTER TABLE "branches" ADD CONSTRAINT "branches_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_settings" ADD CONSTRAINT "business_settings_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roles" ADD CONSTRAINT "roles_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_business_id_role_id_fkey" FOREIGN KEY ("business_id", "role_id") REFERENCES "roles"("business_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_key_fkey" FOREIGN KEY ("permission_key") REFERENCES "permissions"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_business_id_user_id_fkey" FOREIGN KEY ("business_id", "user_id") REFERENCES "users"("business_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_business_id_role_id_fkey" FOREIGN KEY ("business_id", "role_id") REFERENCES "roles"("business_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_business_id_branch_id_fkey" FOREIGN KEY ("business_id", "branch_id") REFERENCES "branches"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_branch_access" ADD CONSTRAINT "user_branch_access_business_id_user_id_fkey" FOREIGN KEY ("business_id", "user_id") REFERENCES "users"("business_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_branch_access" ADD CONSTRAINT "user_branch_access_business_id_branch_id_fkey" FOREIGN KEY ("business_id", "branch_id") REFERENCES "branches"("business_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_business_id_user_id_fkey" FOREIGN KEY ("business_id", "user_id") REFERENCES "users"("business_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_business_id_device_id_fkey" FOREIGN KEY ("business_id", "device_id") REFERENCES "devices"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "devices" ADD CONSTRAINT "devices_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "devices" ADD CONSTRAINT "devices_business_id_branch_id_fkey" FOREIGN KEY ("business_id", "branch_id") REFERENCES "branches"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "module_features" ADD CONSTRAINT "module_features_module_code_fkey" FOREIGN KEY ("module_code") REFERENCES "modules"("code") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "module_features" ADD CONSTRAINT "module_features_feature_key_fkey" FOREIGN KEY ("feature_key") REFERENCES "features"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edition_modules" ADD CONSTRAINT "edition_modules_edition_code_fkey" FOREIGN KEY ("edition_code") REFERENCES "editions"("code") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edition_modules" ADD CONSTRAINT "edition_modules_module_code_fkey" FOREIGN KEY ("module_code") REFERENCES "modules"("code") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plans" ADD CONSTRAINT "plans_edition_code_fkey" FOREIGN KEY ("edition_code") REFERENCES "editions"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_limits" ADD CONSTRAINT "plan_limits_plan_code_fkey" FOREIGN KEY ("plan_code") REFERENCES "plans"("code") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "licenses" ADD CONSTRAINT "licenses_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "licenses" ADD CONSTRAINT "licenses_edition_code_fkey" FOREIGN KEY ("edition_code") REFERENCES "editions"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "license_activations" ADD CONSTRAINT "license_activations_business_id_license_id_fkey" FOREIGN KEY ("business_id", "license_id") REFERENCES "licenses"("business_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "licensed_devices" ADD CONSTRAINT "licensed_devices_business_id_license_id_fkey" FOREIGN KEY ("business_id", "license_id") REFERENCES "licenses"("business_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "licensed_devices" ADD CONSTRAINT "licensed_devices_business_id_device_id_fkey" FOREIGN KEY ("business_id", "device_id") REFERENCES "devices"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_entitlements" ADD CONSTRAINT "business_entitlements_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_entitlements" ADD CONSTRAINT "business_entitlements_business_id_license_id_fkey" FOREIGN KEY ("business_id", "license_id") REFERENCES "licenses"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feature_overrides" ADD CONSTRAINT "feature_overrides_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feature_overrides" ADD CONSTRAINT "feature_overrides_business_id_license_id_fkey" FOREIGN KEY ("business_id", "license_id") REFERENCES "licenses"("business_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "license_events" ADD CONSTRAINT "license_events_business_id_license_id_fkey" FOREIGN KEY ("business_id", "license_id") REFERENCES "licenses"("business_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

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
