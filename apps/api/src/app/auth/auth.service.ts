import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma.service';
import { withTenantTransaction } from '../tenant-transaction';
import { PasswordService } from './password.service';
import { PinService } from './pin.service';
import { TokenService } from './token.service';

const INVALID_CREDENTIALS = 'INVALID_CREDENTIALS';
const MAX_FAILED_ATTEMPTS = 10;
const LOCK_MINUTES = 15;
const ACCESS_TOKEN_EXPIRES_IN_SECONDS = 15 * 60;
const REFRESH_TOKEN_DAYS = 30;

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresInSeconds: number;
}

export interface AuthUser {
  id: string;
  businessId: string;
  email: string;
  displayName: string;
  status: string;
}

export interface LoginInput {
  workspaceSlug: string;
  email: string;
  password: string;
}

export interface AuthResult extends AuthTokens {
  user: AuthUser;
  workspace: { id: string; slug: string; name: string };
}

interface WorkspaceRow {
  business_id: string;
  slug: string;
  name: string;
  status: string;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normalizeSlug(slug: string): string {
  return slug.trim().toLowerCase();
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly pins: PinService,
    private readonly tokens: TokenService,
  ) {}

  async login(input: LoginInput): Promise<AuthResult> {
    const slug = normalizeSlug(input.workspaceSlug ?? '');
    const email = normalizeEmail(input.email ?? '');
    const password = input.password ?? '';

    if (!slug || !email || !password) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const workspace = await this.resolveWorkspace(slug);
    if (!workspace || workspace.status !== 'active') {
      // Spend time to reduce slug/user probing signal.
      await this.passwords.verifyPassword(
        '$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHQ$7v0Q6J8bF2r3mV6oW9lYxA',
        password,
      );
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const result = await withTenantTransaction(
      this.prisma,
      { businessId: workspace.business_id },
      async (tx) => {
        const user = await tx.user.findFirst({
          where: { businessId: workspace.business_id, emailNormalized: email },
        });

        if (!user || !user.passwordHash || user.status !== 'active') {
          await this.passwords.verifyPassword(
            '$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHQ$7v0Q6J8bF2r3mV6oW9lYxA',
            password,
          );
          throw new UnauthorizedException(INVALID_CREDENTIALS);
        }

        const now = new Date();
        if (user.lockedUntil && user.lockedUntil > now) {
          throw new ForbiddenException('ACCOUNT_LOCKED');
        }

        // An expired lock window gives the user a clean slate.
        const baseFailedCount =
          user.lockedUntil && user.lockedUntil <= now
            ? 0
            : user.failedLoginCount;

        const valid = await this.passwords.verifyPassword(
          user.passwordHash,
          password,
        );
        if (!valid) {
          const failedLoginCount = baseFailedCount + 1;
          const lockedUntil =
            failedLoginCount >= MAX_FAILED_ATTEMPTS
              ? new Date(now.getTime() + LOCK_MINUTES * 60 * 1000)
              : null;
          await tx.user.update({
            where: {
              businessId_id: { businessId: workspace.business_id, id: user.id },
            },
            data: { failedLoginCount, lockedUntil },
          });
          return { kind: 'invalid' as const };
        }

        const refresh = this.tokens.createRefreshToken(workspace.business_id);
        const refreshId = randomUUID();
        const accessToken = await this.tokens.issueAccessToken({
          userId: user.id,
          businessId: workspace.business_id,
          sessionId: refresh.sessionId,
        });

        await tx.user.update({
          where: {
            businessId_id: { businessId: workspace.business_id, id: user.id },
          },
          data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now },
        });

        await tx.refreshToken.create({
          data: {
            id: refreshId,
            businessId: workspace.business_id,
            userId: user.id,
            sessionId: refresh.sessionId,
            tokenHash: refresh.tokenHash,
            expiresAt: new Date(
              now.getTime() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
            ),
          },
        });

        return {
          kind: 'ok' as const,
          value: {
            accessToken,
            refreshToken: refresh.token,
            tokenType: 'Bearer' as const,
            expiresInSeconds: ACCESS_TOKEN_EXPIRES_IN_SECONDS,
            user: {
              id: user.id,
              businessId: user.businessId,
              email: user.emailNormalized,
              displayName: user.displayName,
              status: user.status,
            },
            workspace: {
              id: workspace.business_id,
              slug: workspace.slug,
              name: workspace.name,
            },
          },
        };
      },
    );

    if (result.kind !== 'ok') {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    return result.value;
  }

  async loginWithPin(input: {
    workspaceSlug: string;
    email: string;
    pin: string;
  }): Promise<AuthResult> {
    const slug = normalizeSlug(input.workspaceSlug ?? '');
    const email = normalizeEmail(input.email ?? '');
    const pin = input.pin ?? '';
    if (!slug || !email || !pin) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const workspace = await this.resolveWorkspace(slug);
    if (!workspace || workspace.status !== 'active') {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const result = await withTenantTransaction(
      this.prisma,
      { businessId: workspace.business_id },
      async (tx) => {
        const user = await tx.user.findFirst({
          where: { businessId: workspace.business_id, emailNormalized: email },
        });

        if (!user || !user.pinHash || user.status !== 'active') {
          return { kind: 'invalid' as const };
        }

        const now = new Date();
        if (user.lockedUntil && user.lockedUntil > now) {
          throw new ForbiddenException('ACCOUNT_LOCKED');
        }

        const baseFailedCount =
          user.lockedUntil && user.lockedUntil <= now
            ? 0
            : user.failedLoginCount;
        const valid = await this.pins.verifyPin(user.pinHash, pin);
        if (!valid) {
          const failedLoginCount = baseFailedCount + 1;
          const lockedUntil =
            failedLoginCount >= MAX_FAILED_ATTEMPTS
              ? new Date(now.getTime() + LOCK_MINUTES * 60 * 1000)
              : null;
          await tx.user.update({
            where: {
              businessId_id: { businessId: workspace.business_id, id: user.id },
            },
            data: { failedLoginCount, lockedUntil },
          });
          return { kind: 'invalid' as const };
        }

        const refresh = this.tokens.createRefreshToken(workspace.business_id);
        const accessToken = await this.tokens.issueAccessToken({
          userId: user.id,
          businessId: workspace.business_id,
          sessionId: refresh.sessionId,
        });

        await tx.user.update({
          where: {
            businessId_id: { businessId: workspace.business_id, id: user.id },
          },
          data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now },
        });
        await tx.refreshToken.create({
          data: {
            id: randomUUID(),
            businessId: workspace.business_id,
            userId: user.id,
            sessionId: refresh.sessionId,
            tokenHash: refresh.tokenHash,
            expiresAt: new Date(
              now.getTime() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
            ),
          },
        });

        return {
          kind: 'ok' as const,
          value: {
            accessToken,
            refreshToken: refresh.token,
            tokenType: 'Bearer' as const,
            expiresInSeconds: ACCESS_TOKEN_EXPIRES_IN_SECONDS,
            user: {
              id: user.id,
              businessId: user.businessId,
              email: user.emailNormalized,
              displayName: user.displayName,
              status: user.status,
            },
            workspace: {
              id: workspace.business_id,
              slug: workspace.slug,
              name: workspace.name,
            },
          },
        };
      },
    );

    if (result.kind !== 'ok') {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }
    return result.value;
  }

  async setPin(input: {
    userId: string;
    businessId: string;
    currentPassword: string;
    pin: string;
  }): Promise<{ ok: true }> {
    if (!/^\d{4,8}$/.test(input.pin ?? '')) {
      throw new BadRequestException('INVALID_PIN');
    }
    return withTenantTransaction(
      this.prisma,
      { businessId: input.businessId },
      async (tx) => {
        const user = await tx.user.findFirst({
          where: { businessId: input.businessId, id: input.userId },
        });
        if (!user || !user.passwordHash || user.status !== 'active') {
          throw new UnauthorizedException('INVALID_ACCESS_TOKEN');
        }
        if (
          !(await this.passwords.verifyPassword(
            user.passwordHash,
            input.currentPassword,
          ))
        ) {
          throw new UnauthorizedException('INVALID_CREDENTIALS');
        }
        const pinHash = await this.pins.hashPin(input.pin);
        await tx.user.update({
          where: {
            businessId_id: { businessId: input.businessId, id: input.userId },
          },
          data: { pinHash },
        });
        return { ok: true as const };
      },
    );
  }

  async clearPin(input: {
    userId: string;
    businessId: string;
    currentPassword: string;
  }): Promise<{ ok: true }> {
    return withTenantTransaction(
      this.prisma,
      { businessId: input.businessId },
      async (tx) => {
        const user = await tx.user.findFirst({
          where: { businessId: input.businessId, id: input.userId },
        });
        if (!user || !user.passwordHash || user.status !== 'active') {
          throw new UnauthorizedException('INVALID_ACCESS_TOKEN');
        }
        if (
          !(await this.passwords.verifyPassword(
            user.passwordHash,
            input.currentPassword,
          ))
        ) {
          throw new UnauthorizedException('INVALID_CREDENTIALS');
        }
        await tx.user.update({
          where: {
            businessId_id: { businessId: input.businessId, id: input.userId },
          },
          data: { pinHash: null },
        });
        return { ok: true as const };
      },
    );
  }

  async refresh(
    refreshToken: string,
  ): Promise<AuthTokens & { user: AuthUser }> {
    const parts = this.tokens.parseRefreshToken(refreshToken ?? '');

    const result = await withTenantTransaction(
      this.prisma,
      { businessId: parts.businessId },
      async (tx) => {
        const record = await tx.refreshToken.findFirst({
          where: {
            businessId: parts.businessId,
            sessionId: parts.sessionId,
            tokenHash: parts.tokenHash,
          },
          include: { user: true },
        });

        if (
          !record ||
          record.revokedAt ||
          record.reuseDetectedAt ||
          record.expiresAt <= new Date()
        ) {
          const sessionTokens = await tx.refreshToken.findMany({
            where: { businessId: parts.businessId, sessionId: parts.sessionId },
            select: { id: true, revokedAt: true, replacedById: true },
          });
          const looksLikeReuse = sessionTokens.some(
            (t) => t.revokedAt && t.replacedById,
          );
          if (looksLikeReuse) {
            await tx.refreshToken.updateMany({
              where: {
                businessId: parts.businessId,
                sessionId: parts.sessionId,
                reuseDetectedAt: null,
              },
              data: { reuseDetectedAt: new Date(), revokedAt: new Date() },
            });
            return { kind: 'reuse' as const };
          }
          return { kind: 'invalid' as const };
        }

        if (record.user.status !== 'active') {
          return { kind: 'invalid' as const };
        }

        const next = this.tokens.createRefreshToken(
          parts.businessId,
          parts.sessionId,
        );
        const nextId = randomUUID();
        const now = new Date();

        await tx.refreshToken.update({
          where: { id: record.id },
          data: { revokedAt: now, replacedById: nextId },
        });

        await tx.refreshToken.create({
          data: {
            id: nextId,
            businessId: parts.businessId,
            userId: record.userId,
            sessionId: parts.sessionId,
            tokenHash: next.tokenHash,
            expiresAt: new Date(
              now.getTime() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
            ),
            deviceId: record.deviceId,
            ip: record.ip,
            userAgent: record.userAgent,
          },
        });

        const accessToken = await this.tokens.issueAccessToken({
          userId: record.userId,
          businessId: parts.businessId,
          sessionId: parts.sessionId,
        });

        return {
          kind: 'ok' as const,
          value: {
            accessToken,
            refreshToken: next.token,
            tokenType: 'Bearer' as const,
            expiresInSeconds: ACCESS_TOKEN_EXPIRES_IN_SECONDS,
            user: {
              id: record.user.id,
              businessId: record.user.businessId,
              email: record.user.emailNormalized,
              displayName: record.user.displayName,
              status: record.user.status,
            },
          },
        };
      },
    );

    if (result.kind !== 'ok') {
      throw new UnauthorizedException('INVALID_REFRESH_TOKEN');
    }

    return result.value;
  }

  async logout(refreshToken: string): Promise<{ ok: true }> {
    if (!refreshToken) {
      return { ok: true };
    }

    let parts: ReturnType<TokenService['parseRefreshToken']>;
    try {
      parts = this.tokens.parseRefreshToken(refreshToken);
    } catch {
      return { ok: true };
    }

    await withTenantTransaction(
      this.prisma,
      { businessId: parts.businessId },
      async (tx) => {
        await tx.refreshToken.updateMany({
          where: {
            businessId: parts.businessId,
            sessionId: parts.sessionId,
            revokedAt: null,
          },
          data: { revokedAt: new Date() },
        });
      },
    );

    return { ok: true };
  }

  async me(accessToken: string): Promise<{
    user: AuthUser;
    workspace: { id: string; slug: string; name: string };
  }> {
    const payload = await this.tokens.verifyAccessToken(accessToken);

    return withTenantTransaction(
      this.prisma,
      { businessId: payload.biz },
      async (tx) => {
        const user = await tx.user.findFirst({
          where: { businessId: payload.biz, id: payload.sub },
        });
        const workspace = await tx.business.findFirst({
          where: { id: payload.biz },
        });

        if (
          !user ||
          user.status !== 'active' ||
          !workspace ||
          workspace.status !== 'active'
        ) {
          throw new UnauthorizedException('INVALID_ACCESS_TOKEN');
        }

        return {
          user: {
            id: user.id,
            businessId: user.businessId,
            email: user.emailNormalized,
            displayName: user.displayName,
            status: user.status,
          },
          workspace: {
            id: workspace.id,
            slug: workspace.slug,
            name: workspace.name,
          },
        };
      },
    );
  }

  async changePassword(input: {
    userId: string;
    businessId: string;
    sessionId: string;
    currentPassword: string;
    newPassword: string;
  }): Promise<{ ok: true }> {
    const currentPassword = input.currentPassword ?? '';
    const newPassword = input.newPassword ?? '';
    if (newPassword.length < 8 || newPassword.length > 128) {
      throw new BadRequestException('INVALID_PASSWORD');
    }

    return withTenantTransaction(
      this.prisma,
      { businessId: input.businessId },
      async (tx) => {
        const user = await tx.user.findFirst({
          where: { businessId: input.businessId, id: input.userId },
        });
        if (!user || !user.passwordHash || user.status !== 'active') {
          throw new UnauthorizedException('INVALID_ACCESS_TOKEN');
        }

        const valid = await this.passwords.verifyPassword(
          user.passwordHash,
          currentPassword,
        );
        if (!valid) {
          throw new UnauthorizedException('INVALID_CREDENTIALS');
        }

        const passwordHash = await this.passwords.hashPassword(newPassword);
        await tx.user.update({
          where: {
            businessId_id: { businessId: input.businessId, id: input.userId },
          },
          data: { passwordHash, failedLoginCount: 0, lockedUntil: null },
        });

        await tx.refreshToken.updateMany({
          where: {
            businessId: input.businessId,
            userId: input.userId,
            sessionId: { not: input.sessionId },
            revokedAt: null,
          },
          data: { revokedAt: new Date() },
        });

        return { ok: true as const };
      },
    );
  }

  private async resolveWorkspace(slug: string): Promise<WorkspaceRow | null> {
    const rows = await this.prisma.$queryRaw<WorkspaceRow[]>`
      SELECT business_id, slug, name, status
      FROM auth_resolve_workspace(${slug})
    `;
    return rows[0] ?? null;
  }
}
