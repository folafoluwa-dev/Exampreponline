import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UserRole } from '@prisma/client';
import { ApiAuth } from '../../common/decorators/api-auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { ChallengeService } from './challenge.service';
import {
  CompleteChallengeDto,
  StudentChallengesQueryDto,
  StudentPointsQueryDto,
  UpdateGamificationPrivacyDto,
} from './dto/gamification.dto';
import { GamificationService } from './gamification.service';
import { LeaderboardService } from './leaderboard.service';

@ApiTags('student gamification')
@Controller('students/me/gamification')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
@ApiAuth()
export class StudentGamificationController {
  constructor(
    private readonly gamification: GamificationService,
    private readonly challenges: ChallengeService,
    private readonly leaderboards: LeaderboardService,
  ) {}

  @Get('points')
  @ApiOperation({ summary: 'Get ledger-derived points balance and immutable point history' })
  points(@CurrentUser() user: AuthenticatedUser, @Query() query: StudentPointsQueryDto) {
    return this.gamification.getStudentPoints(user.id, {
      page: query.page,
      limit: query.limit,
      reason: query.reason,
    });
  }

  @Get('badges')
  @ApiOperation({ summary: 'List badges earned by the authenticated student' })
  badges(@CurrentUser() user: AuthenticatedUser) {
    return this.gamification.getStudentBadges(user.id);
  }

  @Get('streaks')
  @ApiOperation({ summary: 'Get current and longest UTC study streaks' })
  streaks(@CurrentUser() user: AuthenticatedUser) {
    return this.gamification.getStudentStreaks(user.id);
  }

  @Get('challenges')
  @ApiOperation({ summary: 'Browse active, upcoming and completed challenges' })
  listChallenges(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: StudentChallengesQueryDto,
  ) {
    return this.challenges.listForStudent(user.id, query);
  }

  @Get('challenges/:id/result')
  @ApiOperation({ summary: 'View the authenticated student challenge result and rewards' })
  challengeResult(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.challenges.getChallengeResult(user.id, id);
  }

  @Get('challenges/:id')
  @ApiOperation({ summary: 'View challenge instructions, participation state and progress' })
  challengeDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.challenges.getStudentChallengeDetail(user.id, id);
  }

  @Post('challenges/:id/join')
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Join an eligible challenge' })
  joinChallenge(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.challenges.joinChallenge(user.id, id);
  }

  @Post('challenges/:id/start')
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Start the challenge CBT attempt using the existing CBT engine' })
  startChallenge(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.challenges.startChallenge(user.id, id);
  }

  @Post('challenges/:id/complete')
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Complete a challenge from a submitted server-scored CBT attempt' })
  completeChallenge(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CompleteChallengeDto,
  ) {
    return this.challenges.completeChallenge(user.id, id, dto);
  }

  @Get('rankings')
  @ApiOperation({ summary: 'Get the student personal leaderboard rankings and privacy state' })
  rankings(@CurrentUser() user: AuthenticatedUser) {
    return this.leaderboards.getStudentRankings(user.id);
  }

  @Get('privacy')
  @ApiOperation({ summary: 'Read the student leaderboard privacy preference' })
  privacy(@CurrentUser() user: AuthenticatedUser) {
    return this.gamification.getPrivacy(user.id);
  }

  @Patch('privacy')
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Opt out of or back into public leaderboards' })
  updatePrivacy(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateGamificationPrivacyDto) {
    return this.gamification.updatePrivacy(user.id, dto);
  }
}
