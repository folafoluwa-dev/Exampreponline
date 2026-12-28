import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DayOfWeek, TeacherVerificationStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { trimOptionalString, trimString } from '../../../common/utils/dto-transforms';

export class TeacherAvailabilityInputDto {
  @ApiProperty({ enum: DayOfWeek })
  @IsEnum(DayOfWeek)
  dayOfWeek!: DayOfWeek;

  @ApiProperty({ minimum: 0, maximum: 1439, example: 540 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1439)
  startMinute!: number;

  @ApiProperty({ minimum: 1, maximum: 1440, example: 600 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1440)
  endMinute!: number;

  @ApiPropertyOptional({ default: 'Africa/Lagos' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  timezone?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateTeacherProfileDto {
  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  firstName?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  lastName?: string;

  @ApiPropertyOptional({ maxLength: 180 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(180)
  headline?: string | null;

  @ApiPropertyOptional({ maxLength: 10000 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(10000)
  bio?: string | null;

  @ApiPropertyOptional({ minimum: 0, maximum: 60 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(60)
  yearsOfExperience?: number;

  @ApiPropertyOptional({ type: [String], example: ['B.Ed Mathematics', 'TRCN'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(180, { each: true })
  qualifications?: string[];

  @ApiPropertyOptional({ maxLength: 4000 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(4000)
  qualificationSummary?: string | null;

  @ApiPropertyOptional({ type: [String], example: ['English', 'Yoruba'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  teachingLanguages?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Existing subject IDs' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  subjectIds?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Existing examination type IDs' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  examinationTypeIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimOptionalString)
  @IsEmail()
  @MaxLength(255)
  publicEmail?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(40)
  publicPhone?: string | null;

  @ApiPropertyOptional({ minimum: 0, maximum: 1000000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000000)
  hourlyRate?: number | null;

  @ApiPropertyOptional({ type: [TeacherAvailabilityInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => TeacherAvailabilityInputDto)
  availability?: TeacherAvailabilityInputDto[];
}

export class CreateTeacherProfileDto extends UpdateTeacherProfileDto {}

export class SubmitTeacherVerificationDto {
  @ApiProperty({ example: 'Teacher Example' })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  legalName!: string;

  @ApiProperty({ example: 'NATIONAL_ID' })
  @Transform(trimString)
  @IsString()
  @IsIn(['NATIONAL_ID', 'PASSPORT', 'DRIVERS_LICENSE', 'VOTER_CARD', 'OTHER'])
  identityDocumentType!: string;

  @ApiProperty({ example: 'Nigeria' })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  identityCountry!: string;
}

export class UploadTeacherDocumentDto {
  @ApiProperty({ enum: ['IDENTITY', 'QUALIFICATION', 'EXPERIENCE', 'OTHER'] })
  @Transform(trimString)
  @IsString()
  @IsIn(['IDENTITY', 'QUALIFICATION', 'EXPERIENCE', 'OTHER'])
  documentType!: string;
}

export class ReviewTeacherApplicationDto {
  @ApiProperty({ enum: ['UNDER_REVIEW', 'REQUEST_INFORMATION', 'APPROVE', 'REJECT'] })
  @IsIn(['UNDER_REVIEW', 'REQUEST_INFORMATION', 'APPROVE', 'REJECT'])
  action!: 'UNDER_REVIEW' | 'REQUEST_INFORMATION' | 'APPROVE' | 'REJECT';

  @ApiPropertyOptional({ maxLength: 4000 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(4000)
  notes?: string;
}

export class ListTeachersDto {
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
  subjectId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('all')
  examinationTypeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(180)
  qualification?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(80)
  language?: string;

  @ApiPropertyOptional({ enum: TeacherVerificationStatus })
  @IsOptional()
  @IsEnum(TeacherVerificationStatus)
  verificationStatus?: TeacherVerificationStatus;
}

export class ListPublicTeachersDto extends ListTeachersDto {}
