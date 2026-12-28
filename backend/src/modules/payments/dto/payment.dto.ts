import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  PaymentProvider,
  PaymentPurpose,
  PaymentRefundStatus,
  PaymentStatus,
  PaymentVerificationStatus,
} from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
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
  ValidateIf,
} from 'class-validator';
import { trimOptionalString } from '../../../common/utils/dto-transforms';

export class InitializePaymentDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Subscribe the authenticated user to this plan and initialize payment',
  })
  @IsOptional()
  @IsUUID()
  planId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Initialize payment for an existing pending lesson booking',
  })
  @IsOptional()
  @IsUUID()
  lessonBookingId?: string;

  @ApiPropertyOptional({ enum: ['PAYSTACK', 'FLUTTERWAVE'] })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsOptional()
  @IsIn(['PAYSTACK', 'FLUTTERWAVE'])
  provider?: 'PAYSTACK' | 'FLUTTERWAVE';

  @ApiPropertyOptional({ maxLength: 200, description: 'Optional provider-side description' })
  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;
}

export class VerifyPaymentDto {
  @ApiProperty({ description: 'Server-issued payment reference' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Min(4)
  @MaxLength(120)
  reference!: string;
}

export class ListPaymentsQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ enum: PaymentStatus })
  @IsOptional()
  @IsEnum(PaymentStatus)
  status?: PaymentStatus;

  @ApiPropertyOptional({ enum: PaymentVerificationStatus })
  @IsOptional()
  @IsEnum(PaymentVerificationStatus)
  verificationStatus?: PaymentVerificationStatus;

  @ApiPropertyOptional({ enum: PaymentProvider })
  @IsOptional()
  @IsEnum(PaymentProvider)
  provider?: PaymentProvider;

  @ApiPropertyOptional({ enum: PaymentPurpose })
  @IsOptional()
  @IsEnum(PaymentPurpose)
  purpose?: PaymentPurpose;

  @ApiPropertyOptional({ example: 'NGN' })
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() ? value.trim().toUpperCase() : undefined,
  )
  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Admin filter by user' })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional({ description: 'Search reference, provider reference or user email' })
  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @ApiPropertyOptional({ description: 'ISO date lower bound (createdAt)' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ description: 'ISO date upper bound (createdAt)' })
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class RefundPaymentDto {
  @ApiPropertyOptional({
    description:
      'Refund amount in major currency units. Omit to refund the remaining refundable balance.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount?: number;

  @ApiPropertyOptional({ maxLength: 500 })
  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class ListRefundsQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ enum: PaymentRefundStatus })
  @IsOptional()
  @IsEnum(PaymentRefundStatus)
  status?: PaymentRefundStatus;

  @ApiPropertyOptional({ enum: PaymentProvider })
  @IsOptional()
  @IsEnum(PaymentProvider)
  provider?: PaymentProvider;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  paymentId?: string;

  @ApiPropertyOptional()
  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class ValidateTargetDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((dto: InitializePaymentDto) => dto.planId !== undefined || dto.lessonBookingId === undefined)
  @IsUUID()
  planId?: string;
}
