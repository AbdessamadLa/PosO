import { type ExecutionContext, HttpException } from '@nestjs/common';
import { LoginThrottleGuard } from './login-throttle.guard';
import { LoginThrottleService } from './login-throttle.service';

const headers: Record<string, string> = {};

function contextFor(handlerName: string): ExecutionContext {
  return {
    getClass: () => ({ name: 'AuthController' }),
    getHandler: () => ({ name: handlerName }),
    switchToHttp: () => ({
      getRequest: () => ({ ip: '127.0.0.1' }),
      getResponse: () => ({
        setHeader: (name: string, value: string) => {
          headers[name] = value;
        },
      }),
    }),
  } as unknown as ExecutionContext;
}

describe('LoginThrottleGuard', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    for (const key of Object.keys(headers)) delete headers[key];
  });

  it('returns 429 with Retry-After after repeated login attempts', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1000);
    const guard = new LoginThrottleGuard(new LoginThrottleService());
    for (let i = 0; i < 20; i++) {
      expect(guard.canActivate(contextFor('login'))).toBe(true);
    }

    try {
      guard.canActivate(contextFor('login'));
      throw new Error('EXPECTED_THROTTLE');
    } catch (error) {
      const exception = error as HttpException;
      expect(exception.getStatus()).toBe(429);
      expect(exception.getResponse()).toEqual({
        message: 'TOO_MANY_ATTEMPTS',
      });
      expect(headers['Retry-After']).toEqual(expect.any(String));
    }
  });

  it('does not throttle a different login route', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1000);
    const guard = new LoginThrottleGuard(new LoginThrottleService());
    for (let i = 0; i < 20; i++) guard.canActivate(contextFor('login'));

    expect(guard.canActivate(contextFor('pinLogin'))).toBe(true);
  });
});
