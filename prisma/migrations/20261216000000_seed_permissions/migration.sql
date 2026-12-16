-- Global permission catalog. Tenants can only assign these keys through
-- role_permissions; feature entitlements are enforced separately.
INSERT INTO permissions (key, description)
VALUES
  ('orders.read', 'Read orders'),
  ('orders.create', 'Create orders'),
  ('orders.refund', 'Refund orders'),
  ('products.read', 'Read products'),
  ('products.manage', 'Manage products'),
  ('users.manage', 'Manage users and roles'),
  ('settings.manage', 'Manage business settings')
ON CONFLICT (key) DO NOTHING;
