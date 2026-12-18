import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedRequest } from '../auth/access-token.guard';
import { EntitlementService } from './entitlement.service';
import { REQUIRED_FEATURE_KEY } from './require-feature.decorator';

/** Backend-enforced edition entitlement check. UI manifests are advisory only. */
@Injectable()
export class FeatureGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly entitlements: EntitlementService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const feature = this.reflector.getAllAndOverride<string>(
      REQUIRED_FEATURE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!feature) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.auth) throw new ForbiddenException('MISSING_AUTH_CONTEXT');

    const allowed = await this.entitlements.hasFeature(
      request.auth.biz,
      feature,
    );
    if (!allowed) throw new ForbiddenException('FEATURE_DISABLED');
    return true;
  }
}
