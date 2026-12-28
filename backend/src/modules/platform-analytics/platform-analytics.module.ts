import { Module } from '@nestjs/common';
import { PlatformAnalyticsService } from './platform-analytics.service';

@Module({
  providers: [PlatformAnalyticsService],
  exports: [PlatformAnalyticsService],
})
export class PlatformAnalyticsModule {}
