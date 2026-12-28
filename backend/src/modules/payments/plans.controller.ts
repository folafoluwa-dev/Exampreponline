import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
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
  CreatePlanDto,
  ListPlansQueryDto,
  UpdatePlanDto,
  UpdatePlanStatusDto,
} from './dto/plan.dto';
import { PlansService } from './plans.service';

@ApiTags('plans')
@Controller('plans')
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  @Get()
  @ApiOperation({ summary: 'Browse active public subscription plans and their benefits' })
  listPublic(@Query() query: ListPlansQueryDto) {
    return this.plans.listPublic(query);
  }

  @Get(':idOrSlug')
  @ApiOperation({ summary: 'View a public subscription plan by id or slug' })
  getPublic(@Param('idOrSlug') idOrSlug: string) {
    return this.plans.getPublic(idOrSlug);
  }
}

@ApiTags('admin plans')
@Controller('admin/plans')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(UserRole.ADMIN)
@ApiAuth()
export class AdminPlansController {
  constructor(private readonly plans: PlansService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.PLANS_READ)
  @ApiOperation({ summary: 'List all plans including inactive and private plans' })
  list(@Query() query: ListPlansQueryDto) {
    return this.plans.listAdmin(query);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.PLANS_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Create a subscription plan with configurable price and features' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePlanDto,
    @Req() request: Request,
  ) {
    return this.plans.create(dto, user.id, request);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.PLANS_READ)
  @ApiOperation({ summary: 'Get plan details for administration' })
  get(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.plans.getAdmin(id);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.PLANS_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Update plan price, currency, description, benefits or metadata' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdatePlanDto,
    @Req() request: Request,
  ) {
    return this.plans.update(id, dto, user.id, request);
  }

  @Patch(':id/status')
  @RequirePermissions(PERMISSIONS.PLANS_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Activate, deactivate or change public visibility of a plan' })
  setStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdatePlanStatusDto,
    @Req() request: Request,
  ) {
    return this.plans.setStatus(id, dto, user.id, request);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.PLANS_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Soft-delete a plan without affecting existing subscriptions' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    return this.plans.remove(id, user.id, request);
  }
}
