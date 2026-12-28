import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ChallengeParticipantStatus,
  ChallengeStatus,
  LeaderboardScope,
  Prisma,
  UserRole,
  UserStatus,
} from '@prisma/client';
import { buildPaginationMeta, getPaginationSkip } from '../../common/utils/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import {
  DEFAULT_LEADERBOARD_SETTINGS,
  GAMIFICATION_SETTING_KEYS,
  LeaderboardSettingsConfig,
} from './gamification.constants';
import {
  formatLeaderboardName,
  isLeaderboardEligible,
  LeaderboardPeriodKind,
  rankByScore,
  resolveLeaderboardPeriod,
  utcDayKey,
} from './gamification-rules';

type DatabaseClient = Prisma.TransactionClient | PrismaService;

interface RankedPointsRow {
  userId: string;
  score: number;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  optedOut: boolean;
}

interface RankedChallengeRow {
  participantId: string;
  userId: string;
  score: number;
  correctCount: number;
  timeSpentSeconds: number;
  completedAt: Date | null;
  joinedAt: Date;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  optedOut: boolean;
}

interface LeaderboardViewer {
  id: string;
  leaderboardOptOut?: boolean;
}

@Injectable()
export class LeaderboardService {
  constructor(private readonly prisma: PrismaService) {}

  private async readSettings(db: DatabaseClient = this.prisma): Promise<LeaderboardSettingsConfig> {
    const row = await db.platformSetting.findUnique({
      where: { key: GAMIFICATION_SETTING_KEYS.LEADERBOARD },
      select: { value: true },
    });
    if (row && row.value && typeof row.value === 'object' && !Array.isArray(row.value)) {
      return {
        ...DEFAULT_LEADERBOARD_SETTINGS,
        ...(row.value as Partial<LeaderboardSettingsConfig>),
      };
    }
    return { ...DEFAULT_LEADERBOARD_SETTINGS };
  }

  async getSettings(): Promise<LeaderboardSettingsConfig> {
    return this.readSettings();
  }

  private async loadRankedPointsRows(
    kind: LeaderboardPeriodKind,
    now: Date,
    db: DatabaseClient = this.prisma,
  ): Promise<{ rows: RankedPointsRow[]; period: ReturnType<typeof resolveLeaderboardPeriod> }> {
    const period = resolveLeaderboardPeriod(kind, now);
    const createdAt: Prisma.DateTimeFilter = {};
    if (period.periodStart) createdAt.gte = period.periodStart;
    if (period.periodEnd) createdAt.lt = period.periodEnd;

    const grouped = await db.pointTransaction.groupBy({
      by: ['userId'],
      where: Object.keys(createdAt).length > 0 ? { createdAt } : undefined,
      _sum: { delta: true },
    });

    if (grouped.length === 0) return { rows: [], period };

    const userIds = grouped.map((row) => row.userId);
    const users = await db.user.findMany({
      where: {
        id: { in: userIds },
        deletedAt: null,
        status: UserStatus.ACTIVE,
        role: UserRole.STUDENT,
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        status: true,
        deletedAt: true,
        role: true,
        avatar: { select: { publicUrl: true } },
        studentProfile: { select: { leaderboardOptOut: true } },
      },
    });
    const settings = await this.readSettings(db);
    const userById = new Map(users.map((user) => [user.id, user]));
    const rows: RankedPointsRow[] = [];
    for (const group of grouped) {
      const user = userById.get(group.userId);
      if (!user || !isLeaderboardEligible(user)) continue;
      const score = group._sum.delta ?? 0;
      if (score < settings.minPointsToAppear) continue;
      rows.push({
        userId: user.id,
        score,
        firstName: user.firstName,
        lastName: user.lastName,
        avatarUrl: user.avatar?.publicUrl ?? null,
        optedOut: Boolean(user.studentProfile?.leaderboardOptOut),
      });
    }
    return { rows, period };
  }

  async getPointsLeaderboard(
    kind: LeaderboardPeriodKind,
    options: { page: number; limit?: number; viewer?: LeaderboardViewer; now?: Date },
  ) {
    const settings = await this.readSettings();
    if (!settings.enabled) {
      throw new NotFoundException('Leaderboards are currently disabled');
    }
    const now = options.now ?? new Date();
    const limit = Math.min(Math.max(1, options.limit ?? settings.defaultLimit), settings.maxLimit);
    const page = options.page;
    const { rows, period } = await this.loadRankedPointsRows(kind, now);
    const ranked = rankByScore(
      rows,
      (row) => row.score,
      (a, b) => a.userId.localeCompare(b.userId),
    );
    const viewerRow = options.viewer
      ? ranked.find((entry) => entry.item.userId === options.viewer?.id)
      : undefined;
    const viewerOptedOut = options.viewer
      ? Boolean(
          (
            await this.prisma.studentProfile.findUnique({
              where: { userId: options.viewer.id },
              select: { leaderboardOptOut: true },
            })
          )?.leaderboardOptOut,
        )
      : false;
    const visible = ranked.filter((entry) => !entry.item.optedOut);
    const pageRows = visible.slice(
      getPaginationSkip(page, limit),
      getPaginationSkip(page, limit) + limit,
    );
    return {
      scope: kind,
      periodStart: period.periodStart,
      periodEnd: period.periodEnd,
      label: period.label,
      entries: pageRows.map((entry) => ({
        rank: entry.rank,
        displayName: formatLeaderboardName(entry.item.firstName, entry.item.lastName),
        avatarUrl: entry.item.avatarUrl,
        score: entry.score,
        isCurrentUser: options.viewer?.id === entry.item.userId,
      })),
      meta: buildPaginationMeta(page, limit, visible.length),
      currentUser: options.viewer
        ? {
            rank: viewerOptedOut ? null : (viewerRow?.rank ?? null),
            score: viewerRow?.score ?? 0,
            hidden: viewerOptedOut,
            optedOut: viewerOptedOut,
          }
        : null,
    };
  }

  private async loadChallengeRows(
    challengeId: string,
    options: { includeDisabled?: boolean } = {},
    db: DatabaseClient = this.prisma,
  ): Promise<{
    challenge: {
      id: string;
      title: string;
      slug: string;
      status: ChallengeStatus;
      startsAt: Date;
      endsAt: Date;
    };
    rows: RankedChallengeRow[];
  }> {
    const challenge = await db.challenge.findUnique({
      where: { id: challengeId },
      select: { id: true, title: true, slug: true, status: true, startsAt: true, endsAt: true },
    });
    if (
      !challenge ||
      (!options.includeDisabled &&
        (challenge.status === ChallengeStatus.DRAFT ||
          challenge.status === ChallengeStatus.CANCELLED))
    ) {
      throw new NotFoundException('Challenge not found');
    }

    const participants = await db.challengeParticipant.findMany({
      where: {
        challengeId,
        status: ChallengeParticipantStatus.COMPLETED,
        score: { not: null },
      },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            status: true,
            deletedAt: true,
            role: true,
            avatar: { select: { publicUrl: true } },
            studentProfile: { select: { leaderboardOptOut: true } },
          },
        },
      },
    });

    const rows: RankedChallengeRow[] = [];
    for (const participant of participants) {
      if (
        participant.user.deletedAt !== null ||
        participant.user.status !== UserStatus.ACTIVE ||
        participant.user.role !== UserRole.STUDENT
      ) {
        continue;
      }
      rows.push({
        participantId: participant.id,
        userId: participant.userId,
        score: Number(participant.score ?? 0),
        correctCount: participant.correctCount,
        timeSpentSeconds: participant.timeSpentSeconds,
        completedAt: participant.completedAt,
        joinedAt: participant.joinedAt,
        firstName: participant.user.firstName,
        lastName: participant.user.lastName,
        avatarUrl: participant.user.avatar?.publicUrl ?? null,
        optedOut: Boolean(participant.user.studentProfile?.leaderboardOptOut),
      });
    }
    return { challenge, rows };
  }

  private rankChallengeRows(rows: RankedChallengeRow[]) {
    return rankByScore(
      rows,
      (row) => row.score,
      (a, b) =>
        a.timeSpentSeconds - b.timeSpentSeconds ||
        b.correctCount - a.correctCount ||
        (a.completedAt?.getTime() ?? 0) - (b.completedAt?.getTime() ?? 0) ||
        a.userId.localeCompare(b.userId),
    );
  }

  async getChallengeLeaderboard(
    challengeId: string,
    options: {
      page: number;
      limit?: number;
      viewer?: LeaderboardViewer;
      includeDisabled?: boolean;
    },
  ) {
    const settings = await this.readSettings();
    if (!settings.enabled) {
      throw new NotFoundException('Leaderboards are currently disabled');
    }
    if (!settings.publicChallengeLeaderboards && !options.includeDisabled) {
      throw new NotFoundException('Challenge leaderboards are not public');
    }
    const limit = Math.min(Math.max(1, options.limit ?? settings.defaultLimit), settings.maxLimit);
    const { challenge, rows } = await this.loadChallengeRows(challengeId, {
      includeDisabled: options.includeDisabled,
    });
    const visible = this.rankChallengeRows(rows.filter((row) => !row.optedOut));
    const viewerRow = options.viewer
      ? visible.find((entry) => entry.item.userId === options.viewer?.id)
      : undefined;
    const viewerOptedOut = options.viewer
      ? (options.viewer.leaderboardOptOut ??
        Boolean(
          (
            await this.prisma.studentProfile.findUnique({
              where: { userId: options.viewer.id },
              select: { leaderboardOptOut: true },
            })
          )?.leaderboardOptOut,
        ))
      : false;
    const pageRows = visible.slice(
      getPaginationSkip(options.page, limit),
      getPaginationSkip(options.page, limit) + limit,
    );
    return {
      scope: 'challenge',
      challenge: {
        id: challenge.id,
        title: challenge.title,
        slug: challenge.slug,
        status: challenge.status,
        startsAt: challenge.startsAt,
        endsAt: challenge.endsAt,
      },
      entries: pageRows.map((entry) => ({
        rank: entry.rank,
        displayName: formatLeaderboardName(entry.item.firstName, entry.item.lastName),
        avatarUrl: entry.item.avatarUrl,
        score: entry.score,
        correctCount: entry.item.correctCount,
        timeSpentSeconds: entry.item.timeSpentSeconds,
        completedAt: entry.item.completedAt,
        isCurrentUser: options.viewer?.id === entry.item.userId,
      })),
      meta: buildPaginationMeta(options.page, limit, visible.length),
      currentUser: options.viewer
        ? {
            rank: viewerOptedOut || !settings.enabled ? null : (viewerRow?.rank ?? null),
            score: viewerRow?.score ?? 0,
            correctCount: viewerRow?.item.correctCount ?? 0,
            timeSpentSeconds: viewerRow?.item.timeSpentSeconds ?? 0,
            hidden: viewerOptedOut,
            optedOut: viewerOptedOut,
          }
        : null,
    };
  }

  async getStudentRankings(userId: string, now = new Date()) {
    const settings = await this.readSettings();
    const profile = await this.prisma.studentProfile.findUnique({
      where: { userId },
      select: { leaderboardOptOut: true },
    });
    const optedOut = Boolean(profile?.leaderboardOptOut);
    const scopes: Array<'daily' | 'weekly' | 'monthly' | 'all_time'> = [
      'daily',
      'weekly',
      'monthly',
      'all_time',
    ];
    const rankings: Record<string, unknown> = {};
    for (const kind of scopes) {
      const period = resolveLeaderboardPeriod(kind, now);
      const createdAt: Prisma.DateTimeFilter = {};
      if (period.periodStart) createdAt.gte = period.periodStart;
      if (period.periodEnd) createdAt.lt = period.periodEnd;
      const grouped = await this.prisma.pointTransaction.groupBy({
        by: ['userId'],
        where: Object.keys(createdAt).length > 0 ? { createdAt } : undefined,
        _sum: { delta: true },
      });
      const userIds = grouped.map((row) => row.userId);
      const users =
        userIds.length > 0
          ? await this.prisma.user.findMany({
              where: {
                id: { in: userIds },
                deletedAt: null,
                status: UserStatus.ACTIVE,
                role: UserRole.STUDENT,
              },
              select: {
                id: true,
                firstName: true,
                lastName: true,
                status: true,
                deletedAt: true,
                role: true,
                studentProfile: { select: { leaderboardOptOut: true } },
              },
            })
          : [];
      const userMap = new Map(users.map((user) => [user.id, user]));
      const rows = grouped
        .map((group) => {
          const user = userMap.get(group.userId);
          if (!user || !isLeaderboardEligible(user)) return null;
          const score = group._sum.delta ?? 0;
          if (score < settings.minPointsToAppear) return null;
          return { userId: group.userId, score };
        })
        .filter((row): row is { userId: string; score: number } => row !== null);
      const ranked = rankByScore(
        rows,
        (row) => row.score,
        (a, b) => a.userId.localeCompare(b.userId),
      );
      const own = ranked.find((entry) => entry.item.userId === userId);
      rankings[kind] = {
        rank: optedOut || !settings.enabled ? null : (own?.rank ?? null),
        score: own?.item.score ?? 0,
        totalParticipants: ranked.length,
        hidden: optedOut || !settings.enabled,
        leaderboardEnabled: settings.enabled,
        periodStart: period.periodStart,
        periodEnd: period.periodEnd,
      };
    }

    const challenges = await this.prisma.challengeParticipant.findMany({
      where: {
        userId,
        status: ChallengeParticipantStatus.COMPLETED,
        challenge: { status: { notIn: [ChallengeStatus.DRAFT, ChallengeStatus.CANCELLED] } },
      },
      select: {
        challengeId: true,
        score: true,
        rank: true,
        completedAt: true,
        challenge: { select: { id: true, title: true, slug: true, status: true } },
      },
      orderBy: { completedAt: 'desc' },
    });
    return {
      leaderboards: rankings,
      challenges: challenges.map((participant) => ({
        challengeId: participant.challengeId,
        title: participant.challenge.title,
        slug: participant.challenge.slug,
        status: participant.challenge.status,
        rank: optedOut ? null : participant.rank,
        score: Number(participant.score ?? 0),
        hidden: optedOut,
        completedAt: participant.completedAt,
      })),
    };
  }

  async syncChallengeLeaderboardTx(
    tx: Prisma.TransactionClient,
    challengeId: string,
  ): Promise<number> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`leaderboard:challenge:${challengeId}`}, 0))`;
    const { challenge, rows } = await this.loadChallengeRows(
      challengeId,
      { includeDisabled: true },
      tx,
    );
    const ranked = this.rankChallengeRows(rows.filter((row) => !row.optedOut));
    const rankedParticipantIds = new Set(ranked.map((entry) => entry.item.participantId));
    for (const entry of ranked) {
      await tx.challengeParticipant.update({
        where: { id: entry.item.participantId },
        data: { rank: entry.rank },
      });
    }
    for (const row of rows) {
      if (rankedParticipantIds.has(row.participantId)) continue;
      await tx.challengeParticipant.update({
        where: { id: row.participantId },
        data: { rank: null },
      });
    }
    const leaderboard = await tx.leaderboard.upsert({
      where: { challengeId },
      create: {
        challengeId,
        scope: LeaderboardScope.CHALLENGE,
        title: `Challenge Leaderboard: ${challenge.title}`,
      },
      update: {
        scope: LeaderboardScope.CHALLENGE,
        title: `Challenge Leaderboard: ${challenge.title}`,
        publishedAt: new Date(),
      },
    });
    await tx.leaderboardEntry.deleteMany({ where: { leaderboardId: leaderboard.id } });
    if (ranked.length > 0) {
      await tx.leaderboardEntry.createMany({
        data: ranked.map((entry) => ({
          leaderboardId: leaderboard.id,
          userId: entry.item.userId,
          rank: entry.rank,
          score: new Prisma.Decimal(entry.score.toFixed(2)),
          correctCount: entry.item.correctCount,
          timeSpentSeconds: entry.item.timeSpentSeconds,
        })),
        skipDuplicates: true,
      });
    }
    return ranked.length;
  }

  async refreshChallengeLeaderboardsForUser(userId: string): Promise<number> {
    const participations = await this.prisma.challengeParticipant.findMany({
      where: {
        userId,
        status: ChallengeParticipantStatus.COMPLETED,
        challenge: { status: { notIn: [ChallengeStatus.DRAFT, ChallengeStatus.CANCELLED] } },
      },
      select: { challengeId: true },
    });
    let refreshed = 0;
    for (const participation of participations) {
      await this.prisma.$transaction(async (tx) => {
        await this.syncChallengeLeaderboardTx(tx, participation.challengeId);
      });
      refreshed += 1;
    }
    return refreshed;
  }

  private async persistPeriodSnapshot(
    kind: LeaderboardPeriodKind,
    now: Date,
  ): Promise<{ kind: LeaderboardPeriodKind; entries: number }> {
    const ledgerRows = await this.loadRankedPointsRows(kind, now);
    const ranked = rankByScore(
      ledgerRows.rows,
      (row) => row.score,
      (a, b) => a.userId.localeCompare(b.userId),
    );
    const scope =
      kind === 'weekly'
        ? LeaderboardScope.WEEKLY
        : kind === 'monthly'
          ? LeaderboardScope.MONTHLY
          : LeaderboardScope.GLOBAL;
    const title =
      kind === 'all_time'
        ? 'All-time Leaderboard'
        : kind === 'daily'
          ? `Daily Leaderboard ${utcDayKey(now)}`
          : `${kind === 'weekly' ? 'Weekly' : 'Monthly'} Leaderboard ${ledgerRows.period.label.split(' ').slice(1).join(' ')}`;

    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`leaderboard:${scope}:${ledgerRows.period.periodStart?.toISOString() ?? 'all'}`}, 0))`;
      const existing = await tx.leaderboard.findFirst({
        where: {
          scope,
          challengeId: null,
          examinationTypeId: null,
          subjectId: null,
          periodStart: ledgerRows.period.periodStart,
          periodEnd: ledgerRows.period.periodEnd,
        },
        select: { id: true },
      });
      let leaderboardId: string;
      if (existing) {
        await tx.leaderboard.update({
          where: { id: existing.id },
          data: { title, publishedAt: new Date() },
        });
        leaderboardId = existing.id;
        await tx.leaderboardEntry.deleteMany({ where: { leaderboardId } });
      } else {
        const created = await tx.leaderboard.create({
          data: {
            scope,
            title,
            periodStart: ledgerRows.period.periodStart,
            periodEnd: ledgerRows.period.periodEnd,
            publishedAt: new Date(),
          },
          select: { id: true },
        });
        leaderboardId = created.id;
      }
      if (ranked.length > 0) {
        await tx.leaderboardEntry.createMany({
          data: ranked.map((entry) => ({
            leaderboardId,
            userId: entry.item.userId,
            rank: entry.rank,
            score: new Prisma.Decimal(entry.score.toFixed(2)),
          })),
          skipDuplicates: true,
        });
      }
      return { kind, entries: ranked.length };
    });
  }

  async recalculateAll(challengeId?: string): Promise<{
    periods: Array<{ kind: LeaderboardPeriodKind; entries: number }>;
    challenges: number;
    challengeEntries: number;
  }> {
    const now = new Date();
    const periods: Array<{ kind: LeaderboardPeriodKind; entries: number }> = [];
    for (const kind of ['daily', 'weekly', 'monthly', 'all_time'] as const) {
      periods.push(await this.persistPeriodSnapshot(kind, now));
    }
    let challenges = 0;
    let challengeEntries = 0;
    if (challengeId) {
      const challenge = await this.prisma.challenge.findUnique({
        where: { id: challengeId },
        select: { id: true },
      });
      if (!challenge) throw new NotFoundException('Challenge not found');
      await this.prisma.$transaction(async (tx) => {
        challengeEntries = await this.syncChallengeLeaderboardTx(tx, challengeId);
      });
      challenges = 1;
    } else {
      const challengeIds = await this.prisma.challenge.findMany({
        where: { status: { notIn: [ChallengeStatus.DRAFT, ChallengeStatus.CANCELLED] } },
        select: { id: true },
      });
      for (const challenge of challengeIds) {
        await this.prisma.$transaction(async (tx) => {
          challengeEntries += await this.syncChallengeLeaderboardTx(tx, challenge.id);
        });
        challenges += 1;
      }
    }
    return { periods, challenges, challengeEntries };
  }

  async listLeaderboards() {
    return this.prisma.leaderboard.findMany({
      orderBy: [{ updatedAt: 'desc' }],
      select: {
        id: true,
        challengeId: true,
        scope: true,
        title: true,
        periodStart: true,
        periodEnd: true,
        publishedAt: true,
        createdAt: true,
        updatedAt: true,
        challenge: { select: { id: true, title: true, slug: true, status: true } },
        _count: { select: { entries: true } },
      },
    });
  }

  async getChallengeLeaderboardForAdmin(
    challengeId: string,
    query: { page: number; limit: number },
    viewer?: LeaderboardViewer,
  ) {
    const challenge = await this.prisma.challenge.findUnique({
      where: { id: challengeId },
      select: { id: true },
    });
    if (!challenge) throw new NotFoundException('Challenge not found');
    const settings = await this.readSettings();
    if (!settings.enabled) {
      const limit = Math.min(query.limit, settings.maxLimit);
      const { challenge: row, rows } = await this.loadChallengeRows(challengeId, {
        includeDisabled: true,
      });
      const ranked = this.rankChallengeRows(rows);
      const pageRows = ranked.slice(
        getPaginationSkip(query.page, limit),
        getPaginationSkip(query.page, limit) + limit,
      );
      return {
        scope: 'challenge',
        challenge: row,
        entries: pageRows.map((entry) => ({
          rank: entry.rank,
          displayName: formatLeaderboardName(entry.item.firstName, entry.item.lastName),
          avatarUrl: entry.item.avatarUrl,
          score: entry.score,
          correctCount: entry.item.correctCount,
          timeSpentSeconds: entry.item.timeSpentSeconds,
          completedAt: entry.item.completedAt,
          isCurrentUser: viewer?.id === entry.item.userId,
        })),
        meta: buildPaginationMeta(query.page, limit, ranked.length),
        currentUser: null,
      };
    }
    return this.getChallengeLeaderboard(challengeId, {
      ...query,
      viewer,
      includeDisabled: true,
    });
  }

  assertLeaderboardParam(scope: string, challengeId?: string): void {
    if (scope === 'challenge' && !challengeId) {
      throw new BadRequestException('challengeId is required when scope=challenge');
    }
  }
}
