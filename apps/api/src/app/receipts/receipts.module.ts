import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LicensingModule } from '../licensing/licensing.module';
import { ReceiptService } from './receipt.service';
import { ReceiptsController } from './receipts.controller';

@Module({
  imports: [AuthModule, LicensingModule],
  controllers: [ReceiptsController],
  providers: [ReceiptService],
  exports: [ReceiptService],
})
export class ReceiptsModule {}
