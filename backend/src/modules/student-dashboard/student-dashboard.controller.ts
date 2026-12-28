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
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { ApiAuth } from '../../common/decorators/api-auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import {
  CreateStudyPlanDto,
  CreateStudyTaskDto,
  ListBookmarksDto,
  UpdateStudyPlanDto,
  UpdateStudyTaskDto,
} from './dto/student-dashboard.dto';
import { StudentDashboardService } from './student-dashboard.service';

@ApiTags('student dashboard')
@Controller('students/me')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
@ApiAuth()
export class StudentDashboardController {
  constructor(private readonly dashboardService: StudentDashboardService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get the authenticated student dashboard and recent learning activity' })
  dashboard(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboardService.dashboard(user.id);
  }

  @Get('analytics')
  @ApiOperation({ summary: 'Get performance analytics from completed exam results' })
  analytics(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboardService.analytics(user.id);
  }

  @Get('analytics/advanced')
  @ApiOperation({
    summary: 'Get premium advanced analytics (requires an active plan with advanced_analytics)',
  })
  advancedAnalytics(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboardService.advancedAnalytics(user.id);
  }

  @Get('recommendations')
  @ApiOperation({ summary: 'Get rule-based learning suggestions from completed exam results' })
  recommendations(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboardService.recommendations(user.id);
  }

  @Get('bookmarks')
  bookmarks(@CurrentUser() user: AuthenticatedUser, @Query() query: ListBookmarksDto) {
    return this.dashboardService.listBookmarks(user.id, query);
  }

  @Post('bookmarks/:questionId')
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Bookmark a published question for the authenticated student' })
  addBookmark(
    @CurrentUser() user: AuthenticatedUser,
    @Param('questionId', new ParseUUIDPipe()) questionId: string,
  ) {
    return this.dashboardService.addBookmark(user.id, questionId);
  }

  @Delete('bookmarks/:questionId')
  @ApiAuth({ csrf: true })
  removeBookmark(
    @CurrentUser() user: AuthenticatedUser,
    @Param('questionId', new ParseUUIDPipe()) questionId: string,
  ) {
    return this.dashboardService.removeBookmark(user.id, questionId);
  }

  @Get('study-plans')
  listStudyPlans(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboardService.listStudyPlans(user.id);
  }

  @Post('study-plans')
  @ApiAuth({ csrf: true })
  createStudyPlan(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateStudyPlanDto) {
    return this.dashboardService.createStudyPlan(user.id, dto);
  }

  @Get('study-plans/:planId')
  getStudyPlan(
    @CurrentUser() user: AuthenticatedUser,
    @Param('planId', new ParseUUIDPipe()) planId: string,
  ) {
    return this.dashboardService.getStudyPlan(user.id, planId);
  }

  @Patch('study-plans/:planId')
  @ApiAuth({ csrf: true })
  updateStudyPlan(
    @CurrentUser() user: AuthenticatedUser,
    @Param('planId', new ParseUUIDPipe()) planId: string,
    @Body() dto: UpdateStudyPlanDto,
  ) {
    return this.dashboardService.updateStudyPlan(user.id, planId, dto);
  }

  @Delete('study-plans/:planId')
  @ApiAuth({ csrf: true })
  deleteStudyPlan(
    @CurrentUser() user: AuthenticatedUser,
    @Param('planId', new ParseUUIDPipe()) planId: string,
  ) {
    return this.dashboardService.deleteStudyPlan(user.id, planId);
  }

  @Post('study-plans/:planId/tasks')
  @ApiAuth({ csrf: true })
  addStudyTask(
    @CurrentUser() user: AuthenticatedUser,
    @Param('planId', new ParseUUIDPipe()) planId: string,
    @Body() dto: CreateStudyTaskDto,
  ) {
    return this.dashboardService.addStudyTask(user.id, planId, dto);
  }

  @Patch('study-plans/:planId/tasks/:taskId')
  @ApiAuth({ csrf: true })
  updateStudyTask(
    @CurrentUser() user: AuthenticatedUser,
    @Param('planId', new ParseUUIDPipe()) planId: string,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
    @Body() dto: UpdateStudyTaskDto,
  ) {
    return this.dashboardService.updateStudyTask(user.id, planId, taskId, dto);
  }

  @Delete('study-plans/:planId/tasks/:taskId')
  @ApiAuth({ csrf: true })
  deleteStudyTask(
    @CurrentUser() user: AuthenticatedUser,
    @Param('planId', new ParseUUIDPipe()) planId: string,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
  ) {
    return this.dashboardService.deleteStudyTask(user.id, planId, taskId);
  }
}
