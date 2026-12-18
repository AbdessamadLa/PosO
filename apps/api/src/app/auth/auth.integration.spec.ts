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
import { PinService } from './pin.service';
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
      new PinService(),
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

  it('locks account after repeated failed logins and resets on success', async () => {
    const businessId = (
      await migrationClient.query(
        `SELECT id FROM businesses WHERE slug = 'demo' LIMIT 1`,
      )
    ).rows[0].id as string;
    const userId = randomUUID();
    const passwordHash = await hash('LockMe123!', {
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });

    await migrationClient.query(
      `INSERT INTO users (id, business_id, email_normalized, display_name, password_hash, status)
       VALUES ($1, $2, $3, $4, $5, 'active')`,
      [userId, businessId, 'locktest@demo.local', 'Lock Test', passwordHash],
    );

    for (let i = 0; i < 9; i++) {
      await expect(
        service.login({
          workspaceSlug: 'demo',
          email: 'locktest@demo.local',
          password: 'wrong-password',
        }),
      ).rejects.toMatchObject({ message: 'INVALID_CREDENTIALS' });
    }

    const beforeThreshold = await migrationClient.query(
      `SELECT failed_login_count, locked_until FROM users WHERE id = $1`,
      [userId],
    );
    expect(Number(beforeThreshold.rows[0].failed_login_count)).toBe(9);
    expect(beforeThreshold.rows[0].locked_until).toBeNull();

    // 10th failed attempt crosses threshold: records lock, returns invalid credentials.
    await expect(
      service.login({
        workspaceSlug: 'demo',
        email: 'locktest@demo.local',
        password: 'wrong-password',
      }),
    ).rejects.toMatchObject({ message: 'INVALID_CREDENTIALS' });

    const locked = await migrationClient.query(
      `SELECT failed_login_count, locked_until FROM users WHERE id = $1`,
      [userId],
    );
    expect(Number(locked.rows[0].failed_login_count)).toBe(10);
    expect(locked.rows[0].locked_until).not.toBeNull();
    expect(new Date(locked.rows[0].locked_until).getTime()).toBeGreaterThan(
      Date.now(),
    );

    // While locked, even correct password is rejected.
    await expect(
      service.login({
        workspaceSlug: 'demo',
        email: 'locktest@demo.local',
        password: 'LockMe123!',
      }),
    ).rejects.toMatchObject({ message: 'ACCOUNT_LOCKED' });

    // Expire lock window; successful login resets counters.
    await migrationClient.query(
      `UPDATE users SET locked_until = now() - interval '1 minute' WHERE id = $1`,
      [userId],
    );

    const success = await service.login({
      workspaceSlug: 'demo',
      email: 'locktest@demo.local',
      password: 'LockMe123!',
    });
    expect(success.user.email).toBe('locktest@demo.local');

    const reset = await migrationClient.query(
      `SELECT failed_login_count, locked_until, last_login_at FROM users WHERE id = $1`,
      [userId],
    );
    expect(Number(reset.rows[0].failed_login_count)).toBe(0);
    expect(reset.rows[0].locked_until).toBeNull();
    expect(reset.rows[0].last_login_at).not.toBeNull();
  });

  it('clears an expired lock window instead of re-locking immediately', async () => {
    const businessId = (
      await migrationClient.query(
        `SELECT id FROM businesses WHERE slug = 'demo' LIMIT 1`,
      )
    ).rows[0].id as string;
    const userId = randomUUID();
    const passwordHash = await hash('LockMe123!', {
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });

    await migrationClient.query(
      `INSERT INTO users (id, business_id, email_normalized, display_name, password_hash, status, failed_login_count, locked_until)
       VALUES ($1, $2, $3, $4, $5, 'active', 10, now() - interval '1 minute')`,
      [
        userId,
        businessId,
        'lock-expired@demo.local',
        'Lock Expired',
        passwordHash,
      ],
    );

    // Expired lock: wrong password should count as a fresh attempt, not re-lock.
    await expect(
      service.login({
        workspaceSlug: 'demo',
        email: 'lock-expired@demo.local',
        password: 'wrong-password',
      }),
    ).rejects.toMatchObject({ message: 'INVALID_CREDENTIALS' });

    const after = await migrationClient.query(
      `SELECT failed_login_count, locked_until FROM users WHERE id = $1`,
      [userId],
    );
    expect(Number(after.rows[0].failed_login_count)).toBe(1);
    expect(after.rows[0].locked_until).toBeNull();
  });

  it('changes password, revokes other sessions, and keeps current session', async () => {
    const businessId = (
      await migrationClient.query(
        `SELECT id FROM businesses WHERE slug = 'demo' LIMIT 1`,
      )
    ).rows[0].id as string;
    const userId = randomUUID();
    const passwordHash = await hash('OldPass123!', {
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });

    await migrationClient.query(
      `INSERT INTO users (id, business_id, email_normalized, display_name, password_hash, status)
       VALUES ($1, $2, $3, $4, $5, 'active')`,
      [userId, businessId, 'changepw@demo.local', 'Change PW', passwordHash],
    );

    const sessionA = await service.login({
      workspaceSlug: 'demo',
      email: 'changepw@demo.local',
      password: 'OldPass123!',
    });
    const sessionB = await service.login({
      workspaceSlug: 'demo',
      email: 'changepw@demo.local',
      password: 'OldPass123!',
    });

    const sessionAId = sessionA.refreshToken.split('.')[2];

    await expect(
      service.changePassword({
        userId,
        businessId,
        sessionId: sessionAId,
        currentPassword: 'wrong',
        newPassword: 'NewPass123!',
      }),
    ).rejects.toMatchObject({ message: 'INVALID_CREDENTIALS' });

    await expect(
      service.changePassword({
        userId,
        businessId,
        sessionId: sessionAId,
        currentPassword: 'OldPass123!',
        newPassword: 'short',
      }),
    ).rejects.toMatchObject({ message: 'INVALID_PASSWORD' });

    await expect(
      service.changePassword({
        userId,
        businessId,
        sessionId: sessionAId,
        currentPassword: 'OldPass123!',
        newPassword: 'NewPass123!',
      }),
    ).resolves.toEqual({ ok: true });

    // Old password no longer works.
    await expect(
      service.login({
        workspaceSlug: 'demo',
        email: 'changepw@demo.local',
        password: 'OldPass123!',
      }),
    ).rejects.toMatchObject({ message: 'INVALID_CREDENTIALS' });

    // New password works.
    const sessionC = await service.login({
      workspaceSlug: 'demo',
      email: 'changepw@demo.local',
      password: 'NewPass123!',
    });
    expect(sessionC.user.email).toBe('changepw@demo.local');

    // Other session revoked.
    await expect(service.refresh(sessionB.refreshToken)).rejects.toMatchObject({
      message: 'INVALID_REFRESH_TOKEN',
    });

    // Current session still refreshable.
    const refreshedA = await service.refresh(sessionA.refreshToken);
    expect(refreshedA.accessToken).toEqual(expect.any(String));
  });

  it('sets a PIN, logs in with it, and clears it', async () => {
    const businessId = (
      await migrationClient.query(
        `SELECT id FROM businesses WHERE slug = 'demo' LIMIT 1`,
      )
    ).rows[0].id as string;
    const userId = randomUUID();
    const passwordHash = await hash('PinUser123!', {
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });

    await migrationClient.query(
      `INSERT INTO users (id, business_id, email_normalized, display_name, password_hash, status)
       VALUES ($1, $2, $3, $4, $5, 'active')`,
      [userId, businessId, 'pin@demo.local', 'Pin User', passwordHash],
    );

    await expect(
      service.loginWithPin({
        workspaceSlug: 'demo',
        email: 'pin@demo.local',
        pin: '4821',
      }),
    ).rejects.toMatchObject({ message: 'INVALID_CREDENTIALS' });

    const session = await service.login({
      workspaceSlug: 'demo',
      email: 'pin@demo.local',
      password: 'PinUser123!',
    });

    await expect(
      service.setPin({
        userId,
        businessId,
        currentPassword: 'PinUser123!',
        pin: '123',
      }),
    ).rejects.toMatchObject({ message: 'INVALID_PIN' });

    await expect(
      service.setPin({
        userId,
        businessId,
        currentPassword: 'PinUser123!',
        pin: '4821',
      }),
    ).resolves.toEqual({ ok: true });

    await expect(
      service.loginWithPin({
        workspaceSlug: 'demo',
        email: 'pin@demo.local',
        pin: '0000',
      }),
    ).rejects.toMatchObject({ message: 'INVALID_CREDENTIALS' });

    await expect(
      service.loginWithPin({
        workspaceSlug: 'demo',
        email: 'pin@demo.local',
        pin: '4821',
      }),
    ).resolves.toMatchObject({ user: { email: 'pin@demo.local' } });

    await expect(
      service.clearPin({
        userId,
        businessId,
        currentPassword: 'PinUser123!',
      }),
    ).resolves.toEqual({ ok: true });

    await expect(
      service.loginWithPin({
        workspaceSlug: 'demo',
        email: 'pin@demo.local',
        pin: '4821',
      }),
    ).rejects.toMatchObject({ message: 'INVALID_CREDENTIALS' });

    await expect(service.refresh(session.refreshToken)).resolves.toMatchObject({
      accessToken: expect.any(String),
    });
  });
});
