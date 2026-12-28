import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { QuestionDifficulty, QuestionSource, QuestionStatus, QuestionType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  ArrayUnique,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { trimOptionalString, trimString } from '../../../common/utils/dto-transforms';

export class QuestionOptionInputDto {
  @ApiProperty({ example: 'A' })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  label!: string;

  @ApiProperty({ example: '2x + 3 = 7' })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(20000)
  content!: string;

  @ApiProperty({ example: false })
  @IsBoolean()
  isCorrect!: boolean;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID('all')
  imageMediaId?: string | null;
}

export class QuestionExplanationInputDto {
  @ApiProperty({ example: 'Subtract 3 from both sides, then divide by 2.' })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(20000)
  content!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID('all')
  imageMediaId?: string | null;
}

export class CreateQuestionDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID('all')
  examinationTypeId?: string | null;

  @ApiProperty()
  @IsUUID('all')
  subjectId!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID('all')
  topicId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID('all')
  subtopicId?: string | null;

  @ApiPropertyOptional({
    type: [String],
    description: 'Additional topic IDs for multi-topic classification',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  topicIds?: string[];

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID('all')
  pastQuestionPaperId?: string | null;

  @ApiProperty({ example: 'Solve for x: 2x + 3 = 7' })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(20000)
  stem!: string;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Shared passage for a grouped reading question',
  })
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  passageText?: string | null;

  @ApiPropertyOptional({ enum: QuestionDifficulty, default: QuestionDifficulty.MEDIUM })
  @IsOptional()
  @IsEnum(QuestionDifficulty)
  difficulty?: QuestionDifficulty;

  @ApiPropertyOptional({ enum: QuestionType, default: QuestionType.SINGLE_CHOICE })
  @IsOptional()
  @IsEnum(QuestionType)
  questionType?: QuestionType;

  @ApiPropertyOptional({ enum: QuestionSource, default: QuestionSource.MANUAL })
  @IsOptional()
  @IsEnum(QuestionSource)
  source?: QuestionSource;

  @ApiPropertyOptional({ example: 'JAMB 2024 Paper 1 Question 12', nullable: true })
  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  sourceReference?: string | null;

  @ApiPropertyOptional({ example: 2024, minimum: 1900, maximum: 2100, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1900)
  @Max(2100)
  examinationYear?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID('all')
  imageMediaId?: string | null;

  @ApiProperty({ type: [QuestionOptionInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => QuestionOptionInputDto)
  options!: QuestionOptionInputDto[];

  @ApiPropertyOptional({ type: QuestionExplanationInputDto, nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => QuestionExplanationInputDto)
  explanation?: QuestionExplanationInputDto | null;
}

export class UpdateQuestionDto extends PartialType(CreateQuestionDto) {}

export class BulkCreateQuestionsDto {
  @ApiProperty({ type: [CreateQuestionDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CreateQuestionDto)
  questions!: CreateQuestionDto[];
}

export class UpdateQuestionStatusDto {
  @ApiProperty({ enum: QuestionStatus })
  @IsEnum(QuestionStatus)
  status!: QuestionStatus;
}

export class ReplaceQuestionOptionsDto {
  @ApiProperty({ type: [QuestionOptionInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => QuestionOptionInputDto)
  options!: QuestionOptionInputDto[];
}

export class QuestionFilterQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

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

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('all')
  subtopicId?: string;

  @ApiPropertyOptional({ example: 2024, minimum: 1900, maximum: 2100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2100)
  year?: number;

  @ApiPropertyOptional({ enum: QuestionDifficulty })
  @IsOptional()
  @IsEnum(QuestionDifficulty)
  difficulty?: QuestionDifficulty;

  @ApiPropertyOptional({ enum: QuestionType })
  @IsOptional()
  @IsEnum(QuestionType)
  questionType?: QuestionType;

  @ApiPropertyOptional({ description: 'Search phrase matched against question text' })
  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}

export class ListQuestionsQueryDto extends QuestionFilterQueryDto {}

export class SearchQuestionsQueryDto extends QuestionFilterQueryDto {
  @ApiPropertyOptional({ description: 'Search phrase matched against question text' })
  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;
}

export class RandomQuestionQueryDto {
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

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('all')
  subtopicId?: string;

  @ApiPropertyOptional({ example: 2024, minimum: 1900, maximum: 2100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2100)
  year?: number;

  @ApiPropertyOptional({ enum: QuestionDifficulty })
  @IsOptional()
  @IsEnum(QuestionDifficulty)
  difficulty?: QuestionDifficulty;

  @ApiPropertyOptional({ enum: QuestionType })
  @IsOptional()
  @IsEnum(QuestionType)
  questionType?: QuestionType;
}

export class AdminListQuestionsQueryDto extends QuestionFilterQueryDto {
  @ApiPropertyOptional({ enum: QuestionStatus })
  @IsOptional()
  @IsEnum(QuestionStatus)
  publicationStatus?: QuestionStatus;

  @ApiPropertyOptional({ enum: QuestionStatus, description: 'Alias for publicationStatus' })
  @IsOptional()
  @IsEnum(QuestionStatus)
  status?: QuestionStatus;
}
