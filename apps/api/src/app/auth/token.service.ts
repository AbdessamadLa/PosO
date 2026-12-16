import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, randomUUID } from 'node:crypto';

export interface AccessTokenPayload {
  sub: string;
  biz: string;
  sid: string;
  typ: 'access';
}

export interface RefreshTokenParts {
  businessId: string;
  sessionId: string;
  secret: string;
  tokenHash: string;
}

@Injectable()
export class TokenService {
  constructor(private readonly jwtService: JwtService) {}

  async issueAccessToken(input: {
    userId: string;
    businessId: string;
    sessionId: string;
  }): Promise<string> {
    const payload: AccessTokenPayload = {
      sub: input.userId,
      biz: input.businessId,
      sid: input.sessionId,
      typ: 'access',
    };

    return this.jwtService.signAsync(payload);
  }

  async verifyAccessToken(token: string): Promise<AccessTokenPayload> {
    const payload =
      await this.jwtService.verifyAsync<AccessTokenPayload>(token);
    if (
      payload.typ !== 'access' ||
      typeof payload.sub !== 'string' ||
      typeof payload.biz !== 'string' ||
      typeof payload.sid !== 'string'
    ) {
      throw new UnauthorizedException('Invalid access token');
    }
    return payload;
  }

  createRefreshToken(
    businessId: string,
    sessionId: string = randomUUID(),
  ): {
    token: string;
    sessionId: string;
    tokenHash: string;
  } {
    const secret = randomBytes(48).toString('base64url');
    const token = `rt.${businessId}.${sessionId}.${secret}`;
    return { token, sessionId, tokenHash: this.hashRefreshToken(token) };
  }

  parseRefreshToken(token: string): RefreshTokenParts {
    const parts = token.split('.');
    if (parts.length !== 4 || parts[0] !== 'rt') {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const [, businessId, sessionId, secret] = parts;
    if (!this.isUuid(businessId) || !this.isUuid(sessionId) || !secret) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    return {
      businessId,
      sessionId,
      secret,
      tokenHash: this.hashRefreshToken(token),
    };
  }

  hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private isUuid(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    );
  }
}
