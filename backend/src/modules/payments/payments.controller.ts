import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Request } from 'express';
import { ApiAuth } from '../../common/decorators/api-auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { PERMISSIONS } from '../auth/rbac.constants';
import {
  InitializePaymentDto,
  ListPaymentsQueryDto,
  ListRefundsQueryDto,
  RefundPaymentDto,
  VerifyPaymentDto,
} from './dto/payment.dto';
import { PaymentsService } from './payments.service';

@ApiTags('payments')
@Controller('payments')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
@ApiAuth()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('initialize')
  @ApiAuth({ csrf: true })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description: 'Optional client request key reused for safe payment initialization retries',
  })
  @ApiOperation({
    summary:
      'Initialize a subscription or lesson-booking payment server-side and return the provider checkout URL',
  })
  initialize(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: InitializePaymentDto,
    @Req() request: Request,
  ) {
    return this.payments.initializePayment(
      user.id,
      dto,
      request.header('Idempotency-Key'),
      request,
    );
  }

  @Post('verify')
  @HttpCode(HttpStatus.OK)
  @ApiAuth({ csrf: true })
  @ApiOperation({
    summary:
      'Verify an owned payment independently with the payment provider and activate paid services on success',
  })
  verify(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: VerifyPaymentDto,
    @Req() request: Request,
  ) {
    return this.payments.verifyOwnPayment(user.id, dto.reference, request);
  }

  @Get()
  @ApiOperation({ summary: 'List the authenticated student payment history with references and statuses' })
  listOwn(@CurrentUser() user: AuthenticatedUser, @Query() query: ListPaymentsQueryDto) {
    return this.payments.listOwnPayments(user.id, query);
  }

  @Get(':idOrReference')
  @ApiOperation({ summary: 'Get details of one owned payment transaction' })
  getOwn(
    @CurrentUser() user: AuthenticatedUser,
    @Param('idOrReference') idOrReference: string,
  ) {
    return this.payments.getOwnPayment(user.id, idOrReference);
  }

  @Get(':idOrReference/receipt')
  @ApiOperation({ summary: 'Get a receipt payload for one owned successful payment' })
  getReceipt(
    @CurrentUser() user: AuthenticatedUser,
    @Param('idOrReference') idOrReference: string,
  ) {
    return this.payments.getOwnReceipt(user.id, idOrReference);
  }
}

@ApiTags('admin payments')
@Controller('admin/payments')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(UserRole.ADMIN)
@ApiAuth()
export class AdminPaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.PAYMENTS_READ)
  @ApiOperation({
    summary:
      'Search and filter all payments (including failed transactions) by status, provider, purpose, user, currency or date',
  })
  list(@Query() query: ListPaymentsQueryDto) {
    return this.payments.listAdminPayments(query);
  }

  @Get('stats')
  @RequirePermissions(PERMISSIONS.PAYMENTS_REPORTS)
  @ApiOperation({
    summary: 'Get payment, refund and teacher commission/earning reports grouped by status and currency',
  })
  stats() {
    return this.payments.stats();
  }

  @Get('refunds')
  @RequirePermissions(PERMISSIONS.PAYMENTS_READ)
  @ApiOperation({ summary: 'List payment refunds with search and filters' })
  listRefunds(@Query() query: ListRefundsQueryDto) {
    return this.payments.listRefunds(query);
  }

  @Get('refunds/:refundId')
  @RequirePermissions(PERMISSIONS.PAYMENTS_READ)
  @ApiOperation({ summary: 'Get refund details and provider reference' })
  getRefund(@Param('refundId') refundId: string) {
    return this.payments.getRefund(refundId);
  }

  @Post('refunds/:refundId/verify')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.PAYMENTS_REFUND)
  @ApiAuth({ csrf: true })
  @ApiOperation({
    summary: 'Verify a pending refund with the payment provider and finalize payment/booking state',
  })
  verifyRefund(
    @CurrentUser() user: AuthenticatedUser,
    @Param('refundId') refundId: string,
    @Req() request: Request,
  ) {
    return this.payments.verifyRefund(refundId, user.id, request);
  }

  @Get(':idOrReference')
  @RequirePermissions(PERMISSIONS.PAYMENTS_READ)
  @ApiOperation({
    summary: 'Get full payment details including user, subscription/booking, refunds, webhook events and teacher earning',
  })
  get(@Param('idOrReference') idOrReference: string) {
    return this.payments.getAdminPayment(idOrReference);
  }

  @Post(':idOrReference/verify')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.PAYMENTS_READ)
  @ApiAuth({ csrf: true })
  @ApiOperation({
    summary: 'Independently verify a payment with the provider and reconcile its status/entitlements',
  })
  verify(
    @CurrentUser() user: AuthenticatedUser,
    @Param('idOrReference') idOrReference: string,
    @Req() request: Request,
  ) {
    return this.payments.adminVerifyPayment(idOrReference, user.id, request);
  }

  @Post(':idOrReference/refund')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.PAYMENTS_REFUND)
  @ApiAuth({ csrf: true })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description: 'Optional client request key reused for safe refund initiation retries',
  })
  @ApiOperation({
    summary:
      'Initiate a full or partial refund for an eligible successful payment; verified provider refunds update payment, booking and teacher earnings',
  })
  refund(
    @CurrentUser() user: AuthenticatedUser,
    @Param('idOrReference') idOrReference: string,
    @Body() dto: RefundPaymentDto,
    @Req() request: Request,
  ) {
    return this.payments.initiateRefund(
      idOrReference,
      dto,
      user.id,
      request.header('Idempotency-Key'),
      request,
    );
  }
}
