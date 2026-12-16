import { Controller, Get, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from './access-token.guard';
import { CurrentAuth } from './current-auth.decorator';
import { PermissionsGuard } from './permissions.guard';
import { RequirePermissions } from './require-permissions.decorator';
import type { AccessTokenPayload } from './token.service';

@Controller('authz')
export class AuthorizationController {
  @Get('settings')
  @UseGuards(AccessTokenGuard, PermissionsGuard)
  @RequirePermissions('settings.manage')
  getSettings(@CurrentAuth() auth: AccessTokenPayload) {
    return { ok: true, businessId: auth.biz, required: 'settings.manage' };
  }
}
