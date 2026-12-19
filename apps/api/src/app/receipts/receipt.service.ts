import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { withTenantTransaction } from '../tenant-transaction';

export interface ReceiptSaleLine {
  sku: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  taxRateBps: number;
  lineSubtotalCents: number;
  lineTaxCents: number;
  lineTotalCents: number;
}

export interface ReceiptSalePayment {
  method: string;
  amountCents: number;
  reference: string | null;
  createdAt: Date;
}

export interface ReceiptSale {
  id: string;
  saleNumber: string;
  currencyCode: string;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  discountCents: number;
  createdAt: Date;
  lines: ReceiptSaleLine[];
  payments: ReceiptSalePayment[];
}

@Injectable()
export class ReceiptService {
  constructor(private readonly prisma: PrismaService) {}

  async createForSale(
    tx: Prisma.TransactionClient,
    input: {
      businessId: string;
      branchId: string;
      createdBy: string;
      sale: ReceiptSale;
    },
  ) {
    const [business, branch] = await Promise.all([
      tx.business.findUnique({
        where: { id: input.businessId },
        select: { name: true, legalName: true, currencyCode: true },
      }),
      tx.branch.findUnique({
        where: {
          businessId_id: {
            businessId: input.businessId,
            id: input.branchId,
          },
        },
        select: {
          name: true,
          addressLine1: true,
          city: true,
          postalCode: true,
          countryCode: true,
        },
      }),
    ]);
    if (!business || !branch) throw new NotFoundException('RECEIPT_CONTEXT');

    const { sale } = input;
    const payload: Prisma.InputJsonValue = {
      business: {
        name: business.name,
        legalName: business.legalName,
        currencyCode: business.currencyCode,
      },
      branch: {
        name: branch.name,
        addressLine1: branch.addressLine1,
        city: branch.city,
        postalCode: branch.postalCode,
        countryCode: branch.countryCode,
      },
      sale: {
        saleNumber: sale.saleNumber,
        status: 'completed',
        currencyCode: sale.currencyCode,
        issuedAt: sale.createdAt.toISOString(),
      },
      lines: sale.lines.map((line) => ({
        sku: line.sku,
        name: line.name,
        quantity: line.quantity,
        unitPriceCents: line.unitPriceCents,
        taxRateBps: line.taxRateBps,
        lineSubtotalCents: line.lineSubtotalCents,
        lineTaxCents: line.lineTaxCents,
        lineTotalCents: line.lineTotalCents,
      })),
      payments: sale.payments.map((payment) => ({
        method: payment.method,
        amountCents: payment.amountCents,
        reference: payment.reference,
        paidAt: payment.createdAt.toISOString(),
      })),
      totals: {
        subtotalCents: sale.subtotalCents,
        taxCents: sale.taxCents,
        totalCents: sale.totalCents,
        discountCents: sale.discountCents,
      },
    };

    return tx.receipt.create({
      data: {
        id: randomUUID(),
        businessId: input.businessId,
        branchId: input.branchId,
        saleId: sale.id,
        receiptNumber: sale.saleNumber,
        status: 'issued',
        currencyCode: sale.currencyCode,
        subtotalCents: sale.subtotalCents,
        taxCents: sale.taxCents,
        totalCents: sale.totalCents,
        discountCents: sale.discountCents,
        issuedAt: sale.createdAt,
        createdBy: input.createdBy,
        payload,
      },
    });
  }

  async getBySale(businessId: string, saleId: string) {
    return withTenantTransaction(this.prisma, { businessId }, async (tx) => {
      const receipt = await tx.receipt.findUnique({
        where: { businessId_saleId: { businessId, saleId } },
      });
      if (!receipt) throw new NotFoundException('RECEIPT_NOT_FOUND');
      return receipt;
    });
  }
}
