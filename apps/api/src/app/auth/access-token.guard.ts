import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { TokenService, type AccessTokenPayload } from './token.service';

export interface AuthenticatedRequest {
  headers?: Record<string, string | string[] | undefined>;
  auth?: AccessTokenPayload;
}

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(private readonly tokens: TokenService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers?.authorization;
    const value = Array.isArray(header) ? header[0] : header;
    if (!value?.startsWith('Bearer ')) {
      throw new UnauthorizedException('MISSING_ACCESS_TOKEN');
    }

    const token = value.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedException('MISSING_ACCESS_TOKEN');
    }

    request.auth = await this.tokens.verifyAccessToken(token);
    return true;
  }
}
