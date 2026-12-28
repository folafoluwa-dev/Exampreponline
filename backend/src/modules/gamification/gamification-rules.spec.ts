import { UserRole, UserStatus } from '@prisma/client';
import {
  BadgeEvaluationData,
  computeStreakUpdate,
  formatLeaderboardName,
  isLeaderboardEligible,
  meetsBadgeCriteria,
  parseChallengeRules,
  rankByScore,
  resolveLeaderboardPeriod,
  startOfUtcDay,
  utcDayKey,
} from './gamification-rules';

const emptyBadgeData: BadgeEvaluationData = {
  results: [],
  longestStreakDays: 0,
  completedChallenges: 0,
  balance: 0,
};

const resultWithSubjects = (
  subjects: Record<string, { total: number; score: number; maxScore: number }>,
  percentage: number,
  attemptId = 'attempt',
) => ({
  percentage,
  totalQuestions: Object.values(subjects).reduce((sum, row) => sum + row.total, 0),
  unansweredCount: 0,
  statistics: { subjects },
  attemptId,
});

describe('gamification rules', () => {
  describe('UTC period helpers', () => {
    it('computes daily, weekly, monthly and all-time periods consistently in UTC', () => {
      const now = new Date('2026-12-30T23:30:00.000Z');
      const daily = resolveLeaderboardPeriod('daily', now);
      expect(utcDayKey(daily.periodStart as Date)).toBe('2026-12-30');
      expect(startOfUtcDay(now).toISOString()).toBe('2026-12-30T00:00:00.000Z');
      expect(daily.periodEnd?.toISOString()).toBe('2026-12-31T00:00:00.000Z');

      const weekly = resolveLeaderboardPeriod('weekly', now);
      // 2026-12-30 is a Wednesday, so the ISO week starts on Monday 2026-12-28.
      expect(weekly.periodStart?.toISOString()).toBe('2026-12-28T00:00:00.000Z');
      expect(weekly.periodEnd?.toISOString()).toBe('2027-01-04T00:00:00.000Z');

      const monthly = resolveLeaderboardPeriod('monthly', now);
      expect(monthly.periodStart?.toISOString()).toBe('2026-12-01T00:00:00.000Z');
      expect(monthly.periodEnd?.toISOString()).toBe('2027-01-01T00:00:00.000Z');

      const allTime = resolveLeaderboardPeriod('all_time', now);
      expect(allTime.periodStart).toBeNull();
      expect(allTime.periodEnd).toBeNull();
    });
  });

  describe('streak calculation', () => {
    const dayOne = new Date('2026-12-01T10:00:00.000Z');
    const dayTwo = new Date('2026-12-02T23:59:59.000Z');
    const dayThree = new Date('2026-12-03T00:00:01.000Z');
    const dayFive = new Date('2026-12-05T08:00:00.000Z');

    it('starts at one day', () => {
      const first = computeStreakUpdate(
        { currentStreakDays: 0, longestStreakDays: 0, lastActivityAt: null },
        dayOne,
      );
      expect(first).toMatchObject({
        currentStreakDays: 1,
        longestStreakDays: 1,
        isNewDay: true,
        reset: false,
        dayKey: '2026-12-01',
      });
    });

    it('increments once per consecutive UTC day and is idempotent within the same day', () => {
      const second = computeStreakUpdate(
        { currentStreakDays: 1, longestStreakDays: 1, lastActivityAt: dayOne },
        dayTwo,
      );
      expect(second.currentStreakDays).toBe(2);
      expect(second.isNewDay).toBe(true);
      expect(second.reset).toBe(false);

      const sameDayLater = new Date('2026-12-02T23:59:59.500Z');
      const repeat = computeStreakUpdate(
        { currentStreakDays: 2, longestStreakDays: 2, lastActivityAt: dayTwo },
        sameDayLater,
      );
      expect(repeat.currentStreakDays).toBe(2);
      expect(repeat.isNewDay).toBe(false);
      expect(repeat.reset).toBe(false);
      expect(repeat.dayKey).toBe('2026-12-02');
    });

    it('uses UTC day boundaries rather than local time', () => {
      const nextUtcDay = computeStreakUpdate(
        { currentStreakDays: 1, longestStreakDays: 1, lastActivityAt: dayTwo },
        dayThree,
      );
      expect(nextUtcDay.currentStreakDays).toBe(2);
      expect(nextUtcDay.isNewDay).toBe(true);
    });

    it('resets to one after a missed day while preserving the longest streak', () => {
      const missed = computeStreakUpdate(
        { currentStreakDays: 4, longestStreakDays: 6, lastActivityAt: dayOne },
        dayFive,
      );
      expect(missed.currentStreakDays).toBe(1);
      expect(missed.longestStreakDays).toBe(6);
      expect(missed.reset).toBe(true);
      expect(missed.isNewDay).toBe(true);
    });
  });

  describe('leaderboard ranking', () => {
    it('assigns competition ranks with ties and deterministic ordering', () => {
      const rows = [
        { id: 'c', score: 50 },
        { id: 'a', score: 100 },
        { id: 'b', score: 100 },
        { id: 'd', score: 50 },
        { id: 'e', score: 10 },
      ];
      const ranked = rankByScore(
        rows,
        (row) => row.score,
        (left, right) => left.id.localeCompare(right.id),
      );
      expect(ranked.map((row) => [row.item.id, row.rank])).toEqual([
        ['a', 1],
        ['b', 1],
        ['c', 3],
        ['d', 3],
        ['e', 5],
      ]);
    });

    it('formats privacy-safe display names without leaking full identity', () => {
      expect(formatLeaderboardName('Ada', 'Lovelace')).toBe('Ada L.');
      expect(formatLeaderboardName('  Grace  ', '')).toBe('Grace');
      expect(formatLeaderboardName(' ', ' ')).toBe('Student');
    });

    it('excludes suspended, deleted, non-student and opted-out users', () => {
      const base = {
        id: 'user-1',
        status: UserStatus.ACTIVE,
        deletedAt: null,
        role: UserRole.STUDENT,
        studentProfile: { leaderboardOptOut: false },
      };
      expect(isLeaderboardEligible(base)).toBe(true);
      expect(isLeaderboardEligible({ ...base, status: UserStatus.SUSPENDED })).toBe(false);
      expect(isLeaderboardEligible({ ...base, deletedAt: new Date() })).toBe(false);
      expect(isLeaderboardEligible({ ...base, role: UserRole.ADMIN })).toBe(false);
      expect(isLeaderboardEligible({ ...base, studentProfile: { leaderboardOptOut: true } })).toBe(
        false,
      );
    });
  });

  describe('challenge rule parsing', () => {
    it('returns safe defaults for missing or malformed rules', () => {
      const rules = parseChallengeRules({ questionCount: 'bad', topicIds: [1, 't1'] });
      expect(rules.questionCount).toBe(10);
      expect(rules.topicIds).toEqual(['t1']);
      expect(rules.shuffleQuestions).toBe(true);
      expect(rules.participationRules).toEqual({});
      expect(rules.rewards).toEqual({});
    });

    it('preserves configured participation and reward rules', () => {
      const rules = parseChallengeRules({
        instructions: 'Answer carefully',
        topicIds: ['topic-1'],
        difficulties: ['EASY', 'HARD', 'INVALID'],
        questionCount: 5,
        questionIds: ['q1', 'q2'],
        participationRules: {
          minPoints: 20,
          maxParticipants: 100,
          allowLateJoin: false,
          eligibleExaminationTypeIds: ['exam-1'],
        },
        rewards: { badgeSlug: 'champion' },
        cbtExamId: 'exam-uuid',
      });
      expect(rules).toMatchObject({
        instructions: 'Answer carefully',
        topicIds: ['topic-1'],
        difficulties: ['EASY', 'HARD'],
        questionCount: 5,
        questionIds: ['q1', 'q2'],
        participationRules: {
          minPoints: 20,
          maxParticipants: 100,
          allowLateJoin: false,
          eligibleExaminationTypeIds: ['exam-1'],
        },
        rewards: { badgeSlug: 'champion' },
        cbtExamId: 'exam-uuid',
      });
    });
  });

  describe('badge eligibility', () => {
    it('awards first exam only after at least one result', () => {
      const criteria = { type: 'FIRST_EXAM_COMPLETED' as const };
      expect(meetsBadgeCriteria(criteria, emptyBadgeData)).toBe(false);
      expect(
        meetsBadgeCriteria(criteria, {
          ...emptyBadgeData,
          results: [resultWithSubjects({ s1: { total: 1, score: 1, maxScore: 1 } }, 100)],
        }),
      ).toBe(true);
    });

    it('awards consistent daily practice from the longest streak threshold', () => {
      const criteria = { type: 'CONSISTENT_DAILY_PRACTICE' as const, days: 3 };
      expect(meetsBadgeCriteria(criteria, { ...emptyBadgeData, longestStreakDays: 2 })).toBe(false);
      expect(meetsBadgeCriteria(criteria, { ...emptyBadgeData, longestStreakDays: 3 })).toBe(true);
    });

    it('requires a high-scoring result with the minimum number of questions', () => {
      const criteria = {
        type: 'HIGH_EXAM_SCORE' as const,
        minPercentage: 80,
        minQuestions: 5,
      };
      expect(
        meetsBadgeCriteria(criteria, {
          ...emptyBadgeData,
          results: [resultWithSubjects({ s1: { total: 4, score: 4, maxScore: 4 } }, 100)],
        }),
      ).toBe(false);
      expect(
        meetsBadgeCriteria(criteria, {
          ...emptyBadgeData,
          results: [resultWithSubjects({ s1: { total: 5, score: 4, maxScore: 5 } }, 80)],
        }),
      ).toBe(true);
      expect(
        meetsBadgeCriteria(criteria, {
          ...emptyBadgeData,
          results: [resultWithSubjects({ s1: { total: 5, score: 3, maxScore: 5 } }, 60)],
        }),
      ).toBe(false);
    });

    it('requires the configured number of completed challenges', () => {
      const criteria = { type: 'CHALLENGE_COMPLETION' as const, count: 2 };
      expect(meetsBadgeCriteria(criteria, { ...emptyBadgeData, completedChallenges: 1 })).toBe(
        false,
      );
      expect(meetsBadgeCriteria(criteria, { ...emptyBadgeData, completedChallenges: 2 })).toBe(
        true,
      );
    });

    it('awards subject mastery only after repeated qualifying results in one subject', () => {
      const criteria = {
        type: 'SUBJECT_MASTERY' as const,
        minPercentage: 80,
        minAttempts: 3,
        minQuestions: 2,
        subjectId: 'maths',
      };
      const passing = (id: string) =>
        resultWithSubjects({ maths: { total: 2, score: 2, maxScore: 2 } }, 100, id);
      const lowScore = (id: string) =>
        resultWithSubjects({ maths: { total: 2, score: 1, maxScore: 2 } }, 50, id);
      expect(
        meetsBadgeCriteria(criteria, {
          ...emptyBadgeData,
          results: [passing('a'), passing('b'), lowScore('c')],
        }),
      ).toBe(false);
      expect(
        meetsBadgeCriteria(criteria, {
          ...emptyBadgeData,
          results: [passing('a'), passing('b'), passing('c')],
        }),
      ).toBe(true);
      expect(
        meetsBadgeCriteria(criteria, {
          ...emptyBadgeData,
          results: [
            resultWithSubjects({ english: { total: 2, score: 2, maxScore: 2 } }, 100, 'a'),
            resultWithSubjects({ english: { total: 2, score: 2, maxScore: 2 } }, 100, 'b'),
            resultWithSubjects({ english: { total: 2, score: 2, maxScore: 2 } }, 100, 'c'),
          ],
        }),
      ).toBe(false);
      expect(
        meetsBadgeCriteria(criteria, {
          ...emptyBadgeData,
          results: Array.from({ length: 3 }, (_, index) =>
            resultWithSubjects({ maths: { total: 1, score: 1, maxScore: 1 } }, 100, `q${index}`),
          ),
        }),
      ).toBe(false);
    });

    it('awards points threshold badges from the ledger-derived balance', () => {
      const criteria = { type: 'POINTS_THRESHOLD' as const, minPoints: 100 };
      expect(meetsBadgeCriteria(criteria, { ...emptyBadgeData, balance: 99 })).toBe(false);
      expect(meetsBadgeCriteria(criteria, { ...emptyBadgeData, balance: 100 })).toBe(true);
    });
  });
});
