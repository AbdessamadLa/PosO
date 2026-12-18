import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { ForbiddenException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { Client } from 'pg';
import { AuthService } from '../auth/auth.service';
import { PasswordService } from '../auth/password.service';
import { PinService } from '../auth/pin.service';
import { TokenService } from '../auth/token.service';
import { AdminService } from './admin.service';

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

let container: StartedPostgreSqlContainer;
let migrationClient: Client;
let prisma: PrismaClient;
let admin: AdminService;
let auth: AuthService;
let businessId: string;
let ownerUserId: string;
let managerRoleId: string;
let branchId: string;

async function applyMigrations(): Promise<void> {
  const entries = await readdir(migrationsDir, { withFileTypes: true });
  const names = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  for (const name of names) {
    const sql = await readFile(
      path.join(migrationsDir, name, 'migration.sql'),
      'utf8',
    );
    await migrationClient.query(sql);
  }
}

async function seedWorkspace(): Promise<void> {
  businessId = randomUUID();
  branchId = randomUUID();
  ownerUserId = randomUUID();
  managerRoleId = randomUUID();
  const ownerRoleId = randomUUID();
  const passwordHash = await new PasswordService().hashPassword('ChangeMe123!');

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.business_id', ${businessId}, true)`;
    await tx.business.create({
      data: {
        id: businessId,
        slug: 'admin-demo',
        name: 'Admin Demo',
        legalName: 'Admin Demo',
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
        name: 'Main',
        status: 'active',
      },
    });
    await tx.user.create({
      data: {
        id: ownerUserId,
        businessId,
        emailNormalized: 'owner@admin.local',
        displayName: 'Owner',
        passwordHash,
        status: 'active',
      },
    });
    await tx.role.create({
      data: {
        id: ownerRoleId,
        businessId,
        code: 'owner',
        name: 'Owner',
        isSystem: true,
      },
    });
    await tx.userRole.create({
      data: {
        id: randomUUID(),
        businessId,
        userId: ownerUserId,
        roleId: ownerRoleId,
      },
    });
    for (const key of ['users.manage', 'settings.manage']) {
      await tx.rolePermission.create({
        data: {
          id: randomUUID(),
          businessId,
          roleId: ownerRoleId,
          permissionKey: key,
        },
      });
    }
    await tx.role.create({
      data: {
        id: managerRoleId,
        businessId,
        code: 'manager',
        name: 'Manager',
        isSystem: false,
      },
    });
  });
}

async function ownerAuth() {
  const login = await auth.login({
    workspaceSlug: 'admin-demo',
    email: 'owner@admin.local',
    password: 'ChangeMe123!',
  });
  const payload = await new TokenService(
    new JwtService({ secret: 'test-secret' }),
  ).verifyAccessToken(login.accessToken);

  return payload;
}

describe('AdminService (integration)', () => {
  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('pos_admin_test')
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

    admin = new AdminService(prisma as never, new PasswordService());
    auth = new AuthService(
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

    await seedWorkspace();
  }, 120_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    await migrationClient?.end();
    await container?.stop();
  });

  it('creates a user with a role and branch access', async () => {
    const actor = await ownerAuth();
    const user = await admin.createUser(actor, {
      email: 'cashier@admin.local',
      displayName: 'Cashier',
      password: 'ChangeMe123!',
      roleId: managerRoleId,
      branchId,
    });

    expect(user.email).toBe('cashier@admin.local');
    expect(user.status).toBe('invited');

    const users = await admin.listUsers(businessId);
    const created = users.items.find((entry) => entry.id === user.id);
    expect(created?.roles).toEqual([
      expect.objectContaining({ id: managerRoleId, branchId }),
    ]);

    const audit = await prisma.auditLog.findFirst({
      where: { businessId, action: 'user.created', entityId: user.id },
    });
    expect(audit?.actorUserId).toBe(ownerUserId);
  });

  it('assigns/removes roles and updates status with audit records', async () => {
    const actor = await ownerAuth();
    const user = await admin.createUser(actor, {
      email: 'second@admin.local',
      displayName: 'Second',
      password: 'ChangeMe123!',
    });

    const assignment = await admin.assignRole(actor, user.id, {
      roleId: managerRoleId,
    });
    expect(assignment.userId).toBe(user.id);

    const updated = await admin.setUserStatus(actor, user.id, {
      status: 'active',
    });
    expect(updated.status).toBe('active');

    await expect(
      admin.removeRole(actor, user.id, assignment.assignmentId),
    ).resolves.toEqual({
      ok: true,
    });

    const actions = await prisma.auditLog.findMany({
      where: { businessId, entityId: user.id },
      select: { action: true },
    });
    expect(actions.map((entry) => entry.action)).toEqual(
      expect.arrayContaining([
        'user.created',
        'user.role_assigned',
        'user.status_changed',
        'user.role_removed',
      ]),
    );
  });

  it('creates roles and changes their permissions but protects system roles', async () => {
    const actor = await ownerAuth();
    const role = await admin.createRole(actor, {
      code: 'cashier',
      name: 'Cashier',
      permissions: ['orders.read', 'orders.create'],
    });

    const roles = await admin.listRoles(businessId);
    expect(roles.find((entry) => entry.id === role.id)?.permissions).toEqual([
      'orders.create',
      'orders.read',
    ]);

    await expect(
      admin.setRolePermissions(actor, role.id, {
        permissions: ['products.read'],
      }),
    ).resolves.toEqual({
      id: role.id,
      code: 'cashier',
      permissions: ['products.read'],
    });

    const ownerRole = roles.find((entry) => entry.code === 'owner');
    expect(ownerRole).toBeDefined();
    await expect(
      admin.setRolePermissions(actor, ownerRole?.id ?? '', { permissions: [] }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('resets a user password, revokes sessions, and writes an audit record', async () => {
    const actor = await ownerAuth();
    const user = await admin.createUser(actor, {
      email: 'reset@admin.local',
      displayName: 'Reset Me',
      password: 'ChangeMe123!',
    });
    await admin.setUserStatus(actor, user.id, { status: 'active' });

    const before = await auth.login({
      workspaceSlug: 'admin-demo',
      email: 'reset@admin.local',
      password: 'ChangeMe123!',
    });

    // Seed lockout state; reset should clear it as part of the operation.
    await migrationClient.query(
      `UPDATE users SET failed_login_count = 3, locked_until = now() + interval '10 minutes' WHERE id = $1`,
      [user.id],
    );

    const reset = await admin.resetUserPassword(actor, user.id, {
      password: 'ResetPass123!',
    });
    expect(reset).toMatchObject({
      id: user.id,
      email: 'reset@admin.local',
      status: 'active',
    });

    await expect(
      auth.login({
        workspaceSlug: 'admin-demo',
        email: 'reset@admin.local',
        password: 'ChangeMe123!',
      }),
    ).rejects.toMatchObject({ message: 'INVALID_CREDENTIALS' });

    await expect(
      auth.login({
        workspaceSlug: 'admin-demo',
        email: 'reset@admin.local',
        password: 'ResetPass123!',
      }),
    ).resolves.toMatchObject({ user: { email: 'reset@admin.local' } });

    await expect(auth.refresh(before.refreshToken)).rejects.toMatchObject({
      message: 'INVALID_REFRESH_TOKEN',
    });

    await auth.setPin({
      userId: user.id,
      businessId,
      currentPassword: 'ResetPass123!',
      pin: '5831',
    });
    await admin.resetUserPassword(actor, user.id, {
      password: 'ResetAgain123!',
    });
    await expect(
      auth.loginWithPin({
        workspaceSlug: 'admin-demo',
        email: 'reset@admin.local',
        pin: '5831',
      }),
    ).rejects.toMatchObject({ message: 'INVALID_CREDENTIALS' });

    const cleared = await migrationClient.query(
      `SELECT failed_login_count, locked_until FROM users WHERE id = $1`,
      [user.id],
    );
    expect(Number(cleared.rows[0].failed_login_count)).toBe(0);
    expect(cleared.rows[0].locked_until).toBeNull();

    const audit = await prisma.auditLog.findFirst({
      where: {
        businessId,
        action: 'user.password_reset',
        entityId: user.id,
      },
    });
    expect(audit?.actorUserId).toBe(ownerUserId);
  });

  it('updates user details with search, pagination, and audit history', async () => {
    const actor = await ownerAuth();
    const user = await admin.createUser(actor, {
      email: 'editme@admin.local',
      displayName: 'Edit Me',
      password: 'ChangeMe123!',
    });

    const updated = await admin.updateUser(actor, user.id, {
      email: 'edited@admin.local',
      displayName: 'Edited Name',
    });
    expect(updated).toMatchObject({
      id: user.id,
      email: 'edited@admin.local',
      displayName: 'Edited Name',
    });

    const page = await admin.listUsers(businessId, {
      search: 'edited@',
      skip: 0,
      take: 10,
    });
    expect(page.total).toBe(1);
    expect(page.items.map((entry) => entry.id)).toEqual([user.id]);

    const audit = await admin.listAuditLogs(businessId, {
      entityType: 'user',
      entityId: user.id,
      take: 10,
    });
    expect(audit.map((entry) => entry.action)).toEqual(
      expect.arrayContaining(['user.created', 'user.updated']),
    );
    expect(audit[0].createdAt).toBeDefined();
  });

  it('does not allow an actor to suspend themselves', async () => {
    const actor = await ownerAuth();
    await expect(
      admin.setUserStatus(actor, ownerUserId, { status: 'suspended' }),
    ).rejects.toMatchObject({ message: 'CANNOT_SUSPEND_SELF' });
  });
});
