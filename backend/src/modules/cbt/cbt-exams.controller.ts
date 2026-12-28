import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiAuth } from '../../common/decorators/api-auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { UserRole } from '@prisma/client';
import { PERMISSIONS } from '../auth/rbac.constants';
import { CbtService } from './cbt.service';
import { CreateCbtExamDto, SetExamQuestionsDto, UpdateCbtExamDto } from './dto/cbt.dto';

@Controller()
export class CbtExamsController {
  constructor(private readonly cbt: CbtService) {}
  @Get('cbt-exams') list() { return this.cbt.listExams(); }
  @Get('cbt-exams/:id') get(@Param('id', new ParseUUIDPipe()) id: string) { return this.cbt.getExam(id); }
  @Post('admin/cbt-exams') @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard) @Roles(UserRole.ADMIN) @RequirePermissions(PERMISSIONS.CBT_EXAMS_CREATE) @ApiAuth({ csrf: true })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateCbtExamDto) { return this.cbt.createExam(user.id, dto); }
  @Patch('admin/cbt-exams/:id') @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard) @Roles(UserRole.ADMIN) @RequirePermissions(PERMISSIONS.CBT_EXAMS_UPDATE) @ApiAuth({ csrf: true })
  update(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: UpdateCbtExamDto) { return this.cbt.updateExam(id, dto); }
  @Delete('admin/cbt-exams/:id') @HttpCode(HttpStatus.NO_CONTENT) @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard) @Roles(UserRole.ADMIN) @RequirePermissions(PERMISSIONS.CBT_EXAMS_ARCHIVE) @ApiAuth({ csrf: true })
  async archive(@Param('id', new ParseUUIDPipe()) id: string) { await this.cbt.archiveExam(id); }
  @Post('admin/cbt-exams/:id/questions') @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard) @Roles(UserRole.ADMIN) @RequirePermissions(PERMISSIONS.CBT_EXAMS_UPDATE) @ApiAuth({ csrf: true })
  questions(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: SetExamQuestionsDto) { return this.cbt.setQuestions(id, dto); }
  @Post('admin/cbt-exams/:id/publish') @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard) @Roles(UserRole.ADMIN) @RequirePermissions(PERMISSIONS.CBT_EXAMS_PUBLISH) @ApiAuth({ csrf: true })
  publish(@Param('id', new ParseUUIDPipe()) id: string) { return this.cbt.publishExam(id); }
}
