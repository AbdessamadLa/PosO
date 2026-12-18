-- Coffee Shop Edition entitlement catalog.
-- This is global, read-only reference data; tenant data never lives here.

INSERT INTO "editions" (code, name, description, status, sort_order)
VALUES ('coffee-shop', 'Coffee Shop', 'Local coffee shop POS edition', 'active', 10)
ON CONFLICT (code) DO NOTHING;

INSERT INTO "modules" (code, name, description, status)
VALUES
  ('core', 'Core POS', 'Terminal access and shared primitives', 'active'),
  ('catalog', 'Catalog', 'Products and pricing', 'active'),
  ('inventory', 'Inventory', 'Stock balances and movements', 'active'),
  ('kitchen', 'Preparation', 'Kitchen and bar routing', 'active'),
  ('tables', 'Tables', 'Table sessions and waiter workflows', 'active'),
  ('payments', 'Payments', 'Checkout and payment methods', 'active'),
  ('reporting', 'Reporting', 'Daily sales and operations reports', 'active')
ON CONFLICT (code) DO NOTHING;

INSERT INTO "features" (key, name, description, kind, is_essential)
VALUES
  ('pos.access', 'POS access', 'Open the point-of-sale terminal', 'boolean', true),
  ('catalog.products', 'Product catalog', 'Use tenant-owned products and prices', 'boolean', true),
  ('inventory.basic', 'Basic inventory', 'Record stock movements and balances', 'boolean', false),
  ('kitchen.routes', 'Preparation routing', 'Route tickets to preparation stations', 'boolean', false),
  ('tables.service', 'Table service', 'Open and manage table sessions', 'boolean', false),
  ('payments.cash', 'Cash payments', 'Accept cash and recorded card tenders', 'boolean', true),
  ('reporting.basic', 'Basic reporting', 'Daily sales and product reports', 'boolean', false)
ON CONFLICT (key) DO NOTHING;

INSERT INTO "module_features" (id, module_code, feature_key)
VALUES
  ('f1000000-0000-7000-8000-000000000001', 'core', 'pos.access'),
  ('f1000000-0000-7000-8000-000000000002', 'catalog', 'catalog.products'),
  ('f1000000-0000-7000-8000-000000000003', 'inventory', 'inventory.basic'),
  ('f1000000-0000-7000-8000-000000000004', 'kitchen', 'kitchen.routes'),
  ('f1000000-0000-7000-8000-000000000005', 'tables', 'tables.service'),
  ('f1000000-0000-7000-8000-000000000006', 'payments', 'payments.cash'),
  ('f1000000-0000-7000-8000-000000000007', 'reporting', 'reporting.basic')
ON CONFLICT (module_code, feature_key) DO NOTHING;

INSERT INTO "edition_modules" (id, edition_code, module_code, included_by_default)
VALUES
  ('e1000000-0000-7000-8000-000000000001', 'coffee-shop', 'core', true),
  ('e1000000-0000-7000-8000-000000000002', 'coffee-shop', 'catalog', true),
  ('e1000000-0000-7000-8000-000000000003', 'coffee-shop', 'inventory', true),
  ('e1000000-0000-7000-8000-000000000004', 'coffee-shop', 'kitchen', true),
  ('e1000000-0000-7000-8000-000000000005', 'coffee-shop', 'tables', true),
  ('e1000000-0000-7000-8000-000000000006', 'coffee-shop', 'payments', true),
  ('e1000000-0000-7000-8000-000000000007', 'coffee-shop', 'reporting', true)
ON CONFLICT (edition_code, module_code) DO NOTHING;
