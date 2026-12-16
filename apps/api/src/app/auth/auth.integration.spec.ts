import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { PrismaClient } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import { hash } from '@node-rs/argon2';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { Client } from 'pg';
import { AuthService } from './auth.service';
import { PasswordService } from './password.service';
import { PermissionsService } from './permissions.service';
import { TokenService } from './token.service';

function findWorkspaceRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 8; i++) {
    if (existsSync(path.join(dir, 'prisma', 'migrations'))) {
      return dir;
    }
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

let container: StartedPostgreSqlContainer;
let migrationClient: Client;
let prisma: PrismaClient;
let service: AuthService;
let permissions: PermissionsService;

async function applyMigrations(): Promise<void> {
  const entries = await readdir(migrationsDir, { withFileTypes: true });
  const migrationNames = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  for (const migrationName of migrationNames) {
    const sql = await readFile(
      path.join(migrationsDir, migrationName, 'migration.sql'),
      'utf8',
    );
    await migrationClient.query(sql);
  }
}

async function seedWorkspace(): Promise<void> {
  const businessId = randomUUID();
  const branchId = randomUUID();
  const userId = randomUUID();
  const roleId = randomUUID();
  const passwordHash = await hash('ChangeMe123!', {
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  await migrationClient.query(
    `INSERT INTO permissions (key, description) VALUES ('orders.read', 'Read orders') ON CONFLICT (key) DO NOTHING`,
  );

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.business_id', ${businessId}, true)`;
    await tx.business.create({
      data: {
        id: businessId,
        slug: 'demo',
        name: 'Demo Cafe',
        legalName: 'Demo Cafe',
        countryCode: 'MA',
        currencyCode: 'MAD',
        timezone: 'Africa/Casablanca',
        locale: 'fr',
        status: 'active',
      },
    });
    await tx.branch.create({
      data: {
        id: branchId,
        businessId,
        code: 'MAIN',
        name: 'Main Branch',
        status: 'active',
      },
    });
    await tx.user.create({
      data: {
        id: userId,
        businessId,
        emailNormalized: 'owner@demo.local',
        displayName: 'Owner',
        passwordHash,
        status: 'active',
      },
    });
    await tx.role.create({
      data: {
        id: roleId,
        businessId,
        code: 'owner',
        name: 'Owner',
        isSystem: true,
      },
    });
    await tx.userRole.create({
      data: { id: randomUUID(), businessId, userId, roleId },
    });
    await tx.rolePermission.create({
      data: {
        id: randomUUID(),
        businessId,
        roleId,
        permissionKey: 'orders.read',
      },
    });
  });
}

describe('AuthService (integration)', () => {
  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('pos_auth_test')
      .withUsername('postgres')
      .withPassword('postgres')
      .start();

    migrationClient = new Client({
      connectionString: container.getConnectionUri(),
    });
    await migrationClient.connect();
    await applyMigrations();
    await migrationClient.query(await readFile(appRoleSqlPath, 'utf8'));

    prisma = new PrismaClient({
      datasources: { db: { url: container.getConnectionUri() } },
    });
    await prisma.$connect();

    service = new AuthService(
      prisma as never,
      new PasswordService(),
      new TokenService(
        new JwtService({
          secret: 'test-secret',
          signOptions: { expiresIn: '15m' },
        }),
      ),
    );
    permissions = new PermissionsService(prisma as never);

    await seedWorkspace();
  }, 120_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    await migrationClient?.end();
    await container?.stop();
  });

  it('logs in with workspace slug + email + password', async () => {
    const result = await service.login({
      workspaceSlug: 'demo',
      email: 'owner@demo.local',
      password: 'ChangeMe123!',
    });

    expect(result.tokenType).toBe('Bearer');
    expect(result.accessToken).toBeTruthy();
    expect(result.refreshToken).toContain('rt.');
    expect(result.user.email).toBe('owner@demo.local');
    expect(result.workspace.slug).toBe('demo');
  });

  it('rejects invalid credentials without leaking user existence', async () => {
    await expect(
      service.login({
        workspaceSlug: 'demo',
        email: 'owner@demo.local',
        password: 'wrong',
      }),
    ).rejects.toMatchObject({ message: 'INVALID_CREDENTIALS' });

    await expect(
      service.login({
        workspaceSlug: 'demo',
        email: 'missing@demo.local',
        password: 'wrong',
      }),
    ).rejects.toMatchObject({ message: 'INVALID_CREDENTIALS' });

    await expect(
      service.login({
        workspaceSlug: 'missing',
        email: 'owner@demo.local',
        password: 'wrong',
      }),
    ).rejects.toMatchObject({ message: 'INVALID_CREDENTIALS' });
  });

  it('returns current user for a valid access token', async () => {
    const login = await service.login({
      workspaceSlug: 'demo',
      email: 'owner@demo.local',
      password: 'ChangeMe123!',
    });

    const me = await service.me(login.accessToken);
    expect(me.user.email).toBe('owner@demo.local');
    expect(me.workspace.slug).toBe('demo');
  });

  it('rotates refresh token and rejects reuse of old token', async () => {
    const login = await service.login({
      workspaceSlug: 'demo',
      email: 'owner@demo.local',
      password: 'ChangeMe123!',
    });

    const refreshed = await service.refresh(login.refreshToken);
    expect(refreshed.refreshToken).not.toBe(login.refreshToken);
    expect(refreshed.accessToken).toBeTruthy();

    await expect(service.refresh(login.refreshToken)).rejects.toMatchObject({
      message: 'INVALID_REFRESH_TOKEN',
    });

    await expect(service.refresh(refreshed.refreshToken)).rejects.toMatchObject(
      {
        message: 'INVALID_REFRESH_TOKEN',
      },
    );
  });

  it('resolves permissions from roles inside the tenant scope', async () => {
    const login = await service.login({
      workspaceSlug: 'demo',
      email: 'owner@demo.local',
      password: 'ChangeMe123!',
    });

    await expect(
      permissions.listUserPermissions(login.user.businessId, login.user.id),
    ).resolves.toEqual(['orders.read']);
    await expect(
      permissions.hasAllPermissions(login.user.businessId, login.user.id, [
        'orders.read',
      ]),
    ).resolves.toBe(true);
    await expect(
      permissions.hasAllPermissions(login.user.businessId, login.user.id, [
        'orders.refund',
      ]),
    ).resolves.toBe(false);
  });

  it('logout revokes session refresh tokens', async () => {
    const login = await service.login({
      workspaceSlug: 'demo',
      email: 'owner@demo.local',
      password: 'ChangeMe123!',
    });

    await expect(service.logout(login.refreshToken)).resolves.toEqual({
      ok: true,
    });
    await expect(service.refresh(login.refreshToken)).rejects.toMatchObject({
      message: 'INVALID_REFRESH_TOKEN',
    });
  });
});
