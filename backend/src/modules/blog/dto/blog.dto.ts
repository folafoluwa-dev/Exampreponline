import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { BlogCommentReportStatus, CommentStatus, PostStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { trimOptionalString, trimString } from '../../../common/utils/dto-transforms';

export class CreateBlogPostDto {
  @ApiProperty({ maxLength: 200 })
  @Transform(trimString)
  @IsString()
  @MinLength(5)
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({
    maxLength: 220,
    description: 'Lowercase URL slug; generated from title when omitted',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(220)
  slug?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(500)
  excerpt?: string | null;

  @ApiProperty({
    maxLength: 100000,
    description: 'Markdown content. Raw HTML is removed and unsafe link schemes are neutralized.',
  })
  @IsString()
  @MinLength(20)
  @MaxLength(100000)
  content!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all')
  categoryId?: string | null;

  @ApiPropertyOptional({ type: [String], description: 'Existing tag IDs' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  tagIds?: string[];

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all')
  coverMediaId?: string | null;

  @ApiPropertyOptional({ type: [String], description: 'Existing inline image media IDs' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  inlineMediaIds?: string[];

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(200)
  metaTitle?: string | null;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(500)
  metaDescription?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  metaKeywords?: string[];

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(200)
  socialTitle?: string | null;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(500)
  socialDescription?: string | null;
}

export class UpdateBlogPostDto extends PartialType(CreateBlogPostDto) {}

export class ScheduleBlogPostDto {
  @ApiProperty({ example: '2027-02-01T09:00:00Z' })
  @IsDateString()
  @Matches(/(?:Z|[+-]\d{2}:\d{2})$/)
  scheduledAt!: string;
}

export class ListBlogPostsDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({ maxLength: 160 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(160)
  search?: string;

  @ApiPropertyOptional({ description: 'Category slug' })
  @IsOptional()
  @IsString()
  @MaxLength(220)
  category?: string;

  @ApiPropertyOptional({ description: 'Tag slug' })
  @IsOptional()
  @IsString()
  @MaxLength(220)
  tag?: string;

  @ApiPropertyOptional({ enum: ['RECENT', 'POPULAR'] })
  @IsOptional()
  @IsIn(['RECENT', 'POPULAR'])
  sort?: 'RECENT' | 'POPULAR';
}

export class AdminListBlogPostsDto extends ListBlogPostsDto {
  @ApiPropertyOptional({ enum: PostStatus })
  @IsOptional()
  @IsEnum(PostStatus)
  status?: PostStatus;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all')
  authorId?: string;
}

export class CreateBlogCategoryDto {
  @ApiProperty({ maxLength: 100 })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(120)
  slug?: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateBlogCategoryDto extends PartialType(CreateBlogCategoryDto) {}

export class CreateBlogTagDto {
  @ApiProperty({ maxLength: 80 })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(100)
  slug?: string;
}

export class UpdateBlogTagDto extends PartialType(CreateBlogTagDto) {}

export class CreateBlogCommentDto {
  @ApiProperty({ maxLength: 5000 })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(5000)
  content!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Parent comment ID for a reply' })
  @IsOptional()
  @IsUUID('all')
  parentId?: string;
}

export class UpdateBlogCommentDto {
  @ApiProperty({ maxLength: 5000 })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(5000)
  content!: string;
}

export class ReportBlogCommentDto {
  @ApiProperty({ maxLength: 1000 })
  @Transform(trimString)
  @IsString()
  @MinLength(10)
  @MaxLength(1000)
  reason!: string;
}

export class ModerateBlogCommentDto {
  @ApiProperty({ enum: CommentStatus })
  @IsEnum(CommentStatus)
  status!: CommentStatus;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class ReviewBlogCommentReportDto {
  @ApiProperty({ enum: BlogCommentReportStatus })
  @IsEnum(BlogCommentReportStatus)
  status!: BlogCommentReportStatus;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @Transform(trimOptionalString)
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class AdminListBlogCommentsDto {
  @ApiPropertyOptional({ enum: CommentStatus })
  @IsOptional()
  @IsEnum(CommentStatus)
  status?: CommentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  hasOpenReports?: boolean;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
}

export class BlogAnalyticsQueryDto {
  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all')
  postId?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
}
