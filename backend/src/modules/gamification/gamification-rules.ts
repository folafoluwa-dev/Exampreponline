import { QuestionDifficulty, UserRole, UserStatus } from '@prisma/client';
import {
  BadgeCriteriaConfig,
  ChallengeRulesConfig,
  DEFAULT_CHALLENGE_RULES,
} from './gamification.constants';

export const UTC_DAY_MS = 86_400_000;

export type LeaderboardPeriodKind = 'daily' | 'weekly' | 'monthly' | 'all_time';

export interface LeaderboardPeriod {
  periodStart: Date | null;
  periodEnd: Date | null;
  label: string;
}

export interface StreakState {
  currentStreakDays: number;
  longestStreakDays: number;
  lastActivityAt: Date | null;
}

export interface StreakUpdate extends StreakState {
  isNewDay: boolean;
  reset: boolean;
  dayKey: string;
}

export function utcDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function addUtcDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * UTC_DAY_MS);
}

export function startOfIsoWeekUtc(date: Date): Date {
  const dayStart = startOfUtcDay(date);
  const dayOfWeek = dayStart.getUTCDay();
  const daysSinceMonday = (dayOfWeek + 6) % 7;
  return addUtcDays(dayStart, -daysSinceMonday);
}

export function startOfUtcMonth(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

export function resolveLeaderboardPeriod(
  kind: LeaderboardPeriodKind,
  now: Date,
): LeaderboardPeriod {
  if (kind === 'all_time') {
    return { periodStart: null, periodEnd: null, label: 'All-time' };
  }
  if (kind === 'daily') {
    const periodStart = startOfUtcDay(now);
    return {
      periodStart,
      periodEnd: addUtcDays(periodStart, 1),
      label: `Daily ${utcDayKey(now)}`,
    };
  }
  if (kind === 'weekly') {
    const periodStart = startOfIsoWeekUtc(now);
    return {
      periodStart,
      periodEnd: addUtcDays(periodStart, 7),
      label: `Weekly ${utcDayKey(periodStart)}`,
    };
  }
  const periodStart = startOfUtcMonth(now);
  const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return {
    periodStart,
    periodEnd,
    label: `Monthly ${periodStart.toISOString().slice(0, 7)}`,
  };
}

export function computeStreakUpdate(state: StreakState, activityAt: Date): StreakUpdate {
  const activityDay = startOfUtcDay(activityAt);
  const activityKey = utcDayKey(activityAt);

  if (!state.lastActivityAt) {
    const current = 1;
    return {
      currentStreakDays: current,
      longestStreakDays: Math.max(state.longestStreakDays, current),
      lastActivityAt: activityAt,
      isNewDay: true,
      reset: false,
      dayKey: activityKey,
    };
  }

  const previousDay = startOfUtcDay(state.lastActivityAt);
  const diffDays = Math.round((activityDay.getTime() - previousDay.getTime()) / UTC_DAY_MS);

  if (diffDays <= 0) {
    const current = Math.max(state.currentStreakDays, 1);
    return {
      currentStreakDays: current,
      longestStreakDays: Math.max(state.longestStreakDays, current),
      lastActivityAt:
        state.lastActivityAt.getTime() >= activityAt.getTime() ? state.lastActivityAt : activityAt,
      isNewDay: false,
      reset: false,
      dayKey: utcDayKey(state.lastActivityAt),
    };
  }

  const reset = diffDays > 1;
  const current = reset ? 1 : Math.max(state.currentStreakDays + 1, 1);
  return {
    currentStreakDays: current,
    longestStreakDays: Math.max(state.longestStreakDays, current),
    lastActivityAt: activityAt,
    isNewDay: true,
    reset,
    dayKey: activityKey,
  };
}

export function startOfYesterdayUtc(now: Date): Date {
  return addUtcDays(startOfUtcDay(now), -1);
}

export interface RankedItem<T> {
  item: T;
  score: number;
  rank: number;
}

/**
 * Sorts by score descending (with an optional deterministic tie-breaker) and assigns
 * competition ranks: equal scores receive the same rank and the next lower score skips
 * ranks (1, 1, 3, ...).
 */
export function rankByScore<T>(
  rows: readonly T[],
  scoreOf: (row: T) => number,
  tieCompare?: (a: T, b: T) => number,
): Array<RankedItem<T>> {
  const sorted = [...rows].sort((a, b) => {
    const scoreDiff = scoreOf(b) - scoreOf(a);
    if (scoreDiff !== 0) return scoreDiff;
    if (tieCompare) {
      const tieDiff = tieCompare(a, b);
      if (tieDiff !== 0) return tieDiff;
    }
    return 0;
  });

  const ranked: Array<RankedItem<T>> = [];
  let previousScore: number | null = null;
  let previousRank = 0;
  sorted.forEach((item, index) => {
    const score = scoreOf(item);
    const rank = previousScore !== null && score === previousScore ? previousRank : index + 1;
    ranked.push({ item, score, rank });
    previousScore = score;
    previousRank = rank;
  });
  return ranked;
}

export function formatLeaderboardName(firstName: string, lastName?: string | null): string {
  const first = firstName.trim();
  const last = (lastName ?? '').trim();
  if (!first && !last) return 'Student';
  if (!last) return first;
  return `${first} ${last.charAt(0).toUpperCase()}.`;
}

export function isLeaderboardEligible(user: {
  status: UserStatus;
  deletedAt: Date | null;
  role: UserRole;
  studentProfile?: { leaderboardOptOut?: boolean } | null;
}): boolean {
  return (
    user.status === UserStatus.ACTIVE &&
    user.deletedAt === null &&
    user.role === UserRole.STUDENT &&
    !user.studentProfile?.leaderboardOptOut
  );
}

export function currentUtcDateKey(now = new Date()): string {
  return utcDayKey(now);
}

export interface BadgeEvaluationResult {
  percentage: number;
  totalQuestions: number;
  unansweredCount: number;
  statistics: unknown;
  attemptId: string;
}

export interface BadgeEvaluationData {
  results: BadgeEvaluationResult[];
  longestStreakDays: number;
  completedChallenges: number;
  balance: number;
}

export function isSubjectMastered(
  results: readonly BadgeEvaluationResult[],
  criteria: BadgeCriteriaConfig,
): boolean {
  const minPercentage = criteria.minPercentage ?? 80;
  const minAttempts = criteria.minAttempts ?? 3;
  const minQuestions = criteria.minQuestions ?? 1;
  const perSubject = new Map<string, number>();
  for (const result of results) {
    const statistics = result.statistics;
    if (!statistics || typeof statistics !== 'object') continue;
    const subjects = (statistics as Record<string, unknown>).subjects;
    if (!subjects || typeof subjects !== 'object') continue;
    for (const [subjectId, raw] of Object.entries(subjects as Record<string, unknown>)) {
      if (criteria.subjectId && subjectId !== criteria.subjectId) continue;
      if (!raw || typeof raw !== 'object') continue;
      const row = raw as Record<string, unknown>;
      const total = typeof row.total === 'number' ? row.total : 0;
      const maxScore = typeof row.maxScore === 'number' ? row.maxScore : 0;
      const score = typeof row.score === 'number' ? row.score : 0;
      if (total < minQuestions || maxScore <= 0) continue;
      const percentage = Math.max(0, (score / maxScore) * 100);
      if (percentage >= minPercentage) {
        perSubject.set(subjectId, (perSubject.get(subjectId) ?? 0) + 1);
      }
    }
  }
  for (const count of perSubject.values()) {
    if (count >= minAttempts) return true;
  }
  return false;
}

export function meetsBadgeCriteria(
  criteria: BadgeCriteriaConfig,
  data: BadgeEvaluationData,
): boolean {
  switch (criteria.type) {
    case 'FIRST_EXAM_COMPLETED':
      return data.results.length >= 1;
    case 'CONSISTENT_DAILY_PRACTICE':
      return data.longestStreakDays >= (criteria.days ?? 3);
    case 'HIGH_EXAM_SCORE': {
      const minPercentage = criteria.minPercentage ?? 80;
      const minQuestions = criteria.minQuestions ?? 1;
      return data.results.some(
        (result) => result.totalQuestions >= minQuestions && result.percentage >= minPercentage,
      );
    }
    case 'CHALLENGE_COMPLETION':
      return data.completedChallenges >= (criteria.count ?? 1);
    case 'SUBJECT_MASTERY':
      return isSubjectMastered(data.results, criteria);
    case 'POINTS_THRESHOLD':
      return data.balance >= (criteria.minPoints ?? 100);
    default:
      return false;
  }
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

export function parseChallengeRules(value: unknown): ChallengeRulesConfig {
  const source =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const difficulties = Array.isArray(source.difficulties)
    ? source.difficulties.filter((item): item is QuestionDifficulty =>
        Object.values(QuestionDifficulty).includes(item as QuestionDifficulty),
      )
    : [...DEFAULT_CHALLENGE_RULES.difficulties];
  const participation =
    source.participationRules &&
    typeof source.participationRules === 'object' &&
    !Array.isArray(source.participationRules)
      ? (source.participationRules as Record<string, unknown>)
      : {};
  const rewards =
    source.rewards && typeof source.rewards === 'object' && !Array.isArray(source.rewards)
      ? (source.rewards as Record<string, unknown>)
      : {};
  const participationRules: ChallengeRulesConfig['participationRules'] = {};
  if (typeof participation.minPoints === 'number') {
    participationRules.minPoints = participation.minPoints;
  }
  if (typeof participation.maxParticipants === 'number') {
    participationRules.maxParticipants = participation.maxParticipants;
  }
  if (typeof participation.allowLateJoin === 'boolean') {
    participationRules.allowLateJoin = participation.allowLateJoin;
  }
  const eligibleExamTypes = stringArray(participation.eligibleExaminationTypeIds);
  if (eligibleExamTypes.length > 0) {
    participationRules.eligibleExaminationTypeIds = eligibleExamTypes;
  }
  return {
    instructions: typeof source.instructions === 'string' ? source.instructions : undefined,
    topicIds: stringArray(source.topicIds),
    subtopicIds: stringArray(source.subtopicIds),
    difficulties,
    questionCount:
      typeof source.questionCount === 'number' && Number.isFinite(source.questionCount)
        ? source.questionCount
        : DEFAULT_CHALLENGE_RULES.questionCount,
    questionIds: stringArray(source.questionIds),
    shuffleQuestions:
      typeof source.shuffleQuestions === 'boolean'
        ? source.shuffleQuestions
        : DEFAULT_CHALLENGE_RULES.shuffleQuestions,
    shuffleOptions:
      typeof source.shuffleOptions === 'boolean'
        ? source.shuffleOptions
        : DEFAULT_CHALLENGE_RULES.shuffleOptions,
    allowReview:
      typeof source.allowReview === 'boolean'
        ? source.allowReview
        : DEFAULT_CHALLENGE_RULES.allowReview,
    participationRules,
    rewards: {
      badgeSlug: typeof rewards.badgeSlug === 'string' ? rewards.badgeSlug : undefined,
    },
    cbtExamId: typeof source.cbtExamId === 'string' ? source.cbtExamId : undefined,
  };
}
