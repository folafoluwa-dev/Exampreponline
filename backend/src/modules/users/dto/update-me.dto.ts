import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { trimOptionalString, trimString } from '../../auth/dto/auth.dto';

export class UpdateMeDto {
  @ApiPropertyOptional({ example: 'Ada' })
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @Length(1, 100)
  firstName?: string;

  @ApiPropertyOptional({ example: 'Okafor' })
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @Length(1, 100)
  lastName?: string;

  @ApiPropertyOptional({ example: '+2348012345678' })
  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @MaxLength(50)
  phone?: string;
}
