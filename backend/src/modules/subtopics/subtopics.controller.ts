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
import { CreateSubtopicDto, ListSubtopicsQueryDto, UpdateSubtopicDto } from './dto/subtopic.dto';
import { SubtopicsService } from './subtopics.service';

@ApiTags('subtopics')
@Controller('subtopics')
export class SubtopicsController {
  constructor(private readonly subtopicsService: SubtopicsService) {}

  @Get()
  @ApiOperation({ summary: 'List active subtopics, optionally filtered by topic' })
  listPublic(@Query() query: ListSubtopicsQueryDto) {
    return this.subtopicsService.listPublic(query);
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.TOPICS_MANAGE)
  @ApiAuth()
  @ApiOperation({ summary: 'List all subtopics including inactive ones' })
  listAdmin(@Query() query: ListSubtopicsQueryDto) {
    return this.subtopicsService.listAdmin(query);
  }

  @Get('admin/:id')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.TOPICS_MANAGE)
  @ApiAuth()
  @ApiOperation({ summary: 'Get any subtopic by id' })
  getAdmin(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.subtopicsService.getAdmin(id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an active subtopic by id' })
  getPublic(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.subtopicsService.getPublic(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.TOPICS_MANAGE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Create a subtopic under a topic' })
  create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateSubtopicDto,
    @Req() request: Request,
  ) {
    return this.subtopicsService.create(actor.id, dto, request);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.TOPICS_MANAGE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Update a subtopic' })
  update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateSubtopicDto,
    @Req() request: Request,
  ) {
    return this.subtopicsService.update(actor.id, id, dto, request);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.TOPICS_MANAGE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Deactivate a subtopic' })
  async remove(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ): Promise<void> {
    await this.subtopicsService.remove(actor.id, id, request);
  }
}
