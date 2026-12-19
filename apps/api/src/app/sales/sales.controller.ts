import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentAuth } from '../auth/current-auth.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import type { AccessTokenPayload } from '../auth/token.service';
import { FeatureGuard } from '../licensing/feature.guard';
import { RequiresFeature } from '../licensing/require-feature.decorator';
import { ListSalesQueryDto } from './dto';
import { SalesService } from './sales.service';

@Controller('sales')
@UseGuards(AccessTokenGuard, PermissionsGuard, FeatureGuard)
@RequiresFeature('pos.access')
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  @Get()
  @RequirePermissions('orders.read')
  list(
    @CurrentAuth() auth: AccessTokenPayload,
    @Query() query: ListSalesQueryDto,
  ) {
    return this.sales.listSales(auth.biz, query);
  }

  @Get(':saleId')
  @RequirePermissions('orders.read')
  get(
    @CurrentAuth() auth: AccessTokenPayload,
    @Param('saleId') saleId: string,
  ) {
    return this.sales.getSale(auth.biz, saleId);
  }
}
