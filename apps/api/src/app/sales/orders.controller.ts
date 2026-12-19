import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentAuth } from '../auth/current-auth.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import type { AccessTokenPayload } from '../auth/token.service';
import { FeatureGuard } from '../licensing/feature.guard';
import { RequiresFeature } from '../licensing/require-feature.decorator';
import { CheckoutOrderDto, CreateOrderDto } from './dto';
import { SalesService } from './sales.service';

@Controller('orders')
@UseGuards(AccessTokenGuard, PermissionsGuard, FeatureGuard)
@RequiresFeature('pos.access')
export class OrdersController {
  constructor(private readonly sales: SalesService) {}

  @Post()
  @RequirePermissions('orders.create')
  create(
    @CurrentAuth() auth: AccessTokenPayload,
    @Body() body: CreateOrderDto,
  ) {
    return this.sales.createOrder(auth, body);
  }

  @Get(':orderId')
  @RequirePermissions('orders.read')
  get(
    @CurrentAuth() auth: AccessTokenPayload,
    @Param('orderId') orderId: string,
  ) {
    return this.sales.getOrder(auth.biz, orderId);
  }

  @Post(':orderId/checkout')
  @RequirePermissions('orders.create')
  @RequiresFeature('payments.cash')
  checkout(
    @CurrentAuth() auth: AccessTokenPayload,
    @Param('orderId') orderId: string,
    @Body() body: CheckoutOrderDto,
  ) {
    return this.sales.checkout(auth, orderId, body);
  }
}
