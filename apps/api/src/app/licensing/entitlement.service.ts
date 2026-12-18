import { ForbiddenException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { type LicenseStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { withTenantTransaction } from '../tenant-transaction';

const CACHE_TTL_MS = 30_000;

export interface EntitlementSnapshot {
  businessId: string;
  licenseId: string;
  version: number;
  editionCode: string;
  status: LicenseStatus;
  writePolicy: string;
  features: string[];
  limits: Record<string, number | null>;
  computedAt: Date;
  warnings: string[];
}

interface CacheEntry {
  revision: string;
  expiresAt: number;
  value: EntitlementSnapshot;
}

@Injectable()
export class EntitlementService {
  private readonly cache = new Map<string, CacheEntry>();

  constructor(private readonly prisma: PrismaService) {}

  async resolve(
    businessId: string,
    now = new Date(),
  ): Promise<EntitlementSnapshot> {
    const revision = await withTenantTransaction(
      this.prisma,
      { businessId },
      async (tx) => {
        const license = await tx.license.findFirst({
          where: { businessId },
          orderBy: { issuedAt: 'desc' },
          select: { id: true, version: true, updatedAt: true },
        });
        if (!license) throw new ForbiddenException('NO_LICENSE');
        const override = await tx.featureOverride.findFirst({
          where: { businessId },
          orderBy: { updatedAt: 'desc' },
          select: { id: true, updatedAt: true },
        });
        const overrideRevision = override
          ? `${override.id}:${override.updatedAt.toISOString()}`
          : 'none';
        return `${license.id}:${license.version}:${license.updatedAt.toISOString()}:${overrideRevision}`;
      },
    );

    const cached = this.cache.get(businessId);
    if (
      cached &&
      cached.revision === revision &&
      cached.expiresAt > now.getTime()
    ) {
      return cached.value;
    }

    const value = await this.compute(businessId, now);
    this.cache.set(businessId, {
      revision,
      expiresAt: now.getTime() + CACHE_TTL_MS,
      value,
    });
    return value;
  }

  async hasFeature(businessId: string, featureKey: string): Promise<boolean> {
    const snapshot = await this.resolve(businessId);
    if (snapshot.status !== 'active' && snapshot.status !== 'grace') {
      return false;
    }
    return snapshot.features.includes(featureKey);
  }

  private async compute(
    businessId: string,
    now: Date,
  ): Promise<EntitlementSnapshot> {
    return withTenantTransaction(this.prisma, { businessId }, async (tx) => {
      const license = await tx.license.findFirst({
        where: { businessId },
        orderBy: { issuedAt: 'desc' },
        include: {
          edition: {
            include: {
              editionModules: {
                include: {
                  module: {
                    include: {
                      moduleFeatures: { include: { feature: true } },
                    },
                  },
                },
              },
            },
          },
        },
      });
      if (!license) throw new ForbiddenException('NO_LICENSE');

      const status = this.effectiveStatus(
        license.status,
        license.validFrom,
        license.validTo,
        license.graceDays,
        now,
      );
      const includedModules = new Set(
        license.edition.editionModules
          .filter(
            (entry) =>
              entry.includedByDefault ||
              license.purchasedModules.includes(entry.moduleCode),
          )
          .map((entry) => entry.moduleCode),
      );

      const features = new Set<string>();
      for (const entry of license.edition.editionModules) {
        if (!includedModules.has(entry.moduleCode)) continue;
        for (const relation of entry.module.moduleFeatures) {
          if (relation.feature.deprecatedAt && !relation.feature.isEssential) {
            continue;
          }
          features.add(relation.featureKey);
        }
      }

      const overrides = await tx.featureOverride.findMany({
        where: {
          businessId,
          licenseId: license.id,
          revokedAt: null,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        orderBy: { createdAt: 'asc' },
      });
      for (const override of overrides) {
        if (override.mode === 'add') features.add(override.featureKey);
        else features.delete(override.featureKey);
      }

      const limits: Record<string, number | null> = {
        branches: license.maxBranches,
        devices: license.maxDevices,
        users: license.maxUsers,
        stations: license.maxStations,
        registers: license.maxRegisters,
      };
      const warnings: string[] = [];
      if (status === 'grace') warnings.push('LICENSE_IN_GRACE');
      if (
        status === 'restricted' ||
        status === 'expired' ||
        status === 'revoked'
      ) {
        warnings.push('LICENSE_RESTRICTED');
      }
      if (features.size === 0) warnings.push('EDITION_CATALOG_EMPTY');

      const computedAt = now;
      const version = license.version + 1;
      const snapshot: EntitlementSnapshot = {
        businessId,
        licenseId: license.id,
        version,
        editionCode: license.editionCode,
        status,
        writePolicy:
          status === 'active' || status === 'grace' ? 'full' : 'drain_only',
        features: [...features].sort(),
        limits,
        computedAt,
        warnings,
      };

      await tx.businessEntitlement.upsert({
        where: { businessId },
        create: {
          id: randomUUID(),
          businessId,
          licenseId: license.id,
          entitlementVersion: version,
          editionCode: license.editionCode,
          status,
          writePolicy: snapshot.writePolicy,
          features: snapshot.features,
          limits: snapshot.limits as Prisma.InputJsonValue,
          warnings: snapshot.warnings,
          computedAt,
        },
        update: {
          licenseId: license.id,
          entitlementVersion: version,
          editionCode: license.editionCode,
          status,
          writePolicy: snapshot.writePolicy,
          features: snapshot.features,
          limits: snapshot.limits as Prisma.InputJsonValue,
          warnings: snapshot.warnings,
          computedAt,
        },
      });

      return snapshot;
    });
  }

  private effectiveStatus(
    status: LicenseStatus,
    validFrom: Date,
    validTo: Date | null,
    graceDays: number,
    now: Date,
  ): LicenseStatus {
    if (validFrom > now) return 'restricted';
    if (validTo && now > validTo) {
      if (status !== 'active' && status !== 'grace') return status;
      const graceEnd = new Date(validTo.getTime() + graceDays * 86_400_000);
      return now <= graceEnd ? 'grace' : 'restricted';
    }
    return status;
  }
}
