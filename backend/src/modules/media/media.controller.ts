import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UserRole } from '@prisma/client';
import { Request, Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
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
import { UploadMediaDto } from './dto/upload-media.dto';
import { UploadedMediaFile } from './media-file';
import { contentDispositionFilename, MediaService } from './media.service';

type RequestWithOptionalUser = Request & { user?: AuthenticatedUser };

@ApiTags('media')
@Controller('media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.MEDIA_UPLOAD)
  @ApiAuth({ csrf: true })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary' },
        altText: { type: 'string', maxLength: 500 },
      },
    },
  })
  @ApiOperation({
    summary: 'Upload a validated media asset (metadata stored in PostgreSQL, bytes in storage)',
  })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 50 * 1024 * 1024, files: 1 },
    }),
  )
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  upload(
    @CurrentUser() actor: AuthenticatedUser,
    @UploadedFile() file: UploadedMediaFile | undefined,
    @Body() dto: UploadMediaDto,
    @Req() request: Request,
  ) {
    return this.mediaService.upload(actor.id, file, dto, request);
  }

  @Get(':id/meta')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.MEDIA_READ)
  @ApiAuth()
  @ApiOperation({ summary: 'Get media asset metadata (requires media:read)' })
  getMetadata(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.mediaService.getMetadata(id);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiProduces('image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf')
  @ApiOperation({
    summary:
      'Stream a media asset. Published question media is public; private media requires media:read or uploader access.',
  })
  async getFile(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: RequestWithOptionalUser,
    @Res() response: Response,
  ): Promise<void> {
    const download = await this.mediaService.resolveForDownload(id, request.user);
    response.setHeader('Content-Type', download.asset.mimeType);
    response.setHeader('Content-Length', String(download.asset.sizeBytes));
    response.setHeader(
      'Content-Disposition',
      `inline; filename="${contentDispositionFilename(download.asset)}"`,
    );
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', download.cacheControl);

    const stream = this.mediaService.createReadStream(download.absolutePath);
    stream.on('error', () => {
      if (!response.headersSent) {
        response.status(HttpStatus.NOT_FOUND).end();
      } else {
        response.destroy();
      }
    });
    stream.pipe(response);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(UserRole.ADMIN)
  @RequirePermissions(PERMISSIONS.MEDIA_DELETE)
  @ApiAuth({ csrf: true })
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Deactivate a media asset' })
  async remove(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ): Promise<void> {
    await this.mediaService.softDelete(actor.id, id, request);
  }
}
