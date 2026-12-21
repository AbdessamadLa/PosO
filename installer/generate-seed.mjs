import { hash } from '@node-rs/argon2';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? '.');
const outFile = path.join(
  root,
  'installer',
  'payload',
  'staged',
  'sql',
  'seed.sql',
);
const password = process.env.POS_INITIAL_PASSWORD ?? 'ChangeMe123!';

function stableUuid(label) {
  const digest = createHash('sha256').update(label).digest('hex');
  return [
    digest.slice(0, 8),
    digest.slice(8, 12),
    `4${digest.slice(13, 16)}`,
    `a${digest.slice(17, 20)}`,
    digest.slice(20, 32),
  ].join('-');
}

const businessId = stableUuid('pos-installer-business');
const branchId = stableUuid('pos-installer-branch');
const userId = stableUuid('pos-installer-user');
const roleId = stableUuid('pos-installer-role');
const licenseId = stableUuid('pos-installer-license');
const tokenJti = stableUuid('pos-installer-token-jti');

const permissions = [
  'orders.read',
  'orders.create',
  'orders.refund',
  'products.read',
  'products.manage',
  'inventory.read',
  'inventory.manage',
  'users.manage',
  'settings.manage',
];

const passwordHash = await hash(password, {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
});

const permissionRows = permissions
  .map(
    (key) =>
      `      INSERT INTO permissions (key, description)\n      VALUES ('${key}', '${key.replaceAll('.', ' ')}')\n      ON CONFLICT (key) DO NOTHING;`,
  )
  .join('\n');

const rolePermissionRows = permissions
  .map(
    (key) =>
      `      INSERT INTO role_permissions (id, business_id, role_id, permission_key)\n      VALUES ('${stableUuid(`rp-${key}`)}', '${businessId}', '${roleId}', '${key}')`,
  )
  .join('\n');

const sql = `DO $pos_installer_seed$
BEGIN
  IF EXISTS (SELECT 1 FROM businesses WHERE slug = 'pos-demo') THEN
    RAISE NOTICE 'Installer seed already applied; skipping';
    RETURN;
  END IF;

  PERFORM set_config('app.business_id', '${businessId}', true);

${permissionRows}

  INSERT INTO businesses (
    id, slug, name, legal_name, country_code, currency_code,
    timezone, locale, status
  ) VALUES (
    '${businessId}', 'pos-demo', 'Demo Business', 'Demo Business',
    'MA', 'MAD', 'Africa/Casablanca', 'fr', 'active'
  );

  INSERT INTO branches (id, business_id, code, name, timezone, status)
  VALUES ('${branchId}', '${businessId}', 'MAIN', 'Main Branch', 'Africa/Casablanca', 'active');

  INSERT INTO users (
    id, business_id, email_normalized, display_name, password_hash, status
  ) VALUES (
    '${userId}', '${businessId}', 'owner@pos.local', 'Owner', '${passwordHash}', 'active'
  );

  INSERT INTO roles (id, business_id, code, name, is_system)
  VALUES ('${roleId}', '${businessId}', 'owner', 'Owner', true);

  INSERT INTO user_roles (id, business_id, user_id, role_id)
  VALUES ('${stableUuid('user-role')}', '${businessId}', '${userId}', '${roleId}');

${rolePermissionRows};

  INSERT INTO user_branch_access (id, business_id, user_id, branch_id, can_manage)
  VALUES ('${stableUuid('branch-access')}', '${businessId}', '${userId}', '${branchId}', true);

  INSERT INTO licenses (
    id, business_id, edition_code, license_type, status, valid_from,
    grace_days, max_branches, max_devices, max_users, max_stations,
    max_registers, purchased_modules, token_jti, token_kid,
    issued_at, activated_at, source
  ) VALUES (
    '${licenseId}', '${businessId}', 'coffee-shop', 'local_lifetime', 'active', now(),
    0, 1, 1, 10, 4, 1, '{}', '${tokenJti}', 'local-installer',
    now(), now(), 'installer-seed'
  );
END
$pos_installer_seed$;
`;

mkdirSync(path.dirname(outFile), { recursive: true });
writeFileSync(outFile, sql, 'utf8');
console.log(`Wrote ${outFile}`);
