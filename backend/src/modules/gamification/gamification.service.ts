import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttemptMode,
  Badge,
  ChallengeParticipantStatus,
  ChallengeStatus,
  PointReason,
  Prisma,
  UserRole,
  UserStatus,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { Request } from 'express';
import { buildPaginationMeta, getPaginationSkip } from '../../common/utils/pagination';
import { resolveSlug } from '../../common/utils/slug';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  BADGE_CRITERIA_DEFAULTS,
  BADGE_CRITERIA_TYPES,
  BadgeCriteriaConfig,
  BadgeCriteriaType,
  DEFAULT_GAMIFICATION_REWARDS,
  DEFAULT_GAMIFICATION_RULES,
  DEFAULT_LEADERBOARD_SETTINGS,
  GAMIFICATION_SETTING_KEYS,
  GamificationRewardsConfig,
  GamificationRulesConfig,
  LeaderboardSettingsConfig,
} from './gamification.constants';
import {
  BadgeEvaluationData,
  computeStreakUpdate,
  currentUtcDateKey,
  meetsBadgeCriteria,
  startOfUtcDay,
  startOfYesterdayUtc,
} from './gamification-rules';
import { LeaderboardService } from './leaderboard.service';
import {
  AdminAdjustPointsDto,
  CreateBadgeDto,
  ListPointTransactionsDto,
  UpdateBadgeDto,
  UpdateGamificationPrivacyDto,
  UpdateLeaderboardSettingsDto,
  UpdateRewardsConfigDto,
  UpdateRulesConfigDto,
} from './dto/gamification.dto';

type Db = Prisma.TransactionClient | PrismaService;

export interface PointAwardInput {
  delta: number;
  reason: PointReason;
  description?: string | null;
  referenceType?: string | null;
  referenceId?: string | null;
}

export interface AwardedBadgeSummary {
  id: string;
  badgeId: string;
  name: string;
  slug: string;
  description: string | null;
  awardedAt: Date;
  awardReason: string | null;
  pointsAwarded: number;
}

interface ResultSnapshot {
  percentage: number;
  totalQuestions: number;
  unansweredCount: number;
  statistics: unknown;
  attemptId: string;
}

export interface HandleExamSummary {
  processed: boolean;
  alreadyProcessed: boolean;
  awardedPoints: number;
  badgesAwarded: AwardedBadgeSummary[];
  challengeCompleted: boolean;
  challengeId: string | null;
  participantRank: number | null;
  streak: {
    currentStreakDays: number;
    longestStreakDays: number;
    lastActivityAt: Date | null;
    isNewDay: boolean;
    reset: boolean;
  };
}

const badgeCriteriaTypes = new Set<string>(BADGE_CRITERIA_TYPES);

@Injectable()
export class GamificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly leaderboard: LeaderboardService,
  ) {}

  // ------------------------------------------------------------------ Config
  private parseRewards(value: unknown): GamificationRewardsConfig {
    const source =
      value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
    const num = (key: keyof GamificationRewardsConfig, fallback: number): number => {
      const candidate = source[key];
      return typeof candidate === 'number' && Number.isFinite(candidate) && candidate >= 0
        ? Math.floor(candidate)
        : fallback;
    };
    const streakMilestones = Array.isArray(source.streakMilestones)
      ? (source.streakMilestones as unknown[])
          .map((item) => {
            if (!item || typeof item !== 'object') return null;
            const row = item as Record<string, unknown>;
            if (
              typeof row.days !== 'number' ||
              !Number.isFinite(row.days) ||
              row.days < 1 ||
              typeof row.points !== 'number' ||
              !Number.isFinite(row.points) ||
              row.points < 0
            ) {
              return null;
            }
            return { days: Math.floor(row.days), points: Math.floor(row.points) };
          })
          .filter((item): item is { days: number; points: number } => item !== null)
      : DEFAULT_GAMIFICATION_REWARDS.streakMilestones;
    const performanceMilestones = Array.isArray(source.performanceMilestones)
      ? (source.performanceMilestones as unknown[])
          .map((item) => {
            if (!item || typeof item !== 'object') return null;
            const row = item as Record<string, unknown>;
            if (
              typeof row.key !== 'string' ||
              typeof row.threshold !== 'number' ||
              !Number.isFinite(row.threshold) ||
              typeof row.points !== 'number' ||
              !Number.isFinite(row.points) ||
              row.points < 0
            ) {
              return null;
            }
            return {
              key: row.key,
              metric: 'PERCENTAGE' as const,
              threshold: row.threshold,
              points: Math.floor(row.points),
            };
          })
          .filter(
            (
              item,
            ): item is {
              key: string;
              metric: 'PERCENTAGE';
              threshold: number;
              points: number;
            } => item !== null,
          )
      : DEFAULT_GAMIFICATION_REWARDS.performanceMilestones;
    return {
      practiceExamPoints: num(
        'practiceExamPoints',
        DEFAULT_GAMIFICATION_REWARDS.practiceExamPoints,
      ),
      cbtExamPoints: num('cbtExamPoints', DEFAULT_GAMIFICATION_REWARDS.cbtExamPoints),
      challengeCompletionFallbackPoints: num(
        'challengeCompletionFallbackPoints',
        DEFAULT_GAMIFICATION_REWARDS.challengeCompletionFallbackPoints,
      ),
      streakDailyPoints: num('streakDailyPoints', DEFAULT_GAMIFICATION_REWARDS.streakDailyPoints),
      badgeAwardPoints: num('badgeAwardPoints', DEFAULT_GAMIFICATION_REWARDS.badgeAwardPoints),
      streakMilestones,
      performanceMilestones,
    };
  }

  private parseRules(value: unknown): GamificationRulesConfig {
    const source =
      value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
    const activities = Array.isArray(source.qualifyingActivities)
      ? (source.qualifyingActivities as unknown[]).filter(
          (item): item is 'EXAM_COMPLETED' | 'CHALLENGE_COMPLETED' =>
            item === 'EXAM_COMPLETED' || item === 'CHALLENGE_COMPLETED',
        )
      : [...DEFAULT_GAMIFICATION_RULES.qualifyingActivities];
    return {
      qualifyingActivities:
        activities.length > 0 ? activities : [...DEFAULT_GAMIFICATION_RULES.qualifyingActivities],
      timezone: 'UTC',
      maxPointsPerAdjustment:
        typeof source.maxPointsPerAdjustment === 'number' &&
        Number.isFinite(source.maxPointsPerAdjustment) &&
        source.maxPointsPerAdjustment >= 1
          ? Math.floor(source.maxPointsPerAdjustment)
          : DEFAULT_GAMIFICATION_RULES.maxPointsPerAdjustment,
    };
  }

  private parseLeaderboardSettings(value: unknown): LeaderboardSettingsConfig {
    const source =
      value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
    const maxLimit =
      typeof source.maxLimit === 'number' &&
      Number.isFinite(source.maxLimit) &&
      source.maxLimit >= 1
        ? Math.min(100, Math.floor(source.maxLimit))
        : DEFAULT_LEADERBOARD_SETTINGS.maxLimit;
    const defaultLimit =
      typeof source.defaultLimit === 'number' &&
      Number.isFinite(source.defaultLimit) &&
      source.defaultLimit >= 1
        ? Math.min(maxLimit, Math.floor(source.defaultLimit))
        : Math.min(maxLimit, DEFAULT_LEADERBOARD_SETTINGS.defaultLimit);
    return {
      enabled:
        typeof source.enabled === 'boolean' ? source.enabled : DEFAULT_LEADERBOARD_SETTINGS.enabled,
      defaultLimit,
      maxLimit,
      minPointsToAppear:
        typeof source.minPointsToAppear === 'number' &&
        Number.isFinite(source.minPointsToAppear) &&
        source.minPointsToAppear >= 0
          ? Math.floor(source.minPointsToAppear)
          : DEFAULT_LEADERBOARD_SETTINGS.minPointsToAppear,
      publicChallengeLeaderboards:
        typeof source.publicChallengeLeaderboards === 'boolean'
          ? source.publicChallengeLeaderboards
          : DEFAULT_LEADERBOARD_SETTINGS.publicChallengeLeaderboards,
    };
  }

  private async readSetting(key: string, db: Db = this.prisma): Promise<unknown> {
    const row = await db.platformSetting.findUnique({
      where: { key },
      select: { value: true },
    });
    return row?.value ?? null;
  }

  async getRewardsConfig(db: Db = this.prisma): Promise<GamificationRewardsConfig> {
    return this.parseRewards(await this.readSetting(GAMIFICATION_SETTING_KEYS.REWARDS, db));
  }

  async getRulesConfig(db: Db = this.prisma): Promise<GamificationRulesConfig> {
    return this.parseRules(await this.readSetting(GAMIFICATION_SETTING_KEYS.RULES, db));
  }

  async getLeaderboardSettings(db: Db = this.prisma): Promise<LeaderboardSettingsConfig> {
    return this.parseLeaderboardSettings(
      await this.readSetting(GAMIFICATION_SETTING_KEYS.LEADERBOARD, db),
    );
  }

  private async writeSetting(
    tx: Prisma.TransactionClient,
    actorId: string,
    key: string,
    value: Prisma.InputJsonValue,
    description: string,
    category: string,
  ): Promise<void> {
    await tx.platformSetting.upsert({
      where: { key },
      create: {
        key,
        value,
        description,
        category,
        isPublic: false,
        updatedById: actorId,
      },
      update: { value, description, category, updatedById: actorId },
    });
  }

  async updateRewardsConfig(
    actorId: string,
    dto: UpdateRewardsConfigDto,
    request?: Request,
  ): Promise<GamificationRewardsConfig> {
    const current = await this.getRewardsConfig();
    const next = this.parseRewards({
      ...current,
      ...Object.fromEntries(Object.entries(dto).filter(([, value]) => value !== undefined)),
    });
    await this.prisma.$transaction(async (tx) => {
      await this.writeSetting(
        tx,
        actorId,
        GAMIFICATION_SETTING_KEYS.REWARDS,
        next as unknown as Prisma.InputJsonValue,
        'Point reward configuration for exams, challenges, streaks and badges',
        'gamification',
      );
      await this.audit.record(
        {
          actorId,
          action: 'gamification.rewards.updated',
          entityType: 'PlatformSetting',
          entityId: GAMIFICATION_SETTING_KEYS.REWARDS,
          metadata: next as unknown as Prisma.InputJsonValue,
          request,
        },
        tx,
      );
    });
    return next;
  }

  async updateRulesConfig(
    actorId: string,
    dto: UpdateRulesConfigDto,
    request?: Request,
  ): Promise<GamificationRulesConfig> {
    const current = await this.getRulesConfig();
    const next = this.parseRules({ ...current, ...dto, timezone: 'UTC' });
    await this.prisma.$transaction(async (tx) => {
      await this.writeSetting(
        tx,
        actorId,
        GAMIFICATION_SETTING_KEYS.RULES,
        next as unknown as Prisma.InputJsonValue,
        'Qualifying activities and point adjustment rules',
        'gamification',
      );
      await this.audit.record(
        {
          actorId,
          action: 'gamification.rules.updated',
          entityType: 'PlatformSetting',
          entityId: GAMIFICATION_SETTING_KEYS.RULES,
          metadata: { ...next },
          request,
        },
        tx,
      );
    });
    return next;
  }

  async updateLeaderboardSettings(
    actorId: string,
    dto: UpdateLeaderboardSettingsDto,
    request?: Request,
  ): Promise<LeaderboardSettingsConfig> {
    const current = await this.getLeaderboardSettings();
    const candidate = { ...current, ...dto };
    if (candidate.defaultLimit > candidate.maxLimit) {
      throw new BadRequestException('defaultLimit cannot exceed maxLimit');
    }
    const next = this.parseLeaderboardSettings(candidate);
    await this.prisma.$transaction(async (tx) => {
      await this.writeSetting(
        tx,
        actorId,
        GAMIFICATION_SETTING_KEYS.LEADERBOARD,
        next as unknown as Prisma.InputJsonValue,
        'Leaderboard visibility, limits and minimum score configuration',
        'gamification',
      );
      await this.audit.record(
        {
          actorId,
          action: 'gamification.leaderboard_settings.updated',
          entityType: 'PlatformSetting',
          entityId: GAMIFICATION_SETTING_KEYS.LEADERBOARD,
          metadata: { ...next },
          request,
        },
        tx,
      );
    });
    return next;
  }

  // ------------------------------------------------------------------ Points ledger
  private async balanceInDb(db: Db, userId: string): Promise<number> {
    const aggregate = await db.pointTransaction.aggregate({
      where: { userId },
      _sum: { delta: true },
    });
    return aggregate._sum.delta ?? 0;
  }

  async getBalance(userId: string, db: Db = this.prisma): Promise<number> {
    return this.balanceInDb(db, userId);
  }

  private async applyLedgerEntryTx(
    tx: Prisma.TransactionClient,
    userId: string,
    input: PointAwardInput,
    options: { allowNegative?: boolean } = {},
  ) {
    if (!Number.isInteger(input.delta)) {
      throw new BadRequestException('Point delta must be an integer');
    }
    if (input.delta < 0 && !options.allowNegative) {
      throw new BadRequestException('Point awards cannot be negative');
    }
    if (Boolean(input.referenceType) !== Boolean(input.referenceId)) {
      throw new BadRequestException('referenceType and referenceId must be provided together');
    }
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`points:${userId}`}, 0))`;
    if (input.referenceType && input.referenceId) {
      const existing = await tx.pointTransaction.findFirst({
        where: { referenceType: input.referenceType, referenceId: input.referenceId },
      });
      if (existing) {
        return { transaction: existing, created: false };
      }
    }
    if (input.delta < 0) {
      const currentBalance = await this.balanceInDb(tx, userId);
      if (currentBalance + input.delta < 0) {
        throw new BadRequestException('Adjustment would result in a negative points balance');
      }
    }
    const transaction = await tx.pointTransaction.create({
      data: {
        userId,
        delta: input.delta,
        reason: input.reason,
        description: input.description ?? null,
        referenceType: input.referenceType ?? null,
        referenceId: input.referenceId ?? null,
      },
    });
    if (input.delta !== 0) {
      await tx.studentProfile.upsert({
        where: { userId },
        create: { userId, pointsBalance: input.delta },
        update: { pointsBalance: { increment: input.delta } },
      });
    }
    return { transaction, created: true };
  }

  async awardPoints(userId: string, input: PointAwardInput) {
    return this.prisma.$transaction((tx) => this.applyLedgerEntryTx(tx, userId, input));
  }

  private async assertStudentUser(db: Db, userId: string) {
    const user = await db.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, role: true, status: true },
    });
    if (!user) throw new NotFoundException('User not found');
    if (user.role !== UserRole.STUDENT) {
      throw new BadRequestException('Points can only be adjusted for student accounts');
    }
    return user;
  }

  async adjustPoints(actorId: string, dto: AdminAdjustPointsDto, request?: Request) {
    if (dto.delta === 0) {
      throw new BadRequestException('Adjustment delta must not be zero');
    }
    const rules = await this.getRulesConfig();
    if (Math.abs(dto.delta) > rules.maxPointsPerAdjustment) {
      throw new BadRequestException(
        `Adjustment magnitude exceeds the configured limit of ${rules.maxPointsPerAdjustment}`,
      );
    }
    const referenceId = dto.idempotencyKey
      ? `admin:${actorId}:${dto.userId}:${dto.idempotencyKey.trim()}`
      : `manual:${randomUUID()}`;
    const outcome = await this.prisma.$transaction(async (tx) => {
      await this.assertStudentUser(tx, dto.userId);
      const existing = await tx.pointTransaction.findFirst({
        where: { referenceType: 'admin_adjustment', referenceId },
      });
      if (existing) {
        return {
          transaction: existing,
          created: false,
          balance: await this.balanceInDb(tx, existing.userId),
        };
      }
      const applied = await this.applyLedgerEntryTx(
        tx,
        dto.userId,
        {
          delta: dto.delta,
          reason: PointReason.ADMIN_ADJUSTMENT,
          description: dto.description ?? 'Administrative point adjustment',
          referenceType: 'admin_adjustment',
          referenceId,
        },
        { allowNegative: true },
      );
      const balance = await this.balanceInDb(tx, dto.userId);
      if (applied.created) {
        await this.audit.record(
          {
            actorId,
            action: 'gamification.points.adjusted',
            entityType: 'PointTransaction',
            entityId: applied.transaction.id,
            description: `Adjusted points for user ${dto.userId} by ${dto.delta}`,
            metadata: {
              userId: dto.userId,
              delta: dto.delta,
              description: dto.description ?? null,
              idempotencyKey: dto.idempotencyKey ?? null,
              balance,
            },
            request,
          },
          tx,
        );
      }
      return { transaction: applied.transaction, created: applied.created, balance };
    });
    return outcome;
  }

  async getStudentPoints(
    userId: string,
    query: { page: number; limit: number; reason?: PointReason },
  ) {
    const page = query.page;
    const limit = query.limit;
    const where: Prisma.PointTransactionWhereInput = {
      userId,
      ...(query.reason ? { reason: query.reason } : {}),
    };
    const [balance, totalEarned, totalDeducted, total, transactions] = await Promise.all([
      this.balanceInDb(this.prisma, userId),
      this.prisma.pointTransaction.aggregate({
        where: { userId, delta: { gt: 0 } },
        _sum: { delta: true },
      }),
      this.prisma.pointTransaction.aggregate({
        where: { userId, delta: { lt: 0 } },
        _sum: { delta: true },
      }),
      this.prisma.pointTransaction.count({ where }),
      this.prisma.pointTransaction.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: getPaginationSkip(page, limit),
        take: limit,
        select: {
          id: true,
          delta: true,
          reason: true,
          description: true,
          referenceType: true,
          referenceId: true,
          createdAt: true,
        },
      }),
    ]);
    return {
      balance,
      totalEarned: totalEarned._sum.delta ?? 0,
      totalDeducted: totalDeducted._sum.delta ?? 0,
      history: transactions,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async listPointTransactions(query: ListPointTransactionsDto) {
    const page = query.page;
    const limit = query.limit;
    const where: Prisma.PointTransactionWhereInput = {
      ...(query.userId ? { userId: query.userId } : {}),
      ...(query.reason ? { reason: query.reason } : {}),
    };
    const [total, transactions] = await Promise.all([
      this.prisma.pointTransaction.count({ where }),
      this.prisma.pointTransaction.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: getPaginationSkip(page, limit),
        take: limit,
        select: {
          id: true,
          userId: true,
          delta: true,
          reason: true,
          description: true,
          referenceType: true,
          referenceId: true,
          createdAt: true,
          user: { select: { id: true, firstName: true, lastName: true, email: true } },
        },
      }),
    ]);
    return { data: transactions, meta: buildPaginationMeta(page, limit, total) };
  }

  // ------------------------------------------------------------------ Streaks
  async getStudentStreaks(userId: string) {
    const [stats, rules] = await Promise.all([
      this.prisma.studentStatistics.findUnique({ where: { userId } }),
      this.getRulesConfig(),
    ]);
    const now = new Date();
    const yesterdayStart = startOfYesterdayUtc(now);
    const lastActivityAt = stats?.lastActivityAt ?? null;
    const effectiveCurrent =
      lastActivityAt && lastActivityAt.getTime() < yesterdayStart.getTime()
        ? 0
        : (stats?.currentStreakDays ?? 0);
    return {
      currentStreakDays: effectiveCurrent,
      longestStreakDays: stats?.longestStreakDays ?? 0,
      lastActivityAt,
      timezone: 'UTC',
      qualifyingActivities: rules.qualifyingActivities,
      todayActive: lastActivityAt
        ? lastActivityAt.getTime() >= startOfUtcDay(now).getTime()
        : false,
      today: currentUtcDateKey(now),
    };
  }

  private async applyStreakActivityTx(
    tx: Prisma.TransactionClient,
    userId: string,
    activityAt: Date,
    rewards: GamificationRewardsConfig,
    resultSnapshot: ResultSnapshot | null,
    countForStreak = true,
  ): Promise<{
    streak: {
      currentStreakDays: number;
      longestStreakDays: number;
      lastActivityAt: Date | null;
      isNewDay: boolean;
      reset: boolean;
    };
    pointsAwarded: number;
  }> {
    const currentStats = await tx.studentStatistics.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
    const update = computeStreakUpdate(
      {
        currentStreakDays: currentStats.currentStreakDays,
        longestStreakDays: currentStats.longestStreakDays,
        lastActivityAt: currentStats.lastActivityAt,
      },
      activityAt,
    );

    let pointsAwarded = 0;
    let nextCurrentStreak = currentStats.currentStreakDays;
    let nextLongestStreak = currentStats.longestStreakDays;
    let nextLastActivityAt = currentStats.lastActivityAt;
    let isNewDay = false;
    let reset = false;

    if (countForStreak) {
      nextCurrentStreak = update.currentStreakDays;
      nextLongestStreak = Math.max(currentStats.longestStreakDays, update.longestStreakDays);
      nextLastActivityAt = update.lastActivityAt;
      isNewDay = update.isNewDay;
      reset = update.reset;
      if (update.isNewDay) {
        const daily = await this.applyLedgerEntryTx(tx, userId, {
          delta: rewards.streakDailyPoints,
          reason: PointReason.STUDY_STREAK,
          description: `Daily activity streak (${update.dayKey})`,
          referenceType: 'streak_day',
          referenceId: `${userId}:${update.dayKey}`,
        });
        if (daily.created) pointsAwarded += rewards.streakDailyPoints;
        const milestones = [...rewards.streakMilestones].sort((a, b) => a.days - b.days);
        for (const milestone of milestones) {
          if (nextCurrentStreak < milestone.days) continue;
          const award = await this.applyLedgerEntryTx(tx, userId, {
            delta: milestone.points,
            reason: PointReason.STUDY_STREAK,
            description: `Reached a ${milestone.days}-day study streak`,
            referenceType: 'streak_milestone',
            referenceId: `${userId}:${milestone.days}`,
          });
          if (award.created) pointsAwarded += milestone.points;
        }
      }
    }

    if (resultSnapshot) {
      const priorAttempts = currentStats.totalAttempts;
      const priorAverage = Number(currentStats.averageScore ?? 0);
      const newAttempts = priorAttempts + 1;
      const newAverage = Number(
        ((priorAverage * priorAttempts + resultSnapshot.percentage) / newAttempts).toFixed(2),
      );
      await tx.studentStatistics.update({
        where: { userId },
        data: {
          ...(countForStreak
            ? {
                currentStreakDays: nextCurrentStreak,
                longestStreakDays: nextLongestStreak,
                lastActivityAt: nextLastActivityAt,
              }
            : {}),
          totalAttempts: newAttempts,
          totalQuestionsAnswered: {
            increment: Math.max(0, resultSnapshot.totalQuestions - resultSnapshot.unansweredCount),
          },
          averageScore: new Prisma.Decimal(newAverage.toFixed(2)),
        },
      });
    } else {
      await tx.studentStatistics.update({
        where: { userId },
        data: {
          currentStreakDays: nextCurrentStreak,
          longestStreakDays: nextLongestStreak,
          lastActivityAt: nextLastActivityAt,
        },
      });
    }
    return {
      streak: {
        currentStreakDays: nextCurrentStreak,
        longestStreakDays: nextLongestStreak,
        lastActivityAt: nextLastActivityAt,
        isNewDay,
        reset,
      },
      pointsAwarded,
    };
  }

  async runStreakMaintenance(now = new Date()): Promise<{ reset: number }> {
    const cutoff = startOfYesterdayUtc(now);
    const result = await this.prisma.studentStatistics.updateMany({
      where: {
        currentStreakDays: { gt: 0 },
        OR: [{ lastActivityAt: null }, { lastActivityAt: { lt: cutoff } }],
      },
      data: { currentStreakDays: 0 },
    });
    return { reset: result.count };
  }

  // ------------------------------------------------------------------ Badges
  private parseBadgeCriteria(raw: unknown): BadgeCriteriaConfig | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const source = raw as Record<string, unknown>;
    if (typeof source.type !== 'string' || !badgeCriteriaTypes.has(source.type)) {
      return null;
    }
    const type = source.type as BadgeCriteriaType;
    const defaults = BADGE_CRITERIA_DEFAULTS[type];
    const criteria: BadgeCriteriaConfig = { ...defaults, type };
    if (type === 'CONSISTENT_DAILY_PRACTICE' && typeof source.days === 'number') {
      criteria.days = source.days;
    }
    if (
      (type === 'HIGH_EXAM_SCORE' || type === 'SUBJECT_MASTERY') &&
      typeof source.minPercentage === 'number'
    ) {
      criteria.minPercentage = source.minPercentage;
    }
    if (type === 'SUBJECT_MASTERY' && typeof source.minAttempts === 'number') {
      criteria.minAttempts = source.minAttempts;
    }
    if (type === 'CHALLENGE_COMPLETION' && typeof source.count === 'number') {
      criteria.count = source.count;
    }
    if (type === 'POINTS_THRESHOLD' && typeof source.minPoints === 'number') {
      criteria.minPoints = source.minPoints;
    }
    if (
      (type === 'HIGH_EXAM_SCORE' || type === 'SUBJECT_MASTERY') &&
      typeof source.minQuestions === 'number'
    ) {
      criteria.minQuestions = source.minQuestions;
    }
    if (type === 'SUBJECT_MASTERY' && typeof source.subjectId === 'string') {
      criteria.subjectId = source.subjectId;
    }
    return criteria;
  }

  private normalizeBadgeCriteriaInput(input: BadgeCriteriaConfig): BadgeCriteriaConfig {
    const type = input.type;
    if (!badgeCriteriaTypes.has(type)) {
      throw new BadRequestException('Unsupported badge criteria type');
    }
    const normalized: BadgeCriteriaConfig = { type };
    if (type === 'FIRST_EXAM_COMPLETED') return normalized;
    if (type === 'CONSISTENT_DAILY_PRACTICE') {
      normalized.days = input.days ?? 3;
      if (normalized.days < 1) throw new BadRequestException('criteria.days must be at least 1');
      return normalized;
    }
    if (type === 'HIGH_EXAM_SCORE') {
      normalized.minPercentage = input.minPercentage ?? 80;
      normalized.minQuestions = input.minQuestions ?? 1;
      if (normalized.minPercentage < 0 || normalized.minPercentage > 100) {
        throw new BadRequestException('criteria.minPercentage must be between 0 and 100');
      }
      return normalized;
    }
    if (type === 'CHALLENGE_COMPLETION') {
      normalized.count = input.count ?? 1;
      if (normalized.count < 1) throw new BadRequestException('criteria.count must be at least 1');
      return normalized;
    }
    if (type === 'SUBJECT_MASTERY') {
      normalized.minPercentage = input.minPercentage ?? 80;
      normalized.minAttempts = input.minAttempts ?? 3;
      normalized.minQuestions = input.minQuestions ?? 1;
      if (input.subjectId) normalized.subjectId = input.subjectId;
      if (normalized.minPercentage < 0 || normalized.minPercentage > 100) {
        throw new BadRequestException('criteria.minPercentage must be between 0 and 100');
      }
      return normalized;
    }
    normalized.minPoints = input.minPoints ?? 100;
    if (normalized.minPoints < 1)
      throw new BadRequestException('criteria.minPoints must be at least 1');
    return normalized;
  }

  private async assertBadgeMedia(mediaId?: string | null): Promise<void> {
    if (!mediaId) return;
    const media = await this.prisma.mediaAsset.findFirst({
      where: { id: mediaId, deletedAt: null },
      select: { id: true },
    });
    if (!media) throw new BadRequestException('Badge icon media was not found');
  }

  private async resolveUniqueBadgeSlug(
    name: string,
    providedSlug: string | undefined,
    excludeId?: string,
  ) {
    const base = resolveSlug(name, providedSlug);
    const existing = await this.prisma.badge.findUnique({
      where: { slug: base },
      select: { id: true },
    });
    if (existing && existing.id !== excludeId) {
      if (providedSlug) {
        throw new ConflictException('A badge with this slug already exists');
      }
      return `${base}-${randomUUID().slice(0, 6)}`;
    }
    return base;
  }

  async listBadges(query: { isActive?: boolean }) {
    const badges = await this.prisma.badge.findMany({
      where: query.isActive === undefined ? undefined : { isActive: query.isActive },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        iconMediaId: true,
        criteria: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        iconMedia: { select: { id: true, publicUrl: true } },
        _count: { select: { userBadges: true } },
      },
    });
    return badges.map((badge) => ({
      ...badge,
      criteria: this.parseBadgeCriteria(badge.criteria) ?? badge.criteria,
    }));
  }

  async createBadge(actorId: string, dto: CreateBadgeDto, request?: Request) {
    const criteria = this.normalizeBadgeCriteriaInput(dto.criteria);
    await this.assertBadgeMedia(dto.iconMediaId);
    const slug = await this.resolveUniqueBadgeSlug(dto.name, dto.slug);
    return this.prisma.$transaction(async (tx) => {
      const badge = await tx.badge.create({
        data: {
          name: dto.name,
          slug,
          description: dto.description ?? null,
          iconMediaId: dto.iconMediaId ?? null,
          criteria: criteria as unknown as Prisma.InputJsonValue,
          isActive: dto.isActive ?? true,
        },
      });
      await this.audit.record(
        {
          actorId,
          action: 'gamification.badge.created',
          entityType: 'Badge',
          entityId: badge.id,
          metadata: { slug, criteria: criteria as unknown as Prisma.InputJsonValue },
          request,
        },
        tx,
      );
      return badge;
    });
  }

  async updateBadge(actorId: string, id: string, dto: UpdateBadgeDto, request?: Request) {
    const existing = await this.prisma.badge.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Badge not found');
    await this.assertBadgeMedia(dto.iconMediaId);
    const data: Prisma.BadgeUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.slug !== undefined || dto.name !== undefined) {
      data.slug = await this.resolveUniqueBadgeSlug(dto.name ?? existing.name, dto.slug, id);
    }
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.iconMediaId !== undefined) {
      data.iconMedia = dto.iconMediaId
        ? { connect: { id: dto.iconMediaId } }
        : { disconnect: true };
    }
    if (dto.criteria !== undefined) {
      const criteria = this.normalizeBadgeCriteriaInput(dto.criteria);
      data.criteria = criteria as unknown as Prisma.InputJsonValue;
    }
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.badge.update({ where: { id }, data });
      await this.audit.record(
        {
          actorId,
          action: 'gamification.badge.updated',
          entityType: 'Badge',
          entityId: id,
          metadata: {
            slug: updated.slug,
            isActive: updated.isActive,
            criteria: updated.criteria as Prisma.InputJsonValue,
          },
          request,
        },
        tx,
      );
      return updated;
    });
  }

  async deactivateBadge(actorId: string, id: string, request?: Request) {
    const existing = await this.prisma.badge.findUnique({
      where: { id },
      select: { id: true, isActive: true },
    });
    if (!existing) throw new NotFoundException('Badge not found');
    return this.prisma.$transaction(async (tx) => {
      const badge = await tx.badge.update({
        where: { id },
        data: { isActive: false },
        select: { id: true, name: true, slug: true, isActive: true, updatedAt: true },
      });
      await this.audit.record(
        {
          actorId,
          action: 'gamification.badge.deactivated',
          entityType: 'Badge',
          entityId: id,
          request,
        },
        tx,
      );
      return badge;
    });
  }

  async getStudentBadges(userId: string) {
    const rows = await this.prisma.userBadge.findMany({
      where: { userId },
      orderBy: { awardedAt: 'desc' },
      select: {
        id: true,
        badgeId: true,
        awardReason: true,
        awardedAt: true,
        badge: {
          select: {
            name: true,
            slug: true,
            description: true,
            iconMedia: { select: { publicUrl: true } },
          },
        },
      },
    });
    const earned = rows.map((row) => ({
      id: row.id,
      badgeId: row.badgeId,
      name: row.badge.name,
      slug: row.badge.slug,
      description: row.badge.description,
      iconUrl: row.badge.iconMedia?.publicUrl ?? null,
      awardedAt: row.awardedAt,
      awardReason: row.awardReason,
    }));
    return { earned, total: earned.length };
  }

  private async loadBadgeEvaluationData(
    tx: Prisma.TransactionClient,
    userId: string,
  ): Promise<BadgeEvaluationData> {
    const [results, stats, completedChallenges, balance] = await Promise.all([
      tx.examResult.findMany({
        where: { attempt: { userId } },
        select: {
          percentage: true,
          totalQuestions: true,
          unansweredCount: true,
          statistics: true,
          attemptId: true,
        },
        orderBy: { submittedAt: 'asc' },
      }),
      tx.studentStatistics.findUnique({ where: { userId } }),
      tx.challengeParticipant.count({
        where: { userId, status: ChallengeParticipantStatus.COMPLETED },
      }),
      this.balanceInDb(tx, userId),
    ]);
    return {
      results: results.map((result) => ({
        percentage: Number(result.percentage),
        totalQuestions: result.totalQuestions,
        unansweredCount: result.unansweredCount,
        statistics: result.statistics,
        attemptId: result.attemptId,
      })),
      longestStreakDays: stats?.longestStreakDays ?? 0,
      completedChallenges,
      balance,
    };
  }

  private async awardBadgeTx(
    tx: Prisma.TransactionClient,
    userId: string,
    badge: Badge,
    awardReason: string,
    rewards: GamificationRewardsConfig,
  ): Promise<{ awarded: boolean; summary: AwardedBadgeSummary | null; pointsAwarded: number }> {
    const existing = await tx.userBadge.findUnique({
      where: { userId_badgeId: { userId, badgeId: badge.id } },
      select: { id: true },
    });
    if (existing) return { awarded: false, summary: null, pointsAwarded: 0 };
    const userBadge = await tx.userBadge.create({
      data: { userId, badgeId: badge.id, awardReason },
      select: { id: true, awardedAt: true, awardReason: true },
    });
    let pointsAwarded = 0;
    if (rewards.badgeAwardPoints > 0) {
      const awarded = await this.applyLedgerEntryTx(tx, userId, {
        delta: rewards.badgeAwardPoints,
        reason: PointReason.BADGE_AWARDED,
        description: `Earned badge: ${badge.name}`,
        referenceType: 'user_badge',
        referenceId: `${userId}:${badge.id}`,
      });
      if (awarded.created) pointsAwarded = rewards.badgeAwardPoints;
    }
    return {
      awarded: true,
      pointsAwarded,
      summary: {
        id: userBadge.id,
        badgeId: badge.id,
        name: badge.name,
        slug: badge.slug,
        description: badge.description,
        awardedAt: userBadge.awardedAt,
        awardReason: userBadge.awardReason,
        pointsAwarded,
      },
    };
  }

  private async evaluateBadgesTx(
    tx: Prisma.TransactionClient,
    userId: string,
    trigger: { contextType: string; contextId: string } | null,
    rewards: GamificationRewardsConfig,
  ): Promise<AwardedBadgeSummary[]> {
    const badges = await tx.badge.findMany({
      where: { isActive: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    if (badges.length === 0) return [];
    const awarded: AwardedBadgeSummary[] = [];
    for (let pass = 0; pass < 5; pass += 1) {
      const existing = await tx.userBadge.findMany({
        where: { userId },
        select: { badgeId: true },
      });
      const earned = new Set(existing.map((row) => row.badgeId));
      const data = await this.loadBadgeEvaluationData(tx, userId);
      let createdThisPass = 0;
      for (const badge of badges) {
        if (earned.has(badge.id)) continue;
        const criteria = this.parseBadgeCriteria(badge.criteria);
        if (!criteria) continue;
        if (!meetsBadgeCriteria(criteria, data)) continue;
        const reason = trigger
          ? `${criteria.type} (triggered by ${trigger.contextType} ${trigger.contextId})`
          : `${criteria.type} (server evaluation)`;
        const result = await this.awardBadgeTx(tx, userId, badge, reason, rewards);
        if (result.awarded && result.summary) {
          awarded.push(result.summary);
          createdThisPass += 1;
        }
      }
      if (createdThisPass === 0) break;
    }
    return awarded;
  }

  async evaluateBadgesForUser(userId: string): Promise<{ badgesAwarded: AwardedBadgeSummary[] }> {
    const rewards = await this.getRewardsConfig();
    const badgesAwarded = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`points:${userId}`}, 0))`;
      return this.evaluateBadgesTx(tx, userId, null, rewards);
    });
    return { badgesAwarded };
  }

  async evaluateAllBadges(limit = 500): Promise<{ users: number; badgesAwarded: number }> {
    const users = await this.prisma.user.findMany({
      where: { role: UserRole.STUDENT, status: UserStatus.ACTIVE, deletedAt: null },
      select: { id: true },
      take: limit,
      orderBy: { createdAt: 'asc' },
    });
    let badgesAwarded = 0;
    for (const user of users) {
      const result = await this.evaluateBadgesForUser(user.id);
      badgesAwarded += result.badgesAwarded.length;
    }
    return { users: users.length, badgesAwarded };
  }

  // ------------------------------------------------------------------ Exam integration
  private async syncChallengeCompletionTx(
    tx: Prisma.TransactionClient,
    userId: string,
    attempt: {
      id: string;
      cbtExam: { id: string; slug: string } | null;
      result: {
        percentage: Prisma.Decimal;
        correctCount: number;
        totalQuestions: number;
        unansweredCount: number;
        timeSpentSeconds: number;
        submittedAt: Date | null;
      };
    },
    activityAt: Date,
    rewards: GamificationRewardsConfig,
  ): Promise<{
    isChallengeAttempt: boolean;
    challengeId: string | null;
    challengeCompleted: boolean;
    participantRank: number | null;
    awardedPoints: number;
    badgesAwarded: AwardedBadgeSummary[];
  }> {
    const empty = {
      isChallengeAttempt: false,
      challengeId: null,
      challengeCompleted: false,
      participantRank: null,
      awardedPoints: 0,
      badgesAwarded: [] as AwardedBadgeSummary[],
    };
    if (!attempt.cbtExam) return empty;
    let challenge = await tx.challenge.findFirst({
      where: { rules: { path: ['cbtExamId'], equals: attempt.cbtExam.id } },
      select: { id: true, title: true, rewardPoints: true, rules: true, status: true },
    });
    if (!challenge && attempt.cbtExam.slug.startsWith('challenge-')) {
      challenge = await tx.challenge.findUnique({
        where: { slug: attempt.cbtExam.slug.slice('challenge-'.length) },
        select: { id: true, title: true, rewardPoints: true, rules: true, status: true },
      });
    }
    if (!challenge) return empty;
    const challengeId = challenge.id;
    if (
      challenge.status === ChallengeStatus.CANCELLED ||
      challenge.status === ChallengeStatus.DRAFT
    ) {
      return { ...empty, isChallengeAttempt: true, challengeId };
    }
    const participant = await tx.challengeParticipant.findUnique({
      where: { challengeId_userId: { challengeId, userId } },
    });
    if (!participant || participant.status === ChallengeParticipantStatus.DISQUALIFIED) {
      return { ...empty, isChallengeAttempt: true, challengeId };
    }
    if (participant.status === ChallengeParticipantStatus.COMPLETED) {
      return {
        ...empty,
        isChallengeAttempt: true,
        challengeId,
        participantRank: participant.rank,
      };
    }

    const percentage = Number(attempt.result.percentage);
    await tx.challengeParticipant.update({
      where: { id: participant.id },
      data: {
        status: ChallengeParticipantStatus.COMPLETED,
        score: new Prisma.Decimal(percentage.toFixed(2)),
        correctCount: attempt.result.correctCount,
        totalAnswered: Math.max(0, attempt.result.totalQuestions - attempt.result.unansweredCount),
        timeSpentSeconds: attempt.result.timeSpentSeconds,
        completedAt: activityAt,
      },
    });

    let awardedPoints = 0;
    const badgesAwarded: AwardedBadgeSummary[] = [];
    const challengeReward =
      challenge.rewardPoints > 0
        ? challenge.rewardPoints
        : rewards.challengeCompletionFallbackPoints;
    const rewardEntry = await this.applyLedgerEntryTx(tx, userId, {
      delta: challengeReward,
      reason: PointReason.CHALLENGE_COMPLETION,
      description: `Completed challenge: ${challenge.title}`,
      referenceType: 'challenge_participant',
      referenceId: participant.id,
    });
    if (rewardEntry.created) awardedPoints += challengeReward;

    const parsedRules =
      challenge.rules && typeof challenge.rules === 'object' && !Array.isArray(challenge.rules)
        ? (challenge.rules as Record<string, unknown>)
        : {};
    const rewardRules =
      parsedRules.rewards && typeof parsedRules.rewards === 'object'
        ? (parsedRules.rewards as Record<string, unknown>)
        : {};
    const badgeSlug = typeof rewardRules.badgeSlug === 'string' ? rewardRules.badgeSlug : null;
    if (badgeSlug) {
      const badge = await tx.badge.findUnique({ where: { slug: badgeSlug } });
      if (badge && badge.isActive) {
        const badgeResult = await this.awardBadgeTx(
          tx,
          userId,
          badge,
          `CHALLENGE_COMPLETION reward for ${challenge.title}`,
          rewards,
        );
        if (badgeResult.awarded && badgeResult.summary) {
          badgesAwarded.push(badgeResult.summary);
          awardedPoints += badgeResult.pointsAwarded;
        }
      }
    }

    await this.leaderboard.syncChallengeLeaderboardTx(tx, challengeId);
    const refreshed = await tx.challengeParticipant.findUnique({
      where: { id: participant.id },
      select: { rank: true },
    });
    return {
      isChallengeAttempt: true,
      challengeId,
      challengeCompleted: true,
      participantRank: refreshed?.rank ?? null,
      awardedPoints,
      badgesAwarded,
    };
  }

  async handleExamSubmitted(userId: string, attemptId: string): Promise<HandleExamSummary> {
    const [rewards, rulesConfig] = await Promise.all([
      this.getRewardsConfig(),
      this.getRulesConfig(),
    ]);
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`exam-submit:${attemptId}`}, 0))`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`points:${userId}`}, 0))`;
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true, status: true, deletedAt: true },
      });
      if (
        !user ||
        user.role !== UserRole.STUDENT ||
        user.status !== UserStatus.ACTIVE ||
        user.deletedAt
      ) {
        return {
          processed: false,
          alreadyProcessed: false,
          awardedPoints: 0,
          badgesAwarded: [],
          challengeCompleted: false,
          challengeId: null,
          participantRank: null,
          streak: {
            currentStreakDays: 0,
            longestStreakDays: 0,
            lastActivityAt: null,
            isNewDay: false,
            reset: false,
          },
        };
      }
      const attempt = await tx.examAttempt.findFirst({
        where: { id: attemptId, userId },
        include: {
          result: true,
          cbtExam: { select: { id: true, slug: true } },
          questions: { select: { answer: { select: { isCorrect: true } } } },
        },
      });
      if (!attempt || !attempt.result) {
        throw new NotFoundException('Exam result is not available for gamification');
      }
      const result = attempt.result;
      const percentage = Number(result.percentage);
      const activityAt = result.submittedAt ?? attempt.submittedAt ?? new Date();
      const snapshot: ResultSnapshot = {
        percentage,
        totalQuestions: result.totalQuestions,
        unansweredCount: result.unansweredCount,
        statistics: result.statistics,
        attemptId: attempt.id,
      };

      const existingMarker = await tx.pointTransaction.findFirst({
        where: { referenceType: 'exam_attempt', referenceId: attemptId },
        select: { id: true },
      });
      if (existingMarker) {
        const challenge = await this.syncChallengeCompletionTx(
          tx,
          userId,
          { id: attempt.id, cbtExam: attempt.cbtExam, result },
          activityAt,
          rewards,
        );
        let awardedPoints = challenge.awardedPoints;
        const badgesAwarded = [...challenge.badgesAwarded];
        if (challenge.challengeCompleted) {
          const evaluated = await this.evaluateBadgesTx(
            tx,
            userId,
            { contextType: 'CHALLENGE', contextId: challenge.challengeId ?? attempt.id },
            rewards,
          );
          for (const badge of evaluated) {
            if (!badgesAwarded.some((item) => item.badgeId === badge.badgeId)) {
              badgesAwarded.push(badge);
              awardedPoints += badge.pointsAwarded;
            }
          }
        }
        const stats = await tx.studentStatistics.findUnique({ where: { userId } });
        return {
          processed: false,
          alreadyProcessed: true,
          awardedPoints,
          badgesAwarded,
          challengeCompleted: challenge.challengeCompleted,
          challengeId: challenge.challengeId,
          participantRank: challenge.participantRank,
          streak: {
            currentStreakDays: stats?.currentStreakDays ?? 0,
            longestStreakDays: stats?.longestStreakDays ?? 0,
            lastActivityAt: stats?.lastActivityAt ?? null,
            isNewDay: false,
            reset: false,
          },
        };
      }

      const challenge = await this.syncChallengeCompletionTx(
        tx,
        userId,
        { id: attempt.id, cbtExam: attempt.cbtExam, result },
        activityAt,
        rewards,
      );
      let awardedPoints = challenge.awardedPoints;
      const badgesAwarded = [...challenge.badgesAwarded];

      const basePoints =
        attempt.mode === AttemptMode.PRACTICE ? rewards.practiceExamPoints : rewards.cbtExamPoints;
      const baseEntry = await this.applyLedgerEntryTx(tx, userId, {
        delta: basePoints,
        reason: PointReason.OTHER,
        description: `Completed ${attempt.examTitleSnapshot ?? 'exam'}`,
        referenceType: 'exam_attempt',
        referenceId: attempt.id,
      });
      if (baseEntry.created) awardedPoints += basePoints;

      const correctAnswers = attempt.questions.filter(
        (question) => question.answer?.isCorrect === true,
      ).length;
      await tx.studentStatistics.upsert({
        where: { userId },
        create: { userId },
        update: {},
      });
      const statsBefore = await tx.studentStatistics.findUniqueOrThrow({
        where: { userId },
      });
      const priorAttempts = statsBefore.totalAttempts;
      const totalAttempts = priorAttempts + 1;
      const averageScore =
        (Number(statsBefore.averageScore ?? 0) * priorAttempts + percentage) / totalAttempts || 0;
      const qualifiesForStreak = challenge.isChallengeAttempt
        ? rulesConfig.qualifyingActivities.includes('CHALLENGE_COMPLETED')
        : rulesConfig.qualifyingActivities.includes('EXAM_COMPLETED');
      const streakResult = await this.applyStreakActivityTx(
        tx,
        userId,
        activityAt,
        rewards,
        snapshot,
        qualifiesForStreak,
      );
      await tx.studentStatistics.update({
        where: { userId },
        data: {
          totalCorrectAnswers: { increment: correctAnswers },
          totalStudySeconds: { increment: result.timeSpentSeconds },
          averageScore: new Prisma.Decimal(averageScore.toFixed(2)),
        },
      });
      awardedPoints += streakResult.pointsAwarded;

      const milestones = [...rewards.performanceMilestones].sort(
        (a, b) => a.threshold - b.threshold,
      );
      for (const milestone of milestones) {
        if (percentage < milestone.threshold) continue;
        const entry = await this.applyLedgerEntryTx(tx, userId, {
          delta: milestone.points,
          reason: PointReason.OTHER,
          description: `Performance milestone: ${milestone.key} (${percentage}%)`,
          referenceType: 'performance_milestone',
          referenceId: `${userId}:${milestone.key}`,
        });
        if (entry.created) awardedPoints += milestone.points;
      }

      const evaluated = await this.evaluateBadgesTx(
        tx,
        userId,
        { contextType: 'EXAM', contextId: attempt.id },
        rewards,
      );
      for (const badge of evaluated) {
        if (!badgesAwarded.some((item) => item.badgeId === badge.badgeId)) {
          badgesAwarded.push(badge);
          awardedPoints += badge.pointsAwarded;
        }
      }

      return {
        processed: true,
        alreadyProcessed: false,
        awardedPoints,
        badgesAwarded,
        challengeCompleted: challenge.challengeCompleted,
        challengeId: challenge.challengeId,
        participantRank: challenge.participantRank,
        streak: streakResult.streak,
      };
    });
  }

  // ------------------------------------------------------------------ Privacy
  async getPrivacy(userId: string) {
    const profile = await this.prisma.studentProfile.findUnique({
      where: { userId },
      select: { leaderboardOptOut: true, pointsBalance: true },
    });
    return {
      leaderboardOptOut: Boolean(profile?.leaderboardOptOut),
      hiddenFromLeaderboards: Boolean(profile?.leaderboardOptOut),
    };
  }

  async updatePrivacy(userId: string, dto: UpdateGamificationPrivacyDto) {
    const profile = await this.prisma.studentProfile.upsert({
      where: { userId },
      create: { userId, leaderboardOptOut: dto.leaderboardOptOut },
      update: { leaderboardOptOut: dto.leaderboardOptOut },
      select: { leaderboardOptOut: true },
    });
    await this.leaderboard.refreshChallengeLeaderboardsForUser(userId);
    return {
      leaderboardOptOut: profile.leaderboardOptOut,
      hiddenFromLeaderboards: profile.leaderboardOptOut,
    };
  }

  // ------------------------------------------------------------------ Reporting
  async getReportingSummary() {
    const [
      totalPoints,
      positivePoints,
      negativePoints,
      ledgerEntries,
      activeStudents,
      badgeAwards,
      challenges,
      leaderboards,
      pointsByReason,
    ] = await Promise.all([
      this.prisma.pointTransaction.aggregate({ _sum: { delta: true } }),
      this.prisma.pointTransaction.aggregate({
        where: { delta: { gt: 0 } },
        _sum: { delta: true },
      }),
      this.prisma.pointTransaction.aggregate({
        where: { delta: { lt: 0 } },
        _sum: { delta: true },
      }),
      this.prisma.pointTransaction.count(),
      this.prisma.user.count({
        where: { role: UserRole.STUDENT, status: UserStatus.ACTIVE, deletedAt: null },
      }),
      this.prisma.userBadge.count(),
      this.prisma.challenge.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.leaderboard.count(),
      this.prisma.pointTransaction.groupBy({
        by: ['reason'],
        _sum: { delta: true },
        _count: { _all: true },
      }),
    ]);
    const usersWithPoints = await this.prisma.pointTransaction.groupBy({
      by: ['userId'],
      _sum: { delta: true },
      having: { delta: { _sum: { gt: 0 } } },
    });
    return {
      totals: {
        pointsInCirculation: totalPoints._sum.delta ?? 0,
        positivePoints: positivePoints._sum.delta ?? 0,
        negativePoints: negativePoints._sum.delta ?? 0,
        ledgerEntries,
        participantsWithPoints: usersWithPoints.length,
        activeStudents,
        badgeAwards,
        leaderboards,
      },
      pointsByReason: pointsByReason.map((row) => ({
        reason: row.reason,
        entries: row._count._all,
        net: row._sum.delta ?? 0,
      })),
      challengesByStatus: challenges.map((row) => ({
        status: row.status,
        count: row._count._all,
      })),
    };
  }
}
