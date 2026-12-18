import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentAuth } from '../auth/current-auth.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import type { AccessTokenPayload } from '../auth/token.service';
import { FeatureGuard } from '../licensing/feature.guard';
import { RequiresFeature } from '../licensing/require-feature.decorator';
import {
  CreateProductDto,
  ListProductsQueryDto,
  SetProductStatusDto,
  UpdateProductDto,
} from './dto';
import { ProductsService } from './products.service';

@Controller('products')
@UseGuards(AccessTokenGuard, PermissionsGuard, FeatureGuard)
@RequiresFeature('catalog.products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @RequirePermissions('products.read')
  list(
    @CurrentAuth() auth: AccessTokenPayload,
    @Query() query: ListProductsQueryDto,
  ) {
    return this.products.listProducts(auth.biz, query);
  }

  @Post()
  @RequirePermissions('products.manage')
  create(
    @CurrentAuth() auth: AccessTokenPayload,
    @Body() body: CreateProductDto,
  ) {
    return this.products.createProduct(auth, body);
  }

  @Patch(':productId')
  @RequirePermissions('products.manage')
  update(
    @CurrentAuth() auth: AccessTokenPayload,
    @Param('productId') productId: string,
    @Body() body: UpdateProductDto,
  ) {
    return this.products.updateProduct(auth, productId, body);
  }

  @Patch(':productId/status')
  @RequirePermissions('products.manage')
  setStatus(
    @CurrentAuth() auth: AccessTokenPayload,
    @Param('productId') productId: string,
    @Body() body: SetProductStatusDto,
  ) {
    return this.products.setProductStatus(auth, productId, body);
  }
}
