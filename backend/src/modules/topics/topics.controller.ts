import {
  Body,
  Controller,
  Delete,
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
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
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
import { CreateTopicDto, ListTopicsQueryDto, UpdateTopicDto } from './dto/topic.dto';
import { TopicsService } from './topics.service';

@ApiTags('topics')
@Controller('topics')
export class TopicsController {
  constructor(private readonly topicsService: TopicsService) {}

  @Get()
  @ApiOperation({ summary: 'List active topics, optionally filtered by subject' })
  listPublic(@Query() query: ListTopicsQueryDto) {
    return this.topicsService.listPublic(query);
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.TOPICS_MANAGE)
  @ApiAuth()
  @ApiOperation({ summary: 'List all topics including inactive ones' })
  listAdmin(@Query() query: ListTopicsQueryDto) {
    return this.topicsService.listAdmin(query);
  }

  @Get('admin/:id')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.TOPICS_MANAGE)
  @ApiAuth()
  @ApiOperation({ summary: 'Get any topic by id' })
  getAdmin(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.topicsService.getAdmin(id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an active topic by id' })
  getPublic(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.topicsService.getPublic(id);
  }

  @Get(':id/subtopics')
  @ApiOperation({ summary: 'List active subtopics for a topic' })
  listSubtopics(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.topicsService.listSubtopicsPublic(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.TOPICS_MANAGE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Create a topic under a subject' })
  create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateTopicDto,
    @Req() request: Request,
  ) {
    return this.topicsService.create(actor.id, dto, request);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.TOPICS_MANAGE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Update a topic' })
  update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateTopicDto,
    @Req() request: Request,
  ) {
    return this.topicsService.update(actor.id, id, dto, request);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.TOPICS_MANAGE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Deactivate a topic' })
  async remove(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ): Promise<void> {
    await this.topicsService.remove(actor.id, id, request);
  }
}
