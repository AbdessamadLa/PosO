import type { PrismaClient } from '@prisma/client';
import { withTenantTransaction } from './tenant-transaction';

describe('withTenantTransaction', () => {
  const businessId = '018f6f3c-9a5e-7c2b-8f10-2d3f4a5b6c7d';
  const userId = '018f6f3c-9a5e-7c2b-8f10-2d3f4a5b6c7e';

  function createPrismaMock() {
    const queryRaw = vi.fn().mockResolvedValue([{ set_config: businessId }]);
    const transaction = vi.fn(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        callback({ $queryRaw: queryRaw }),
    );

    return {
      prisma: { $transaction: transaction } as unknown as PrismaClient,
      queryRaw,
      transaction,
    };
  }

  it('sets the transaction-local business and user context before work', async () => {
    const { prisma, queryRaw } = createPrismaMock();
    const work = vi.fn().mockResolvedValue('result');

    await expect(
      withTenantTransaction(prisma, { businessId, userId }, work),
    ).resolves.toBe('result');

    expect(queryRaw).toHaveBeenCalledTimes(2);
    const firstSql = (queryRaw.mock.calls[0][0] as TemplateStringsArray).join(
      '?',
    );
    const secondSql = (queryRaw.mock.calls[1][0] as TemplateStringsArray).join(
      '?',
    );
    expect(firstSql).toContain("set_config('app.business_id'");
    expect(firstSql).toContain(', true)');
    expect(queryRaw.mock.calls[0][1]).toBe(businessId);
    expect(secondSql).toContain("set_config('app.user_id'");
    expect(secondSql).toContain(', true)');
    expect(queryRaw.mock.calls[1][1]).toBe(userId);
    expect(work).toHaveBeenCalledTimes(1);
  });

  it('omits app.user_id when no user is supplied', async () => {
    const { prisma, queryRaw } = createPrismaMock();

    await withTenantTransaction(prisma, { businessId }, async () => undefined);

    expect(queryRaw).toHaveBeenCalledTimes(1);
    expect(queryRaw.mock.calls[0][1]).toBe(businessId);
  });

  it('rejects an invalid context without opening a transaction', async () => {
    const { prisma, transaction } = createPrismaMock();

    await expect(
      withTenantTransaction(
        prisma,
        { businessId: 'not-a-uuid' },
        async () => undefined,
      ),
    ).rejects.toThrow(TypeError);

    expect(transaction).not.toHaveBeenCalled();
  });
});
