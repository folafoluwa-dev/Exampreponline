import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, QuestionStatus, StorageProvider } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Request } from 'express';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { PERMISSIONS } from '../auth/rbac.constants';
import { AuditService } from '../audit/audit.service';
import { EntitlementsService } from '../payments/entitlements.service';
import { UploadMediaDto } from './dto/upload-media.dto';
import { extensionForMimeType, UploadedMediaFile, validateMediaFile } from './media-file';

export const mediaAssetSelect = {
  id: true,
  storageProvider: true,
  bucket: true,
  objectKey: true,
  publicUrl: true,
  mimeType: true,
  sizeBytes: true,
  width: true,
  height: true,
  checksum: true,
  altText: true,
  isExclusive: true,
  metadata: true,
  uploadedById: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
} satisfies Prisma.MediaAssetSelect;

type MediaAssetRow = Prisma.MediaAssetGetPayload<{ select: typeof mediaAssetSelect }>;

export interface MediaAssetView {
  id: string;
  storageProvider: StorageProvider;
  bucket: string;
  objectKey: string;
  publicUrl: string | null;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  checksum: string | null;
  altText: string | null;
  isExclusive: boolean;
  metadata: Prisma.JsonValue | null;
  uploadedById: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface MediaDownload {
  asset: MediaAssetView;
  absolutePath: string;
  publiclyAccessible: boolean;
  cacheControl: string;
}

function toMediaView(asset: MediaAssetRow): MediaAssetView {
  return {
    ...asset,
    sizeBytes: Number(asset.sizeBytes),
  };
}

@Injectable()
export class MediaService {
  private readonly storageRoot: string;
  private readonly bucket: string;
  private readonly maxUploadBytes: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    configService: ConfigService,
    @Optional() private readonly entitlements?: EntitlementsService,
  ) {
    this.storageRoot = path.resolve(
      process.cwd(),
      configService.getOrThrow<string>('media.storageRoot'),
    );
    this.bucket = configService.getOrThrow<string>('media.bucket');
    this.maxUploadBytes = configService.getOrThrow<number>('media.maxUploadBytes');
  }

  async upload(
    actorId: string,
    file: UploadedMediaFile | undefined,
    dto: UploadMediaDto,
    request?: Request,
  ): Promise<MediaAssetView> {
    const extension = validateMediaFile(file, this.maxUploadBytes);
    const validatedFile = file as UploadedMediaFile;
    const now = new Date();
    const monthPrefix = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const objectKey = `${monthPrefix}/${randomUUID()}.${extension}`;
    const absolutePath = this.resolveObjectPath(objectKey);
    const checksum = createHash('sha256').update(validatedFile.buffer).digest('hex');

    await mkdir(path.dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, validatedFile.buffer, { flag: 'wx' });

    try {
      return await this.prisma.$transaction(async (tx) => {
        const asset = await tx.mediaAsset.create({
          data: {
            storageProvider: StorageProvider.LOCAL,
            bucket: this.bucket,
            objectKey,
            publicUrl: null,
            mimeType: validatedFile.mimetype.trim().toLowerCase(),
            sizeBytes: BigInt(validatedFile.buffer.length),
            checksum,
            altText: dto.altText ?? null,
            isExclusive: dto.isExclusive ?? false,
            metadata: {
              originalFilename: path.basename(validatedFile.originalname).slice(0, 255),
            },
            uploadedById: actorId,
          },
          select: mediaAssetSelect,
        });

        await this.audit.record(
          {
            actorId,
            action: 'media.uploaded',
            entityType: 'MediaAsset',
            entityId: asset.id,
            metadata: {
              mimeType: asset.mimeType,
              sizeBytes: Number(asset.sizeBytes),
              storageProvider: asset.storageProvider,
            },
            request,
          },
          tx,
        );

        return toMediaView(asset);
      });
    } catch (error) {
      await rm(absolutePath, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  async getMetadata(id: string): Promise<MediaAssetView> {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id, deletedAt: null },
      select: mediaAssetSelect,
    });
    if (!asset) {
      throw new NotFoundException('Media asset not found');
    }
    return toMediaView(asset);
  }

  async resolveForDownload(id: string, user?: AuthenticatedUser): Promise<MediaDownload> {
    const asset = await this.prisma.mediaAsset.findUnique({
      where: { id },
      select: mediaAssetSelect,
    });
    if (!asset || asset.deletedAt) {
      throw new NotFoundException('Media asset not found');
    }

    const [publishedUsage, verifiedTeacherPhotoUsage] = await Promise.all([
      this.prisma.question.count({
        where: {
          publicationStatus: QuestionStatus.PUBLISHED,
          deletedAt: null,
          OR: [
            { imageMediaId: id },
            { options: { some: { imageMediaId: id } } },
            { explanation: { is: { imageMediaId: id } } },
          ],
        },
      }),
      this.prisma.teacherProfile.count({
        where: { profilePhotoMediaId: id, verificationStatus: 'VERIFIED' },
      }),
    ]);
    const publiclyAccessible =
      asset.publicUrl !== null || publishedUsage > 0 || verifiedTeacherPhotoUsage > 0;
    const authorizedTeacherReview =
      user?.permissions.includes(PERMISSIONS.TEACHERS_REVIEW) &&
      (await this.prisma.teacherVerificationDocument.count({ where: { mediaAssetId: id } })) > 0;

    if (asset.isExclusive && !user?.permissions.includes(PERMISSIONS.MEDIA_READ)) {
      if (!user) {
        throw new ForbiddenException(
          'An active subscription with exclusive study materials access is required',
        );
      }
      if (
        !this.entitlements ||
        !(await this.entitlements.hasFeature(user.id, 'exclusive_study_materials'))
      ) {
        throw new ForbiddenException(
          'An active subscription with exclusive study materials access is required',
        );
      }
    }

    if (!publiclyAccessible) {
      const canReadPrivate =
        user !== undefined &&
        (user.id === asset.uploadedById ||
          user.permissions.includes(PERMISSIONS.MEDIA_READ) ||
          authorizedTeacherReview);
      if (!canReadPrivate) {
        throw new ForbiddenException('You do not have access to this media asset');
      }
    }

    if (asset.storageProvider !== StorageProvider.LOCAL) {
      throw new NotFoundException('Media asset is not stored on the local storage provider');
    }

    const absolutePath = this.resolveObjectPath(asset.objectKey);
    try {
      await stat(absolutePath);
    } catch {
      throw new NotFoundException('Media file not found in storage');
    }

    return {
      asset: toMediaView(asset),
      absolutePath,
      publiclyAccessible: asset.isExclusive ? false : publiclyAccessible,
      cacheControl:
        publiclyAccessible && !asset.isExclusive ? 'public, max-age=300' : 'private, no-store',
    };
  }

  createReadStream(absolutePath: string) {
    return createReadStream(absolutePath);
  }

  async softDelete(actorId: string, id: string, request?: Request): Promise<void> {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!asset) {
      throw new NotFoundException('Media asset not found');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.mediaAsset.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
      await this.audit.record(
        {
          actorId,
          action: 'media.deleted',
          entityType: 'MediaAsset',
          entityId: id,
          request,
        },
        tx,
      );
    });
  }

  async assertUsableMedia(
    database: Prisma.TransactionClient | PrismaService,
    mediaId: string,
  ): Promise<void> {
    const asset = await database.mediaAsset.findUnique({
      where: { id: mediaId },
      select: { id: true, deletedAt: true },
    });
    if (!asset || asset.deletedAt) {
      throw new BadRequestException('Invalid media asset');
    }
  }

  resolveObjectPath(objectKey: string): string {
    const normalized = path.normalize(objectKey).replace(/^[/\\]+/, '');
    const resolved = path.resolve(this.storageRoot, normalized);
    const rootWithSeparator = this.storageRoot.endsWith(path.sep)
      ? this.storageRoot
      : `${this.storageRoot}${path.sep}`;
    if (!resolved.startsWith(rootWithSeparator)) {
      throw new BadRequestException('Invalid media object key');
    }
    return resolved;
  }
}

export function contentDispositionFilename(asset: MediaAssetView): string {
  return `${asset.id}.${extensionForMimeType(asset.mimeType)}`;
}
