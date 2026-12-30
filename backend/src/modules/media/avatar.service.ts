import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Prisma, StorageProvider } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AVATAR_MAX_BYTES, CloudinaryImageService } from './cloudinary-image.service';
import { UploadedMediaFile } from './media-file';

@Injectable()
export class AvatarService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AvatarService.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly images: CloudinaryImageService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.cleanup(), 60000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async retireIfUnused(tx: Prisma.TransactionClient, id: string | null, userId: string) {
    if (!id) return;
    const asset = await tx.mediaAsset.findFirst({
      where: {
        id,
        uploadedById: userId,
        storageProvider: StorageProvider.CLOUDINARY,
        avatarUsers: { none: {} },
        questions: { none: {} },
        questionOptions: { none: {} },
        questionExplanations: { none: {} },
        pastQuestionPapers: { none: {} },
        lessons: { none: {} },
        blogPosts: { none: {} },
        blogInlineMediaPosts: { none: {} },
        scannedPages: { none: {} },
        scanSources: { none: {} },
        schools: { none: {} },
        badges: { none: {} },
        teacherVerificationDocuments: { none: {} },
        teacherProfilePhotos: { none: {} },
      },
      select: { id: true, metadata: true },
    });
    if (
      asset?.metadata &&
      typeof asset.metadata === 'object' &&
      !Array.isArray(asset.metadata) &&
      asset.metadata.purpose === 'profile-avatar'
    ) {
      await tx.mediaAsset.update({
        where: { id: asset.id },
        data: {
          deletedAt: new Date(),
          metadata: { purpose: 'profile-avatar', cleanupPending: true },
        },
      });
    }
  }

  async upload(userId: string, file: UploadedMediaFile | undefined) {
    const result = await this.images.uploadPublicImage(file, 'avatars', AVATAR_MAX_BYTES);
    try {
      const response = await this.prisma.$transaction(
        async (tx) => {
          const user = await tx.user.findFirst({
            where: { id: userId, deletedAt: null },
            select: { avatarMediaId: true },
          });
          if (!user) throw new NotFoundException('User not found');
          const asset = await tx.mediaAsset.create({
            data: {
              storageProvider: StorageProvider.CLOUDINARY,
              bucket: 'cloudinary',
              objectKey: result.public_id,
              publicUrl: result.secure_url,
              mimeType: file!.mimetype.toLowerCase(),
              sizeBytes: BigInt(file!.buffer.length),
              width: result.width,
              height: result.height,
              uploadedById: userId,
              altText: 'Profile avatar',
              metadata: { purpose: 'profile-avatar' },
            },
            select: { id: true },
          });
          await tx.user.update({ where: { id: userId }, data: { avatarMediaId: asset.id } });
          await tx.teacherProfile.updateMany({
            where: { userId },
            data: { profilePhotoMediaId: asset.id },
          });
          await this.retireIfUnused(tx, user.avatarMediaId, userId);
          return { avatarMediaId: asset.id, avatarUrl: result.secure_url };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      void this.cleanup();
      return response;
    } catch (error) {
      await this.images
        .destroy(result.public_id)
        .catch(() => this.logger.warn('Could not remove unreferenced uploaded image'));
      throw error;
    }
  }

  async remove(userId: string) {
    await this.prisma.$transaction(
      async (tx) => {
        const user = await tx.user.findFirst({
          where: { id: userId, deletedAt: null },
          select: { avatarMediaId: true },
        });
        if (!user) throw new NotFoundException('User not found');
        await tx.user.update({ where: { id: userId }, data: { avatarMediaId: null } });
        await tx.teacherProfile.updateMany({
          where: { userId },
          data: { profilePhotoMediaId: null },
        });
        await this.retireIfUnused(tx, user.avatarMediaId, userId);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    void this.cleanup();
    return { avatarMediaId: null, avatarUrl: null };
  }

  async cleanup() {
    try {
      const assets = await this.prisma.mediaAsset.findMany({
        where: {
          storageProvider: StorageProvider.CLOUDINARY,
          deletedAt: { not: null },
          metadata: { path: ['cleanupPending'], equals: true },
        },
        select: { id: true, objectKey: true },
        take: 25,
      });
      for (const asset of assets) {
        try {
          await this.images.destroy(asset.objectKey);
          await this.prisma.mediaAsset.update({
            where: { id: asset.id },
            data: { metadata: { purpose: 'profile-avatar', cleanupPending: false } },
          });
        } catch {
          this.logger.warn('Avatar cleanup failed; will retry');
        }
      }
    } catch {
      this.logger.warn('Avatar cleanup scan failed; will retry');
    }
  }
}
