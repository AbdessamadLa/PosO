import {
  CanActivate,
  ExecutionContext,
  HttpException,
  Injectable,
} from '@nestjs/common';
import { LoginThrottleService } from './login-throttle.service';

interface ThrottledRequest {
  ip?: string;
  socket?: { remoteAddress?: string };
}

interface ThrottledResponse {
  setHeader(name: string, value: string): void;
}

/** Limits repeated login/PIN-login attempts per client IP and route. */
@Injectable()
export class LoginThrottleGuard implements CanActivate {
  constructor(private readonly throttler: LoginThrottleService) {}

  canActivate(context: ExecutionContext): boolean {
    const http = context.switchToHttp();
    const request = http.getRequest<ThrottledRequest>();
    const response = http.getResponse<ThrottledResponse>();
    const ip = request.ip || request.socket?.remoteAddress || 'unknown';
    const route = `${context.getClass().name}.${context.getHandler().name}`;
    const retryAfter = this.throttler.check(`${ip}:${route}`);
    if (retryAfter !== null) {
      response.setHeader('Retry-After', String(retryAfter));
      throw new HttpException({ message: 'TOO_MANY_ATTEMPTS' }, 429);
    }
    return true;
  }
}
