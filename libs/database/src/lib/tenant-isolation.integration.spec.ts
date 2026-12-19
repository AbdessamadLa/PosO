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
const orderA = '1d1d1d1d-1111-7111-8111-111111111111';
const orderB = '2e2e2e2e-2222-7222-8222-222222222222';
const saleA = '3f3f3f3f-1111-7111-8111-111111111111';
const saleB = '4a4a4a4a-2222-7222-8222-222222222222';
const saleLineA = '5b5b5b5b-1111-7111-8111-111111111111';
const saleLineB = '6c6c6c6c-2222-7222-8222-222222222222';
const paymentA = '7d7d7d7d-1111-7111-8111-111111111111';
const paymentB = '8e8e8e8e-2222-7222-8222-222222222222';
const locationA = '9f9f9f9f-1111-7111-8111-111111111111';
const locationB = 'afafafaf-2222-7222-8222-222222222222';
const movementA = 'bfbfbfbf-1111-7111-8111-111111111111';
const movementB = 'cfcfcfcf-2222-7222-8222-222222222222';
const receiptA = 'dfdfdfdf-1111-7111-8111-111111111111';
const receiptB = 'efefefef-2222-7222-8222-222222222222';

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
    `INSERT INTO orders (id, business_id, branch_id, status, total_cents, created_by)
     VALUES ($1, $2, $3, 'completed', 1500, $4),
            ($5, $6, $7, 'completed', 1700, $8)`,
    [orderA, businessA, branchA, userA, orderB, businessB, branchB, userB],
  );

  await client.query(
    `INSERT INTO sales
       (id, business_id, branch_id, order_id, sale_number, subtotal_cents, tax_cents,
        total_cents, idempotency_key, created_by)
     VALUES ($1, $2, $3, $4, 'SA-A-1', 1250, 250, 1500, 'idem-a', $5),
            ($6, $7, $8, $9, 'SB-1', 1417, 283, 1700, 'idem-b', $10)`,
    [
      saleA,
      businessA,
      branchA,
      orderA,
      userA,
      saleB,
      businessB,
      branchB,
      orderB,
      userB,
    ],
  );

  await client.query(
    `INSERT INTO sale_lines
       (id, business_id, sale_id, product_id, sku, name, quantity,
        unit_price_cents, tax_rate_bps, line_subtotal_cents, line_tax_cents, line_total_cents)
     VALUES ($1, $2, $3, $4, 'A-COFFEE', 'Coffee A', 1, 1500, 2000, 1250, 250, 1500),
            ($5, $6, $7, $8, 'B-COFFEE', 'Coffee B', 1, 1700, 2000, 1417, 283, 1700)`,
    [
      saleLineA,
      businessA,
      saleA,
      productA,
      saleLineB,
      businessB,
      saleB,
      productB,
    ],
  );

  await client.query(
    `INSERT INTO payments (id, business_id, sale_id, method, amount_cents, created_by)
     VALUES ($1, $2, $3, 'cash', 1500, $4), ($5, $6, $7, 'cash', 1700, $8)`,
    [paymentA, businessA, saleA, userA, paymentB, businessB, saleB, userB],
  );

  await client.query(
    `INSERT INTO stock_locations (id, business_id, branch_id, code, name)
      VALUES ($1, $2, $3, 'A-MAIN', 'Stock A'), ($4, $5, $6, 'B-MAIN', 'Stock B')`,
    [locationA, businessA, branchA, locationB, businessB, branchB],
  );

  await client.query(
    `INSERT INTO stock_balances (business_id, product_id, location_id, quantity_on_hand)
      VALUES ($1, $2, $3, 10), ($4, $5, $6, 20)`,
    [businessA, productA, locationA, businessB, productB, locationB],
  );

  await client.query(
    `INSERT INTO stock_movements
       (id, business_id, branch_id, location_id, product_id, sale_id, type,
        quantity_delta, quantity_after, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, 'sale', -1, 10, $7),
             ($8, $9, $10, $11, $12, $13, 'sale', -1, 20, $14)`,
    [
      movementA,
      businessA,
      branchA,
      locationA,
      productA,
      saleA,
      userA,
      movementB,
      businessB,
      branchB,
      locationB,
      productB,
      saleB,
      userB,
    ],
  );

  await client.query(
    `INSERT INTO receipts
       (id, business_id, branch_id, sale_id, receipt_number, subtotal_cents,
        tax_cents, total_cents, created_by, payload)
      VALUES
       ($1, $2, $3, $4, 'R-A-1', 1000, 200, 1200, $5, '{"kind":"sale"}'::jsonb),
       ($6, $7, $8, $9, 'R-B-1', 2000, 400, 2400, $10, '{"kind":"sale"}'::jsonb)`,
    [
      receiptA,
      businessA,
      branchA,
      saleA,
      userA,
      receiptB,
      businessB,
      branchB,
      saleB,
      userB,
    ],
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

    const orders = await client.query('SELECT id FROM orders');
    expect(orders.rows.map((row) => row.id)).toEqual([orderA]);

    const sales = await client.query('SELECT id FROM sales');
    expect(sales.rows.map((row) => row.id)).toEqual([saleA]);

    const saleLines = await client.query('SELECT id FROM sale_lines');
    expect(saleLines.rows.map((row) => row.id)).toEqual([saleLineA]);

    const payments = await client.query('SELECT id FROM payments');
    expect(payments.rows.map((row) => row.id)).toEqual([paymentA]);

    const locations = await client.query('SELECT id FROM stock_locations');
    expect(locations.rows.map((row) => row.id)).toEqual([locationA]);

    const balances = await client.query(
      'SELECT product_id FROM stock_balances',
    );
    expect(balances.rows.map((row) => row.product_id)).toEqual([productA]);

    const movements = await client.query('SELECT id FROM stock_movements');
    expect(movements.rows.map((row) => row.id)).toEqual([movementA]);

    const receipts = await client.query('SELECT id FROM receipts');
    expect(receipts.rows.map((row) => row.id)).toEqual([receiptA]);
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

  it('isolates order and sale rows by tenant context', async () => {
    await setTenant(businessA);

    await expect(
      client.query(
        `INSERT INTO orders (id, business_id, branch_id, total_cents, created_by)
         VALUES ($1, $2, $3, 100, $4)`,
        ['f1f1f1f1-1111-7111-8111-111111111111', businessB, branchB, userB],
      ),
    ).rejects.toMatchObject({ code: '42501' });

    await expect(
      client.query(
        `INSERT INTO sales
           (id, business_id, branch_id, order_id, sale_number, subtotal_cents, tax_cents,
            total_cents, idempotency_key, created_by)
         VALUES ($1, $2, $3, $4, 'SNEAK-SALE', 83, 17, 100, 'sneaky-idem', $5)`,
        [
          'f2f2f2f2-1111-7111-8111-111111111111',
          businessB,
          branchB,
          orderB,
          userB,
        ],
      ),
    ).rejects.toMatchObject({ code: '42501' });

    await expect(
      client.query(
        `INSERT INTO sale_lines
           (id, business_id, sale_id, product_id, sku, name, quantity,
            unit_price_cents, tax_rate_bps, line_subtotal_cents, line_tax_cents, line_total_cents)
         VALUES ($1, $2, $3, $4, 'SNEAKY', 'Sneaky', 1, 100, 0, 100, 0, 100)`,
        ['f3f3f3f3-1111-7111-8111-111111111111', businessB, saleB, productB],
      ),
    ).rejects.toMatchObject({ code: '42501' });

    await expect(
      client.query(
        `INSERT INTO payments (id, business_id, sale_id, method, amount_cents, created_by)
         VALUES ($1, $2, $3, 'cash', 100, $4)`,
        ['f4f4f4f4-1111-7111-8111-111111111111', businessB, saleB, userB],
      ),
    ).rejects.toMatchObject({ code: '42501' });

    const orderUpdate = await client.query(
      `UPDATE orders SET notes = 'hacked' WHERE id = $1`,
      [orderB],
    );
    expect(orderUpdate.rowCount).toBe(0);

    const orderDelete = await client.query(`DELETE FROM orders WHERE id = $1`, [
      orderB,
    ]);
    expect(orderDelete.rowCount).toBe(0);
  });

  it('isolates stock locations, balances, and movements by tenant context', async () => {
    await setTenant(businessA);

    await expect(
      client.query(
        `INSERT INTO stock_locations (id, business_id, branch_id, code, name)
         VALUES ($1, $2, $3, 'SNEAK', 'Sneaky Stock')`,
        ['d0d0d0d0-1111-7111-8111-111111111111', businessB, branchB],
      ),
    ).rejects.toMatchObject({ code: '42501' });

    await expect(
      client.query(
        `INSERT INTO stock_movements
           (id, business_id, branch_id, location_id, product_id, sale_id, type,
            quantity_delta, quantity_after, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, 'receipt', 1, 21, $7)`,
        [
          'e0e0e0e0-1111-7111-8111-111111111111',
          businessB,
          branchB,
          locationB,
          productB,
          saleB,
          userB,
        ],
      ),
    ).rejects.toMatchObject({ code: '42501' });

    await expect(
      client.query(
        `INSERT INTO receipts
           (id, business_id, branch_id, sale_id, receipt_number, subtotal_cents,
            tax_cents, total_cents, created_by, payload)
         VALUES ($1, $2, $3, $4, 'R-SNEAK', 1, 0, 1, $5, '{"kind":"sale"}'::jsonb)`,
        [
          'f0f0f0f0-1111-7111-8111-111111111111',
          businessB,
          branchB,
          saleB,
          userB,
        ],
      ),
    ).rejects.toMatchObject({ code: '42501' });

    const balanceUpdate = await client.query(
      `UPDATE stock_balances SET quantity_on_hand = 999
       WHERE business_id = $1 AND product_id = $2`,
      [businessB, productB],
    );
    expect(balanceUpdate.rowCount).toBe(0);

    await expect(
      client.query(`DELETE FROM stock_movements WHERE id = $1`, [movementB]),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('keeps stock movements append-only for the application role', async () => {
    await setTenant(businessA);

    await expect(
      client.query(
        `UPDATE stock_movements SET quantity_delta = 99 WHERE id = $1`,
        [movementA],
      ),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      client.query(`DELETE FROM stock_movements WHERE id = $1`, [movementA]),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('keeps receipts append-only for the application role', async () => {
    await setTenant(businessA);

    await expect(
      client.query(`UPDATE receipts SET total_cents = 999 WHERE id = $1`, [
        receiptA,
      ]),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      client.query(`DELETE FROM receipts WHERE id = $1`, [receiptA]),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('keeps sales, sale lines, and payments append-only for the application role', async () => {
    await setTenant(businessA);

    await expect(
      client.query(`UPDATE sales SET total_cents = 1 WHERE id = $1`, [saleA]),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      client.query(`DELETE FROM sales WHERE id = $1`, [saleA]),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      client.query(`UPDATE sale_lines SET quantity = 9 WHERE id = $1`, [
        saleLineA,
      ]),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      client.query(`UPDATE payments SET amount_cents = 1 WHERE id = $1`, [
        paymentA,
      ]),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('returns no rows when the tenant context is missing', async () => {
    await client.query('RESET app.business_id');

    const branches = await client.query('SELECT id FROM branches');
    expect(branches.rowCount).toBe(0);

    const businesses = await client.query('SELECT id FROM businesses');
    expect(businesses.rowCount).toBe(0);

    const products = await client.query('SELECT id FROM products');
    expect(products.rowCount).toBe(0);

    const orders = await client.query('SELECT id FROM orders');
    expect(orders.rowCount).toBe(0);

    const sales = await client.query('SELECT id FROM sales');
    expect(sales.rowCount).toBe(0);

    const saleLines = await client.query('SELECT id FROM sale_lines');
    expect(saleLines.rowCount).toBe(0);

    const payments = await client.query('SELECT id FROM payments');
    expect(payments.rowCount).toBe(0);

    const locations = await client.query('SELECT id FROM stock_locations');
    expect(locations.rowCount).toBe(0);

    const balances = await client.query(
      'SELECT product_id FROM stock_balances',
    );
    expect(balances.rowCount).toBe(0);

    const movements = await client.query('SELECT id FROM stock_movements');
    expect(movements.rowCount).toBe(0);

    const receipts = await client.query('SELECT id FROM receipts');
    expect(receipts.rowCount).toBe(0);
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
