import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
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

export class CreateSubjectDto {
  @ApiProperty({ example: 'Mathematics' })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional({ example: 'mathematics' })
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

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @ApiPropertyOptional({
    type: [String],
    description: 'Examination types this subject belongs to',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  examinationTypeIds?: string[];
}

export class UpdateSubjectDto extends PartialType(CreateSubjectDto) {}

export class LinkExaminationTypeDto {
  @ApiProperty()
  @IsUUID('all')
  examinationTypeId!: string;
}

export class ListSubjectsQueryDto {
  @ApiPropertyOptional({ description: 'Filter subjects by examination type id' })
  @IsOptional()
  @IsUUID('all')
  examinationTypeId?: string;
}
