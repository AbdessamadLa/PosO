import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { Client } from 'pg';
import type { AccessTokenPayload } from '../auth/token.service';
import { InventoryService } from '../inventory/inventory.service';
import { ReceiptService } from '../receipts/receipt.service';
import { SalesService } from './sales.service';

function findWorkspaceRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 8; i++) {
    if (existsSync(path.join(dir, 'prisma', 'migrations'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

const workspaceRoot = findWorkspaceRoot();
const migrationsDir = path.join(workspaceRoot, 'prisma', 'migrations');
const appRoleSqlPath = path.join(
  workspaceRoot,
  'prisma',
  'sql',
  'app-role.sql',
);

const businessA = '5aa55555-5555-7555-8555-555555555555';
const businessB = '6bb66666-6666-7666-8666-666666666666';
const branchA = '7cc77777-7777-7777-8777-777777777777';
const branchB = '8dd88888-8888-7888-8888-888888888888';
const userA = '9ee99999-9999-7999-8999-999999999999';
const userB = 'affaaaaa-aaaa-7aaa-8aaa-aaaaaaaaaaaa';
const productA = 'bffbbbbb-bbbb-7bbb-8bbb-bbbbbbbbbbbb';
const inactiveProductA = 'cffccccc-cccc-7ccc-8ccc-cccccccccccc';
const trackedProductA = 'dffddddd-dddd-7ddd-8ddd-dddddddddddd';
const locationA = 'effeeeee-eeee-7eee-8eee-eeeeeeeeeeee';

let container: StartedPostgreSqlContainer;
let migrationClient: Client;
let prisma: PrismaClient;
let sales: SalesService;
let inventory: InventoryService;
let receipts: ReceiptService;

async function applyMigrations(): Promise<void> {
  const entries = await readdir(migrationsDir, { withFileTypes: true });
  const names = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  for (const name of names) {
    await migrationClient.query(
      await readFile(path.join(migrationsDir, name, 'migration.sql'), 'utf8'),
    );
  }
  await migrationClient.query(await readFile(appRoleSqlPath, 'utf8'));
}

async function seedTenant(input: {
  businessId: string;
  slug: string;
  branchId: string;
  userId: string;
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.business_id', ${input.businessId}, true)`;
    await tx.business.create({
      data: {
        id: input.businessId,
        slug: input.slug,
        name: input.slug,
        legalName: input.slug,
        countryCode: 'MA',
        currencyCode: 'MAD',
        timezone: 'Africa/Casablanca',
        locale: 'fr',
        status: 'active',
      },
    });
    await tx.branch.create({
      data: {
        id: input.branchId,
        businessId: input.businessId,
        code: 'MAIN',
        name: 'Main branch',
        status: 'active',
      },
    });
    await tx.user.create({
      data: {
        id: input.userId,
        businessId: input.businessId,
        emailNormalized: `owner@${input.slug}.local`,
        displayName: 'Owner',
        status: 'active',
      },
    });
  });
}

function authFor(businessId: string, userId: string): AccessTokenPayload {
  return { sub: userId, biz: businessId, sid: randomUUID(), typ: 'access' };
}

describe('SalesService (integration)', () => {
  const ownerA = authFor(businessA, userA);
  const ownerB = authFor(businessB, userB);

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('pos_sales_test')
      .withUsername('postgres')
      .withPassword('postgres')
      .start();

    migrationClient = new Client({
      connectionString: container.getConnectionUri(),
    });
    await migrationClient.connect();
    await applyMigrations();

    prisma = new PrismaClient({
      datasources: { db: { url: container.getConnectionUri() } },
    });
    await prisma.$connect();
    inventory = new InventoryService(prisma as never);
    receipts = new ReceiptService(prisma as never);
    sales = new SalesService(prisma as never, inventory, receipts);

    await seedTenant({
      businessId: businessA,
      slug: 'sales-a',
      branchId: branchA,
      userId: userA,
    });
    await seedTenant({
      businessId: businessB,
      slug: 'sales-b',
      branchId: branchB,
      userId: userB,
    });

    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.business_id', ${businessA}, true)`;
      await tx.product.create({
        data: {
          id: productA,
          businessId: businessA,
          sku: 'COFFEE-01',
          name: 'Café Noir',
          priceCents: 1200,
          taxRateBps: 2000,
          isActive: true,
        },
      });
      await tx.product.create({
        data: {
          id: inactiveProductA,
          businessId: businessA,
          sku: 'OLD-01',
          name: 'Old product',
          priceCents: 500,
          isActive: false,
        },
      });
      await tx.product.create({
        data: {
          id: trackedProductA,
          businessId: businessA,
          sku: 'TRACKED-01',
          name: 'Tracked Coffee',
          priceCents: 1000,
          taxRateBps: 2000,
          isActive: true,
          trackInventory: true,
        },
      });
      await tx.stockLocation.create({
        data: {
          id: locationA,
          businessId: businessA,
          branchId: branchA,
          code: 'MAIN',
          name: 'Main storage',
          isActive: true,
        },
      });
    });
  }, 180_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    await migrationClient?.end();
    await container?.stop();
  });

  it('creates an order with server-resolved, tax-inclusive prices', async () => {
    const order = await sales.createOrder(ownerA, {
      orderType: 'counter',
      guestCount: 2,
      items: [{ productId: productA, quantity: 2 }],
    });

    expect(order.branchId).toBe(branchA);
    expect(order.subtotalCents).toBe(2000);
    expect(order.taxCents).toBe(400);
    expect(order.totalCents).toBe(2400);
    expect(order.items).toHaveLength(1);
    expect(order.items[0]).toMatchObject({
      productId: productA,
      sku: 'COFFEE-01',
      name: 'Café Noir',
      quantity: 2,
      unitPriceCents: 1200,
      taxRateBps: 2000,
      lineSubtotalCents: 2000,
      lineTaxCents: 400,
      lineTotalCents: 2400,
    });

    const audit = await prisma.auditLog.findFirst({
      where: {
        businessId: businessA,
        action: 'order.created',
        entityId: order.id,
      },
    });
    expect(audit?.actorUserId).toBe(userA);
  });

  it('rejects unavailable and cross-tenant products', async () => {
    await expect(
      sales.createOrder(ownerA, {
        items: [{ productId: inactiveProductA, quantity: 1 }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      sales.createOrder(ownerB, {
        items: [{ productId: productA, quantity: 1 }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('checks out into an immutable sale and is idempotent by key', async () => {
    const order = await sales.createOrder(ownerA, {
      items: [{ productId: productA, quantity: 1 }],
    });
    const checkout = {
      idempotencyKey: 'checkout-order-1',
      payments: [{ method: 'cash' as const, amountCents: 1200 }],
    };

    const sale = await sales.checkout(ownerA, order.id, checkout);
    expect(sale).toMatchObject({
      businessId: businessA,
      orderId: order.id,
      status: 'completed',
      subtotalCents: 1000,
      taxCents: 200,
      totalCents: 1200,
    });
    expect(sale.lines[0]).toMatchObject({
      sku: 'COFFEE-01',
      quantity: 1,
      lineTotalCents: 1200,
    });
    expect(sale.payments[0]).toMatchObject({
      method: 'cash',
      amountCents: 1200,
      createdBy: userA,
    });

    const receipt = await receipts.getBySale(businessA, sale.id);
    expect(receipt).toMatchObject({
      receiptNumber: sale.saleNumber,
      status: 'issued',
      totalCents: 1200,
      currencyCode: 'MAD',
    });
    expect(receipt.payload).toMatchObject({
      business: { name: 'sales-a' },
      branch: { name: 'Main branch' },
      lines: [{ sku: 'COFFEE-01', lineTotalCents: 1200 }],
      totals: { subtotalCents: 1000, taxCents: 200, totalCents: 1200 },
    });
    await expect(receipts.getBySale(businessB, sale.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );

    const repeated = await sales.checkout(ownerA, order.id, checkout);
    expect(repeated.id).toBe(sale.id);

    const completed = await sales.getOrder(businessA, order.id);
    expect(completed.status).toBe('completed');
    expect(completed.completedAt).not.toBeNull();
    expect(completed.sales).toHaveLength(1);

    const salesPage = await sales.listSales(businessA);
    expect(salesPage.total).toBe(1);

    const audit = await prisma.auditLog.findFirst({
      where: {
        businessId: businessA,
        action: 'sale.created',
        entityId: sale.id,
      },
    });
    expect(audit?.after).toMatchObject({ totalCents: 1200 });
  });

  it('rejects payment mismatches and reused idempotency keys', async () => {
    const order = await sales.createOrder(ownerA, {
      items: [{ productId: productA, quantity: 2 }],
    });

    await expect(
      sales.checkout(ownerA, order.id, {
        idempotencyKey: 'mismatch-key-1',
        payments: [{ method: 'cash', amountCents: 1000 }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const secondOrder = await sales.createOrder(ownerA, {
      items: [{ productId: productA, quantity: 1 }],
    });
    await expect(
      sales.checkout(ownerA, secondOrder.id, {
        idempotencyKey: 'checkout-order-1',
        payments: [{ method: 'cash', amountCents: 1200 }],
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('scopes orders and sales to the authenticated tenant', async () => {
    const order = await sales.createOrder(ownerA, {
      items: [{ productId: productA, quantity: 1 }],
    });
    await sales.checkout(ownerA, order.id, {
      idempotencyKey: 'tenant-scope-1',
      payments: [{ method: 'card', amountCents: 1200, reference: 'tx-1' }],
    });

    await expect(sales.getOrder(businessB, order.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(sales.getSale(businessB, order.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect((await sales.listSales(businessB)).total).toBe(0);
  });

  it('records receipts and consumes tracked stock on checkout', async () => {
    const adjustment = await inventory.adjustStock(ownerA, {
      productId: trackedProductA,
      locationId: locationA,
      quantityDelta: 5,
      reference: 'PO-1001',
    });
    expect(adjustment).toMatchObject({
      type: 'receipt',
      quantityDelta: 5,
      quantityAfter: 5,
      reference: 'PO-1001',
    });

    const order = await sales.createOrder(ownerA, {
      items: [{ productId: trackedProductA, quantity: 2 }],
    });
    const sale = await sales.checkout(ownerA, order.id, {
      idempotencyKey: 'stock-consumption-1',
      payments: [{ method: 'cash', amountCents: 2000 }],
    });

    const balance = await prisma.stockBalance.findUnique({
      where: {
        businessId_productId_locationId: {
          businessId: businessA,
          productId: trackedProductA,
          locationId: locationA,
        },
      },
    });
    expect(balance?.quantityOnHand).toBe(3);

    const movements = await inventory.listMovements(businessA, {
      productId: trackedProductA,
    });
    expect(movements.map((movement) => movement.type)).toContain('sale');
    expect(
      movements.find((movement) => movement.saleId === sale.id),
    ).toMatchObject({
      quantityDelta: -2,
      quantityAfter: 3,
    });
  });

  it('rejects checkout that would drive tracked stock negative', async () => {
    const order = await sales.createOrder(ownerA, {
      items: [{ productId: trackedProductA, quantity: 100 }],
    });

    await expect(
      sales.checkout(ownerA, order.id, {
        idempotencyKey: 'insufficient-stock-1',
        payments: [{ method: 'cash', amountCents: 100000 }],
      }),
    ).rejects.toMatchObject({ message: 'INSUFFICIENT_STOCK' });

    expect(
      await prisma.sale.count({
        where: {
          businessId: businessA,
          idempotencyKey: 'insufficient-stock-1',
        },
      }),
    ).toBe(0);
  });
});
