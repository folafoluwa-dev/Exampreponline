import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MediaModule } from '../media/media.module';
import { ExtractionQueueModule } from './extraction-queue.module';
import { ScanSourcesController } from './scan-sources.controller';
import { ScanSourcesService } from './scan-sources.service';
@Module({
  imports: [AuthModule, MediaModule, ExtractionQueueModule],
  controllers: [ScanSourcesController],
  providers: [ScanSourcesService],
  exports: [ScanSourcesService],
})
export class ScanSourcesModule {}
