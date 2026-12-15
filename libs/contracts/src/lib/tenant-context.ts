const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Tenant scope attached to a request or background job.
 *
 * `businessId` is mandatory because every tenant query runs inside a database
 * transaction that sets `app.business_id` for Row-Level Security.
 */
export interface TenantContext {
  readonly businessId: string;
  readonly userId?: string;
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function isTenantContext(value: unknown): value is TenantContext {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Partial<TenantContext>;
  return (
    isUuid(candidate.businessId) &&
    (candidate.userId === undefined || isUuid(candidate.userId))
  );
}

export function assertTenantContext(
  value: unknown,
): asserts value is TenantContext {
  if (!isTenantContext(value)) {
    throw new TypeError(
      'A valid TenantContext with a UUID businessId is required',
    );
  }
}
