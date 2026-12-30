import { Module } from '@nestjs/common';
import { AvatarService } from './avatar.service';
import { CloudinaryImageService } from './cloudinary-image.service';

@Module({
  providers: [CloudinaryImageService, AvatarService],
  exports: [CloudinaryImageService, AvatarService],
})
export class CloudinaryImagesModule {}
