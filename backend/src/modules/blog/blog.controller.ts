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
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiAuth } from '../../common/decorators/api-auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Request } from 'express';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { PERMISSIONS } from '../auth/rbac.constants';
import { BlogService } from './blog.service';
import {
  AdminListBlogCommentsDto,
  AdminListBlogPostsDto,
  BlogAnalyticsQueryDto,
  CreateBlogCategoryDto,
  CreateBlogCommentDto,
  CreateBlogPostDto,
  CreateBlogTagDto,
  ListBlogPostsDto,
  ModerateBlogCommentDto,
  ReportBlogCommentDto,
  ReviewBlogCommentReportDto,
  ScheduleBlogPostDto,
  UpdateBlogCategoryDto,
  UpdateBlogCommentDto,
  UpdateBlogPostDto,
  UpdateBlogTagDto,
} from './dto/blog.dto';

@ApiTags('blog')
@Controller('blog')
export class BlogController {
  constructor(private readonly blog: BlogService) {}

  @Get()
  @ApiOperation({
    summary: 'List published articles with optional search, category, tag and sorting',
  })
  listPublic(@Query() query: ListBlogPostsDto) {
    return this.blog.listPublic(query);
  }

  @Get(':slug')
  @ApiOperation({ summary: 'View a published article by slug' })
  async getPublicBySlug(@Param('slug') slug: string, @Req() request: Request) {
    const post = await this.blog.getPublicBySlug(slug);
    await this.blog.recordView(post.id, request);
    return post;
  }

  @Get(':slug/related')
  @ApiOperation({ summary: 'View related articles for a published article' })
  async getRelated(@Param('slug') slug: string) {
    const post = await this.blog.getPublicBySlug(slug);
    return this.blog.getRelated(post.id);
  }

  @Post(':postId/comments')
  @UseGuards(JwtAuthGuard)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Comment on a published article (authenticated users)' })
  createComment(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('postId', new ParseUUIDPipe()) postId: string,
    @Body() dto: CreateBlogCommentDto,
    @Req() request: Request,
  ) {
    return this.blog.createComment(actor.id, postId, dto, request);
  }

  @Patch('comments/:commentId')
  @UseGuards(JwtAuthGuard)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Edit the authenticated user\u2019s own comment' })
  updateComment(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('commentId', new ParseUUIDPipe()) commentId: string,
    @Body() dto: UpdateBlogCommentDto,
    @Req() request: Request,
  ) {
    return this.blog.updateComment(actor.id, commentId, dto, request);
  }

  @Delete('comments/:commentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Delete the authenticated user\u2019s own comment' })
  async deleteComment(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('commentId', new ParseUUIDPipe()) commentId: string,
    @Req() request: Request,
  ): Promise<void> {
    await this.blog.deleteComment(actor.id, commentId, request);
  }

  @Post('comments/:commentId/report')
  @UseGuards(JwtAuthGuard)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Report a comment as inappropriate' })
  reportComment(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('commentId', new ParseUUIDPipe()) commentId: string,
    @Body() dto: ReportBlogCommentDto,
    @Req() request: Request,
  ) {
    return this.blog.reportComment(actor.id, commentId, dto, request);
  }
}

// ---------------------------------------------------------------------------
// Admin blog article routes
// ---------------------------------------------------------------------------

@ApiTags('admin/blog')
@Controller('admin/blog')
export class AdminBlogController {
  constructor(private readonly blog: BlogService) {}

  @Get()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_READ)
  @ApiAuth()
  @ApiOperation({ summary: 'List all articles including drafts (requires blog:read)' })
  listAdmin(@Query() query: AdminListBlogPostsDto) {
    return this.blog.listAdmin(query);
  }

  @Get('analytics')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_ANALYTICS_READ)
  @ApiAuth()
  @ApiOperation({ summary: 'Read blog analytics (requires blog:analytics_read)' })
  analytics(@Query() query: BlogAnalyticsQueryDto) {
    return this.blog.analytics(query);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_READ)
  @ApiAuth()
  @ApiOperation({ summary: 'Get any article by id (requires blog:read)' })
  getAdmin(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.blog.getAdmin(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_CREATE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Create a draft article (requires blog:create)' })
  create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateBlogPostDto,
    @Req() request: Request,
  ) {
    return this.blog.create(actor.id, actor.permissions, dto, request);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_EDIT_OWN)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Update an article (edit_own/edit_all enforced by service)' })
  update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateBlogPostDto,
    @Req() request: Request,
  ) {
    return this.blog.update(actor.id, actor.permissions, id, dto, request);
  }

  @Post(':id/publish')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_PUBLISH)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Publish an article (requires blog:publish)' })
  publish(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    return this.blog.publish(id, actor.id, actor.permissions, request);
  }

  @Post(':id/schedule')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_PUBLISH)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Schedule an article for future publication (requires blog:publish)' })
  schedule(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ScheduleBlogPostDto,
    @Req() request: Request,
  ) {
    return this.blog.schedule(id, dto, actor.id, actor.permissions, request);
  }

  @Post(':id/unpublish')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_PUBLISH)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Unpublish an article back to draft (requires blog:publish)' })
  unpublish(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    return this.blog.unpublish(id, actor.id, actor.permissions, request);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_ARCHIVE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Archive an article (requires blog:archive)' })
  async archive(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ): Promise<void> {
    await this.blog.archive(id, actor.id, actor.permissions, request);
  }

  @Post(':id/restore')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_ARCHIVE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Restore an archived article to draft (requires blog:archive)' })
  restore(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    return this.blog.restore(id, actor.id, actor.permissions, request);
  }
}

// ---------------------------------------------------------------------------
// Admin categories
// ---------------------------------------------------------------------------

@ApiTags('admin/blog/categories')
@Controller('admin/blog/categories')
export class AdminBlogCategoryController {
  constructor(private readonly blog: BlogService) {}

  @Get()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_CATEGORIES_MANAGE)
  @ApiAuth()
  @ApiOperation({
    summary: 'List all categories including inactive ones (requires blog:categories_manage)',
  })
  listAdmin() {
    return this.blog.listCategoriesAdmin();
  }

  @Get('public')
  @ApiOperation({ summary: 'List active categories' })
  listPublic() {
    return this.blog.listCategories();
  }

  @Post()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_CATEGORIES_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Create a category (requires blog:categories_manage)' })
  create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateBlogCategoryDto,
    @Req() request: Request,
  ) {
    return this.blog.createCategory(actor.id, dto, request);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_CATEGORIES_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Update a category (requires blog:categories_manage)' })
  update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateBlogCategoryDto,
    @Req() request: Request,
  ) {
    return this.blog.updateCategory(actor.id, id, dto, request);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_CATEGORIES_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Delete a category (requires blog:categories_manage)' })
  async remove(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ): Promise<void> {
    await this.blog.deleteCategory(actor.id, id, request);
  }
}

// ---------------------------------------------------------------------------
// Admin tags
// ---------------------------------------------------------------------------

@ApiTags('admin/blog/tags')
@Controller('admin/blog/tags')
export class AdminBlogTagController {
  constructor(private readonly blog: BlogService) {}

  @Get()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_TAGS_MANAGE)
  @ApiAuth()
  @ApiOperation({ summary: 'List all tags (requires blog:tags_manage)' })
  list() {
    return this.blog.listTags();
  }

  @Post()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_TAGS_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Create a tag (requires blog:tags_manage)' })
  create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateBlogTagDto,
    @Req() request: Request,
  ) {
    return this.blog.createTag(actor.id, dto, request);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_TAGS_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Update a tag (requires blog:tags_manage)' })
  update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateBlogTagDto,
    @Req() request: Request,
  ) {
    return this.blog.updateTag(actor.id, id, dto, request);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_TAGS_MANAGE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Delete a tag (requires blog:tags_manage)' })
  async remove(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ): Promise<void> {
    await this.blog.deleteTag(actor.id, id, request);
  }
}

// ---------------------------------------------------------------------------
// Admin comments & moderation
// ---------------------------------------------------------------------------

@ApiTags('admin/blog/comments')
@Controller('admin/blog/comments')
export class AdminBlogCommentController {
  constructor(private readonly blog: BlogService) {}

  @Get()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_COMMENTS_MODERATE)
  @ApiAuth()
  @ApiOperation({ summary: 'List comments for moderation (requires blog:comments_moderate)' })
  list(@Query() query: AdminListBlogCommentsDto) {
    return this.blog.listCommentsAdmin(query);
  }

  @Get('reports')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_COMMENTS_MODERATE)
  @ApiAuth()
  @ApiOperation({ summary: 'List open comment reports (requires blog:comments_moderate)' })
  listReports() {
    return this.blog.listReportsAdmin();
  }

  @Patch(':commentId/moderate')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_COMMENTS_MODERATE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Approve/hide a comment (requires blog:comments_moderate)' })
  moderate(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('commentId', new ParseUUIDPipe()) commentId: string,
    @Body() dto: ModerateBlogCommentDto,
    @Req() request: Request,
  ) {
    return this.blog.moderateComment(actor.id, commentId, dto, request);
  }

  @Patch('reports/:reportId/review')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BLOG_COMMENTS_MODERATE)
  @ApiAuth({ csrf: true })
  @ApiOperation({ summary: 'Review a comment report (requires blog:comments_moderate)' })
  reviewReport(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('reportId', new ParseUUIDPipe()) reportId: string,
    @Body() dto: ReviewBlogCommentReportDto,
    @Req() request: Request,
  ) {
    return this.blog.reviewReport(actor.id, reportId, dto, request);
  }
}
