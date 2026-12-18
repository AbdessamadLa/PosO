import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { Client } from 'pg';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const workspaceRoot = path.resolve(import.meta.dirname, '../../../../');
const migrationsDir = path.join(workspaceRoot, 'prisma', 'migrations');
const appRoleSqlPath = path.join(
  workspaceRoot,
  'prisma',
  'sql',
  'app-role.sql',
);

const businessA = '11111111-1111-7111-8111-111111111111';
const businessB = '22222222-2222-7222-8222-222222222222';
const branchA = 'aaaaaaaa-aaaa-7aaa-8aaa-aaaaaaaaaaaa';
const branchB = 'bbbbbbbb-bbbb-7bbb-8bbb-bbbbbbbbbbbb';
const userA = 'a1111111-1111-7111-8111-111111111111';
const userB = 'b2222222-2222-7222-8222-222222222222';
const licenseA = '1a111111-1111-7111-8111-111111111111';
const licenseB = '2b222222-2222-7222-8222-222222222222';
const auditA = 'a1a1a1a1-1111-7111-8111-111111111111';
const productA = 'c1c1c1c1-1111-7111-8111-111111111111';
const productB = 'd1d1d1d1-2222-7222-8222-222222222222';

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

  await client.query(await readFile(appRoleSqlPath, 'utf8'));
}

async function seedTwoTenants(): Promise<void> {
  await client.query(
    `INSERT INTO businesses (id, slug, name, country_code)
     VALUES ($1, 'tenant-a', 'Tenant A', 'MA'), ($2, 'tenant-b', 'Tenant B', 'MA')`,
    [businessA, businessB],
  );

  await client.query(
    `INSERT INTO branches (id, business_id, code, name)
     VALUES ($1, $2, 'A1', 'Branch A'), ($3, $4, 'B1', 'Branch B')`,
    [branchA, businessA, branchB, businessB],
  );

  await client.query(
    `INSERT INTO users (id, business_id, email_normalized, display_name)
     VALUES ($1, $2, 'owner@a.test', 'Owner A'), ($3, $4, 'owner@b.test', 'Owner B')`,
    [userA, businessA, userB, businessB],
  );

  await client.query(
    `INSERT INTO editions (code, name) VALUES ('coffee-shop', 'Coffee Shop')
     ON CONFLICT (code) DO NOTHING`,
  );

  await client.query(
    `INSERT INTO licenses
       (id, business_id, edition_code, license_type, status, valid_from, token_jti, token_kid, issued_at, source, purchased_modules)
     VALUES
       ($1, $2, 'coffee-shop', 'local_lifetime', 'active', now(), $3, 'kid-test', now(), 'vendor', '{}'),
       ($4, $5, 'coffee-shop', 'local_lifetime', 'active', now(), $6, 'kid-test', now(), 'vendor', '{}')`,
    [
      licenseA,
      businessA,
      '3c333333-3333-7333-8333-333333333333',
      licenseB,
      businessB,
      '4d444444-4444-7444-8444-444444444444',
    ],
  );

  await client.query(
    `INSERT INTO products (id, business_id, sku, name, price_cents)
     VALUES ($1, $2, 'A-COFFEE', 'Coffee A', 1500),
            ($3, $4, 'B-COFFEE', 'Coffee B', 1700)`,
    [productA, businessA, productB, businessB],
  );

  await client.query(
    `INSERT INTO audit_logs (id, business_id, action, entity_type, entity_id)
     VALUES ($1, $2, 'tenant.seeded', 'business', $2), ($3, $4, 'tenant.seeded', 'business', $4)`,
    [auditA, businessA, 'b1b1b1b1-1111-7111-8111-111111111111', businessB],
  );
}

async function setTenant(businessId: string): Promise<void> {
  await client.query(`SELECT set_config('app.business_id', $1, false)`, [
    businessId,
  ]);
}

beforeAll(async () => {
  container = await new PostgreSqlContainer('postgres:17-alpine').start();
  client = new Client({ connectionString: container.getConnectionUri() });
  await client.connect();

  await applyMigrations();
  await seedTwoTenants();

  await client.query('SET ROLE pos_app');
}, 180_000);

afterAll(async () => {
  await client?.end();
  await container?.stop();
}, 60_000);

describe('PostgreSQL tenant isolation', () => {
  it('shows only rows owned by the current tenant', async () => {
    await setTenant(businessA);

    const businesses = await client.query('SELECT id FROM businesses');
    expect(businesses.rows.map((row) => row.id)).toEqual([businessA]);

    const branches = await client.query('SELECT id FROM branches');
    expect(branches.rows.map((row) => row.id)).toEqual([branchA]);

    const users = await client.query('SELECT id FROM users');
    expect(users.rows.map((row) => row.id)).toEqual([userA]);

    const licenses = await client.query('SELECT id FROM licenses');
    expect(licenses.rows.map((row) => row.id)).toEqual([licenseA]);

    const products = await client.query('SELECT id FROM products');
    expect(products.rows.map((row) => row.id)).toEqual([productA]);
  });

  it('blocks inserts for another tenant', async () => {
    await setTenant(businessA);

    await expect(
      client.query(
        `INSERT INTO branches (id, business_id, code, name)
         VALUES ($1, $2, 'B2', 'Sneaky Branch')`,
        ['cccccccc-cccc-7ccc-8ccc-cccccccccccc', businessB],
      ),
    ).rejects.toMatchObject({ code: '42501' });

    await expect(
      client.query(
        `INSERT INTO users (id, business_id, email_normalized, display_name)
         VALUES ($1, $2, 'sneaky@b.test', 'Sneaky User')`,
        ['dddddddd-dddd-7ddd-8ddd-dddddddddddd', businessB],
      ),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('does not update or delete another tenant rows', async () => {
    await setTenant(businessA);

    const update = await client.query(
      `UPDATE branches SET name = 'hacked' WHERE id = $1`,
      [branchB],
    );
    expect(update.rowCount).toBe(0);

    const remove = await client.query(`DELETE FROM branches WHERE id = $1`, [
      branchB,
    ]);
    expect(remove.rowCount).toBe(0);

    const check = await client.query(
      `SELECT name FROM branches WHERE id = $1`,
      [branchB],
    );
    expect(check.rowCount).toBe(0);
  });

  it('isolates product rows by tenant context', async () => {
    await setTenant(businessA);

    await expect(
      client.query(
        `INSERT INTO products (id, business_id, sku, name, price_cents)
         VALUES ($1, $2, 'SNEAKY', 'Sneaky Product', 100)`,
        ['e1e1e1e1-1111-7111-8111-111111111111', businessB],
      ),
    ).rejects.toMatchObject({ code: '42501' });

    const update = await client.query(
      `UPDATE products SET name = 'hacked' WHERE id = $1`,
      [productB],
    );
    expect(update.rowCount).toBe(0);

    const remove = await client.query(`DELETE FROM products WHERE id = $1`, [
      productB,
    ]);
    expect(remove.rowCount).toBe(0);
  });

  it('returns no rows when the tenant context is missing', async () => {
    await client.query('RESET app.business_id');

    const branches = await client.query('SELECT id FROM branches');
    expect(branches.rowCount).toBe(0);

    const businesses = await client.query('SELECT id FROM businesses');
    expect(businesses.rowCount).toBe(0);

    const products = await client.query('SELECT id FROM products');
    expect(products.rowCount).toBe(0);
  });

  it('allows a writer to insert into its own tenant', async () => {
    await setTenant(businessA);

    const inserted = await client.query(
      `INSERT INTO branches (id, business_id, code, name)
       VALUES ($1, $2, 'A2', 'Branch A2')
       RETURNING id`,
      ['eeeeeeee-eeee-7eee-8eee-eeeeeeeeeeee', businessA],
    );

    expect(inserted.rowCount).toBe(1);
    expect(inserted.rows[0].id).toBe('eeeeeeee-eeee-7eee-8eee-eeeeeeeeeeee');
  });

  it('keeps audit logs append-only for the application role', async () => {
    await setTenant(businessA);

    await client.query(
      `INSERT INTO audit_logs (id, business_id, action, entity_type)
       VALUES ($1, $2, 'branch.created', 'branch')`,
      ['a2a2a2a2-2222-7222-8222-222222222222', businessA],
    );

    await expect(
      client.query(
        `UPDATE audit_logs SET action = 'tampered' WHERE business_id = $1`,
        [businessA],
      ),
    ).rejects.toMatchObject({ code: '42501' });

    await expect(
      client.query(`DELETE FROM audit_logs WHERE business_id = $1`, [
        businessA,
      ]),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('keeps global catalogs read-only for the application role', async () => {
    const editions = await client.query('SELECT code FROM editions');
    expect(editions.rows).toEqual([{ code: 'coffee-shop' }]);

    await expect(
      client.query(
        `INSERT INTO editions (code, name) VALUES ('minimarket', 'Minimarket')`,
      ),
    ).rejects.toMatchObject({ code: '42501' });
  });
});
