import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';
import { UploadedMediaFile, validateMediaFile } from './media-file';

export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

@Injectable()
export class CloudinaryImageService {
  constructor(private readonly config: ConfigService) {
    const cloudName = config.get<string>('CLOUDINARY_CLOUD_NAME');
    const apiKey = config.get<string>('CLOUDINARY_API_KEY');
    const apiSecret = config.get<string>('CLOUDINARY_API_SECRET');
    if (cloudName && apiKey && apiSecret) {
      cloudinary.config({
        cloud_name: cloudName,
        api_key: apiKey,
        api_secret: apiSecret,
        secure: true,
      });
    }
  }

  private requireConfiguration() {
    if (
      !this.config.get('CLOUDINARY_CLOUD_NAME') ||
      !this.config.get('CLOUDINARY_API_KEY') ||
      !this.config.get('CLOUDINARY_API_SECRET')
    ) {
      throw new ServiceUnavailableException('Image storage is not configured');
    }
  }

  async uploadPublicImage(
    file: UploadedMediaFile | undefined,
    folder: 'avatars' | 'images',
    maxBytes: number,
  ) {
    validateMediaFile(file, maxBytes);
    if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype.toLowerCase())) {
      throw new BadRequestException('Images must be JPEG, PNG or WebP');
    }
    this.requireConfiguration();
    return new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: 'exampreponline/' + folder, resource_type: 'image', overwrite: false },
        (error, result) => {
          if (error || !result || !result.secure_url || !result.public_id) {
            reject(new ServiceUnavailableException('Image upload failed'));
          } else {
            resolve(result);
          }
        },
      );
      stream.on('error', () => reject(new ServiceUnavailableException('Image upload failed')));
      stream.end(file.buffer);
    });
  }

  async destroy(publicId: string) {
    this.requireConfiguration();
    const result = (await cloudinary.uploader.destroy(publicId, {
      resource_type: 'image',
      invalidate: true,
    })) as { result?: string };
    if (result.result !== 'ok' && result.result !== 'not found') {
      throw new ServiceUnavailableException('Image deletion failed');
    }
  }
}
