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
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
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
  CancelBookingDto,
  CreateBookingDto,
  CreateLessonDto,
  CreateLessonReviewDto,
  ListAdminLessonsDto,
  ListBookingsDto,
  ListLessonsDto,
  MeetingDetailsDto,
  ModerateLessonReviewDto,
  RescheduleBookingDto,
  SetAdminLessonStatusDto,
  TeacherBookingDecisionDto,
  UpdateLessonDto,
} from './dto/lesson.dto';
import { LessonsService } from './lessons.service';

@ApiTags('lessons')
@Controller()
export class LessonsController {
  constructor(private readonly lessons: LessonsService) {}

  @Get('lessons')
  @ApiOperation({ summary: 'Browse published lessons from verified teachers' })
  listPublic(@Query() query: ListLessonsDto) {
    return this.lessons.listPublic(query);
  }

  @Get('lessons/:id')
  @ApiOperation({ summary: 'View a public lesson offering' })
  getPublic(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.lessons.getPublic(id);
  }

  @Get('lessons/:id/reviews')
  @ApiOperation({ summary: 'List moderated public reviews for a lesson' })
  listReviews(@Param('id', new ParseUUIDPipe()) id: string, @Query() query: ListLessonsDto) {
    return this.lessons.listReviews(id, query.page, query.limit);
  }

  @Post('lessons/:id/reviews')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.STUDENT)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Review a completed lesson booking' })
  createReview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreateLessonReviewDto,
    @Req() request: Request,
  ) {
    return this.lessons.createReview(user.id, id, dto, request);
  }

  @Get('teachers/me/lessons')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth()
  listMine(@CurrentUser() user: AuthenticatedUser, @Query() query: ListLessonsDto) {
    return this.lessons.listMine(user.id, query);
  }

  @Post('teachers/me/lessons')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  createMine(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateLessonDto,
    @Req() request: Request,
  ) {
    return this.lessons.createMine(user.id, dto, request);
  }

  @Get('teachers/me/lessons/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth()
  getMine(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.lessons.getTeacherLessonForUser(user.id, id);
  }

  @Patch('teachers/me/lessons/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth({ csrf: true })
  updateMine(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateLessonDto,
    @Req() request: Request,
  ) {
    return this.lessons.updateMine(user.id, id, dto, request);
  }

  @Post('teachers/me/lessons/:id/publish')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth({ csrf: true })
  publish(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    return this.lessons.publishMine(user.id, id, request, true);
  }

  @Post('teachers/me/lessons/:id/unpublish')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth({ csrf: true })
  unpublish(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    return this.lessons.publishMine(user.id, id, request, false);
  }

  @Delete('teachers/me/lessons/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth({ csrf: true })
  deleteMine(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    return this.lessons.deleteMine(user.id, id, request);
  }

  @Post('bookings')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.STUDENT)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'Client-generated request key reused for safe booking retries',
  })
  @ApiOperation({ summary: 'Book an available lesson slot; paid bookings await verified payment' })
  createBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateBookingDto,
    @Req() request: Request,
  ) {
    const idempotencyKey = request.header('Idempotency-Key');
    return this.lessons.createBooking(user.id, dto, idempotencyKey, request);
  }

  @Get('bookings')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.STUDENT)
  @ApiAuth()
  listStudentBookings(@CurrentUser() user: AuthenticatedUser, @Query() query: ListBookingsDto) {
    return this.lessons.listStudentBookings(user.id, query);
  }

  @Get('bookings/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.STUDENT)
  @ApiAuth()
  getStudentBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.lessons.getBookingForStudent(user.id, id);
  }

  @Post('bookings/:id/cancel')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.STUDENT)
  @ApiAuth({ csrf: true })
  cancelStudentBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CancelBookingDto,
    @Req() request: Request,
  ) {
    return this.lessons.cancelStudentBooking(user.id, id, dto, request);
  }

  @Post('bookings/:id/reschedule')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.STUDENT)
  @ApiAuth({ csrf: true })
  rescheduleBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RescheduleBookingDto,
    @Req() request: Request,
  ) {
    return this.lessons.rescheduleStudentBooking(user.id, id, dto, request);
  }

  @Get('teachers/me/bookings')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth()
  listTeacherBookings(@CurrentUser() user: AuthenticatedUser, @Query() query: ListBookingsDto) {
    return this.lessons.listTeacherBookings(user.id, query);
  }

  @Get('teachers/me/bookings/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth()
  getTeacherBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.lessons.getTeacherBooking(user.id, id);
  }

  @Patch('teachers/me/bookings/:id/decision')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth({ csrf: true })
  decideBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: TeacherBookingDecisionDto,
    @Req() request: Request,
  ) {
    return this.lessons.teacherDecision(user.id, id, dto, request);
  }

  @Patch('teachers/me/bookings/:id/complete')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth({ csrf: true })
  completeBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    return this.lessons.completeBooking(user.id, id, request);
  }

  @Patch('teachers/me/bookings/:id/cancel')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth({ csrf: true })
  cancelTeacherBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CancelBookingDto,
    @Req() request: Request,
  ) {
    return this.lessons.cancelTeacherBooking(user.id, id, dto, request);
  }

  @Patch('teachers/me/bookings/:id/meeting')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth({ csrf: true })
  setMeetingDetails(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: MeetingDetailsDto,
    @Req() request: Request,
  ) {
    return this.lessons.setMeetingDetails(user.id, id, dto, request);
  }

  @Get('admin/lessons')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.LESSONS_READ)
  @ApiAuth()
  listAdmin(@Query() query: ListAdminLessonsDto) {
    return this.lessons.listAdmin(query);
  }

  @Patch('admin/lessons/:id/status')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.LESSONS_MANAGE)
  @ApiAuth({ csrf: true })
  setAdminStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SetAdminLessonStatusDto,
    @Req() request: Request,
  ) {
    return this.lessons.adminSetStatus(user.id, id, dto.status, request);
  }

  @Patch('admin/lessons/:id/reviews/:reviewId')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.LESSONS_MODERATE)
  @ApiAuth({ csrf: true })
  moderateReview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('reviewId', new ParseUUIDPipe()) reviewId: string,
    @Body() dto: ModerateLessonReviewDto,
    @Req() request: Request,
  ) {
    return this.lessons.moderateReview(user.id, id, reviewId, dto, request);
  }
}
