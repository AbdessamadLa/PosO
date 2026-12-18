import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { PrismaClient } from '@prisma/client';
import { hash } from '@node-rs/argon2';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { Client } from 'pg';
import { EntitlementService } from './entitlement.service';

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

const businessA = '3aa33333-3333-7333-8333-333333333333';
const businessB = '4bb44444-4444-7444-8444-444444444444';
const userA = 'c3333333-3333-7333-8333-333333333333';
const userB = 'd4444444-4444-7444-8444-444444444444';

let container: StartedPostgreSqlContainer;
let migrationClient: Client;
let prisma: PrismaClient;
let entitlements: EntitlementService;
let licenseBId: string;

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

async function seedBusiness(input: {
  businessId: string;
  slug: string;
  userId: string;
  validTo: Date | null;
  graceDays: number;
}): Promise<string> {
  const passwordHash = await hash('ChangeMe123!');
  const licenseId = randomUUID();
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
    await tx.user.create({
      data: {
        id: input.userId,
        businessId: input.businessId,
        emailNormalized: `owner@${input.slug}.local`,
        displayName: 'Owner',
        passwordHash,
        status: 'active',
      },
    });
    await tx.license.create({
      data: {
        id: licenseId,
        businessId: input.businessId,
        editionCode: 'coffee-shop',
        licenseType: input.validTo ? 'local_annual' : 'local_lifetime',
        status: 'active',
        validFrom: new Date('2026-01-01T00:00:00.000Z'),
        validTo: input.validTo,
        graceDays: input.graceDays,
        maxBranches: 1,
        maxDevices: 2,
        maxUsers: 10,
        maxStations: 4,
        maxRegisters: 1,
        purchasedModules: [],
        tokenJti: randomUUID(),
        tokenKid: 'integration-test',
        issuedAt: new Date('2026-01-01T00:00:00.000Z'),
        activatedAt: new Date('2026-01-01T00:00:00.000Z'),
        source: 'integration-test',
      },
    });
  });
  return licenseId;
}

describe('EntitlementService (integration)', () => {
  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('pos_entitlement_test')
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
    entitlements = new EntitlementService(prisma as never);

    await seedBusiness({
      businessId: businessA,
      slug: 'entitlement-a',
      userId: userA,
      validTo: null,
      graceDays: 0,
    });
    licenseBId = await seedBusiness({
      businessId: businessB,
      slug: 'entitlement-b',
      userId: userB,
      validTo: new Date('2026-06-01T00:00:00.000Z'),
      graceDays: 7,
    });
  }, 180_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    await migrationClient?.end();
    await container?.stop();
  });

  it('resolves and persists the Coffee Shop Edition snapshot', async () => {
    const snapshot = await entitlements.resolve(businessA);

    expect(snapshot).toMatchObject({
      businessId: businessA,
      editionCode: 'coffee-shop',
      status: 'active',
      writePolicy: 'full',
    });
    expect(snapshot.features).toEqual(
      expect.arrayContaining([
        'pos.access',
        'catalog.products',
        'inventory.basic',
        'kitchen.routes',
        'tables.service',
        'payments.cash',
        'reporting.basic',
      ]),
    );
    expect(snapshot.limits).toMatchObject({ branches: 1, devices: 2 });

    const stored = await prisma.businessEntitlement.findUnique({
      where: { businessId: businessA },
    });
    expect(stored?.features).toEqual(snapshot.features);
    expect(stored?.status).toBe('active');
  });

  it('applies overrides and invalidates the cache', async () => {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.business_id', ${businessA}, true)`;
      await tx.featureOverride.create({
        data: {
          id: randomUUID(),
          businessId: businessA,
          licenseId: (
            await tx.license.findFirstOrThrow({
              where: { businessId: businessA },
            })
          ).id,
          featureKey: 'catalog.products',
          mode: 'remove',
          reason: 'integration test',
        },
      });
    });

    const snapshot = await entitlements.resolve(businessA);
    expect(snapshot.features).not.toContain('catalog.products');
    await expect(
      entitlements.hasFeature(businessA, 'catalog.products'),
    ).resolves.toBe(false);
  });

  it('moves an expired license through grace into restricted mode', async () => {
    const inGrace = await entitlements.resolve(
      businessB,
      new Date('2026-06-05T00:00:00.000Z'),
    );
    expect(inGrace.status).toBe('grace');
    expect(inGrace.writePolicy).toBe('full');
    expect(inGrace.warnings).toContain('LICENSE_IN_GRACE');

    const restricted = await entitlements.resolve(
      businessB,
      new Date('2026-06-20T00:00:00.000Z'),
    );
    expect(restricted.status).toBe('restricted');
    expect(restricted.writePolicy).toBe('drain_only');
    expect(restricted.warnings).toContain('LICENSE_RESTRICTED');
    await expect(
      entitlements.hasFeature(businessB, 'pos.access'),
    ).resolves.toBe(false);

    const stored = await prisma.businessEntitlement.findUnique({
      where: { businessId: businessB },
    });
    expect(stored?.licenseId).toBe(licenseBId);
    expect(stored?.status).toBe('restricted');
  });
});
