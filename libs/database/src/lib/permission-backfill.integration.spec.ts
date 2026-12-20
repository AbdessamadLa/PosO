import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { Client } from 'pg';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const workspaceRoot = path.resolve(import.meta.dirname, '../../../../');
const migrationsDir = path.join(workspaceRoot, 'prisma', 'migrations');
const backfillSqlPath = path.join(
  migrationsDir,
  '20261220000000_backfill_inventory_permissions',
  'migration.sql',
);

const businessId = '11111111-1111-7111-8111-111111111111';
const roleId = 'aaaaaaaa-aaaa-7aaa-8aaa-aaaaaaaaaaaa';

let container: StartedPostgreSqlContainer;
let client: Client;

async function applyMigrations(): Promise<void> {
  const entries = await readdir(migrationsDir, { withFileTypes: true });
  const migrationNames = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  for (const name of migrationNames) {
    const sql = await readFile(
      path.join(migrationsDir, name, 'migration.sql'),
      'utf8',
    );
    await client.query(sql);
  }
}

async function seedLegacyWorkspace(): Promise<void> {
  await client.query(
    `INSERT INTO businesses (id, slug, name, country_code)
     VALUES ($1, 'legacy-workspace', 'Legacy Workspace', 'MA')`,
    [businessId],
  );
  await client.query(
    `INSERT INTO roles (id, business_id, code, name, is_system)
     VALUES ($1, $2, 'owner', 'Owner', TRUE)`,
    [roleId, businessId],
  );
  await client.query(
    `INSERT INTO role_permissions (id, business_id, role_id, permission_key)
     VALUES (gen_random_uuid(), $1, $2, 'orders.read')`,
    [businessId, roleId],
  );
}

beforeAll(async () => {
  container = await new PostgreSqlContainer('postgres:17-alpine').start();
  client = new Client({
    connectionString: container.getConnectionUri(),
  });
  await client.connect();
  await applyMigrations();
  await seedLegacyWorkspace();
}, 120_000);

afterAll(async () => {
  await client?.end();
  await container?.stop();
});

describe('inventory permission backfill migration', () => {
  it('restores missing system-role permissions and stays idempotent', async () => {
    const before = await client.query<{ permission_key: string }>(
      `SELECT permission_key FROM role_permissions
       WHERE business_id = $1 AND role_id = $2 ORDER BY permission_key`,
      [businessId, roleId],
    );
    expect(before.rows.map((row) => row.permission_key)).toEqual([
      'orders.read',
    ]);

    const backfillSql = await readFile(backfillSqlPath, 'utf8');
    await client.query(backfillSql);

    const after = await client.query<{ permission_key: string }>(
      `SELECT permission_key FROM role_permissions
       WHERE business_id = $1 AND role_id = $2 ORDER BY permission_key`,
      [businessId, roleId],
    );
    expect(after.rows.map((row) => row.permission_key)).toEqual([
      'inventory.manage',
      'inventory.read',
      'orders.read',
    ]);

    await client.query(backfillSql);
    const repeated = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM role_permissions
       WHERE business_id = $1 AND role_id = $2`,
      [businessId, roleId],
    );
    expect(repeated.rows[0].count).toBe('3');
  });
});
