import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsEmail,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MESSAGE,
  PASSWORD_MIN_LENGTH,
  PASSWORD_PATTERN,
} from '../../auth/auth.constants';
import { normalizeEmail, trimOptionalString, trimString } from '../../auth/dto/auth.dto';
import { TeacherVerificationStatus, UserRole, UserStatus } from '@prisma/client';

export class AdminUpdateUserDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Length(1, 100)
  firstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Length(1, 100)
  lastName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(50)
  phone?: string;
}

export class UpdateUserStatusDto {
  @ApiProperty({ enum: [UserStatus.ACTIVE, UserStatus.SUSPENDED, UserStatus.DISABLED] })
  @IsIn([UserStatus.ACTIVE, UserStatus.SUSPENDED, UserStatus.DISABLED])
  status!: typeof UserStatus.ACTIVE | typeof UserStatus.SUSPENDED | typeof UserStatus.DISABLED;
}

export class UpdateUserRolesDto {
  @ApiPropertyOptional({ enum: UserRole })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @ApiPropertyOptional({ type: [String], example: ['support_agent'] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  staffRoleSlugs?: string[];
}

export class CreateAdminDto {
  @ApiProperty()
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @ApiProperty({ minLength: PASSWORD_MIN_LENGTH, maxLength: PASSWORD_MAX_LENGTH })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(PASSWORD_MAX_LENGTH)
  @Matches(PASSWORD_PATTERN, { message: PASSWORD_MESSAGE })
  password!: string;

  @ApiProperty()
  @Transform(trimString)
  @IsString()
  @Length(1, 100)
  firstName!: string;

  @ApiProperty()
  @Transform(trimString)
  @IsString()
  @Length(1, 100)
  lastName!: string;

  @ApiPropertyOptional({ type: [String], example: ['support_agent'] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  staffRoleSlugs?: string[];
}

export class ReviewTeacherDto {
  @ApiProperty({ enum: [TeacherVerificationStatus.VERIFIED, TeacherVerificationStatus.REJECTED] })
  @IsIn([TeacherVerificationStatus.VERIFIED, TeacherVerificationStatus.REJECTED])
  status!: typeof TeacherVerificationStatus.VERIFIED | typeof TeacherVerificationStatus.REJECTED;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(1000)
  rejectionReason?: string;
}
