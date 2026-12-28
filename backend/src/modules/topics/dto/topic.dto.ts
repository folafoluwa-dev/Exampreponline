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

export class CreateTopicDto {
  @ApiProperty()
  @IsUUID('all')
  subjectId!: string;

  @ApiProperty({ example: 'Algebra' })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional({ example: 'algebra' })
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

export class UpdateTopicDto extends PartialType(OmitType(CreateTopicDto, ['subjectId'] as const)) {}

export class ListTopicsQueryDto {
  @ApiPropertyOptional({ description: 'Filter topics by subject id' })
  @IsOptional()
  @IsUUID('all')
  subjectId?: string;
}
