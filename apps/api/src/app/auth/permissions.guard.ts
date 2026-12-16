import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedRequest } from './access-token.guard';
import { REQUIRED_PERMISSIONS_KEY } from './require-permissions.decorator';
import { PermissionsService } from './permissions.service';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permissions: PermissionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(
      REQUIRED_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!required || required.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const auth = request.auth;
    if (!auth) {
      throw new ForbiddenException('MISSING_AUTH_CONTEXT');
    }

    const granted = await this.permissions.hasAllPermissions(
      auth.biz,
      auth.sub,
      required,
    );
    if (!granted) {
      throw new ForbiddenException('MISSING_PERMISSION');
    }

    return true;
  }
}
