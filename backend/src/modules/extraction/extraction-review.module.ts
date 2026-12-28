import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { QuestionsModule } from '../questions/questions.module';
import { ExtractionJobsModule } from './extraction-jobs.module';
import { ExtractionReviewController } from './extraction-review.controller';
import { ExtractionReviewService } from './extraction-review.service';
@Module({
  imports: [AuthModule, QuestionsModule, ExtractionJobsModule],
  controllers: [ExtractionReviewController],
  providers: [ExtractionReviewService],
})
export class ExtractionReviewModule {}
