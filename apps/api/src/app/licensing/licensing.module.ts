import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EntitlementService } from './entitlement.service';
import { FeatureGuard } from './feature.guard';
import { LicensingController } from './licensing.controller';

@Module({
  imports: [AuthModule],
  controllers: [LicensingController],
  providers: [EntitlementService, FeatureGuard],
  exports: [EntitlementService, FeatureGuard],
})
export class LicensingModule {}
