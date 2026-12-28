import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  normalizeSlug,
  trimOptionalString,
  trimString,
} from '../../../common/utils/dto-transforms';
import { SLUG_PATTERN } from '../../examination-types/dto/examination-type.dto';

export class CreateSubtopicDto {
  @ApiProperty()
  @IsUUID('all')
  topicId!: string;

  @ApiProperty({ example: 'Linear equations' })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional({ example: 'linear-equations' })
  @Transform(normalizeSlug)
  @IsOptional()
  @IsString()
  @MaxLength(160)
  @Matches(SLUG_PATTERN, {
    message: 'slug must contain lowercase letters, numbers and hyphens only',
  })
  slug?: string;

  @ApiPropertyOptional()
  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateSubtopicDto extends PartialType(
  OmitType(CreateSubtopicDto, ['topicId'] as const),
) {}

export class ListSubtopicsQueryDto {
  @ApiPropertyOptional({ description: 'Filter subtopics by topic id' })
  @IsOptional()
  @IsUUID('all')
  topicId?: string;
}
