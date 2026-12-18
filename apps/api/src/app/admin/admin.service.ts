import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { PasswordService } from '../auth/password.service';
import type { AccessTokenPayload } from '../auth/token.service';
import { PrismaService } from '../prisma.service';
import { withTenantTransaction } from '../tenant-transaction';
import {
  AssignablePermissionKey,
  AssignRoleDto,
  CreateRoleDto,
  CreateUserDto,
  ListAuditLogsQueryDto,
  ListUsersQueryDto,
  ResetUserPasswordDto,
  UpdateRolePermissionsDto,
  UpdateUserDto,
  UpdateUserStatusDto,
} from './dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
  ) {}

  async listUsers(businessId: string, query: ListUsersQueryDto = {}) {
    return withTenantTransaction(this.prisma, { businessId }, async (tx) => {
      const search = query.search?.trim();
      const where: Prisma.UserWhereInput = {
        businessId,
        ...(search
          ? {
              OR: [
                { emailNormalized: { contains: search, mode: 'insensitive' } },
                { displayName: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      };

      const take = query.take ?? 50;
      const skip = query.skip ?? 0;
      const [users, total] = await Promise.all([
        tx.user.findMany({
          where,
          select: {
            id: true,
            emailNormalized: true,
            displayName: true,
            status: true,
            lastLoginAt: true,
            createdAt: true,
            userRoles: {
              select: {
                id: true,
                role: { select: { id: true, code: true, name: true } },
                branchId: true,
              },
            },
          },
          orderBy: { displayName: 'asc' },
          take,
          skip,
        }),
        tx.user.count({ where }),
      ]);

      return {
        items: users.map((user) => ({
          id: user.id,
          email: user.emailNormalized,
          displayName: user.displayName,
          status: user.status,
          lastLoginAt: user.lastLoginAt,
          createdAt: user.createdAt,
          roles: user.userRoles.map((assignment) => ({
            assignmentId: assignment.id,
            branchId: assignment.branchId,
            ...assignment.role,
          })),
        })),
        total,
        skip,
        take,
      };
    });
  }

  async createUser(auth: AccessTokenPayload, body: CreateUserDto) {
    const email = body.email.trim().toLowerCase();
    const passwordHash = await this.passwords.hashPassword(body.password);

    const user = await withTenantTransaction(
      this.prisma,
      { businessId: auth.biz },
      async (tx) => {
        const existing = await tx.user.findUnique({
          where: {
            businessId_emailNormalized: {
              businessId: auth.biz,
              emailNormalized: email,
            },
          },
        });
        if (existing) {
          throw new ConflictException('EMAIL_ALREADY_IN_USE');
        }

        if (body.roleId) {
          const role = await tx.role.findFirst({
            where: { businessId: auth.biz, id: body.roleId },
            select: { id: true },
          });
          if (!role) throw new BadRequestException('UNKNOWN_ROLE');
        }

        if (body.branchId) {
          const branch = await tx.branch.findFirst({
            where: { businessId: auth.biz, id: body.branchId },
            select: { id: true },
          });
          if (!branch) throw new BadRequestException('UNKNOWN_BRANCH');
        }

        const created = await tx.user.create({
          data: {
            id: randomUUID(),
            businessId: auth.biz,
            emailNormalized: email,
            displayName: body.displayName.trim(),
            passwordHash,
            status: 'invited',
          },
        });

        if (body.roleId) {
          await tx.userRole.create({
            data: {
              id: randomUUID(),
              businessId: auth.biz,
              userId: created.id,
              roleId: body.roleId,
              branchId: body.branchId ?? null,
            },
          });
        }

        if (body.branchId) {
          await tx.userBranchAccess.create({
            data: {
              id: randomUUID(),
              businessId: auth.biz,
              userId: created.id,
              branchId: body.branchId,
            },
          });
        }

        await this.audit(tx, {
          businessId: auth.biz,
          actorUserId: auth.sub,
          action: 'user.created',
          entityType: 'user',
          entityId: created.id,
          after: {
            email,
            displayName: created.displayName,
            roleId: body.roleId ?? null,
            branchId: body.branchId ?? null,
          },
        });

        return {
          id: created.id,
          email: created.emailNormalized,
          displayName: created.displayName,
          status: created.status,
          createdAt: created.createdAt,
        };
      },
    );

    return user;
  }

  async setUserStatus(
    auth: AccessTokenPayload,
    userId: string,
    body: UpdateUserStatusDto,
  ) {
    if (userId === auth.sub && body.status === 'suspended') {
      throw new ForbiddenException('CANNOT_SUSPEND_SELF');
    }

    return withTenantTransaction(
      this.prisma,
      { businessId: auth.biz },
      async (tx) => {
        const existing = await tx.user.findFirst({
          where: { businessId: auth.biz, id: userId },
          select: { id: true, status: true },
        });
        if (!existing) throw new NotFoundException('USER_NOT_FOUND');

        const updated = await tx.user.update({
          where: { businessId_id: { businessId: auth.biz, id: userId } },
          data: { status: body.status },
          select: { id: true, emailNormalized: true, status: true },
        });

        await this.audit(tx, {
          businessId: auth.biz,
          actorUserId: auth.sub,
          action: 'user.status_changed',
          entityType: 'user',
          entityId: userId,
          before: { status: existing.status },
          after: { status: updated.status },
        });

        return updated;
      },
    );
  }

  async resetUserPassword(
    auth: AccessTokenPayload,
    userId: string,
    body: ResetUserPasswordDto,
  ) {
    const passwordHash = await this.passwords.hashPassword(body.password);

    return withTenantTransaction(
      this.prisma,
      { businessId: auth.biz },
      async (tx) => {
        const user = await tx.user.findFirst({
          where: { businessId: auth.biz, id: userId },
          select: {
            id: true,
            emailNormalized: true,
            status: true,
            failedLoginCount: true,
            lockedUntil: true,
          },
        });
        if (!user) throw new NotFoundException('USER_NOT_FOUND');

        const updated = await tx.user.update({
          where: { businessId_id: { businessId: auth.biz, id: userId } },
          data: {
            passwordHash,
            pinHash: null,
            failedLoginCount: 0,
            lockedUntil: null,
          },
          select: { id: true, emailNormalized: true, status: true },
        });

        await tx.refreshToken.updateMany({
          where: { businessId: auth.biz, userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });

        await this.audit(tx, {
          businessId: auth.biz,
          actorUserId: auth.sub,
          action: 'user.password_reset',
          entityType: 'user',
          entityId: userId,
          before: {
            failedLoginCount: user.failedLoginCount,
            lockedUntil: user.lockedUntil?.toISOString() ?? null,
          },
          after: { passwordChanged: true },
        });

        return {
          id: updated.id,
          email: updated.emailNormalized,
          status: updated.status,
        };
      },
    );
  }

  async updateUser(
    auth: AccessTokenPayload,
    userId: string,
    body: UpdateUserDto,
  ) {
    const email = body.email.trim().toLowerCase();

    return withTenantTransaction(
      this.prisma,
      { businessId: auth.biz },
      async (tx) => {
        const existing = await tx.user.findFirst({
          where: { businessId: auth.biz, id: userId },
          select: {
            id: true,
            emailNormalized: true,
            displayName: true,
            status: true,
          },
        });
        if (!existing) throw new NotFoundException('USER_NOT_FOUND');

        const conflict = await tx.user.findFirst({
          where: {
            businessId: auth.biz,
            emailNormalized: email,
            id: { not: userId },
          },
          select: { id: true },
        });
        if (conflict) throw new ConflictException('EMAIL_ALREADY_IN_USE');

        const updated = await tx.user.update({
          where: { businessId_id: { businessId: auth.biz, id: userId } },
          data: {
            emailNormalized: email,
            displayName: body.displayName.trim(),
          },
          select: {
            id: true,
            emailNormalized: true,
            displayName: true,
            status: true,
          },
        });

        await this.audit(tx, {
          businessId: auth.biz,
          actorUserId: auth.sub,
          action: 'user.updated',
          entityType: 'user',
          entityId: userId,
          before: {
            email: existing.emailNormalized,
            displayName: existing.displayName,
          },
          after: { email, displayName: updated.displayName },
        });

        return {
          id: updated.id,
          email: updated.emailNormalized,
          displayName: updated.displayName,
          status: updated.status,
        };
      },
    );
  }

  async listAuditLogs(businessId: string, query: ListAuditLogsQueryDto = {}) {
    return withTenantTransaction(this.prisma, { businessId }, async (tx) => {
      const logs = await tx.auditLog.findMany({
        where: {
          businessId,
          ...(query.entityType ? { entityType: query.entityType } : {}),
          ...(query.entityId ? { entityId: query.entityId } : {}),
        },
        select: {
          id: true,
          action: true,
          entityType: true,
          entityId: true,
          actorUserId: true,
          before: true,
          after: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: query.take ?? 100,
      });
      return logs;
    });
  }

  async assignRole(
    auth: AccessTokenPayload,
    userId: string,
    body: AssignRoleDto,
  ) {
    return withTenantTransaction(
      this.prisma,
      { businessId: auth.biz },
      async (tx) => {
        const user = await tx.user.findFirst({
          where: { businessId: auth.biz, id: userId },
          select: { id: true },
        });
        if (!user) throw new NotFoundException('USER_NOT_FOUND');

        const role = await tx.role.findFirst({
          where: { businessId: auth.biz, id: body.roleId },
          select: { id: true, code: true },
        });
        if (!role) throw new BadRequestException('UNKNOWN_ROLE');

        if (body.branchId) {
          const branch = await tx.branch.findFirst({
            where: { businessId: auth.biz, id: body.branchId },
            select: { id: true },
          });
          if (!branch) throw new BadRequestException('UNKNOWN_BRANCH');
        }

        const existingAssignment = await tx.userRole.findFirst({
          where: {
            businessId: auth.biz,
            userId,
            roleId: body.roleId,
            branchId: body.branchId ?? null,
          },
          select: { id: true, branchId: true },
        });

        const assignment =
          existingAssignment ??
          (await tx.userRole.create({
            data: {
              id: randomUUID(),
              businessId: auth.biz,
              userId,
              roleId: body.roleId,
              branchId: body.branchId ?? null,
            },
          }));

        await this.audit(tx, {
          businessId: auth.biz,
          actorUserId: auth.sub,
          action: 'user.role_assigned',
          entityType: 'user',
          entityId: userId,
          after: {
            roleId: role.id,
            roleCode: role.code,
            branchId: body.branchId ?? null,
          },
        });

        return {
          assignmentId: assignment.id,
          userId,
          roleId: role.id,
          branchId: assignment.branchId,
        };
      },
    );
  }

  async removeRole(
    auth: AccessTokenPayload,
    userId: string,
    assignmentId: string,
  ) {
    return withTenantTransaction(
      this.prisma,
      { businessId: auth.biz },
      async (tx) => {
        const assignment = await tx.userRole.findFirst({
          where: {
            businessId: auth.biz,
            id: assignmentId,
            userId,
          },
          select: { id: true, roleId: true },
        });
        if (!assignment)
          throw new NotFoundException('ROLE_ASSIGNMENT_NOT_FOUND');

        await tx.userRole.delete({
          where: { id: assignmentId },
        });

        await this.audit(tx, {
          businessId: auth.biz,
          actorUserId: auth.sub,
          action: 'user.role_removed',
          entityType: 'user',
          entityId: userId,
          before: { assignmentId, roleId: assignment.roleId },
        });

        return { ok: true };
      },
    );
  }

  async listRoles(businessId: string) {
    return withTenantTransaction(this.prisma, { businessId }, async (tx) => {
      const roles = await tx.role.findMany({
        where: { businessId },
        select: {
          id: true,
          code: true,
          name: true,
          isSystem: true,
          rolePermissions: {
            select: { permissionKey: true },
            orderBy: { permissionKey: 'asc' },
          },
        },
        orderBy: { name: 'asc' },
      });

      return roles.map((role) => ({
        id: role.id,
        code: role.code,
        name: role.name,
        isSystem: role.isSystem,
        permissions: role.rolePermissions.map((entry) => entry.permissionKey),
      }));
    });
  }

  async createRole(auth: AccessTokenPayload, body: CreateRoleDto) {
    const code = body.code.trim().toLowerCase().replace(/\s+/g, '_');

    return withTenantTransaction(
      this.prisma,
      { businessId: auth.biz },
      async (tx) => {
        const existing = await tx.role.findUnique({
          where: {
            businessId_code: { businessId: auth.biz, code },
          },
        });
        if (existing) throw new ConflictException('ROLE_CODE_ALREADY_IN_USE');

        const permissions = body.permissions ?? [];
        for (const key of permissions) {
          const permission = await tx.permission.findUnique({
            where: { key },
            select: { key: true },
          });
          if (!permission) throw new BadRequestException('UNKNOWN_PERMISSION');
        }

        const role = await tx.role.create({
          data: {
            id: randomUUID(),
            businessId: auth.biz,
            code,
            name: body.name.trim(),
            isSystem: false,
          },
        });

        for (const key of permissions) {
          await tx.rolePermission.create({
            data: {
              id: randomUUID(),
              businessId: auth.biz,
              roleId: role.id,
              permissionKey: key,
            },
          });
        }

        await this.audit(tx, {
          businessId: auth.biz,
          actorUserId: auth.sub,
          action: 'role.created',
          entityType: 'role',
          entityId: role.id,
          after: { code, name: role.name, permissions },
        });

        return {
          id: role.id,
          code: role.code,
          name: role.name,
          isSystem: role.isSystem,
          permissions,
        };
      },
    );
  }

  async setRolePermissions(
    auth: AccessTokenPayload,
    roleId: string,
    body: UpdateRolePermissionsDto,
  ) {
    const requested = body.permissions ?? [];

    return withTenantTransaction(
      this.prisma,
      { businessId: auth.biz },
      async (tx) => {
        const role = await tx.role.findFirst({
          where: { businessId: auth.biz, id: roleId },
          select: { id: true, code: true, isSystem: true },
        });
        if (!role) throw new NotFoundException('ROLE_NOT_FOUND');
        if (role.isSystem)
          throw new ForbiddenException('SYSTEM_ROLE_IMMUTABLE');

        const before = await tx.rolePermission.findMany({
          where: { businessId: auth.biz, roleId },
          select: { permissionKey: true },
        });

        await tx.rolePermission.deleteMany({
          where: { businessId: auth.biz, roleId },
        });

        for (const key of requested as AssignablePermissionKey[]) {
          const permission = await tx.permission.findUnique({
            where: { key },
            select: { key: true },
          });
          if (!permission) throw new BadRequestException('UNKNOWN_PERMISSION');
          await tx.rolePermission.create({
            data: {
              id: randomUUID(),
              businessId: auth.biz,
              roleId,
              permissionKey: key,
            },
          });
        }

        await this.audit(tx, {
          businessId: auth.biz,
          actorUserId: auth.sub,
          action: 'role.permissions_changed',
          entityType: 'role',
          entityId: roleId,
          before: { permissions: before.map((entry) => entry.permissionKey) },
          after: { permissions: requested },
        });

        return {
          id: role.id,
          code: role.code,
          permissions: requested,
        };
      },
    );
  }

  private async audit(
    tx: Prisma.TransactionClient,
    input: {
      businessId: string;
      actorUserId: string;
      action: string;
      entityType: string;
      entityId: string;
      before?: Prisma.InputJsonValue;
      after?: Prisma.InputJsonValue;
    },
  ): Promise<void> {
    await tx.auditLog.create({
      data: {
        id: randomUUID(),
        businessId: input.businessId,
        actorUserId: input.actorUserId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        before: input.before,
        after: input.after,
      },
    });
  }
}
