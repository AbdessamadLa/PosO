import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { InventoryModule } from '../inventory/inventory.module';
import { LicensingModule } from '../licensing/licensing.module';
import { OrdersController } from './orders.controller';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';

@Module({
  imports: [AuthModule, InventoryModule, LicensingModule],
  controllers: [OrdersController, SalesController],
  providers: [SalesService],
  exports: [SalesService],
})
export class SalesModule {}
