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
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UserRole } from '@prisma/client';
import { Request, Response } from 'express';
import { ApiAuth } from '../../common/decorators/api-auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { PERMISSIONS } from '../auth/rbac.constants';
import { UploadedMediaFile } from '../media/media-file';
import { MediaService } from '../media/media.service';
import {
  CreateTeacherProfileDto,
  ListPublicTeachersDto,
  ListTeachersDto,
  ReviewTeacherApplicationDto,
  SubmitTeacherVerificationDto,
  UpdateTeacherProfileDto,
  UploadTeacherDocumentDto,
} from './dto/teacher.dto';
import { TeachersService } from './teachers.service';

@ApiTags('teachers')
@Controller()
export class TeachersController {
  constructor(
    private readonly teachers: TeachersService,
    private readonly media: MediaService,
  ) {}

  @Get('teachers')
  @ApiOperation({ summary: 'List publicly discoverable verified teachers' })
  listPublic(@Query() query: ListPublicTeachersDto) {
    return this.teachers.listPublic(query);
  }

  @Get('teachers/me')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth()
  getMine(@CurrentUser() user: AuthenticatedUser) {
    return this.teachers.getMine(user.id);
  }

  @Post('teachers/me')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Create or initialize the authenticated teacher profile' })
  createMine(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateTeacherProfileDto,
    @Req() request: Request,
  ) {
    return this.teachers.createMine(user.id, dto, request);
  }

  @Patch('teachers/me')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth({ csrf: true })
  updateMine(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateTeacherProfileDto,
    @Req() request: Request,
  ) {
    return this.teachers.updateMine(user.id, dto, request);
  }

  @Post('teachers/me/profile-photo')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth({ csrf: true })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024, files: 1 } }))
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  uploadProfilePhoto(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedMediaFile | undefined,
    @Req() request: Request,
  ) {
    return this.teachers.uploadProfilePhoto(user.id, file, request);
  }

  @Get('teachers/me/documents')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth()
  async listMyDocuments(@CurrentUser() user: AuthenticatedUser) {
    const profile = await this.teachers.getMine(user.id);
    return profile.verificationDocuments;
  }

  @Post('teachers/me/documents')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth({ csrf: true })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'documentType'],
      properties: {
        file: { type: 'string', format: 'binary' },
        documentType: {
          type: 'string',
          enum: ['IDENTITY', 'QUALIFICATION', 'EXPERIENCE', 'OTHER'],
        },
      },
    },
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024, files: 1 } }))
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  uploadDocument(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedMediaFile | undefined,
    @Body() dto: UploadTeacherDocumentDto,
    @Req() request: Request,
  ) {
    return this.teachers.addDocument(user.id, file, dto, request);
  }

  @Delete('teachers/me/documents/:documentId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth({ csrf: true })
  removeDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Param('documentId', new ParseUUIDPipe()) documentId: string,
    @Req() request: Request,
  ) {
    return this.teachers.removeDocument(user.id, documentId, request);
  }

  @Get('teachers/me/documents/:documentId/file')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth()
  async downloadMyDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Param('documentId', new ParseUUIDPipe()) documentId: string,
    @Req() request: Request,
    @Res() response: Response,
  ) {
    const profile = await this.teachers.getMine(user.id);
    await this.streamDocument(profile.id, documentId, user, request, response);
  }

  @Post('teachers/me/verification')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Submit or resubmit teacher verification information' })
  submitVerification(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SubmitTeacherVerificationDto,
    @Req() request: Request,
  ) {
    return this.teachers.submitVerification(user.id, dto, request);
  }

  @Get('teachers/:id')
  @ApiOperation({ summary: 'View a public verified teacher profile' })
  getPublic(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.teachers.getPublic(id);
  }

  @Get('admin/teachers')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.TEACHERS_REVIEW)
  @ApiAuth()
  listAdmin(@Query() query: ListTeachersDto) {
    return this.teachers.listAdmin(query);
  }

  @Get('admin/teachers/:id')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.TEACHERS_REVIEW)
  @ApiAuth()
  getAdmin(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.teachers.getAdmin(id);
  }

  @Get('admin/teachers/:id/documents/:documentId/file')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.TEACHERS_REVIEW)
  @ApiAuth()
  async downloadAdminDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('documentId', new ParseUUIDPipe()) documentId: string,
    @Req() request: Request,
    @Res() response: Response,
  ) {
    await this.streamDocument(id, documentId, user, request, response);
  }

  @Patch('admin/teachers/:id/review')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.TEACHERS_REVIEW)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Review, approve, reject or request more teacher information' })
  review(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReviewTeacherApplicationDto,
    @Req() request: Request,
  ) {
    return this.teachers.review(user, id, dto, request);
  }

  private async streamDocument(
    profileId: string,
    documentId: string,
    user: AuthenticatedUser,
    request: Request,
    response: Response,
  ) {
    const download = await this.teachers.documentDownload(profileId, documentId, user);
    response.setHeader('Content-Type', download.asset.mimeType);
    response.setHeader('Content-Length', String(download.asset.sizeBytes));
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Disposition', 'attachment');
    const stream = this.media.createReadStream(download.absolutePath);
    stream.on('error', () => {
      if (!response.headersSent) response.status(404).end();
      else response.destroy();
    });
    stream.pipe(response);
    void request;
  }
}
