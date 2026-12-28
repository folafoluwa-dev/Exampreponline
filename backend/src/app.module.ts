import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import configuration from './config/configuration';
import { validateEnvironment } from './config/env.validation';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { ExaminationTypesModule } from './modules/examination-types/examination-types.module';
import { HealthModule } from './modules/health/health.module';
import { MediaModule } from './modules/media/media.module';
import { QuestionsModule } from './modules/questions/questions.module';
import { CbtExamsModule } from './modules/cbt/cbt-exams.module';
import { ExamAttemptsModule } from './modules/cbt/exam-attempts.module';
import { ExamScoringModule } from './modules/cbt/exam-scoring.module';
import { ExamResultsModule } from './modules/cbt/exam-results.module';
import { ExamHistoryModule } from './modules/cbt/exam-history.module';
import { ScanSourcesModule } from './modules/extraction/scan-sources.module';
import { ExtractionJobsModule } from './modules/extraction/extraction-jobs.module';
import { AiExtractionModule } from './modules/extraction/ai-extraction.module';
import { ExtractionReviewModule } from './modules/extraction/extraction-review.module';
import { ExtractionQueueModule } from './modules/extraction/extraction-queue.module';
import { SubjectsModule } from './modules/subjects/subjects.module';
import { SubtopicsModule } from './modules/subtopics/subtopics.module';
import { TopicsModule } from './modules/topics/topics.module';
import { UsersModule } from './modules/users/users.module';
import { StudentDashboardModule } from './modules/student-dashboard/student-dashboard.module';
import { TeachersModule } from './modules/teachers/teachers.module';
import { LessonsModule } from './modules/lessons/lessons.module';
import { BlogModule } from './modules/blog/blog.module';
import { GamificationModule } from './modules/gamification/gamification.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PlatformAnalyticsModule } from './modules/platform-analytics/platform-analytics.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: [configuration],
      validate: validateEnvironment,
    }),
    PrismaModule,
    AuditModule,
    HealthModule,
    AuthModule,
    UsersModule,
    StudentDashboardModule,
    TeachersModule,
    LessonsModule,
    ExaminationTypesModule,
    SubjectsModule,
    TopicsModule,
    SubtopicsModule,
    MediaModule,
    QuestionsModule,
    CbtExamsModule,
    ExamAttemptsModule,
    ExamScoringModule,
    ExamResultsModule,
    ExamHistoryModule,
    ScanSourcesModule,
    ExtractionJobsModule,
    AiExtractionModule,
    ExtractionReviewModule,
    ExtractionQueueModule,
    BlogModule,
    GamificationModule,
    PaymentsModule,
    NotificationsModule,
    PlatformAnalyticsModule,
  ],
})
export class AppModule {}
