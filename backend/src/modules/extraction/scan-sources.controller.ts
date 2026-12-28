import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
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
import { Request, Response } from 'express';
import { UserRole } from '@prisma/client';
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
import { CreateSourceAuthorizationDto, ListScansDto, UploadScanDto } from './dto/scan.dto';
import { ScanSourcesService } from './scan-sources.service';

@ApiTags('admin scans')
@Controller('admin/scans')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(UserRole.ADMIN)
@ApiAuth()
export class ScanSourcesController {
  constructor(
    private readonly scans: ScanSourcesService,
    private readonly media: MediaService,
  ) {}

  @Post('authorizations')
  @RequirePermissions(PERMISSIONS.SCANS_CREATE)
  @ApiAuth({ csrf: true })
  @ApiOperation({
    summary: 'Record an admin attestation that a source may be processed and published',
  })
  createAuthorization(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateSourceAuthorizationDto,
    @Req() request: Request,
  ) {
    return this.scans.createAuthorization(actor.id, dto, request);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.SCANS_CREATE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 50 * 1024 * 1024, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: [
        'file',
        'title',
        'examinationTypeId',
        'subjectId',
        'year',
        'sourceAuthorizationId',
      ],
      properties: {
        file: { type: 'string', format: 'binary' },
        title: { type: 'string' },
        examinationTypeId: { type: 'string', format: 'uuid' },
        subjectId: { type: 'string', format: 'uuid' },
        year: { type: 'integer' },
        sourceAuthorizationId: { type: 'string', format: 'uuid' },
        description: { type: 'string' },
      },
    },
  })
  @ApiOperation({ summary: 'Upload a licensed PDF, JPG, or PNG source document' })
  upload(
    @CurrentUser() actor: AuthenticatedUser,
    @UploadedFile() file: UploadedMediaFile | undefined,
    @Body() dto: UploadScanDto,
    @Req() request: Request,
  ) {
    return this.scans.upload(actor.id, file, dto, request);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.SCANS_READ)
  list(@Query() filters: ListScansDto) {
    return this.scans.list(filters);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.SCANS_READ)
  get(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.scans.get(id);
  }

  @Get(':id/pages/:pageNumber')
  @RequirePermissions(PERMISSIONS.SCANS_READ, PERMISSIONS.MEDIA_READ)
  async getSourcePage(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('pageNumber', ParseIntPipe) pageNumber: number,
    @Req() request: Request & { user: AuthenticatedUser },
    @Res() response: Response,
  ) {
    const source = await this.scans.get(id);
    const page = source.pages.find((item) => item.pageNumber === pageNumber);
    if (!page) {
      throw new NotFoundException('Source page has not been processed yet');
    }
    const fileId = page?.mediaAssetId ?? source.sourceFileMediaId;
    if (!fileId) throw new BadRequestException('Source page media is unavailable');
    const download = await this.media.resolveForDownload(fileId, request.user);
    response.setHeader('Content-Type', download.asset.mimeType);
    response.setHeader('Content-Length', String(download.asset.sizeBytes));
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    this.media.createReadStream(download.absolutePath).pipe(response);
  }
}
