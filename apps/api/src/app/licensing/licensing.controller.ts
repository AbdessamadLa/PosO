import { Controller, Get, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AccessTokenPayload } from '../auth/token.service';
import { EntitlementService } from './entitlement.service';

@Controller('licensing')
@UseGuards(AccessTokenGuard)
export class LicensingController {
  constructor(private readonly entitlements: EntitlementService) {}

  @Get('entitlements')
  current(@CurrentAuth() auth: AccessTokenPayload) {
    return this.entitlements.resolve(auth.biz);
  }
}
