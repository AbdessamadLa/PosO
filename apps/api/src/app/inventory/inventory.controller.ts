import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentAuth } from '../auth/current-auth.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import type { AccessTokenPayload } from '../auth/token.service';
import { FeatureGuard } from '../licensing/feature.guard';
import { RequiresFeature } from '../licensing/require-feature.decorator';
import {
  AdjustStockDto,
  CreateStockLocationDto,
  ListMovementsQueryDto,
  ListStockQueryDto,
} from './dto';
import { InventoryService } from './inventory.service';

@Controller('inventory')
@UseGuards(AccessTokenGuard, PermissionsGuard, FeatureGuard)
@RequiresFeature('inventory.basic')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get('locations')
  @RequirePermissions('inventory.read')
  listLocations(@CurrentAuth() auth: AccessTokenPayload) {
    return this.inventory.listLocations(auth.biz);
  }

  @Post('locations')
  @RequirePermissions('inventory.manage')
  createLocation(
    @CurrentAuth() auth: AccessTokenPayload,
    @Body() body: CreateStockLocationDto,
  ) {
    return this.inventory.createLocation(auth, body);
  }

  @Get('balances')
  @RequirePermissions('inventory.read')
  listBalances(
    @CurrentAuth() auth: AccessTokenPayload,
    @Query() query: ListStockQueryDto,
  ) {
    return this.inventory.listBalances(auth.biz, query);
  }

  @Get('movements')
  @RequirePermissions('inventory.read')
  listMovements(
    @CurrentAuth() auth: AccessTokenPayload,
    @Query() query: ListMovementsQueryDto,
  ) {
    return this.inventory.listMovements(auth.biz, query);
  }

  @Post('adjustments')
  @RequirePermissions('inventory.manage')
  adjustStock(
    @CurrentAuth() auth: AccessTokenPayload,
    @Body() body: AdjustStockDto,
  ) {
    return this.inventory.adjustStock(auth, body);
  }
}
