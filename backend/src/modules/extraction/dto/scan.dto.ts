import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ContentLicenseStatus } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class UploadScanDto {
  @ApiProperty({ example: 'JAMB Mathematics 2024' })
  @IsString()
  @MaxLength(180)
  title!: string;
  @ApiProperty() @IsUUID() examinationTypeId!: string;
  @ApiProperty() @IsUUID() subjectId!: string;
  @ApiProperty() @IsUUID() sourceAuthorizationId!: string;
  @ApiProperty({ minimum: 1900, maximum: 2100 })
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2100)
  year!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) description?: string;
}

export class ListScansDto {
  @IsOptional() @IsUUID() examinationTypeId?: string;
  @IsOptional() @IsUUID() subjectId?: string;
}

export class CreateSourceAuthorizationDto {
  @ApiProperty() @IsString() @MaxLength(180) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(180) publisher?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) sourceUrl?: string;
  @ApiProperty() @IsString() @MaxLength(180) rightsHolder!: string;
  @ApiProperty({
    enum: [
      ContentLicenseStatus.OWNED,
      ContentLicenseStatus.LICENSED,
      ContentLicenseStatus.PUBLIC_DOMAIN,
      ContentLicenseStatus.PERMISSION_GRANTED,
    ],
  })
  @IsEnum(ContentLicenseStatus)
  licenseStatus!: ContentLicenseStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) licenseReference?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() permissionExpiresAt?: string;
  @ApiProperty() @IsString() @MaxLength(2000) permissionNotes!: string;
}
