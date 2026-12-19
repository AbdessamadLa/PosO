import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentAuth } from '../auth/current-auth.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import type { AccessTokenPayload } from '../auth/token.service';
import { FeatureGuard } from '../licensing/feature.guard';
import { RequiresFeature } from '../licensing/require-feature.decorator';
import { ReceiptService } from './receipt.service';

@Controller('receipts')
@UseGuards(AccessTokenGuard, PermissionsGuard, FeatureGuard)
@RequiresFeature('pos.access')
export class ReceiptsController {
  constructor(private readonly receipts: ReceiptService) {}

  @Get('sales/:saleId')
  @RequirePermissions('orders.read')
  getBySale(
    @CurrentAuth() auth: AccessTokenPayload,
    @Param('saleId') saleId: string,
  ) {
    return this.receipts.getBySale(auth.biz, saleId);
  }
}
