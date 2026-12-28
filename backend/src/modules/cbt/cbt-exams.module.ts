import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { GamificationModule } from '../gamification/gamification.module';
import { CbtExamsController } from './cbt-exams.controller';
import { CbtService } from './cbt.service';
import { ExamScoringModule } from './exam-scoring.module';
import { PaymentsModule } from '../payments/payments.module';
@Module({ imports: [AuthModule, ExamScoringModule, forwardRef(() => GamificationModule), PaymentsModule], controllers: [CbtExamsController], providers: [CbtService], exports: [CbtService] })
export class CbtExamsModule {}
