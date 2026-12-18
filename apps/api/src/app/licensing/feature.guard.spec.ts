import { type ExecutionContext, ForbiddenException } from '@nestjs/common';
import { FeatureGuard } from './feature.guard';

function contextWithAuth(): ExecutionContext {
  return {
    getClass: () => ({ name: 'TestController' }),
    getHandler: () => ({ name: 'test' }),
    switchToHttp: () => ({
      getRequest: () => ({ auth: { biz: 'business-1', sub: 'user-1' } }),
    }),
  } as unknown as ExecutionContext;
}

describe('FeatureGuard', () => {
  const reflector = {
    getAllAndOverride: vi.fn(),
  };
  const entitlements = { hasFeature: vi.fn() };
  const guard = new FeatureGuard(reflector as never, entitlements as never);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows routes without a feature requirement', async () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    await expect(guard.canActivate(contextWithAuth())).resolves.toBe(true);
    expect(entitlements.hasFeature).not.toHaveBeenCalled();
  });

  it('allows an entitled tenant', async () => {
    reflector.getAllAndOverride.mockReturnValue('catalog.products');
    entitlements.hasFeature.mockResolvedValue(true);
    await expect(guard.canActivate(contextWithAuth())).resolves.toBe(true);
    expect(entitlements.hasFeature).toHaveBeenCalledWith(
      'business-1',
      'catalog.products',
    );
  });

  it('denies a tenant without the feature', async () => {
    reflector.getAllAndOverride.mockReturnValue('catalog.products');
    entitlements.hasFeature.mockResolvedValue(false);
    await expect(guard.canActivate(contextWithAuth())).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
