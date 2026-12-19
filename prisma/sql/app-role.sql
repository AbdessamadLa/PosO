-- Application role provisioning (run once per environment, after migrations).
--
-- Replace the placeholder credentials/LOGIN step in the deployment pipeline.
-- The API must connect as this role, never as the table owner or a superuser.
-- The role deliberately has no BYPASSRLS and no DDL rights.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pos_app') THEN
    CREATE ROLE pos_app NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO pos_app;

-- Global catalogs are read-only to tenants.
GRANT SELECT ON TABLE
  editions,
  modules,
  features,
  module_features,
  edition_modules,
  plans,
  plan_limits,
  permissions
TO pos_app;

-- Mutable tenant data.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  businesses,
  branches,
  business_settings,
  users,
  roles,
  role_permissions,
  user_roles,
  user_branch_access,
  refresh_tokens,
  devices,
  licenses,
  license_activations,
  licensed_devices,
  business_entitlements,
  feature_overrides,
  products,
  stock_locations,
  stock_balances,
  orders,
  order_items
TO pos_app;

-- Append-only tenant data.
GRANT SELECT, INSERT ON TABLE
  audit_logs,
  license_events,
  sales,
  sale_lines,
  payments,
  stock_movements,
  receipts
TO pos_app;

-- Pre-auth workspace lookup (SECURITY DEFINER, minimal fields only).
GRANT EXECUTE ON FUNCTION auth_resolve_workspace(text) TO pos_app;
