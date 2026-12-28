import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CbtExamsModule } from './cbt-exams.module';
import { ExamAttemptsController } from './exam-attempts.controller';
@Module({ imports: [AuthModule, CbtExamsModule], controllers: [ExamAttemptsController] })
export class ExamAttemptsModule {}
