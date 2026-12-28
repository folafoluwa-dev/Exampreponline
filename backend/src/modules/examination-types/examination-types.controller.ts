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
import { CreateExaminationTypeDto, UpdateExaminationTypeDto } from './dto/examination-type.dto';
import { ExaminationTypesService } from './examination-types.service';

@ApiTags('examination-types')
@Controller('examination-types')
export class ExaminationTypesController {
  constructor(private readonly examinationTypesService: ExaminationTypesService) {}

  @Get()
  @ApiOperation({ summary: 'List active examination types' })
  listPublic() {
    return this.examinationTypesService.listPublic();
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.EXAMINATION_TYPES_MANAGE)
  @ApiAuth()
  @ApiOperation({ summary: 'List all examination types including inactive ones' })
  listAdmin() {
    return this.examinationTypesService.listAdmin();
  }

  @Get('admin/:id')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.EXAMINATION_TYPES_MANAGE)
  @ApiAuth()
  @ApiOperation({ summary: 'Get any examination type by id' })
  getAdmin(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.examinationTypesService.getAdmin(id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an active examination type by id' })
  getPublic(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.examinationTypesService.getPublic(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.EXAMINATION_TYPES_MANAGE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Create an examination type' })
  create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateExaminationTypeDto,
    @Req() request: Request,
  ) {
    return this.examinationTypesService.create(actor.id, dto, request);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.EXAMINATION_TYPES_MANAGE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Update an examination type' })
  update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateExaminationTypeDto,
    @Req() request: Request,
  ) {
    return this.examinationTypesService.update(actor.id, id, dto, request);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.EXAMINATION_TYPES_MANAGE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Deactivate an examination type' })
  async remove(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ): Promise<void> {
    await this.examinationTypesService.remove(actor.id, id, request);
  }
}
