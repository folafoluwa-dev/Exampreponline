import {
  BadRequestException,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { OptionalJwtAuthGuard } from '../../common/guards/optional-jwt-auth.guard';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { LeaderboardQueryDto } from './dto/gamification.dto';
import { LeaderboardService } from './leaderboard.service';

@ApiTags('leaderboards')
@Controller('leaderboards')
@UseGuards(OptionalJwtAuthGuard)
export class LeaderboardsController {
  constructor(private readonly leaderboards: LeaderboardService) {}

  @Get()
  @ApiOperation({
    summary: 'Get privacy-safe daily, weekly, monthly, all-time or challenge-specific leaderboard',
  })
  leaderboard(
    @Query() query: LeaderboardQueryDto,
    @Req() request: Request & { user?: AuthenticatedUser },
  ) {
    const viewer = request.user;
    const viewerOptions = viewer ? { id: viewer.id } : undefined;
    if (query.scope === 'challenge') {
      if (!query.challengeId) {
        throw new BadRequestException('challengeId is required when scope=challenge');
      }
      return this.leaderboards.getChallengeLeaderboard(query.challengeId, {
        page: query.page,
        limit: query.limit,
        viewer: viewerOptions,
      });
    }
    return this.leaderboards.getPointsLeaderboard(query.scope, {
      page: query.page,
      limit: query.limit,
      viewer: viewerOptions,
    });
  }

  @Get('challenges/:challengeId')
  @ApiOperation({ summary: 'Get a challenge-specific leaderboard' })
  challengeLeaderboard(
    @Param('challengeId', new ParseUUIDPipe()) challengeId: string,
    @Query() query: LeaderboardQueryDto,
    @Req() request: Request & { user?: AuthenticatedUser },
  ) {
    const viewer = request.user;
    return this.leaderboards.getChallengeLeaderboard(challengeId, {
      page: query.page,
      limit: query.limit,
      viewer: viewer ? { id: viewer.id } : undefined,
    });
  }
}
