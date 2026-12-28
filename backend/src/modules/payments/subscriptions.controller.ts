import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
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
  CancelSubscriptionDto,
  CreateSubscriptionDto,
  ListSubscriptionsQueryDto,
  UpdateSubscriptionStatusDto,
} from './dto/subscription.dto';
import { EntitlementsService } from './entitlements.service';
import { SubscriptionsService } from './subscriptions.service';

@ApiTags('subscriptions')
@Controller('subscriptions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
@ApiAuth()
export class SubscriptionsController {
  constructor(
    private readonly subscriptions: SubscriptionsService,
    private readonly entitlements: EntitlementsService,
  ) {}

  @Post()
  @ApiAuth({ csrf: true })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description: 'Optional client key reused to make subscription initialization retry-safe',
  })
  @ApiOperation({
    summary:
      'Subscribe to a plan or change plan: creates a server-side payment and returns the provider checkout URL (free plans activate immediately)',
  })
  subscribe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSubscriptionDto,
    @Req() request: Request,
  ) {
    return this.subscriptions.subscribe(
      user.id,
      dto,
      request.header('Idempotency-Key'),
      request,
    );
  }

  @Get('current')
  @ApiOperation({ summary: 'Get the current subscription, renewal date and active entitlements' })
  current(@CurrentUser() user: AuthenticatedUser) {
    return this.subscriptions.getCurrent(user.id);
  }

  @Get('entitlements')
  @ApiOperation({ summary: 'Get the effective server-side entitlements and limits for the student' })
  entitlementsForUser(@CurrentUser() user: AuthenticatedUser) {
    return this.entitlements.getEntitlements(user.id);
  }

  @Get('history')
  @ApiOperation({ summary: 'List the authenticated student subscription history' })
  history(@CurrentUser() user: AuthenticatedUser, @Query() query: ListSubscriptionsQueryDto) {
    return this.subscriptions.listHistory(user.id, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one owned subscription with its payment history' })
  getOwn(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.subscriptions.getOwn(user.id, id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiAuth({ csrf: true })
  @ApiOperation({
    summary: 'Cancel an owned subscription immediately or schedule cancellation at period end',
  })
  cancelOwn(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CancelSubscriptionDto,
    @Req() request: Request,
  ) {
    return this.subscriptions.cancelOwn(user.id, id, dto, request);
  }

  @Post(':id/change')
  @HttpCode(HttpStatus.OK)
  @ApiAuth({ csrf: true })
  @ApiOperation({
    summary: 'Upgrade or downgrade to another plan; the new plan activates after payment verification and replaces the old subscription',
  })
  changePlan(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreateSubscriptionDto,
    @Req() request: Request,
  ) {
    return this.subscriptions.changePlan(
      user.id,
      id,
      dto,
      request.header('Idempotency-Key'),
      request,
    );
  }
}

@ApiTags('admin subscriptions')
@Controller('admin/subscriptions')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(UserRole.ADMIN)
@ApiAuth()
export class AdminSubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.SUBSCRIPTIONS_READ)
  @ApiOperation({ summary: 'Search and filter student subscriptions' })
  list(@Query() query: ListSubscriptionsQueryDto) {
    return this.subscriptions.adminList(query);
  }

  @Get('stats')
  @RequirePermissions(PERMISSIONS.SUBSCRIPTIONS_READ)
  @ApiOperation({ summary: 'Get subscription counts, active plans, revenue and refund summary' })
  stats() {
    return this.subscriptions.stats();
  }

  @Post('expire-due')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.SUBSCRIPTIONS_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Expire active subscriptions whose paid period and grace period ended' })
  expireDue(@CurrentUser() user: AuthenticatedUser, @Req() request: Request) {
    return this.subscriptions.expireDue(user.id, request);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.SUBSCRIPTIONS_READ)
  @ApiOperation({ summary: 'Get one subscription with student and payment history' })
  get(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.subscriptions.adminGet(id);
  }

  @Patch(':id/status')
  @RequirePermissions(PERMISSIONS.SUBSCRIPTIONS_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Update subscription status (activate, suspend, expire, fail, etc.)' })
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateSubscriptionStatusDto,
    @Req() request: Request,
  ) {
    return this.subscriptions.adminUpdateStatus(id, dto, user.id, request);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.SUBSCRIPTIONS_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Cancel a student subscription as an administrator' })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CancelSubscriptionDto,
    @Req() request: Request,
  ) {
    return this.subscriptions.adminCancel(id, dto, user.id, request);
  }
}
