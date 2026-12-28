import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Queue } from 'bullmq';
import { Request } from 'express';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import { ChallengeService } from './challenge.service';
import {
  GAMIFICATION_JOBS,
  GAMIFICATION_QUEUE,
  GamificationJobName,
} from './gamification.constants';
import { GamificationService } from './gamification.service';
import { LeaderboardService } from './leaderboard.service';

export interface GamificationJobPayload {
  userId?: string;
  challengeId?: string;
  requestedById?: string;
}

const JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 5000 },
  removeOnComplete: 100,
  removeOnFail: 200,
};

@Injectable()
export class GamificationJobsService implements OnModuleInit {
  private readonly logger = new Logger(GamificationJobsService.name);

  constructor(
    @InjectQueue(GAMIFICATION_QUEUE)
    private readonly queue: Queue<GamificationJobPayload>,
    private readonly challenges: ChallengeService,
    private readonly gamification: GamificationService,
    private readonly leaderboards: LeaderboardService,
    private readonly audit: AuditService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (process.env.GAMIFICATION_SCHEDULERS_ENABLED === 'false') return;
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.registerSchedulers(),
        new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('Timed out registering gamification schedulers')),
            5000,
          );
          timer.unref?.();
        }),
      ]);
    } catch (error) {
      this.logger.warn(
        `Unable to register gamification repeatable jobs: ${(error as Error).message}`,
      );
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private async registerSchedulers(): Promise<void> {
    await Promise.all([
      this.queue.upsertJobScheduler(
        'gamification-challenge-lifecycle',
        { pattern: '*/5 * * * *' },
        {
          name: GAMIFICATION_JOBS.CHALLENGE_LIFECYCLE,
          data: {},
          opts: JOB_OPTIONS,
        },
      ),
      this.queue.upsertJobScheduler(
        'gamification-streak-maintenance',
        { pattern: '0 * * * *' },
        {
          name: GAMIFICATION_JOBS.STREAK_MAINTENANCE,
          data: {},
          opts: JOB_OPTIONS,
        },
      ),
      this.queue.upsertJobScheduler(
        'gamification-badge-evaluation',
        { pattern: '*/15 * * * *' },
        {
          name: GAMIFICATION_JOBS.BADGE_EVALUATION,
          data: {},
          opts: JOB_OPTIONS,
        },
      ),
      this.queue.upsertJobScheduler(
        'gamification-leaderboard-recalculation',
        { pattern: '*/10 * * * *' },
        {
          name: GAMIFICATION_JOBS.LEADERBOARD_RECALCULATION,
          data: {},
          opts: JOB_OPTIONS,
        },
      ),
    ]);
  }

  async executeJob(
    job: GamificationJobName,
    payload: GamificationJobPayload = {},
  ): Promise<Record<string, unknown>> {
    const executedAt = new Date().toISOString();
    switch (job) {
      case GAMIFICATION_JOBS.CHALLENGE_LIFECYCLE: {
        const result = await this.challenges.processLifecycle();
        return { job, executedAt, ...result };
      }
      case GAMIFICATION_JOBS.STREAK_MAINTENANCE: {
        const result = await this.gamification.runStreakMaintenance();
        return { job, executedAt, ...result };
      }
      case GAMIFICATION_JOBS.BADGE_EVALUATION: {
        if (payload.userId) {
          const result = await this.gamification.evaluateBadgesForUser(payload.userId);
          return {
            job,
            executedAt,
            users: 1,
            badgesAwarded: result.badgesAwarded.length,
            awarded: result.badgesAwarded,
          };
        }
        const result = await this.gamification.evaluateAllBadges();
        return { job, executedAt, ...result };
      }
      case GAMIFICATION_JOBS.LEADERBOARD_RECALCULATION: {
        const result = await this.leaderboards.recalculateAll(payload.challengeId);
        return { job, executedAt, ...result };
      }
      default:
        throw new Error(`Unknown gamification job: ${String(job)}`);
    }
  }

  async enqueue(job: GamificationJobName, payload: GamificationJobPayload = {}) {
    return this.queue.add(job, payload, {
      ...JOB_OPTIONS,
      jobId: `gamification-${job}-${randomUUID()}`,
    });
  }

  async runManual(
    actorId: string,
    job: GamificationJobName,
    payload: GamificationJobPayload,
    request?: Request,
  ) {
    const result = await this.executeJob(job, payload);
    const serializedResult = JSON.parse(JSON.stringify(result)) as Prisma.InputJsonValue;
    await this.audit.record({
      actorId,
      action: 'gamification.job.executed',
      entityType: 'GamificationJob',
      entityId: job,
      metadata: { job, ...payload, result: serializedResult },
      request,
    });
    return result;
  }
}
