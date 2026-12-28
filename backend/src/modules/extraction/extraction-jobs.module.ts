import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MediaModule } from '../media/media.module';
import { AiExtractionModule } from './ai-extraction.module';
import { ExtractionJobsController } from './extraction-jobs.controller';
import { ExtractionJobsService } from './extraction-jobs.service';
import { ExtractionProcessor } from './extraction.processor';
import { ExtractionQueueModule } from './extraction-queue.module';
import { ScanSourcesModule } from './scan-sources.module';
@Module({
  imports: [AuthModule, MediaModule, AiExtractionModule, ExtractionQueueModule, ScanSourcesModule],
  controllers: [ExtractionJobsController],
  providers: [ExtractionJobsService, ExtractionProcessor],
  exports: [ExtractionJobsService],
})
export class ExtractionJobsModule {}
