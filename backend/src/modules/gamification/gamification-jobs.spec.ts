import { Logger } from '@nestjs/common';
import { GAMIFICATION_JOBS } from './gamification.constants';
import { GamificationJobsService } from './gamification-jobs.service';
import { GamificationProcessor } from './gamification.processor';

describe('GamificationJobsService and processor', () => {
  const queue = {
    upsertJobScheduler: jest.fn(),
    add: jest.fn(),
  };
  const challenges = {
    processLifecycle: jest.fn(),
  };
  const gamification = {
    runStreakMaintenance: jest.fn(),
    evaluateBadgesForUser: jest.fn(),
    evaluateAllBadges: jest.fn(),
  };
  const leaderboards = {
    recalculateAll: jest.fn(),
  };
  const audit = {
    record: jest.fn(),
  };

  let service: GamificationJobsService;
  let processor: GamificationProcessor;

  beforeEach(() => {
    jest.clearAllMocks();
    queue.upsertJobScheduler.mockResolvedValue({});
    queue.add.mockResolvedValue({ id: 'job-1' });
    audit.record.mockResolvedValue({});
    service = new GamificationJobsService(
      queue as never,
      challenges as never,
      gamification as never,
      leaderboards as never,
      audit as never,
    );
    processor = new GamificationProcessor(service);
  });

  it('registers repeatable schedulers for every gamification job on module init', async () => {
    await service.onModuleInit();

    expect(queue.upsertJobScheduler).toHaveBeenCalledTimes(4);
    const calls = queue.upsertJobScheduler.mock.calls as Array<
      [string, { pattern: string }, { name: string; data: unknown; opts: unknown }]
    >;
    const scheduledJobs = calls.map((call) => call[2].name);
    expect(scheduledJobs.sort()).toEqual(Object.values(GAMIFICATION_JOBS).sort());
    for (const call of calls) {
      expect(call[2].opts).toMatchObject({
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
      });
    }
  });

  it('skips scheduler registration when schedulers are disabled by environment', async () => {
    const previous = process.env.GAMIFICATION_SCHEDULERS_ENABLED;
    process.env.GAMIFICATION_SCHEDULERS_ENABLED = 'false';
    try {
      await service.onModuleInit();
      expect(queue.upsertJobScheduler).not.toHaveBeenCalled();
    } finally {
      if (previous === undefined) {
        delete process.env.GAMIFICATION_SCHEDULERS_ENABLED;
      } else {
        process.env.GAMIFICATION_SCHEDULERS_ENABLED = previous;
      }
    }
  });

  it('enqueues jobs with three retry attempts and exponential backoff', async () => {
    await service.enqueue(GAMIFICATION_JOBS.BADGE_EVALUATION, { userId: 'user-1' });

    expect(queue.add).toHaveBeenCalledWith(
      GAMIFICATION_JOBS.BADGE_EVALUATION,
      { userId: 'user-1' },
      expect.objectContaining({
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
      }),
    );
    const addCalls = queue.add.mock.calls as Array<[string, unknown, { jobId: string }]>;
    expect(addCalls[0][2].jobId).toContain('gamification-badge-evaluation-');
  });

  it('dispatches each job to idempotent service operations', async () => {
    challenges.processLifecycle.mockResolvedValue({ activated: 1, completed: 0 });
    gamification.runStreakMaintenance.mockResolvedValue({ reset: 2 });
    gamification.evaluateBadgesForUser.mockResolvedValue({ badgesAwarded: [{ id: 'b1' }] });
    gamification.evaluateAllBadges.mockResolvedValue({ users: 3, badgesAwarded: 1 });
    leaderboards.recalculateAll.mockResolvedValue({
      periods: [],
      challenges: 1,
      challengeEntries: 2,
    });

    await expect(service.executeJob(GAMIFICATION_JOBS.CHALLENGE_LIFECYCLE)).resolves.toMatchObject({
      activated: 1,
      completed: 0,
    });
    await expect(service.executeJob(GAMIFICATION_JOBS.STREAK_MAINTENANCE)).resolves.toMatchObject({
      reset: 2,
    });
    await expect(
      service.executeJob(GAMIFICATION_JOBS.BADGE_EVALUATION, { userId: 'user-1' }),
    ).resolves.toMatchObject({ users: 1, badgesAwarded: 1 });
    await expect(service.executeJob(GAMIFICATION_JOBS.BADGE_EVALUATION)).resolves.toMatchObject({
      users: 3,
      badgesAwarded: 1,
    });
    await expect(
      service.executeJob(GAMIFICATION_JOBS.LEADERBOARD_RECALCULATION, { challengeId: 'c1' }),
    ).resolves.toMatchObject({ challenges: 1, challengeEntries: 2 });

    expect(gamification.evaluateBadgesForUser).toHaveBeenCalledWith('user-1');
    expect(leaderboards.recalculateAll).toHaveBeenCalledWith('c1');
  });

  it('propagates execution errors so BullMQ can retry failed jobs', async () => {
    challenges.processLifecycle.mockRejectedValueOnce(new Error('database unavailable'));
    await expect(service.executeJob(GAMIFICATION_JOBS.CHALLENGE_LIFECYCLE)).rejects.toThrow(
      'database unavailable',
    );

    challenges.processLifecycle.mockResolvedValueOnce({ activated: 0, completed: 0 });
    await expect(
      processor.process({ name: GAMIFICATION_JOBS.CHALLENGE_LIFECYCLE } as never),
    ).resolves.toMatchObject({ activated: 0, completed: 0 });
  });

  it('records an audit entry when a job is triggered manually', async () => {
    gamification.runStreakMaintenance.mockResolvedValue({ reset: 4 });
    await service.runManual('admin-1', GAMIFICATION_JOBS.STREAK_MAINTENANCE, {});

    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'admin-1',
        action: 'gamification.job.executed',
        entityType: 'GamificationJob',
        entityId: GAMIFICATION_JOBS.STREAK_MAINTENANCE,
      }),
    );
  });

  it('logs worker failures with retry context', () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    try {
      processor.onFailed(
        {
          id: 'job-1',
          name: GAMIFICATION_JOBS.CHALLENGE_LIFECYCLE,
          attemptsMade: 1,
          opts: { attempts: 3 },
        } as never,
        new Error('transient'),
      );
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('attempt 1/3'));
      processor.onFailed(
        {
          id: 'job-1',
          name: GAMIFICATION_JOBS.CHALLENGE_LIFECYCLE,
          attemptsMade: 3,
          opts: { attempts: 3 },
        } as never,
        new Error('fatal'),
      );
      expect(error).toHaveBeenCalledWith(expect.stringContaining('exhausted retries'));
    } finally {
      warn.mockRestore();
      error.mockRestore();
    }
  });
});
