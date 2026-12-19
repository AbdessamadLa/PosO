import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  BranchStatus,
  OrderStatus,
  PaymentMethod,
  type Prisma,
} from '@prisma/client';
import type { AccessTokenPayload } from '../auth/token.service';
import { InventoryService } from '../inventory/inventory.service';
import { PrismaService } from '../prisma.service';
import { ReceiptService } from '../receipts/receipt.service';
import { withTenantTransaction } from '../tenant-transaction';
import { CheckoutOrderDto, CreateOrderDto, ListSalesQueryDto } from './dto';
import { sumLines, taxInclusiveLine } from './totals';

@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
    private readonly receipts: ReceiptService,
  ) {}

  async createOrder(auth: AccessTokenPayload, body: CreateOrderDto) {
    return withTenantTransaction(
      this.prisma,
      { businessId: auth.biz },
      async (tx) => {
        const branch = await this.activeBranch(tx, auth.biz);
        const productIds = [
          ...new Set(body.items.map((item) => item.productId)),
        ];
        const products = await tx.product.findMany({
          where: {
            businessId: auth.biz,
            id: { in: productIds },
            isActive: true,
          },
        });
        if (products.length !== productIds.length) {
          throw new BadRequestException('PRODUCT_UNAVAILABLE');
        }
        const productsById = new Map(
          products.map((product) => [product.id, product]),
        );

        const lines = body.items.map((item) => {
          const product = productsById.get(item.productId);
          if (!product) throw new BadRequestException('PRODUCT_UNAVAILABLE');
          const totals = taxInclusiveLine({
            unitPriceCents: product.priceCents,
            quantity: item.quantity,
            taxRateBps: product.taxRateBps,
          });
          return {
            id: randomUUID(),
            businessId: auth.biz,
            productId: product.id,
            sku: product.sku,
            name: product.name,
            quantity: item.quantity,
            unitPriceCents: product.priceCents,
            taxRateBps: product.taxRateBps,
            lineSubtotalCents: totals.subtotalCents,
            lineTaxCents: totals.taxCents,
            lineTotalCents: totals.totalCents,
          };
        });
        const totals = sumLines(
          lines.map((line) => ({
            subtotalCents: line.lineSubtotalCents,
            taxCents: line.lineTaxCents,
            totalCents: line.lineTotalCents,
          })),
        );

        const order = await tx.order.create({
          data: {
            id: randomUUID(),
            businessId: auth.biz,
            branchId: branch.id,
            orderType: body.orderType ?? 'counter',
            guestCount: body.guestCount ?? 1,
            notes: body.notes?.trim() || null,
            createdBy: auth.sub,
            subtotalCents: totals.subtotalCents,
            taxCents: totals.taxCents,
            totalCents: totals.totalCents,
            currencyCode: 'MAD',
            items: {
              create: lines.map((line) => ({
                id: line.id,
                sku: line.sku,
                name: line.name,
                quantity: line.quantity,
                unitPriceCents: line.unitPriceCents,
                taxRateBps: line.taxRateBps,
                lineSubtotalCents: line.lineSubtotalCents,
                lineTaxCents: line.lineTaxCents,
                lineTotalCents: line.lineTotalCents,
                product: {
                  connect: {
                    businessId_id: {
                      businessId: auth.biz,
                      id: line.productId,
                    },
                  },
                },
              })),
            },
          },
          include: { items: true },
        });

        await this.audit(tx, auth, {
          action: 'order.created',
          entityType: 'order',
          entityId: order.id,
          after: {
            orderType: order.orderType,
            totalCents: order.totalCents,
            itemCount: order.items.length,
          },
        });
        return order;
      },
    );
  }

  async getOrder(businessId: string, orderId: string) {
    return withTenantTransaction(this.prisma, { businessId }, async (tx) => {
      const order = await tx.order.findFirst({
        where: { businessId, id: orderId },
        include: {
          items: { orderBy: { createdAt: 'asc' } },
          sales: { orderBy: { createdAt: 'desc' } },
        },
      });
      if (!order) throw new NotFoundException('ORDER_NOT_FOUND');
      return order;
    });
  }

  async checkout(
    auth: AccessTokenPayload,
    orderId: string,
    body: CheckoutOrderDto,
  ) {
    return withTenantTransaction(
      this.prisma,
      { businessId: auth.biz },
      async (tx) => {
        const idempotencyKey = body.idempotencyKey.trim();
        const existing = await tx.sale.findFirst({
          where: { businessId: auth.biz, idempotencyKey },
          include: { lines: true, payments: true },
        });
        if (existing) {
          if (existing.orderId !== orderId) {
            throw new ConflictException('IDEMPOTENCY_KEY_ALREADY_USED');
          }
          return existing;
        }

        const order = await tx.order.findFirst({
          where: {
            businessId: auth.biz,
            id: orderId,
            status: { in: [OrderStatus.open, OrderStatus.submitted] },
          },
          include: { items: true },
        });
        if (!order) throw new NotFoundException('ORDER_NOT_CHECKOUT_READY');
        if (order.items.length === 0) {
          throw new BadRequestException('ORDER_EMPTY');
        }

        const paidCents = body.payments.reduce(
          (sum, payment) => sum + payment.amountCents,
          0,
        );
        if (paidCents !== order.totalCents) {
          throw new BadRequestException('PAYMENT_TOTAL_MISMATCH');
        }

        const now = new Date();
        const sale = await tx.sale.create({
          data: {
            id: randomUUID(),
            businessId: auth.biz,
            branchId: order.branchId,
            orderId: order.id,
            saleNumber: this.saleNumber(now),
            status: 'completed',
            currencyCode: order.currencyCode,
            subtotalCents: order.subtotalCents,
            taxCents: order.taxCents,
            totalCents: order.totalCents,
            idempotencyKey,
            createdBy: auth.sub,
            lines: {
              create: order.items.map((item) => ({
                id: randomUUID(),
                sku: item.sku,
                name: item.name,
                quantity: item.quantity,
                unitPriceCents: item.unitPriceCents,
                taxRateBps: item.taxRateBps,
                lineSubtotalCents: item.lineSubtotalCents,
                lineTaxCents: item.lineTaxCents,
                lineTotalCents: item.lineTotalCents,
                product: {
                  connect: {
                    businessId_id: {
                      businessId: auth.biz,
                      id: item.productId,
                    },
                  },
                },
              })),
            },
            payments: {
              create: body.payments.map((payment) => ({
                id: randomUUID(),
                method: payment.method as PaymentMethod,
                amountCents: payment.amountCents,
                reference: payment.reference?.trim() || null,
                creator: {
                  connect: {
                    businessId_id: {
                      businessId: auth.biz,
                      id: auth.sub,
                    },
                  },
                },
              })),
            },
          },
          include: {
            lines: true,
            payments: { orderBy: { createdAt: 'asc' } },
          },
        });

        await this.inventory.consumeForSale(tx, {
          businessId: auth.biz,
          branchId: order.branchId,
          saleId: sale.id,
          actorId: auth.sub,
          lines: order.items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
          })),
        });

        await this.receipts.createForSale(tx, {
          businessId: auth.biz,
          branchId: order.branchId,
          createdBy: auth.sub,
          sale,
        });

        await tx.order.update({
          where: {
            businessId_id: { businessId: auth.biz, id: order.id },
          },
          data: {
            status: OrderStatus.completed,
            submittedAt: order.submittedAt ?? now,
            completedAt: now,
          },
        });

        await this.audit(tx, auth, {
          action: 'sale.created',
          entityType: 'sale',
          entityId: sale.id,
          after: {
            saleNumber: sale.saleNumber,
            orderId: order.id,
            totalCents: sale.totalCents,
            payments: body.payments.map((payment) => ({
              method: payment.method,
              amountCents: payment.amountCents,
            })),
          },
        });
        return sale;
      },
    );
  }

  async listSales(businessId: string, query: ListSalesQueryDto = {}) {
    return withTenantTransaction(this.prisma, { businessId }, async (tx) => {
      const take = query.take ?? 50;
      const skip = query.skip ?? 0;
      const [items, total] = await Promise.all([
        tx.sale.findMany({
          where: { businessId },
          include: { lines: true, payments: true },
          orderBy: { createdAt: 'desc' },
          take,
          skip,
        }),
        tx.sale.count({ where: { businessId } }),
      ]);
      return { items, total, skip, take };
    });
  }

  async getSale(businessId: string, saleId: string) {
    return withTenantTransaction(this.prisma, { businessId }, async (tx) => {
      const sale = await tx.sale.findFirst({
        where: { businessId, id: saleId },
        include: { lines: true, payments: true },
      });
      if (!sale) throw new NotFoundException('SALE_NOT_FOUND');
      return sale;
    });
  }

  private async activeBranch(tx: Prisma.TransactionClient, businessId: string) {
    const branch = await tx.branch.findFirst({
      where: { businessId, status: BranchStatus.active },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!branch) throw new BadRequestException('NO_ACTIVE_BRANCH');
    return branch;
  }

  private saleNumber(now: Date): string {
    const day = now.toISOString().slice(0, 10).replaceAll('-', '');
    return `SL-${day}-${randomUUID().slice(0, 8).toUpperCase()}`;
  }

  private async audit(
    tx: Prisma.TransactionClient,
    auth: AccessTokenPayload,
    input: {
      action: string;
      entityType: 'order' | 'sale';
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
        entityType: input.entityType,
        entityId: input.entityId,
        before: input.before,
        after: input.after,
      },
    });
  }
}
