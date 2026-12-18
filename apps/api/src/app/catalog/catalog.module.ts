import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LicensingModule } from '../licensing/licensing.module';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({
  imports: [AuthModule, LicensingModule],
  controllers: [ProductsController],
  providers: [ProductsService],
})
export class CatalogModule {}
