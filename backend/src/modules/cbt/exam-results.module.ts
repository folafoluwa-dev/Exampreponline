import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CbtExamsModule } from './cbt-exams.module';
import { ExamResultsController } from './exam-results.controller';
@Module({ imports: [AuthModule, CbtExamsModule], controllers: [ExamResultsController] })
export class ExamResultsModule {}
