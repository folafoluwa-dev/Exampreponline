import { BullModule } from '@nestjs/bullmq';
import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CbtExamsModule } from '../cbt/cbt-exams.module';
import {
  AdminGamificationBadgesController,
  AdminGamificationChallengesController,
  AdminGamificationConfigController,
} from './admin-gamification.controller';
import { ChallengeService } from './challenge.service';
import { GAMIFICATION_QUEUE } from './gamification.constants';
import { GamificationJobsService } from './gamification-jobs.service';
import { GamificationProcessor } from './gamification.processor';
import { GamificationService } from './gamification.service';
import { LeaderboardService } from './leaderboard.service';
import { LeaderboardsController } from './leaderboards.controller';
import { StudentGamificationController } from './student-gamification.controller';

@Module({
  imports: [
    AuthModule,
    forwardRef(() => CbtExamsModule),
    BullModule.registerQueue({ name: GAMIFICATION_QUEUE }),
  ],
  controllers: [
    StudentGamificationController,
    LeaderboardsController,
    AdminGamificationChallengesController,
    AdminGamificationBadgesController,
    AdminGamificationConfigController,
  ],
  providers: [
    GamificationService,
    LeaderboardService,
    ChallengeService,
    GamificationJobsService,
    GamificationProcessor,
  ],
  exports: [GamificationService, LeaderboardService, ChallengeService, GamificationJobsService],
})
export class GamificationModule {}
