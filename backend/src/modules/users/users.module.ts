import { Module } from '@nestjs/common';
import { CloudinaryImagesModule } from '../media/cloudinary-images.module';
import { AuthModule } from '../auth/auth.module';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [AuthModule, CloudinaryImagesModule],
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}
