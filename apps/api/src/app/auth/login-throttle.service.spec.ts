import { LoginThrottleService } from './login-throttle.service';

describe('LoginThrottleService', () => {
  it('allows attempts inside the window and blocks the next one', () => {
    const service = new LoginThrottleService();
    for (let i = 0; i < 20; i++) {
      expect(service.check('ip:AuthController.login', 1000)).toBeNull();
    }
    expect(service.check('ip:AuthController.login', 1000)).toBeGreaterThan(0);
  });

  it('keeps routes and clients isolated', () => {
    const service = new LoginThrottleService();
    for (let i = 0; i < 20; i++) service.check('a:login', 1000);
    expect(service.check('a:login', 1000)).toBeGreaterThan(0);
    expect(service.check('a:pinLogin', 1000)).toBeNull();
    expect(service.check('b:login', 1000)).toBeNull();
  });

  it('releases attempts after the window expires', () => {
    const service = new LoginThrottleService();
    for (let i = 0; i < 20; i++) service.check('ip:login', 1000);
    expect(service.check('ip:login', 1000)).toBeGreaterThan(0);
    expect(service.check('ip:login', 1000 + 15 * 60 * 1000 + 1)).toBeNull();
  });
});
