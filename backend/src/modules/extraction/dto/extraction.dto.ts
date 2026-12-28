import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ExtractedQuestionStatus, QuestionDifficulty, QuestionType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class ExtractedOptionDto {
  @ApiProperty() @IsString() @MaxLength(20) label!: string;
  @ApiProperty() @IsString() @MaxLength(20000) content!: string;
  @ApiProperty() @IsBoolean() isCorrect!: boolean;
}

export class EditExtractedQuestionDto {
  @ApiProperty() @IsString() @MaxLength(20000) stem!: string;
  @ApiProperty({ type: [ExtractedOptionDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ExtractedOptionDto)
  options!: ExtractedOptionDto[];
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() proposedAnswer?: string | null;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  explanation?: string | null;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  passageText?: string | null;
  @ApiProperty() @IsUUID() examinationTypeId!: string;
  @ApiProperty() @IsUUID() subjectId!: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  topicIds?: string[];
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsUUID() subtopicId?: string | null;
  @ApiPropertyOptional({ enum: QuestionDifficulty })
  @IsOptional()
  @IsEnum(QuestionDifficulty)
  difficulty?: QuestionDifficulty;
  @ApiPropertyOptional({ enum: QuestionType })
  @IsOptional()
  @IsEnum(QuestionType)
  questionType?: QuestionType;
  @ApiPropertyOptional({ minimum: 1900, maximum: 2100, nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2100)
  year?: number | null;
}

export class ReviewDecisionDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export class BulkReviewDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  ids!: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export class ListExtractedQuestionsDto {
  @ApiPropertyOptional({ enum: ExtractedQuestionStatus })
  @IsOptional()
  @IsEnum(ExtractedQuestionStatus)
  status?: ExtractedQuestionStatus;
}
