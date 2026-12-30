
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MediaModule } from '../media/media.module';

import {
  BlogController,
  AdminBlogController,
  AdminBlogCategoryController,
  AdminBlogTagController,
  AdminBlogCommentController,
} from './blog.controller';

import { BlogService } from './blog.service';

@Module({
  imports: [AuthModule, MediaModule],
  controllers: [
    BlogController,
    AdminBlogController,
    AdminBlogCategoryController,
    AdminBlogTagController,
    AdminBlogCommentController,
  ],
  providers: [BlogService],
  exports: [BlogService],
})
export class BlogModule {}
