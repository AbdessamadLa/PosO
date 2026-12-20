import { BadRequestException } from '@nestjs/common';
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
import { ReportsService } from './reports.service';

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
const branchA = '3cc33333-3333-7333-8333-333333333333';
const branchB = '4dd44444-4444-7444-8444-444444444444';
const userA = '5ee55555-5555-7555-8555-555555555555';
const userB = '6ff66666-6666-7666-8666-666666666666';

let container: StartedPostgreSqlContainer;
let migrationClient: Client;
let prisma: PrismaClient;
let reports: ReportsService;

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
  timezone: string;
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
        timezone: input.timezone,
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

interface SeedSale {
  businessId: string;
  branchId: string;
  userId: string;
  saleNumber: string;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  createdAt: string;
  payments: Array<{ method: 'cash' | 'card'; amountCents: number }>;
}

async function seedSale(input: SeedSale): Promise<void> {
  const orderId = randomUUID();
  const saleId = randomUUID();
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.business_id', ${input.businessId}, true)`;
    await tx.order.create({
      data: {
        id: orderId,
        businessId: input.businessId,
        branchId: input.branchId,
        orderType: 'counter',
        status: 'completed',
        createdBy: input.userId,
        submittedAt: new Date(input.createdAt),
        completedAt: new Date(input.createdAt),
        subtotalCents: input.subtotalCents,
        taxCents: input.taxCents,
        totalCents: input.totalCents,
        currencyCode: 'MAD',
        createdAt: new Date(input.createdAt),
      },
    });
    await tx.sale.create({
      data: {
        id: saleId,
        businessId: input.businessId,
        branchId: input.branchId,
        orderId,
        saleNumber: input.saleNumber,
        status: 'completed',
        currencyCode: 'MAD',
        subtotalCents: input.subtotalCents,
        taxCents: input.taxCents,
        totalCents: input.totalCents,
        discountCents: 0,
        idempotencyKey: `checkout-${input.saleNumber}`,
        createdBy: input.userId,
        createdAt: new Date(input.createdAt),
      },
    });
    for (const payment of input.payments) {
      await tx.payment.create({
        data: {
          id: randomUUID(),
          businessId: input.businessId,
          saleId,
          method: payment.method,
          amountCents: payment.amountCents,
          createdBy: input.userId,
          createdAt: new Date(input.createdAt),
        },
      });
    }
  });
}

function authFor(businessId: string, userId: string): AccessTokenPayload {
  return { sub: userId, biz: businessId, sid: randomUUID(), typ: 'access' };
}

describe('ReportsService (integration)', () => {
  const ownerA = authFor(businessA, userA);
  const ownerB = authFor(businessB, userB);

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('pos_reports_test')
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
    reports = new ReportsService(prisma as never);

    await seedTenant({
      businessId: businessA,
      slug: 'reports-a',
      branchId: branchA,
      userId: userA,
      timezone: 'Etc/GMT-1',
    });
    await seedTenant({
      businessId: businessB,
      slug: 'reports-b',
      branchId: branchB,
      userId: userB,
      timezone: 'Etc/GMT-1',
    });

    // Fixed UTC+1 avoids tzdata-version drift in test images: 19 Dec local spans 18T23:00Z..19T23:00Z.
    await seedSale({
      businessId: businessA,
      branchId: branchA,
      userId: userA,
      saleNumber: 'SL-A-1',
      subtotalCents: 1000,
      taxCents: 200,
      totalCents: 1200,
      createdAt: '2026-12-18T23:15:00.000Z',
      payments: [{ method: 'cash', amountCents: 1200 }],
    });
    await seedSale({
      businessId: businessA,
      branchId: branchA,
      userId: userA,
      saleNumber: 'SL-A-2',
      subtotalCents: 2000,
      taxCents: 500,
      totalCents: 2500,
      createdAt: '2026-12-19T21:45:00.000Z',
      payments: [
        { method: 'cash', amountCents: 1000 },
        { method: 'card', amountCents: 1500 },
      ],
    });
    await seedSale({
      businessId: businessA,
      branchId: branchA,
      userId: userA,
      saleNumber: 'SL-A-NEXT',
      subtotalCents: 9000,
      taxCents: 999,
      totalCents: 9999,
      createdAt: '2026-12-19T23:15:00.000Z',
      payments: [{ method: 'cash', amountCents: 9999 }],
    });
    await seedSale({
      businessId: businessB,
      branchId: branchB,
      userId: userB,
      saleNumber: 'SL-B-1',
      subtotalCents: 4000,
      taxCents: 1000,
      totalCents: 5000,
      createdAt: '2026-12-19T10:00:00.000Z',
      payments: [{ method: 'card', amountCents: 5000 }],
    });
  }, 180_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    await migrationClient?.end();
    await container?.stop();
  });

  it('aggregates completed sales and payments for the business local day', async () => {
    const report = await reports.dailySales(ownerA, '2026-12-19');

    expect(report).toMatchObject({
      businessId: businessA,
      date: '2026-12-19',
      timezone: 'Etc/GMT-1',
      currencyCode: 'MAD',
      saleCount: 2,
      subtotalCents: 3000,
      taxCents: 700,
      totalCents: 3700,
      discountCents: 0,
      payments: [
        { method: 'card', count: 1, totalCents: 1500 },
        { method: 'cash', count: 2, totalCents: 2200 },
      ],
    });
  });

  it('never includes another tenant sales in the report', async () => {
    const report = await reports.dailySales(ownerB, '2026-12-19');

    expect(report.saleCount).toBe(1);
    expect(report.totalCents).toBe(5000);
    expect(report.payments).toEqual([
      { method: 'card', count: 1, totalCents: 5000 },
    ]);
  });

  it('rejects malformed report dates', async () => {
    await expect(
      reports.dailySales(ownerA, '19/12/2026'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      reports.dailySales(ownerA, '2026-13-01'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
