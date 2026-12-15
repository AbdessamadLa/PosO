import { assertTenantContext, isTenantContext } from './tenant-context';

describe('tenant context', () => {
  const businessId = '018f6f3c-9a5e-7c2b-8f10-2d3f4a5b6c7d';
  const userId = '018f6f3c-9a5e-7c2b-8f10-2d3f4a5b6c7e';

  it('accepts a business context with an optional user', () => {
    expect(isTenantContext({ businessId })).toBe(true);
    expect(isTenantContext({ businessId, userId })).toBe(true);
  });

  it('rejects missing or malformed identifiers', () => {
    expect(isTenantContext({})).toBe(false);
    expect(isTenantContext({ businessId: 'not-a-uuid' })).toBe(false);
    expect(isTenantContext({ businessId, userId: 'not-a-uuid' })).toBe(false);
    expect(isTenantContext(null)).toBe(false);
  });

  it('throws a TypeError from the assertion helper', () => {
    expect(() => assertTenantContext({ businessId: 'not-a-uuid' })).toThrow(
      TypeError,
    );
  });
});
