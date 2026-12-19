import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { BranchStatus, Prisma, StockMovementType } from '@prisma/client';
import type { AccessTokenPayload } from '../auth/token.service';
import { PrismaService } from '../prisma.service';
import { withTenantTransaction } from '../tenant-transaction';
import {
  AdjustStockDto,
  CreateStockLocationDto,
  ListMovementsQueryDto,
  ListStockQueryDto,
} from './dto';

export interface SaleConsumptionLine {
  productId: string;
  quantity: number;
}

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  async listLocations(businessId: string) {
    return withTenantTransaction(this.prisma, { businessId }, async (tx) => {
      return tx.stockLocation.findMany({
        where: { businessId },
        orderBy: { code: 'asc' },
      });
    });
  }

  async createLocation(auth: AccessTokenPayload, dto: CreateStockLocationDto) {
    return withTenantTransaction(
      this.prisma,
      { businessId: auth.biz },
      async (tx) => {
        const branchId =
          dto.branchId ?? (await this.activeBranch(tx, auth.biz));
        const branch = await tx.branch.findFirst({
          where: {
            businessId: auth.biz,
            id: branchId,
            status: BranchStatus.active,
          },
          select: { id: true },
        });
        if (!branch) throw new BadRequestException('BRANCH_UNAVAILABLE');

        const location = await tx.stockLocation.create({
          data: {
            id: randomUUID(),
            businessId: auth.biz,
            branchId: branch.id,
            code: dto.code,
            name: dto.name,
            isActive: dto.isActive ?? true,
          },
        });

        await this.audit(tx, auth, {
          action: 'stock_location.created',
          entityType: 'stock_location',
          entityId: location.id,
          after: { code: location.code, branchId: location.branchId },
        });
        return location;
      },
    );
  }

  async listBalances(businessId: string, query: ListStockQueryDto) {
    return withTenantTransaction(this.prisma, { businessId }, async (tx) => {
      return tx.stockBalance.findMany({
        where: {
          businessId,
          ...(query.productId ? { productId: query.productId } : {}),
          ...(query.locationId ? { locationId: query.locationId } : {}),
        },
        include: {
          product: { select: { sku: true, name: true, unit: true } },
          location: { select: { code: true, name: true } },
        },
        orderBy: [{ product: { sku: 'asc' } }, { location: { code: 'asc' } }],
        take: query.take ?? 50,
        skip: query.skip ?? 0,
      });
    });
  }

  async listMovements(businessId: string, query: ListMovementsQueryDto) {
    return withTenantTransaction(this.prisma, { businessId }, async (tx) => {
      return tx.stockMovement.findMany({
        where: {
          businessId,
          ...(query.productId ? { productId: query.productId } : {}),
          ...(query.locationId ? { locationId: query.locationId } : {}),
          ...(query.saleId ? { saleId: query.saleId } : {}),
        },
        include: {
          product: { select: { sku: true, name: true } },
          location: { select: { code: true, name: true } },
          sale: { select: { saleNumber: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: query.take ?? 50,
        skip: query.skip ?? 0,
      });
    });
  }

  async adjustStock(auth: AccessTokenPayload, dto: AdjustStockDto) {
    if (dto.quantityDelta === 0) {
      throw new BadRequestException('EMPTY_ADJUSTMENT');
    }

    return withTenantTransaction(
      this.prisma,
      { businessId: auth.biz },
      async (tx) => {
        const product = await tx.product.findFirst({
          where: { businessId: auth.biz, id: dto.productId, isActive: true },
          select: { id: true, sku: true, trackInventory: true },
        });
        if (!product) throw new BadRequestException('PRODUCT_UNAVAILABLE');
        if (!product.trackInventory) {
          throw new BadRequestException('INVENTORY_NOT_TRACKED');
        }

        const location = await tx.stockLocation.findFirst({
          where: {
            businessId: auth.biz,
            id: dto.locationId,
            isActive: true,
          },
          select: { id: true, branchId: true },
        });
        if (!location) throw new BadRequestException('LOCATION_UNAVAILABLE');

        const quantityAfter = await this.applyDelta(tx, {
          businessId: auth.biz,
          productId: product.id,
          locationId: location.id,
          delta: dto.quantityDelta,
        });

        const movement = await tx.stockMovement.create({
          data: {
            id: randomUUID(),
            businessId: auth.biz,
            branchId: location.branchId,
            locationId: location.id,
            productId: product.id,
            type:
              dto.quantityDelta > 0
                ? StockMovementType.receipt
                : StockMovementType.adjustment,
            quantityDelta: dto.quantityDelta,
            quantityAfter,
            reference: dto.reference?.trim() || null,
            note: dto.note?.trim() || null,
            createdBy: auth.sub,
          },
        });

        await this.audit(tx, auth, {
          action: 'stock.adjusted',
          entityType: 'stock_movement',
          entityId: movement.id,
          after: {
            sku: product.sku,
            quantityDelta: movement.quantityDelta,
            quantityAfter: movement.quantityAfter,
          },
        });
        return movement;
      },
    );
  }

  /** Called inside checkout so stock consumption rolls back with the sale. */
  async consumeForSale(
    tx: Prisma.TransactionClient,
    input: {
      businessId: string;
      branchId: string;
      saleId: string;
      actorId: string;
      lines: SaleConsumptionLine[];
    },
  ): Promise<void> {
    const productIds = [...new Set(input.lines.map((line) => line.productId))];
    if (productIds.length === 0) return;

    const tracked = await tx.product.findMany({
      where: {
        businessId: input.businessId,
        id: { in: productIds },
        trackInventory: true,
      },
      select: { id: true },
    });
    if (tracked.length === 0) return;

    const trackedIds = new Set(tracked.map((product) => product.id));
    const location = await tx.stockLocation.findFirst({
      where: {
        businessId: input.businessId,
        branchId: input.branchId,
        isActive: true,
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!location) throw new BadRequestException('NO_STOCK_LOCATION');

    for (const line of input.lines) {
      if (!trackedIds.has(line.productId)) continue;
      const delta = -line.quantity;
      const quantityAfter = await this.applyDelta(tx, {
        businessId: input.businessId,
        productId: line.productId,
        locationId: location.id,
        delta,
      });
      await tx.stockMovement.create({
        data: {
          id: randomUUID(),
          businessId: input.businessId,
          branchId: input.branchId,
          locationId: location.id,
          productId: line.productId,
          saleId: input.saleId,
          type: StockMovementType.sale,
          quantityDelta: delta,
          quantityAfter,
          createdBy: input.actorId,
        },
      });
    }
  }

  private async applyDelta(
    tx: Prisma.TransactionClient,
    input: {
      businessId: string;
      productId: string;
      locationId: string;
      delta: number;
    },
  ): Promise<number> {
    if (input.delta > 0) {
      const rows = await tx.$queryRaw<Array<{ quantity_on_hand: number }>>`
        INSERT INTO stock_balances
          (business_id, product_id, location_id, quantity_on_hand, updated_at)
        VALUES
          (${input.businessId}::uuid, ${input.productId}::uuid, ${input.locationId}::uuid,
           ${input.delta}::int, CURRENT_TIMESTAMP)
        ON CONFLICT (business_id, product_id, location_id)
        DO UPDATE SET
          quantity_on_hand = stock_balances.quantity_on_hand + ${input.delta}::int,
          updated_at = CURRENT_TIMESTAMP
        RETURNING quantity_on_hand
      `;
      return Number(rows[0].quantity_on_hand);
    }

    const rows = await tx.$queryRaw<Array<{ quantity_on_hand: number }>>`
      UPDATE stock_balances
      SET quantity_on_hand = quantity_on_hand + ${input.delta}::int,
          updated_at = CURRENT_TIMESTAMP
      WHERE business_id = ${input.businessId}::uuid
        AND product_id = ${input.productId}::uuid
        AND location_id = ${input.locationId}::uuid
        AND quantity_on_hand + ${input.delta}::int >= 0
      RETURNING quantity_on_hand
    `;
    if (rows.length === 0) throw new BadRequestException('INSUFFICIENT_STOCK');
    return Number(rows[0].quantity_on_hand);
  }

  private async activeBranch(
    tx: Prisma.TransactionClient,
    businessId: string,
  ): Promise<string> {
    const branch = await tx.branch.findFirst({
      where: { businessId, status: BranchStatus.active },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!branch) throw new BadRequestException('NO_ACTIVE_BRANCH');
    return branch.id;
  }

  private async audit(
    tx: Prisma.TransactionClient,
    auth: AccessTokenPayload,
    input: {
      action: string;
      entityType: 'stock_location' | 'stock_movement';
      entityId: string;
      after: Prisma.InputJsonValue;
    },
  ): Promise<void> {
    await tx.auditLog.create({
      data: {
        id: randomUUID(),
        businessId: auth.biz,
        actorUserId: auth.sub,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        after: input.after,
      },
    });
  }
}
