import { Controller, Get, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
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
import { ExtractionJobsService } from './extraction-jobs.service';
import { ListExtractedQuestionsDto } from './dto/extraction.dto';
import { ScanSourcesService } from './scan-sources.service';

@ApiTags('admin extractions')
@Controller('admin/extractions')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(UserRole.ADMIN)
@ApiAuth()
export class ExtractionJobsController {
  constructor(
    private readonly jobs: ExtractionJobsService,
    private readonly scans: ScanSourcesService,
  ) {}

  @Post('scans/:sourceId/start')
  @RequirePermissions(PERMISSIONS.EXTRACTIONS_START, PERMISSIONS.SCANS_READ)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Queue page-by-page AI extraction for a licensed source' })
  start(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('sourceId', new ParseUUIDPipe()) sourceId: string,
    @Req() request: Request,
  ) {
    return this.jobs.start(actor.id, sourceId, request);
  }

  @Post(':id/retry')
  @RequirePermissions(PERMISSIONS.EXTRACTIONS_START)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  retry(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    return this.jobs
      .get(id)
      .then((job) => this.jobs.start(actor.id, job.scanSourceId, request, id));
  }

  @Get()
  @RequirePermissions(PERMISSIONS.EXTRACTIONS_READ)
  list() {
    return this.jobs.list();
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.EXTRACTIONS_READ)
  get(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.jobs.get(id);
  }

  @Get(':id/questions')
  @RequirePermissions(PERMISSIONS.EXTRACTIONS_READ)
  questions(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: ListExtractedQuestionsDto,
  ) {
    return this.jobs.listQuestions(id, query.status);
  }

  @Get('scans/:sourceId')
  @RequirePermissions(PERMISSIONS.SCANS_READ)
  scan(@Param('sourceId', new ParseUUIDPipe()) sourceId: string) {
    return this.scans.get(sourceId);
  }
}
