import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CbtExamsModule } from './cbt-exams.module';
import { ExamHistoryController } from './exam-history.controller';
@Module({ imports: [AuthModule, CbtExamsModule], controllers: [ExamHistoryController] })
export class ExamHistoryModule {}
