import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
import { BulkReviewDto, EditExtractedQuestionDto, ReviewDecisionDto } from './dto/extraction.dto';
import { ExtractionReviewService } from './extraction-review.service';

@ApiTags('admin extraction review')
@Controller('admin/extractions/questions')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(UserRole.ADMIN)
@ApiAuth()
export class ExtractionReviewController {
  constructor(private readonly review: ExtractionReviewService) {}

  @Get(':id')
  @RequirePermissions(PERMISSIONS.EXTRACTIONS_READ)
  get(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.review.get(id);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.EXTRACTIONS_REVIEW)
  @ApiAuth({ csrf: true })
  edit(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: EditExtractedQuestionDto,
  ) {
    return this.review.edit(actor.id, id, dto);
  }

  @Post(':id/approve')
  @RequirePermissions(PERMISSIONS.EXTRACTIONS_APPROVE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Human approve and publish one extraction to the question bank' })
  approve(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: ReviewDecisionDto,
    @Req() request: Request,
  ) {
    return this.review.approve(actor, id, request, dto.notes);
  }

  @Post(':id/reject')
  @RequirePermissions(PERMISSIONS.EXTRACTIONS_REVIEW)
  @ApiAuth({ csrf: true })
  reject(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: ReviewDecisionDto,
  ) {
    return this.review.reject(actor.id, id, dto.notes);
  }

  @Post(':id/reprocess')
  @RequirePermissions(PERMISSIONS.EXTRACTIONS_REVIEW, PERMISSIONS.EXTRACTIONS_START)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  reprocess(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: ReviewDecisionDto,
    @Req() request: Request,
  ) {
    return this.review.requestReprocessing(actor, id, request, dto.notes);
  }

  @Post('bulk/approve')
  @RequirePermissions(PERMISSIONS.EXTRACTIONS_APPROVE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  bulkApprove(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: BulkReviewDto,
    @Req() request: Request,
  ) {
    return this.review.bulkApprove(actor, dto.ids, request, dto.notes);
  }

  @Post('bulk/reject')
  @RequirePermissions(PERMISSIONS.EXTRACTIONS_REVIEW)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  bulkReject(@CurrentUser() actor: AuthenticatedUser, @Body() dto: BulkReviewDto) {
    return this.review.bulkReject(actor.id, dto.ids, dto.notes);
  }
}
