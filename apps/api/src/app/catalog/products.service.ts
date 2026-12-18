import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import type { AccessTokenPayload } from '../auth/token.service';
import { PrismaService } from '../prisma.service';
import { withTenantTransaction } from '../tenant-transaction';
import {
  CreateProductDto,
  ListProductsQueryDto,
  SetProductStatusDto,
  UpdateProductDto,
} from './dto';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async listProducts(businessId: string, query: ListProductsQueryDto = {}) {
    return withTenantTransaction(this.prisma, { businessId }, async (tx) => {
      const search = query.search?.trim();
      const where: Prisma.ProductWhereInput = {
        businessId,
        ...(query.includeInactive ? {} : { isActive: true }),
        ...(search
          ? {
              OR: [
                { sku: { contains: search, mode: 'insensitive' } },
                { name: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      };
      const take = query.take ?? 50;
      const skip = query.skip ?? 0;
      const [items, total] = await Promise.all([
        tx.product.findMany({
          where,
          orderBy: { name: 'asc' },
          take,
          skip,
        }),
        tx.product.count({ where }),
      ]);
      return { items, total, skip, take };
    });
  }

  async createProduct(auth: AccessTokenPayload, body: CreateProductDto) {
    const sku = body.sku.trim().toUpperCase();

    return withTenantTransaction(
      this.prisma,
      { businessId: auth.biz },
      async (tx) => {
        const existing = await tx.product.findFirst({
          where: { businessId: auth.biz, sku },
          select: { id: true },
        });
        if (existing) throw new ConflictException('SKU_ALREADY_IN_USE');

        const created = await tx.product.create({
          data: {
            id: randomUUID(),
            businessId: auth.biz,
            sku,
            name: body.name.trim(),
            description: body.description?.trim() || null,
            priceCents: body.priceCents,
            taxRateBps: body.taxRateBps ?? 2000,
            currencyCode: body.currencyCode ?? 'MAD',
            unit: body.unit?.trim() || 'piece',
            isActive: body.isActive ?? true,
            trackInventory: body.trackInventory ?? false,
          },
        });

        await this.audit(tx, auth, {
          action: 'product.created',
          entityId: created.id,
          after: {
            sku: created.sku,
            name: created.name,
            priceCents: created.priceCents,
            taxRateBps: created.taxRateBps,
            isActive: created.isActive,
          },
        });
        return created;
      },
    );
  }

  async updateProduct(
    auth: AccessTokenPayload,
    productId: string,
    body: UpdateProductDto,
  ) {
    return withTenantTransaction(
      this.prisma,
      { businessId: auth.biz },
      async (tx) => {
        const existing = await tx.product.findFirst({
          where: { businessId: auth.biz, id: productId },
        });
        if (!existing) throw new NotFoundException('PRODUCT_NOT_FOUND');

        const sku =
          body.sku === undefined ? undefined : body.sku.trim().toUpperCase();
        if (sku && sku !== existing.sku) {
          const conflict = await tx.product.findFirst({
            where: {
              businessId: auth.biz,
              sku,
              id: { not: productId },
            },
            select: { id: true },
          });
          if (conflict) throw new ConflictException('SKU_ALREADY_IN_USE');
        }

        const updated = await tx.product.update({
          where: {
            businessId_id: { businessId: auth.biz, id: productId },
          },
          data: {
            ...(sku === undefined ? {} : { sku }),
            ...(body.name === undefined ? {} : { name: body.name.trim() }),
            ...(body.description === undefined
              ? {}
              : { description: body.description?.trim() || null }),
            ...(body.priceCents === undefined
              ? {}
              : { priceCents: body.priceCents }),
            ...(body.taxRateBps === undefined
              ? {}
              : { taxRateBps: body.taxRateBps }),
            ...(body.currencyCode === undefined
              ? {}
              : { currencyCode: body.currencyCode }),
            ...(body.unit === undefined ? {} : { unit: body.unit.trim() }),
            ...(body.trackInventory === undefined
              ? {}
              : { trackInventory: body.trackInventory }),
          },
        });

        await this.audit(tx, auth, {
          action: 'product.updated',
          entityId: productId,
          before: {
            sku: existing.sku,
            name: existing.name,
            priceCents: existing.priceCents,
            taxRateBps: existing.taxRateBps,
            isActive: existing.isActive,
          },
          after: {
            sku: updated.sku,
            name: updated.name,
            priceCents: updated.priceCents,
            taxRateBps: updated.taxRateBps,
            isActive: updated.isActive,
          },
        });
        return updated;
      },
    );
  }

  async setProductStatus(
    auth: AccessTokenPayload,
    productId: string,
    body: SetProductStatusDto,
  ) {
    return withTenantTransaction(
      this.prisma,
      { businessId: auth.biz },
      async (tx) => {
        const existing = await tx.product.findFirst({
          where: { businessId: auth.biz, id: productId },
          select: { id: true, isActive: true },
        });
        if (!existing) throw new NotFoundException('PRODUCT_NOT_FOUND');

        const updated = await tx.product.update({
          where: {
            businessId_id: { businessId: auth.biz, id: productId },
          },
          data: { isActive: body.isActive },
          select: { id: true, sku: true, name: true, isActive: true },
        });

        await this.audit(tx, auth, {
          action: 'product.status_changed',
          entityId: productId,
          before: { isActive: existing.isActive },
          after: { isActive: body.isActive },
        });
        return updated;
      },
    );
  }

  private async audit(
    tx: Prisma.TransactionClient,
    auth: AccessTokenPayload,
    input: {
      action: string;
      entityId: string;
      before?: Prisma.InputJsonValue;
      after?: Prisma.InputJsonValue;
    },
  ): Promise<void> {
    await tx.auditLog.create({
      data: {
        id: randomUUID(),
        businessId: auth.biz,
        actorUserId: auth.sub,
        action: input.action,
        entityType: 'product',
        entityId: input.entityId,
        before: input.before,
        after: input.after,
      },
    });
  }
}
