import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { hash } from '@node-rs/argon2';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { Client } from 'pg';
import type { AccessTokenPayload } from '../auth/token.service';
import { ProductsService } from './products.service';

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

const businessA = '1aa11111-1111-7111-8111-111111111111';
const businessB = '2bb22222-2222-7222-8222-222222222222';
const userA = 'a1111111-1111-7111-8111-111111111111';
const userB = 'b2222222-2222-7222-8222-222222222222';

let container: StartedPostgreSqlContainer;
let migrationClient: Client;
let prisma: PrismaClient;
let products: ProductsService;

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

async function seedTenant(
  businessId: string,
  slug: string,
  userId: string,
  email: string,
): Promise<void> {
  const passwordHash = await hash('ChangeMe123!');
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.business_id', ${businessId}, true)`;
    await tx.business.create({
      data: {
        id: businessId,
        slug,
        name: slug,
        legalName: slug,
        countryCode: 'MA',
        currencyCode: 'MAD',
        timezone: 'Africa/Casablanca',
        locale: 'fr',
        status: 'active',
      },
    });
    await tx.user.create({
      data: {
        id: userId,
        businessId,
        emailNormalized: email,
        displayName: 'Owner',
        passwordHash,
        status: 'active',
      },
    });
    await tx.license.create({
      data: {
        id: randomUUID(),
        businessId,
        editionCode: 'coffee-shop',
        licenseType: 'local_lifetime',
        status: 'active',
        validFrom: new Date(),
        tokenJti: randomUUID(),
        tokenKid: 'integration-test',
        issuedAt: new Date(),
        activatedAt: new Date(),
        source: 'integration-test',
      },
    });
  });
}

function authFor(businessId: string, userId: string): AccessTokenPayload {
  return { sub: userId, biz: businessId, sid: randomUUID(), typ: 'access' };
}

describe('ProductsService (integration)', () => {
  const ownerA = authFor(businessA, userA);
  const ownerB = authFor(businessB, userB);

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('pos_products_test')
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
    products = new ProductsService(prisma as never);

    await seedTenant(businessA, 'catalog-a', userA, 'owner@catalog-a.local');
    await seedTenant(businessB, 'catalog-b', userB, 'owner@catalog-b.local');
  }, 180_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    await migrationClient?.end();
    await container?.stop();
  });

  it('creates, lists, filters, updates, and deactivates products with audit records', async () => {
    const coffee = await products.createProduct(ownerA, {
      sku: 'coffee-01',
      name: 'Café Noir',
      priceCents: 1500,
      taxRateBps: 2000,
    });
    expect(coffee.sku).toBe('COFFEE-01');
    expect(coffee.currencyCode).toBe('MAD');

    const tea = await products.createProduct(ownerA, {
      sku: 'tea-01',
      name: 'Thé Vert',
      priceCents: 1200,
      isActive: false,
    });

    const active = await products.listProducts(businessA);
    expect(active.items.map((item) => item.sku)).toEqual(['COFFEE-01']);
    expect(active.total).toBe(1);

    const all = await products.listProducts(businessA, {
      includeInactive: true,
      search: 'vert',
    });
    expect(all.items.map((item) => item.id)).toEqual([tea.id]);
    expect(all.total).toBe(1);

    const updated = await products.updateProduct(ownerA, coffee.id, {
      name: 'Café Noir Grande',
      priceCents: 1800,
    });
    expect(updated.name).toBe('Café Noir Grande');

    const deactivated = await products.setProductStatus(ownerA, coffee.id, {
      isActive: false,
    });
    expect(deactivated.isActive).toBe(false);
    expect((await products.listProducts(businessA)).total).toBe(0);

    const audit = await prisma.auditLog.findMany({
      where: {
        businessId: businessA,
        entityType: 'product',
        entityId: coffee.id,
      },
      orderBy: { createdAt: 'asc' },
    });
    expect(audit).toHaveLength(3);
    expect(audit.map((entry) => entry.action)).toEqual(
      expect.arrayContaining([
        'product.created',
        'product.updated',
        'product.status_changed',
      ]),
    );
    const updateAudit = audit.find(
      (entry) => entry.action === 'product.updated',
    );
    expect(updateAudit?.before).toMatchObject({ priceCents: 1500 });
    expect(updateAudit?.after).toMatchObject({ priceCents: 1800 });
    expect(audit.every((entry) => entry.actorUserId === userA)).toBe(true);
  });

  it('keeps tenant data and SKUs isolated', async () => {
    const tenantProduct = await products.createProduct(ownerA, {
      sku: 'shared-sku',
      name: 'Tenant A Product',
      priceCents: 900,
    });

    await expect(
      products.createProduct(ownerA, {
        sku: 'SHARED-SKU',
        name: 'Duplicate',
        priceCents: 900,
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    await expect(
      products.updateProduct(ownerB, tenantProduct.id, { priceCents: 1 }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      products.setProductStatus(ownerB, tenantProduct.id, { isActive: false }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect((await products.listProducts(businessB)).total).toBe(0);
    expect(
      (await products.listProducts(businessA, { includeInactive: true })).total,
    ).toBe(3);
  });
});
