import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { trimOptionalString } from '../../../common/utils/dto-transforms';

export class UploadMediaDto {
  @ApiPropertyOptional({ example: 'Diagram of a right-angled triangle', maxLength: 500 })
  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  altText?: string;

  @ApiPropertyOptional({
    default: false,
    description: 'Exclusive study material requiring an active plan with exclusive_study_materials',
  })
  @IsOptional()
  @IsBoolean()
  isExclusive?: boolean;
}
