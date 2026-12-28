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
import { AuditService } from '../audit/audit.service';
import { PERMISSIONS } from '../auth/rbac.constants';
import { ChallengeService } from './challenge.service';
import {
  AdminAdjustPointsDto,
  AdminListChallengesDto,
  AdminParticipantsQueryDto,
  BadgeListQueryDto,
  CreateBadgeDto,
  CreateChallengeDto,
  ListPointTransactionsDto,
  RecalculateLeaderboardsDto,
  RunGamificationJobDto,
  SetChallengeQuestionsDto,
  UpdateBadgeDto,
  UpdateChallengeDto,
  UpdateLeaderboardSettingsDto,
  UpdateRewardsConfigDto,
  UpdateRulesConfigDto,
} from './dto/gamification.dto';
import { GamificationJobsService } from './gamification-jobs.service';
import { GamificationService } from './gamification.service';
import { LeaderboardService } from './leaderboard.service';

@ApiTags('admin/gamification/challenges')
@Controller('admin/gamification/challenges')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(UserRole.ADMIN)
@ApiAuth()
export class AdminGamificationChallengesController {
  constructor(
    private readonly challenges: ChallengeService,
    private readonly leaderboards: LeaderboardService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.GAMIFICATION_CHALLENGES_READ)
  @ApiOperation({ summary: 'List challenges including drafts and archived records' })
  list(@Query() query: AdminListChallengesDto) {
    return this.challenges.listAdmin(query);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.GAMIFICATION_CHALLENGES_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Create a draft challenge with schedule and participation rules' })
  create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateChallengeDto,
    @Req() request: Request,
  ) {
    return this.challenges.createChallenge(actor.id, dto, request);
  }

  @Get(':id/participants')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_CHALLENGES_READ)
  @ApiOperation({ summary: 'List challenge participants and scores for reporting' })
  participants(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: AdminParticipantsQueryDto,
  ) {
    return this.challenges.listAdminParticipants(id, query.page, query.limit);
  }

  @Get(':id/leaderboard')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_CHALLENGES_READ)
  @ApiOperation({ summary: 'View the challenge leaderboard including unpublished challenges' })
  leaderboard(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: AdminParticipantsQueryDto,
  ) {
    return this.leaderboards.getChallengeLeaderboardForAdmin(id, {
      page: query.page,
      limit: query.limit,
    });
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_CHALLENGES_READ)
  @ApiOperation({ summary: 'Get full challenge configuration, questions and leaderboard preview' })
  get(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.challenges.getAdminDetail(id);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_CHALLENGES_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Edit a draft or scheduled challenge' })
  update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateChallengeDto,
    @Req() request: Request,
  ) {
    return this.challenges.updateChallenge(actor.id, id, dto, request);
  }

  @Post(':id/questions')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_CHALLENGES_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Set the published questions used by a draft or scheduled challenge' })
  setQuestions(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SetChallengeQuestionsDto,
    @Req() request: Request,
  ) {
    return this.challenges.setChallengeQuestions(actor.id, id, dto, request);
  }

  @Post(':id/publish')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_CHALLENGES_PUBLISH)
  @ApiAuth({ csrf: true })
  @ApiOperation({
    summary: 'Publish a challenge and prepare its linked CBT examination and question snapshot',
  })
  publish(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    return this.challenges.publishChallenge(actor.id, id, request);
  }

  @Post(':id/archive')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_CHALLENGES_PUBLISH)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Archive/cancel a challenge and close its linked examination' })
  archive(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    return this.challenges.archiveChallenge(actor.id, id, request);
  }
}

@ApiTags('admin/gamification/badges')
@Controller('admin/gamification/badges')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(UserRole.ADMIN)
@ApiAuth()
export class AdminGamificationBadgesController {
  constructor(private readonly gamification: GamificationService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.GAMIFICATION_BADGES_MANAGE)
  @ApiOperation({ summary: 'List all badges with criteria and award counts' })
  list(@Query() query: BadgeListQueryDto) {
    return this.gamification.listBadges({ isActive: query.isActive });
  }

  @Post()
  @RequirePermissions(PERMISSIONS.GAMIFICATION_BADGES_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Create an achievement badge with server-evaluated criteria' })
  create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateBadgeDto,
    @Req() request: Request,
  ) {
    return this.gamification.createBadge(actor.id, dto, request);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_BADGES_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Update a badge, its criteria or active status' })
  update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateBadgeDto,
    @Req() request: Request,
  ) {
    return this.gamification.updateBadge(actor.id, id, dto, request);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_BADGES_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Deactivate a badge without deleting historical awards' })
  deactivate(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    return this.gamification.deactivateBadge(actor.id, id, request);
  }
}

@ApiTags('admin/gamification')
@Controller('admin/gamification')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(UserRole.ADMIN)
@ApiAuth()
export class AdminGamificationConfigController {
  constructor(
    private readonly gamification: GamificationService,
    private readonly leaderboards: LeaderboardService,
    private readonly jobs: GamificationJobsService,
    private readonly audit: AuditService,
  ) {}

  @Get('config/rewards')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_REWARDS_MANAGE)
  @ApiOperation({ summary: 'Read point reward configuration' })
  getRewards() {
    return this.gamification.getRewardsConfig();
  }

  @Patch('config/rewards')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_REWARDS_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Update point rewards for exams, challenges, streaks and badges' })
  updateRewards(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: UpdateRewardsConfigDto,
    @Req() request: Request,
  ) {
    return this.gamification.updateRewardsConfig(actor.id, dto, request);
  }

  @Get('config/rules')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_REWARDS_MANAGE)
  @ApiOperation({ summary: 'Read qualifying activity and adjustment rule configuration' })
  getRules() {
    return this.gamification.getRulesConfig();
  }

  @Patch('config/rules')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_REWARDS_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Update qualifying activities and adjustment limits' })
  updateRules(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: UpdateRulesConfigDto,
    @Req() request: Request,
  ) {
    return this.gamification.updateRulesConfig(actor.id, dto, request);
  }

  @Get('config/leaderboard')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_LEADERBOARDS_MANAGE)
  @ApiOperation({ summary: 'Read leaderboard settings' })
  getLeaderboardSettings() {
    return this.gamification.getLeaderboardSettings();
  }

  @Patch('config/leaderboard')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_LEADERBOARDS_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Update leaderboard visibility, limits and threshold settings' })
  updateLeaderboardSettings(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: UpdateLeaderboardSettingsDto,
    @Req() request: Request,
  ) {
    return this.gamification.updateLeaderboardSettings(actor.id, dto, request);
  }

  @Post('points/adjust')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_REWARDS_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Make an audited idempotent manual points adjustment' })
  adjustPoints(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: AdminAdjustPointsDto,
    @Req() request: Request,
  ) {
    return this.gamification.adjustPoints(actor.id, dto, request);
  }

  @Get('points/transactions')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_REPORTING_READ)
  @ApiOperation({ summary: 'List immutable point ledger entries with filters' })
  listTransactions(@Query() query: ListPointTransactionsDto) {
    return this.gamification.listPointTransactions(query);
  }

  @Get('reports')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_REPORTING_READ)
  @ApiOperation({ summary: 'Read gamification reporting totals and point distribution by reason' })
  reports() {
    return this.gamification.getReportingSummary();
  }

  @Get('leaderboards')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_LEADERBOARDS_MANAGE)
  @ApiOperation({ summary: 'List persisted leaderboard snapshots' })
  listLeaderboards() {
    return this.leaderboards.listLeaderboards();
  }

  @Post('leaderboards/recalculate')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_LEADERBOARDS_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Recalculate all period and challenge leaderboard snapshots' })
  async recalculate(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: RecalculateLeaderboardsDto,
    @Req() request: Request,
  ) {
    const result = await this.leaderboards.recalculateAll(dto.challengeId);
    await this.audit.record({
      actorId: actor.id,
      action: 'gamification.leaderboards.recalculated',
      entityType: 'Leaderboard',
      metadata: {
        challengeId: dto.challengeId ?? null,
        periods: result.periods,
        challenges: result.challenges,
        challengeEntries: result.challengeEntries,
      },
      request,
    });
    return result;
  }

  @Post('jobs/run')
  @RequirePermissions(PERMISSIONS.GAMIFICATION_LEADERBOARDS_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({
    summary: 'Run a gamification background job idempotently for operations/testing',
  })
  runJob(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: RunGamificationJobDto,
    @Req() request: Request,
  ) {
    return this.jobs.runManual(
      actor.id,
      dto.job,
      { userId: dto.userId, challengeId: dto.challengeId },
      request,
    );
  }
}
