import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentAuth } from '../auth/current-auth.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import type { AccessTokenPayload } from '../auth/token.service';
import { FeatureGuard } from '../licensing/feature.guard';
import { RequiresFeature } from '../licensing/require-feature.decorator';
import { ReportsService } from './reports.service';

@Controller('reports')
@UseGuards(AccessTokenGuard, PermissionsGuard, FeatureGuard)
@RequiresFeature('pos.access')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('daily-sales')
  @RequirePermissions('orders.read')
  dailySales(
    @CurrentAuth() auth: AccessTokenPayload,
    @Query('date') date: string,
  ) {
    return this.reports.dailySales(auth, date);
  }
}
