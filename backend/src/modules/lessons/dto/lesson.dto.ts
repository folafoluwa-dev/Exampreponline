import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  BookingStatus,
  DayOfWeek,
  LessonDeliveryMode,
  LessonFormat,
  LessonStatus,
} from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { trimOptionalString, trimString } from '../../../common/utils/dto-transforms';

export class CreateLessonDto {
  @ApiProperty({ maxLength: 180 })
  @Transform(trimString)
  @IsString()
  @MinLength(3)
  @MaxLength(180)
  title!: string;

  @ApiProperty({ maxLength: 12000 })
  @Transform(trimString)
  @IsString()
  @MinLength(20)
  @MaxLength(12000)
  description!: string;

  @ApiProperty({ type: [String], example: ['Solve linear equations', 'Check solutions'] })
  @IsArray()
  @ArrayMaxSize(30)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  learningObjectives!: string[];

  @ApiProperty()
  @IsUUID('all')
  subjectId!: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  examinationTypeIds?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  topicIds?: string[];

  @ApiProperty({ enum: LessonDeliveryMode })
  @IsEnum(LessonDeliveryMode)
  deliveryMode!: LessonDeliveryMode;

  @ApiProperty({ enum: LessonFormat })
  @IsEnum(LessonFormat)
  format!: LessonFormat;

  @ApiProperty({ minimum: 0, maximum: 100000000 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000000)
  price!: number;

  @ApiProperty({ example: 'NGN', minLength: 3, maxLength: 3 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency!: string;

  @ApiProperty({ minimum: 15, maximum: 480, example: 60 })
  @Type(() => Number)
  @IsInt()
  @Min(15)
  @Max(480)
  durationMinutes!: number;

  @ApiPropertyOptional({ minimum: 2, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2)
  @Max(100)
  maxStudents?: number | null;

  @ApiPropertyOptional({ minimum: 0, maximum: 10080, default: 60 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10080)
  minimumNoticeMinutes?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 720, default: 24 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(720)
  cancellationDeadlineHours?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 720, default: 24 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(720)
  reschedulingDeadlineHours?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  requiresTeacherApproval?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  allowRescheduling?: boolean;
}

export class UpdateLessonDto extends PartialType(CreateLessonDto) {}

export class ListLessonsDto {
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
  @IsUUID('all')
  topicId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('all')
  teacherId?: string;

  @ApiPropertyOptional({ enum: LessonFormat })
  @IsOptional()
  @IsEnum(LessonFormat)
  format?: LessonFormat;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @ApiPropertyOptional({ enum: DayOfWeek })
  @IsOptional()
  @IsEnum(DayOfWeek)
  availabilityDay?: DayOfWeek;

  @ApiPropertyOptional({ minimum: 0, maximum: 1439 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1439)
  availabilityStartMinute?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(120)
  search?: string;
}

export class ListAdminLessonsDto extends ListLessonsDto {
  @ApiPropertyOptional({ enum: LessonStatus })
  @IsOptional()
  @IsEnum(LessonStatus)
  status?: LessonStatus;
}

export class SetAdminLessonStatusDto {
  @ApiProperty({ enum: LessonStatus })
  @IsEnum(LessonStatus)
  status!: LessonStatus;
}

export class CreateBookingDto {
  @ApiProperty()
  @IsUUID('all')
  lessonId!: string;

  @ApiProperty({ example: '2027-01-12T15:00:00.000Z' })
  @IsString()
  @IsDateString()
  @Matches(/(?:Z|[+-]\d{2}:\d{2})$/)
  scheduledStartAt!: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(2000)
  studentNotes?: string;
}

export class RescheduleBookingDto {
  @ApiProperty({ example: '2027-01-12T15:00:00.000Z' })
  @IsString()
  @IsDateString()
  @Matches(/(?:Z|[+-]\d{2}:\d{2})$/)
  scheduledStartAt!: string;
}

export class CancelBookingDto {
  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class TeacherBookingDecisionDto {
  @ApiProperty({ enum: ['ACCEPT', 'REJECT'] })
  @IsIn(['ACCEPT', 'REJECT'])
  action!: 'ACCEPT' | 'REJECT';

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class MeetingDetailsDto {
  @ApiProperty({ maxLength: 2000 })
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  meetingUrl!: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  meetingPasscode?: string;
}

export class ListBookingsDto {
  @ApiPropertyOptional({ enum: BookingStatus })
  @IsOptional()
  @IsEnum(BookingStatus)
  status?: BookingStatus;

  @ApiPropertyOptional({ enum: ['UPCOMING', 'PREVIOUS'] })
  @IsOptional()
  @IsIn(['UPCOMING', 'PREVIOUS'])
  period?: 'UPCOMING' | 'PREVIOUS';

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
}

export class CreateLessonReviewDto {
  @ApiProperty()
  @IsUUID('all')
  bookingId!: string;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @ApiPropertyOptional({ maxLength: 4000 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(4000)
  comment?: string;
}

export class ModerateLessonReviewDto {
  @ApiProperty()
  @IsBoolean()
  isPublished!: boolean;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
