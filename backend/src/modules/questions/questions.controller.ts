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
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { QuestionStatus, UserRole } from '@prisma/client';
import { Request } from 'express';
import { ApiAuth } from '../../common/decorators/api-auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../../common/guards/optional-jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { PERMISSIONS } from '../auth/rbac.constants';
import {
  AdminListQuestionsQueryDto,
  BulkCreateQuestionsDto,
  CreateQuestionDto,
  ListQuestionsQueryDto,
  QuestionExplanationInputDto,
  RandomQuestionQueryDto,
  ReplaceQuestionOptionsDto,
  SearchQuestionsQueryDto,
  UpdateQuestionDto,
  UpdateQuestionStatusDto,
} from './dto/question.dto';
import { QuestionsService } from './questions.service';

@ApiTags('questions')
@Controller('questions')
export class QuestionsController {
  constructor(private readonly questionsService: QuestionsService) {}

  private userIdFrom(request: Request): string | undefined {
    return (request as Request & { user?: AuthenticatedUser }).user?.id;
  }

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary:
      'List published questions with pagination and filters (premium past-question papers require an active subscription with premium past-question access)',
  })
  listPublic(
    @Query() query: ListQuestionsQueryDto,
    @Req() request: Request,
  ) {
    return this.questionsService.listPublic(query, this.userIdFrom(request));
  }

  @Get('random')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'Get one random published question matching optional filters (no answers)',
  })
  getRandom(
    @Query() query: RandomQuestionQueryDto,
    @Req() request: Request,
  ) {
    return this.questionsService.getRandom(query, this.userIdFrom(request));
  }

  @Get('search')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Search published question text' })
  search(
    @Query() query: SearchQuestionsQueryDto,
    @Req() request: Request,
  ) {
    return this.questionsService.searchPublished(query, this.userIdFrom(request));
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.QUESTIONS_READ)
  @ApiAuth()
  @ApiOperation({
    summary: 'List all questions including unpublished ones (requires questions:read)',
  })
  listAdmin(@Query() query: AdminListQuestionsQueryDto) {
    return this.questionsService.listAdmin(query);
  }

  @Get('admin/:id')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.QUESTIONS_READ)
  @ApiAuth()
  @ApiOperation({
    summary: 'Get any question with answers and explanation (requires questions:read)',
  })
  getAdmin(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.questionsService.getAdmin(id);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'Get a published question without correct answers or explanation',
  })
  getPublic(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    return this.questionsService.getPublic(id, this.userIdFrom(request));
  }

  @Get(':id/explanation')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary:
      'Get the explanation for a published question (premium past-question papers require an active subscription)',
  })
  getExplanation(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    return this.questionsService.getExplanation(id, this.userIdFrom(request));
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.QUESTIONS_CREATE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Create a draft question with options and an optional explanation' })
  create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateQuestionDto,
    @Req() request: Request,
  ) {
    return this.questionsService.create(actor.id, dto, request);
  }

  @Post('bulk')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.QUESTIONS_CREATE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Create multiple draft questions atomically (all-or-nothing transaction)',
  })
  bulkCreate(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: BulkCreateQuestionsDto,
    @Req() request: Request,
  ) {
    return this.questionsService.bulkCreate(actor.id, dto, request);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.QUESTIONS_UPDATE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Update a question, its options and explanation without altering CBT snapshots',
  })
  update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateQuestionDto,
    @Req() request: Request,
  ) {
    return this.questionsService.update(actor.id, id, dto, request);
  }

  @Patch(':id/status')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({
    summary:
      'Change question publication status. Required permission depends on the target status (update/review/publish/archive).',
  })
  updateStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateQuestionStatusDto,
    @Req() request: Request,
  ) {
    return this.questionsService.updateStatus(actor, id, dto.status, request);
  }

  @Post(':id/submit-review')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.QUESTIONS_UPDATE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Submit a question for review' })
  submitForReview(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    return this.questionsService.updateStatus(actor, id, QuestionStatus.IN_REVIEW, request);
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.QUESTIONS_REVIEW)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Approve a question submitted for review' })
  approve(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    return this.questionsService.updateStatus(actor, id, QuestionStatus.APPROVED, request);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.QUESTIONS_REVIEW)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Reject a question submitted for review' })
  reject(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    return this.questionsService.updateStatus(actor, id, QuestionStatus.REJECTED, request);
  }

  @Post(':id/publish')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.QUESTIONS_PUBLISH)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Publish a question to the public question bank' })
  publish(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    return this.questionsService.updateStatus(actor, id, QuestionStatus.PUBLISHED, request);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.QUESTIONS_ARCHIVE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Archive a question' })
  archive(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    return this.questionsService.updateStatus(actor, id, QuestionStatus.ARCHIVED, request);
  }

  @Put(':id/options')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.QUESTIONS_UPDATE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Replace all options for a question with validation' })
  replaceOptions(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReplaceQuestionOptionsDto,
    @Req() request: Request,
  ) {
    return this.questionsService.replaceOptions(actor.id, id, dto, request);
  }

  @Put(':id/explanation')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.QUESTIONS_UPDATE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Create or update the explanation for a question' })
  upsertExplanation(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: QuestionExplanationInputDto,
    @Req() request: Request,
  ) {
    return this.questionsService.upsertExplanation(actor.id, id, dto, request);
  }

  @Delete(':id/explanation')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.QUESTIONS_UPDATE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Delete the explanation for a question' })
  async deleteExplanation(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ): Promise<void> {
    await this.questionsService.deleteExplanation(actor.id, id, request);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.QUESTIONS_ARCHIVE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Soft-delete and archive a question' })
  async remove(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ): Promise<void> {
    await this.questionsService.remove(actor.id, id, request);
  }
}
