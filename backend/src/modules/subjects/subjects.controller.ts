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
import {
  CreateSubjectDto,
  LinkExaminationTypeDto,
  ListSubjectsQueryDto,
  UpdateSubjectDto,
} from './dto/subject.dto';
import { SubjectsService } from './subjects.service';

@ApiTags('subjects')
@Controller('subjects')
export class SubjectsController {
  constructor(private readonly subjectsService: SubjectsService) {}

  @Get()
  @ApiOperation({ summary: 'List active subjects with optional examination type filter' })
  listPublic(@Query() query: ListSubjectsQueryDto) {
    return this.subjectsService.listPublic(query);
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.SUBJECTS_MANAGE)
  @ApiAuth()
  @ApiOperation({ summary: 'List all subjects including inactive ones' })
  listAdmin(@Query() query: ListSubjectsQueryDto) {
    return this.subjectsService.listAdmin(query);
  }

  @Get('admin/:id')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.SUBJECTS_MANAGE)
  @ApiAuth()
  @ApiOperation({ summary: 'Get any subject by id' })
  getAdmin(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.subjectsService.getAdmin(id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an active subject by id' })
  getPublic(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.subjectsService.getPublic(id);
  }

  @Get(':id/topics')
  @ApiOperation({ summary: 'List active topics for a subject' })
  listTopics(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.subjectsService.listTopicsPublic(id);
  }

  @Get(':id/examination-types')
  @ApiOperation({ summary: 'List active examination types associated with a subject' })
  listExaminationTypes(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.subjectsService.listExaminationTypesPublic(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.SUBJECTS_MANAGE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Create a subject and optionally link examination types' })
  create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateSubjectDto,
    @Req() request: Request,
  ) {
    return this.subjectsService.create(actor.id, dto, request);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.SUBJECTS_MANAGE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Update a subject and optionally synchronise its examination types' })
  update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateSubjectDto,
    @Req() request: Request,
  ) {
    return this.subjectsService.update(actor.id, id, dto, request);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.SUBJECTS_MANAGE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Deactivate a subject' })
  async remove(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ): Promise<void> {
    await this.subjectsService.remove(actor.id, id, request);
  }

  @Post(':id/examination-types')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.SUBJECTS_MANAGE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Associate a subject with an examination type' })
  linkExaminationType(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: LinkExaminationTypeDto,
    @Req() request: Request,
  ) {
    return this.subjectsService.linkExaminationType(actor.id, id, dto, request);
  }

  @Delete(':id/examination-types/:examinationTypeId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.SUBJECTS_MANAGE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Remove the association between a subject and an examination type' })
  async unlinkExaminationType(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('examinationTypeId', new ParseUUIDPipe()) examinationTypeId: string,
    @Req() request: Request,
  ): Promise<void> {
    await this.subjectsService.unlinkExaminationType(actor.id, id, examinationTypeId, request);
  }
}
