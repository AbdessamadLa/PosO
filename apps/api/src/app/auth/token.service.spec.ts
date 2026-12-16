import { JwtService } from '@nestjs/jwt';
import { TokenService } from './token.service';

describe('TokenService', () => {
  const service = new TokenService(
    new JwtService({
      secret: 'test-secret',
      signOptions: { expiresIn: '15m' },
    }),
  );

  it('creates and parses a refresh token', () => {
    const businessId = '11111111-1111-4111-8111-111111111111';
    const sessionId = '22222222-2222-4222-8222-222222222222';
    const created = service.createRefreshToken(businessId, sessionId);

    expect(created.sessionId).toBe(sessionId);
    expect(created.token.startsWith(`rt.${businessId}.${sessionId}.`)).toBe(
      true,
    );

    const parsed = service.parseRefreshToken(created.token);
    expect(parsed.businessId).toBe(businessId);
    expect(parsed.sessionId).toBe(sessionId);
    expect(parsed.tokenHash).toBe(created.tokenHash);
  });

  it('rejects malformed refresh tokens', () => {
    expect(() => service.parseRefreshToken('bad')).toThrow();
  });

  it('issues and verifies access tokens', async () => {
    const token = await service.issueAccessToken({
      userId: '33333333-3333-4333-8333-333333333333',
      businessId: '11111111-1111-4111-8111-111111111111',
      sessionId: '22222222-2222-4222-8222-222222222222',
    });

    await expect(service.verifyAccessToken(token)).resolves.toMatchObject({
      sub: '33333333-3333-4333-8333-333333333333',
      biz: '11111111-1111-4111-8111-111111111111',
      sid: '22222222-2222-4222-8222-222222222222',
      typ: 'access',
    });
  });
});
