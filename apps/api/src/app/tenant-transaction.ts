import type { Prisma, PrismaClient } from '@prisma/client';

export type TenantTransaction = Prisma.TransactionClient;

export interface TenantContext {
  readonly businessId: string;
  readonly userId?: string;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertTenantContext(value: unknown): asserts value is TenantContext {
  if (typeof value !== 'object' || value === null) {
    throw new TypeError(
      'A valid TenantContext with a UUID businessId is required',
    );
  }

  const candidate = value as Partial<TenantContext>;
  if (
    typeof candidate.businessId !== 'string' ||
    !UUID_PATTERN.test(candidate.businessId)
  ) {
    throw new TypeError(
      'A valid TenantContext with a UUID businessId is required',
    );
  }

  if (
    candidate.userId !== undefined &&
    (typeof candidate.userId !== 'string' ||
      !UUID_PATTERN.test(candidate.userId))
  ) {
    throw new TypeError('TenantContext.userId must be a UUID when supplied');
  }
}

export async function withTenantTransaction<T>(
  prisma: PrismaClient,
  context: TenantContext,
  work: (tx: TenantTransaction) => Promise<T>,
): Promise<T> {
  assertTenantContext(context);

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.business_id', ${context.businessId}, true)`;

    if (context.userId !== undefined) {
      await tx.$queryRaw`SELECT set_config('app.user_id', ${context.userId}, true)`;
    }

    return work(tx);
  });
}
