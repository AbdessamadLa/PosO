import type { Prisma, PrismaClient } from '@prisma/client';

export type TenantTransaction = Prisma.TransactionClient;

/**
 * Tenant scope attached to a request or background job.
 *
 * This mirrors the public API contract. It is declared locally because each
 * buildable library is compiled with its own `rootDir`; importing another
 * library's source would pull that source outside this library's root.
 */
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

/**
 * Runs `work` inside a transaction whose tenant context is visible to
 * PostgreSQL Row-Level Security.
 *
 * `set_config(..., true)` is transaction-local. The setting is discarded at
 * COMMIT/ROLLBACK, so a pooled connection cannot leak one tenant's context to
 * the next request. Repositories must receive `tx` and never use the global
 * Prisma client for tenant tables.
 */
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
