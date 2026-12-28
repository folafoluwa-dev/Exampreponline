import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { StudyPlanItemStatus, StudyPlanStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ListBookmarksDto {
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

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('all')
  examinationTypeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('all')
  subjectId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('all')
  topicId?: string;
}

export class CreateStudyPlanDto {
  @ApiProperty({ example: 'Prepare for JAMB 2027' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @ApiPropertyOptional({ description: 'Existing examination type this goal targets' })
  @IsOptional()
  @IsUUID('all')
  examinationTypeId?: string | null;

  @ApiProperty({ example: '2026-12-28' })
  @IsDateString()
  startDate!: string;

  @ApiProperty({ example: '2027-06-15', description: 'Target completion or examination date' })
  @IsDateString()
  endDate!: string;

  @ApiPropertyOptional({ minimum: 0, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  targetScore?: number | null;

  @ApiPropertyOptional({ minimum: 0, maximum: 1000, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000)
  dailyQuestionGoal?: number;

  @ApiPropertyOptional({ enum: StudyPlanStatus, default: StudyPlanStatus.ACTIVE })
  @IsOptional()
  @IsEnum(StudyPlanStatus)
  status?: StudyPlanStatus;
}

export class UpdateStudyPlanDto extends PartialType(CreateStudyPlanDto) {}

export class CreateStudyTaskDto {
  @ApiProperty({ example: 'Review algebraic expressions' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title!: string;

  @ApiProperty({ example: '2027-01-05', description: 'Task deadline' })
  @IsDateString()
  scheduledDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('all')
  subjectId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('all')
  topicId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('all')
  subtopicId?: string | null;

  @ApiPropertyOptional({ minimum: 0, maximum: 1000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000)
  targetQuestionCount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;

  @ApiPropertyOptional({ enum: StudyPlanItemStatus })
  @IsOptional()
  @IsEnum(StudyPlanItemStatus)
  status?: StudyPlanItemStatus;

  @ApiPropertyOptional({ minimum: 0, maximum: 1000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000)
  completedQuestionCount?: number;
}

export class UpdateStudyTaskDto extends PartialType(CreateStudyTaskDto) {}
