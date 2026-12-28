import { Module } from '@nestjs/common';
import { ExamScoringService } from './exam-scoring.service';
@Module({ providers: [ExamScoringService], exports: [ExamScoringService] })
export class ExamScoringModule {}
