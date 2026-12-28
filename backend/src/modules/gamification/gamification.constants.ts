import { QuestionDifficulty } from '@prisma/client';

export const GAMIFICATION_QUEUE = 'gamification';

export const GAMIFICATION_JOBS = {
  CHALLENGE_LIFECYCLE: 'challenge-lifecycle',
  STREAK_MAINTENANCE: 'streak-maintenance',
  BADGE_EVALUATION: 'badge-evaluation',
  LEADERBOARD_RECALCULATION: 'leaderboard-recalculation',
} as const;

export type GamificationJobName = (typeof GAMIFICATION_JOBS)[keyof typeof GAMIFICATION_JOBS];

export const GAMIFICATION_JOB_NAMES = Object.values(GAMIFICATION_JOBS);

export const GAMIFICATION_SETTING_KEYS = {
  REWARDS: 'gamification.rewards',
  RULES: 'gamification.rules',
  LEADERBOARD: 'gamification.leaderboard',
} as const;

export const GAMIFICATION_TIMEZONE = 'UTC';

export const BADGE_CRITERIA_TYPES = [
  'FIRST_EXAM_COMPLETED',
  'CONSISTENT_DAILY_PRACTICE',
  'HIGH_EXAM_SCORE',
  'CHALLENGE_COMPLETION',
  'SUBJECT_MASTERY',
  'POINTS_THRESHOLD',
] as const;

export type BadgeCriteriaType = (typeof BADGE_CRITERIA_TYPES)[number];

export interface StreakMilestoneReward {
  days: number;
  points: number;
}

export interface PerformanceMilestoneReward {
  key: string;
  metric: 'PERCENTAGE';
  threshold: number;
  points: number;
}

export interface GamificationRewardsConfig {
  practiceExamPoints: number;
  cbtExamPoints: number;
  challengeCompletionFallbackPoints: number;
  streakDailyPoints: number;
  badgeAwardPoints: number;
  streakMilestones: StreakMilestoneReward[];
  performanceMilestones: PerformanceMilestoneReward[];
}

export const DEFAULT_GAMIFICATION_REWARDS: GamificationRewardsConfig = {
  practiceExamPoints: 10,
  cbtExamPoints: 5,
  challengeCompletionFallbackPoints: 0,
  streakDailyPoints: 5,
  badgeAwardPoints: 5,
  streakMilestones: [
    { days: 7, points: 50 },
    { days: 30, points: 200 },
  ],
  performanceMilestones: [
    { key: 'high_score_80', metric: 'PERCENTAGE', threshold: 80, points: 20 },
    { key: 'perfect_score', metric: 'PERCENTAGE', threshold: 100, points: 50 },
  ],
};

export type QualifyingActivity = 'EXAM_COMPLETED' | 'CHALLENGE_COMPLETED';

export const QUALIFYING_ACTIVITIES: readonly QualifyingActivity[] = [
  'EXAM_COMPLETED',
  'CHALLENGE_COMPLETED',
];

export interface GamificationRulesConfig {
  qualifyingActivities: QualifyingActivity[];
  timezone: string;
  maxPointsPerAdjustment: number;
}

export const DEFAULT_GAMIFICATION_RULES: GamificationRulesConfig = {
  qualifyingActivities: ['EXAM_COMPLETED', 'CHALLENGE_COMPLETED'],
  timezone: GAMIFICATION_TIMEZONE,
  maxPointsPerAdjustment: 100000,
};

export interface LeaderboardSettingsConfig {
  enabled: boolean;
  defaultLimit: number;
  maxLimit: number;
  minPointsToAppear: number;
  publicChallengeLeaderboards: boolean;
}

export const DEFAULT_LEADERBOARD_SETTINGS: LeaderboardSettingsConfig = {
  enabled: true,
  defaultLimit: 20,
  maxLimit: 100,
  minPointsToAppear: 0,
  publicChallengeLeaderboards: true,
};

export interface ChallengeParticipationRules {
  minPoints?: number;
  maxParticipants?: number;
  allowLateJoin?: boolean;
  eligibleExaminationTypeIds?: string[];
}

export interface ChallengeRewardRules {
  badgeSlug?: string;
}

export interface ChallengeRulesConfig {
  instructions?: string;
  topicIds: string[];
  subtopicIds: string[];
  difficulties: QuestionDifficulty[];
  questionCount: number;
  questionIds: string[];
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  allowReview: boolean;
  participationRules: ChallengeParticipationRules;
  rewards: ChallengeRewardRules;
  cbtExamId?: string;
}

export const DEFAULT_CHALLENGE_RULES: ChallengeRulesConfig = {
  topicIds: [],
  subtopicIds: [],
  difficulties: [],
  questionCount: 10,
  questionIds: [],
  shuffleQuestions: true,
  shuffleOptions: true,
  allowReview: true,
  participationRules: {},
  rewards: {},
};

export interface BadgeCriteriaConfig {
  type: BadgeCriteriaType;
  days?: number;
  minPercentage?: number;
  minAttempts?: number;
  count?: number;
  minPoints?: number;
  subjectId?: string;
  minQuestions?: number;
}

export const BADGE_CRITERIA_DEFAULTS: Record<BadgeCriteriaType, BadgeCriteriaConfig> = {
  FIRST_EXAM_COMPLETED: { type: 'FIRST_EXAM_COMPLETED' },
  CONSISTENT_DAILY_PRACTICE: { type: 'CONSISTENT_DAILY_PRACTICE', days: 3 },
  HIGH_EXAM_SCORE: { type: 'HIGH_EXAM_SCORE', minPercentage: 80, minQuestions: 1 },
  CHALLENGE_COMPLETION: { type: 'CHALLENGE_COMPLETION', count: 1 },
  SUBJECT_MASTERY: {
    type: 'SUBJECT_MASTERY',
    minPercentage: 80,
    minAttempts: 3,
    minQuestions: 1,
  },
  POINTS_THRESHOLD: { type: 'POINTS_THRESHOLD', minPoints: 100 },
};
