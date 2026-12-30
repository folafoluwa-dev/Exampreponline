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
  Res,
  UseGuards,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiConsumes,
  ApiBody,
  ApiBearerAuth,
  ApiCookieAuth,
  ApiHeader,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Request, Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { AUTH_COOKIE_NAMES, CSRF_HEADER_NAME } from '../auth/auth.constants';
import { PERMISSIONS } from '../auth/rbac.constants';
import { AuthCookieService } from '../auth/services/auth-cookie.service';
import {
  AdminUpdateUserDto,
  CreateAdminDto,
  ReviewTeacherDto,
  UpdateUserRolesDto,
  UpdateUserStatusDto,
} from './dto/admin-users.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { AvatarService } from '../media/avatar.service';
import { AVATAR_MAX_BYTES } from '../media/cloudinary-image.service';
import { UploadedMediaFile } from '../media/media-file';
import { UsersService } from './users.service';
import { UserRole } from '@prisma/client';

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly avatars: AvatarService,
    private readonly authCookies: AuthCookieService,
  ) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth(AUTH_COOKIE_NAMES.access)
  @ApiOperation({ summary: 'Get the current user profile' })
  getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.getMe(user.id);
  }

  @Post('me/avatar')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth(AUTH_COOKIE_NAMES.access)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({ summary: 'Upload or replace the current user avatar' })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: AVATAR_MAX_BYTES, files: 1 } }))
  uploadAvatar(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedMediaFile | undefined,
  ) {
    return this.avatars.upload(user.id, file);
  }

  @Delete('me/avatar')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth(AUTH_COOKIE_NAMES.access)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remove the current user avatar' })
  removeAvatar(@CurrentUser() user: AuthenticatedUser) {
    return this.avatars.remove(user.id);
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth(AUTH_COOKIE_NAMES.access)
  @ApiHeader({
    name: CSRF_HEADER_NAME,
    required: false,
    description: 'Required for cookie-authenticated requests',
  })
  @ApiOperation({ summary: 'Update the current user profile' })
  updateMe(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateMeDto) {
    return this.usersService.updateMe(user.id, dto);
  }

  @Delete('me')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth(AUTH_COOKIE_NAMES.access)
  @ApiHeader({
    name: CSRF_HEADER_NAME,
    required: false,
    description: 'Required for cookie-authenticated requests',
  })
  @ApiOperation({ summary: 'Delete the current user account and revoke all sessions' })
  async deleteMe(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.usersService.deleteMe(user.id);
    this.authCookies.clearAuthCookies(response);
  }

  @Get('me/sessions')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth(AUTH_COOKIE_NAMES.access)
  @ApiOperation({ summary: 'List active sessions for the current user' })
  getMySessions(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.listSessions(user.id, user.sessionId);
  }

  @Delete('me/sessions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth(AUTH_COOKIE_NAMES.access)
  @ApiHeader({
    name: CSRF_HEADER_NAME,
    required: false,
    description: 'Required for cookie-authenticated requests',
  })
  @ApiOperation({ summary: 'Revoke one of the current user sessions' })
  async revokeMySession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) sessionId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const result = await this.usersService.revokeSession(user.id, sessionId, user.sessionId);
    if (result.current) {
      this.authCookies.clearAuthCookies(response);
    }
  }

  @Post('admins')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.USERS_CREATE_ADMIN)
  @ApiBearerAuth()
  @ApiCookieAuth(AUTH_COOKIE_NAMES.access)
  @ApiHeader({
    name: CSRF_HEADER_NAME,
    required: false,
    description: 'Required for cookie-authenticated requests',
  })
  @ApiOperation({ summary: 'Create an administrative account (protected administrative flow)' })
  createAdmin(@CurrentUser() actor: AuthenticatedUser, @Body() dto: CreateAdminDto) {
    return this.usersService.createAdmin(actor.id, dto);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.USERS_READ)
  @ApiBearerAuth()
  @ApiCookieAuth(AUTH_COOKIE_NAMES.access)
  @ApiOperation({ summary: 'List users (requires users:read)' })
  listUsers(@Query() query: ListUsersQueryDto) {
    return this.usersService.listUsers(query);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.USERS_READ)
  @ApiBearerAuth()
  @ApiCookieAuth(AUTH_COOKIE_NAMES.access)
  @ApiOperation({ summary: 'Get a user by id (requires users:read)' })
  getUser(@Param('id', new ParseUUIDPipe()) userId: string) {
    return this.usersService.getAdminUser(userId);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.USERS_UPDATE)
  @ApiBearerAuth()
  @ApiCookieAuth(AUTH_COOKIE_NAMES.access)
  @ApiHeader({
    name: CSRF_HEADER_NAME,
    required: false,
    description: 'Required for cookie-authenticated requests',
  })
  @ApiOperation({ summary: 'Update a user profile (requires users:update)' })
  updateUser(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) userId: string,
    @Body() dto: AdminUpdateUserDto,
  ) {
    return this.usersService.updateUser(actor.id, userId, dto);
  }

  @Patch(':id/status')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.USERS_UPDATE_STATUS)
  @ApiBearerAuth()
  @ApiCookieAuth(AUTH_COOKIE_NAMES.access)
  @ApiHeader({
    name: CSRF_HEADER_NAME,
    required: false,
    description: 'Required for cookie-authenticated requests',
  })
  @ApiOperation({ summary: 'Activate, suspend or disable a user (requires users:update_status)' })
  updateUserStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) userId: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.usersService.updateUserStatus(actor.id, userId, dto);
  }

  @Patch(':id/roles')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.USERS_ASSIGN_ROLES)
  @ApiBearerAuth()
  @ApiCookieAuth(AUTH_COOKIE_NAMES.access)
  @ApiHeader({
    name: CSRF_HEADER_NAME,
    required: false,
    description: 'Required for cookie-authenticated requests',
  })
  @ApiOperation({
    summary: 'Assign base and staff roles to another user (requires users:assign_roles)',
  })
  updateUserRoles(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) userId: string,
    @Body() dto: UpdateUserRolesDto,
  ) {
    return this.usersService.updateUserRoles(actor.id, userId, dto);
  }

  @Patch(':id/teacher-verification')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.TEACHERS_REVIEW)
  @ApiBearerAuth()
  @ApiCookieAuth(AUTH_COOKIE_NAMES.access)
  @ApiHeader({
    name: CSRF_HEADER_NAME,
    required: false,
    description: 'Required for cookie-authenticated requests',
  })
  @ApiOperation({ summary: 'Approve or reject teacher verification (requires teachers:review)' })
  reviewTeacher(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) userId: string,
    @Body() dto: ReviewTeacherDto,
    @Req() request: Request,
  ) {
    return this.usersService.reviewTeacher(actor.id, userId, dto, request);
  }
}
