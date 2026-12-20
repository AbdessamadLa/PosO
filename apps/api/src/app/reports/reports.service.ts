import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AccessTokenPayload } from '../auth/token.service';
import { PrismaService } from '../prisma.service';
import { withTenantTransaction } from '../tenant-transaction';

interface DailySaleRow {
  id: string;
  subtotal_cents: number;
  tax_cents: number;
  total_cents: number;
  discount_cents: number;
  payments: Array<{ method: string; amountCents: number }>;
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async dailySales(auth: AccessTokenPayload, date: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new BadRequestException('INVALID_REPORT_DATE');
    }
    const parsed = new Date(`${date}T00:00:00.000Z`);
    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== date
    ) {
      throw new BadRequestException('INVALID_REPORT_DATE');
    }

    return withTenantTransaction(
      this.prisma,
      { businessId: auth.biz },
      async (tx) => {
        const business = await tx.business.findUnique({
          where: { id: auth.biz },
          select: { currencyCode: true, timezone: true },
        });
        if (!business) throw new NotFoundException('BUSINESS_NOT_FOUND');

        const rows = await tx.$queryRaw<DailySaleRow[]>`
          SELECT s.id,
                 s.subtotal_cents,
                 s.tax_cents,
                 s.total_cents,
                 s.discount_cents,
                 COALESCE(
                   jsonb_agg(
                     jsonb_build_object(
                       'method', p.method::text,
                       'amountCents', p.amount_cents
                     )
                   ) FILTER (WHERE p.id IS NOT NULL),
                   '[]'::jsonb
                 ) AS payments
          FROM sales s
          LEFT JOIN payments p
            ON p.business_id = s.business_id AND p.sale_id = s.id
          WHERE s.business_id = ${auth.biz}::uuid
            AND s.status = 'completed'
            AND (s.created_at AT TIME ZONE ${business.timezone})::date = ${date}::date
          GROUP BY s.id
          ORDER BY s.created_at
        `;

        const paymentTotals = new Map<
          string,
          { method: string; count: number; totalCents: number }
        >();
        const totals = {
          subtotalCents: 0,
          taxCents: 0,
          totalCents: 0,
          discountCents: 0,
        };
        for (const row of rows) {
          totals.subtotalCents += row.subtotal_cents;
          totals.taxCents += row.tax_cents;
          totals.totalCents += row.total_cents;
          totals.discountCents += row.discount_cents;
          for (const payment of row.payments ?? []) {
            const entry = paymentTotals.get(payment.method) ?? {
              method: payment.method,
              count: 0,
              totalCents: 0,
            };
            entry.count += 1;
            entry.totalCents += payment.amountCents;
            paymentTotals.set(payment.method, entry);
          }
        }

        return {
          businessId: auth.biz,
          date,
          timezone: business.timezone,
          currencyCode: business.currencyCode,
          saleCount: rows.length,
          ...totals,
          payments: Array.from(paymentTotals.values()).sort((a, b) =>
            a.method.localeCompare(b.method),
          ),
        };
      },
    );
  }
}
