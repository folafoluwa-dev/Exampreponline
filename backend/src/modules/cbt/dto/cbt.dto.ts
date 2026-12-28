import { AttemptMode, QuestionDifficulty } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class ExamQuestionDto {
  @IsUUID() questionId!: string;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) points?: number;
}

export class CreateCbtExamDto {
  @IsUUID() examinationTypeId!: string;
  @IsOptional() @IsUUID() subjectId?: string;
  @IsString() @MaxLength(180) title!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() instructions?: string;
  @IsOptional() @IsEnum(AttemptMode) mode?: AttemptMode;
  @Type(() => Number) @IsInt() @Min(0) @Max(600) durationMinutes!: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) questionCount?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) passMark?: number;
  @IsOptional() @IsBoolean() negativeMarkingEnabled?: boolean;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) negativeMarksPerWrong?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) maxAttempts?: number;
  @IsOptional() @IsBoolean() shuffleQuestions?: boolean;
  @IsOptional() @IsBoolean() shuffleOptions?: boolean;
  @IsOptional() @IsBoolean() allowReview?: boolean;
  @IsOptional() @IsBoolean() immediateFeedback?: boolean;
  @IsOptional() @IsBoolean() isTimed?: boolean;
  @IsOptional() @IsBoolean() isPremium?: boolean;
  @IsOptional() @IsObject() practiceFilters?: Record<string, unknown>;
  @IsOptional() @IsDateString() startsAt?: string;
  @IsOptional() @IsDateString() endsAt?: string;
}

export class UpdateCbtExamDto {
  @IsOptional() @IsUUID() examinationTypeId?: string;
  @IsOptional() @IsUUID() subjectId?: string | null;
  @IsOptional() @IsString() @MaxLength(180) title?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() instructions?: string;
  @IsOptional() @IsEnum(AttemptMode) mode?: AttemptMode;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(600) durationMinutes?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) questionCount?: number | null;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) passMark?: number | null;
  @IsOptional() @IsBoolean() negativeMarkingEnabled?: boolean;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) negativeMarksPerWrong?: number | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) maxAttempts?: number;
  @IsOptional() @IsBoolean() shuffleQuestions?: boolean;
  @IsOptional() @IsBoolean() shuffleOptions?: boolean;
  @IsOptional() @IsBoolean() allowReview?: boolean;
  @IsOptional() @IsBoolean() immediateFeedback?: boolean;
  @IsOptional() @IsBoolean() isTimed?: boolean;
  @IsOptional() @IsBoolean() isPremium?: boolean;
  @IsOptional() @IsObject() practiceFilters?: Record<string, unknown>;
  @IsOptional() @IsDateString() startsAt?: string | null;
  @IsOptional() @IsDateString() endsAt?: string | null;
}

export class SetExamQuestionsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => ExamQuestionDto)
  questions!: ExamQuestionDto[];
}

export class StartExamDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) questionCount?: number;
  @IsOptional() @IsUUID() subjectId?: string;
  @IsOptional() @IsUUID() topicId?: string;
  @IsOptional() @IsUUID() subtopicId?: string;
  @IsOptional() @IsEnum(QuestionDifficulty) difficulty?: QuestionDifficulty;
}

export class SaveAnswerDto {
  @IsOptional() @IsUUID() optionId?: string | null;
}

export class SubmitExamDto {
  @IsString() @MaxLength(128) idempotencyKey!: string;
}
