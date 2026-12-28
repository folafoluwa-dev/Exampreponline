import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { ChallengeStatus, ChallengeType, PointReason, QuestionDifficulty } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  BADGE_CRITERIA_TYPES,
  BadgeCriteriaType,
  GAMIFICATION_JOB_NAMES,
  GamificationJobName,
  QUALIFYING_ACTIVITIES,
  QualifyingActivity,
} from '../gamification.constants';
import { trimOptionalString, trimString } from '../../../common/utils/dto-transforms';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class ChallengeParticipationRulesDto {
  @ApiPropertyOptional({ minimum: 0, description: 'Minimum points balance required to join' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  minPoints?: number;

  @ApiPropertyOptional({ minimum: 1, description: 'Maximum number of participants' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000)
  maxParticipants?: number;

  @ApiPropertyOptional({ default: true, description: 'Allow joining after the challenge starts' })
  @IsOptional()
  @IsBoolean()
  allowLateJoin?: boolean;

  @ApiPropertyOptional({ type: [String], description: 'Allowed target examination type IDs' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  eligibleExaminationTypeIds?: string[];
}

export class CreateChallengeDto {
  @ApiProperty({ example: 'JAMB Mathematics Daily Sprint' })
  @Transform(trimString)
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({ example: 'jamb-maths-daily-sprint' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(SLUG_PATTERN)
  @MaxLength(220)
  slug?: string;

  @ApiPropertyOptional({ maxLength: 5000 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(5000)
  description?: string | null;

  @ApiPropertyOptional({ maxLength: 20000 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(20000)
  instructions?: string | null;

  @ApiPropertyOptional({ enum: ChallengeType, default: ChallengeType.CUSTOM })
  @IsOptional()
  @IsEnum(ChallengeType)
  challengeType?: ChallengeType;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all')
  examinationTypeId?: string | null;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all')
  subjectId?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  topicIds?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  subtopicIds?: string[];

  @ApiPropertyOptional({ enum: QuestionDifficulty })
  @IsOptional()
  @IsEnum(QuestionDifficulty)
  difficulty?: QuestionDifficulty;

  @ApiPropertyOptional({ enum: QuestionDifficulty, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(3)
  @IsEnum(QuestionDifficulty, { each: true })
  difficulties?: QuestionDifficulty[];

  @ApiPropertyOptional({ minimum: 1, maximum: 200, default: 10 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  questionCount?: number;

  @ApiPropertyOptional({ type: [String], description: 'Optional explicit published question IDs' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  questionIds?: string[];

  @ApiPropertyOptional({ minimum: 1, maximum: 600, default: 15 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(600)
  durationMinutes?: number | null;

  @ApiProperty({ example: '2027-01-01T00:00:00Z' })
  @IsDateString()
  startsAt!: string;

  @ApiProperty({ example: '2027-01-07T23:59:59Z' })
  @IsDateString()
  endsAt!: string;

  @ApiPropertyOptional({ minimum: 0, default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  rewardPoints?: number;

  @ApiPropertyOptional({ type: ChallengeParticipationRulesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ChallengeParticipationRulesDto)
  participationRules?: ChallengeParticipationRulesDto;

  @ApiPropertyOptional({ description: 'Optional badge slug awarded on completion' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(SLUG_PATTERN)
  @MaxLength(120)
  rewardBadgeSlug?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  shuffleOptions?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  allowReview?: boolean;
}

export class UpdateChallengeDto extends PartialType(CreateChallengeDto) {}

export class SetChallengeQuestionsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  questionIds!: string[];
}

export class StudentChallengesQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({ enum: ['all', 'active', 'upcoming', 'completed'], default: 'all' })
  @IsOptional()
  @IsIn(['all', 'active', 'upcoming', 'completed'])
  status: 'all' | 'active' | 'upcoming' | 'completed' = 'all';

  @ApiPropertyOptional({ maxLength: 160 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(160)
  search?: string;
}

export class AdminListChallengesDto extends StudentChallengesQueryDto {
  @ApiPropertyOptional({ enum: ChallengeStatus })
  @IsOptional()
  @IsEnum(ChallengeStatus)
  challengeStatus?: ChallengeStatus;

  @ApiPropertyOptional({ enum: ChallengeType })
  @IsOptional()
  @IsEnum(ChallengeType)
  challengeType?: ChallengeType;
}

export class CompleteChallengeDto {
  @ApiProperty({ format: 'uuid', description: 'Submitted CBT attempt ID for this challenge' })
  @IsUUID('all')
  attemptId!: string;
}

export class BadgeCriteriaDto {
  @ApiProperty({ enum: BADGE_CRITERIA_TYPES })
  @IsIn(BADGE_CRITERIA_TYPES)
  type!: BadgeCriteriaType;

  @ApiPropertyOptional({ minimum: 1, maximum: 365 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  days?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  minPercentage?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 10000 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10_000)
  minAttempts?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100000 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000)
  count?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100000000 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000_000)
  minPoints?: number;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all')
  subjectId?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 10000 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10_000)
  minQuestions?: number;
}

export class CreateBadgeDto {
  @ApiProperty()
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(SLUG_PATTERN)
  @MaxLength(120)
  slug?: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all')
  iconMediaId?: string | null;

  @ApiProperty({ type: BadgeCriteriaDto })
  @ValidateNested()
  @Type(() => BadgeCriteriaDto)
  criteria!: BadgeCriteriaDto;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateBadgeDto extends PartialType(CreateBadgeDto) {}

export class StreakMilestoneDto {
  @ApiProperty({ minimum: 1, maximum: 365 })
  @IsInt()
  @Min(1)
  @Max(365)
  days!: number;

  @ApiProperty({ minimum: 0, maximum: 100000 })
  @IsInt()
  @Min(0)
  @Max(100_000)
  points!: number;
}

export class PerformanceMilestoneDto {
  @ApiProperty()
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  @Matches(SLUG_PATTERN)
  key!: string;

  @ApiProperty({ enum: ['PERCENTAGE'], default: 'PERCENTAGE' })
  @IsIn(['PERCENTAGE'])
  metric!: 'PERCENTAGE';

  @ApiProperty({ minimum: 0, maximum: 100 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  threshold!: number;

  @ApiProperty({ minimum: 0, maximum: 100000 })
  @IsInt()
  @Min(0)
  @Max(100_000)
  points!: number;
}

export class UpdateRewardsConfigDto {
  @ApiPropertyOptional({ minimum: 0, maximum: 100000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  practiceExamPoints?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 100000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  cbtExamPoints?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 100000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  challengeCompletionFallbackPoints?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 100000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  streakDailyPoints?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 100000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  badgeAwardPoints?: number;

  @ApiPropertyOptional({ type: [StreakMilestoneDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => StreakMilestoneDto)
  streakMilestones?: StreakMilestoneDto[];

  @ApiPropertyOptional({ type: [PerformanceMilestoneDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => PerformanceMilestoneDto)
  performanceMilestones?: PerformanceMilestoneDto[];
}

export class UpdateRulesConfigDto {
  @ApiPropertyOptional({ enum: QUALIFYING_ACTIVITIES, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(2)
  @IsIn(QUALIFYING_ACTIVITIES, { each: true })
  qualifyingActivities?: QualifyingActivity[];

  @ApiPropertyOptional({ enum: ['UTC'] })
  @IsOptional()
  @IsIn(['UTC'])
  timezone?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 10000000 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10_000_000)
  maxPointsPerAdjustment?: number;
}

export class UpdateLeaderboardSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({ minimum: 1, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  defaultLimit?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  maxLimit?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 1000000000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  minPointsToAppear?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  publicChallengeLeaderboards?: boolean;
}

export class AdminAdjustPointsDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('all')
  userId!: string;

  @ApiProperty({
    minimum: -1000000,
    maximum: 1000000,
    description: 'Positive to award, negative to deduct',
  })
  @IsInt()
  @Min(-1_000_000)
  @Max(1_000_000)
  delta!: number;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({
    description: 'Unique caller-provided key to make the adjustment idempotent',
  })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  idempotencyKey?: string;
}

export class LeaderboardQueryDto {
  @ApiPropertyOptional({
    enum: ['daily', 'weekly', 'monthly', 'all_time', 'challenge'],
    default: 'all_time',
  })
  @IsOptional()
  @IsIn(['daily', 'weekly', 'monthly', 'all_time', 'challenge'])
  scope: 'daily' | 'weekly' | 'monthly' | 'all_time' | 'challenge' = 'all_time';

  @ApiPropertyOptional({ format: 'uuid', description: 'Required when scope=challenge' })
  @IsOptional()
  @IsUUID('all')
  challengeId?: string;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 100,
    description: 'Defaults to the configured leaderboard default limit',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class ListPointTransactionsDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all')
  userId?: string;

  @ApiPropertyOptional({ enum: PointReason })
  @IsOptional()
  @IsEnum(PointReason)
  reason?: PointReason;
}

export class RunGamificationJobDto {
  @ApiProperty({ enum: GAMIFICATION_JOB_NAMES })
  @IsIn(GAMIFICATION_JOB_NAMES)
  job!: GamificationJobName;

  @ApiPropertyOptional({ format: 'uuid', description: 'Optional student for badge evaluation' })
  @IsOptional()
  @IsUUID('all')
  userId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all')
  challengeId?: string;
}

export class UpdateGamificationPrivacyDto {
  @ApiProperty({ description: 'Hide this student from public leaderboards' })
  @IsBoolean()
  leaderboardOptOut!: boolean;
}

export class StudentPointsQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({ enum: PointReason })
  @IsOptional()
  @IsEnum(PointReason)
  reason?: PointReason;
}

export class RecalculateLeaderboardsDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all')
  challengeId?: string;
}

export class AdminParticipantsQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;
}

export class BadgeListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return value;
  })
  @IsBoolean()
  isActive?: boolean;
}
