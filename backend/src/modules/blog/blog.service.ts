import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PostStatus, CommentStatus, BlogCommentReportStatus } from '@prisma/client';
import { Request } from 'express';
import { createHash } from 'node:crypto';
import {
  buildPaginationMeta,
  getPaginationSkip,
  PaginatedResult,
} from '../../common/utils/pagination';
import { resolveSlug } from '../../common/utils/slug';
import { sanitizeRichText } from '../../common/utils/html-sanitize';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  userWithPermissionsSelect,
  PermissionAssignmentShape,
} from '../../common/utils/user-select';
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

type PostWithRelations = Prisma.BlogPostGetPayload<{
  include: {
    category: {
      select: { id: true; name: true; slug: true; isActive: true };
    };
    coverMedia: {
      select: {
        id: true;
        mimeType: true;
        publicUrl: true;
        objectKey: true;
        altText: true;
        width: true;
        height: true;
      };
    };
    tags: {
      include: { tag: { select: { id: true; name: true; slug: true } } };
    };
    inlineMedia: {
      include: {
        mediaAsset: {
          select: {
            id: true;
            mimeType: true;
            publicUrl: true;
            objectKey: true;
            altText: true;
            width: true;
            height: true;
          };
        };
      };
    };
    _count: { select: { comments: true } };
  };
}>;

type PostPublicView = Prisma.BlogPostGetPayload<{
  select: {
    id: true;
    title: true;
    slug: true;
    excerpt: true;
    content: true;
    coverMediaId: true;
    categoryId: true;
    authorId: true;
    status: true;
    publishedAt: true;
    scheduledAt: true;
    viewCount: true;
    metaTitle: true;
    metaDescription: true;
    metaKeywords: true;
    socialTitle: true;
    socialDescription: true;
    contentFormat: true;
    createdAt: true;
    updatedAt: true;
    category: {
      select: { id: true; name: true; slug: true; isActive: true };
    };
    coverMedia: {
      select: {
        id: true;
        mimeType: true;
        publicUrl: true;
        objectKey: true;
        altText: true;
        width: true;
        height: true;
      };
    };
    tags: {
      include: { tag: { select: { id: true; name: true; slug: true } } };
    };
    _count: { select: { comments: true } };
  };
}>;

const publicPostSelect = {
  id: true,
  title: true,
  slug: true,
  excerpt: true,
  content: true,
  coverMediaId: true,
  categoryId: true,
  authorId: true,
  status: true,
  publishedAt: true,
  scheduledAt: true,
  viewCount: true,
  metaTitle: true,
  metaDescription: true,
  metaKeywords: true,
  socialTitle: true,
  socialDescription: true,
  contentFormat: true,
  createdAt: true,
  updatedAt: true,
  category: {
    select: { id: true, name: true, slug: true, isActive: true },
  },
  coverMedia: {
    select: {
      id: true,
      mimeType: true,
      publicUrl: true,
      objectKey: true,
      altText: true,
      width: true,
      height: true,
    },
  },
  tags: {
    include: { tag: { select: { id: true, name: true, slug: true } } },
    orderBy: { tag: { name: 'asc' } },
  },
  _count: { select: { comments: true } },
} satisfies Prisma.BlogPostSelect;

@Injectable()
export class BlogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async getActorPermissions(actorId: string): Promise<string[]> {
    const user = await this.prisma.user.findUnique({
      where: { id: actorId },
      select: userWithPermissionsSelect,
    });
    if (!user) return [];
    const permissions = new Set<string>();
    for (const assignment of (user as PermissionAssignmentShape).roleAssignments) {
      for (const rolePermission of assignment.role.permissions) {
        permissions.add(rolePermission.permission.key);
      }
    }
    return [...permissions].sort();
  }

  private requirePublish(permissions: string[]): void {
    if (!permissions.includes('blog:publish')) {
      throw new ForbiddenException('You do not have permission to publish articles');
    }
  }

  private requireArchive(permissions: string[]): void {
    if (!permissions.includes('blog:archive')) {
      throw new ForbiddenException('You do not have permission to archive articles');
    }
  }

  private requireEdit(permissions: string[]): void {
    if (!permissions.includes('blog:edit_all') && !permissions.includes('blog:edit_own')) {
      throw new ForbiddenException('You do not have permission to edit articles');
    }
  }

  private isPublishable(status: PostStatus, scheduledAt: Date | null): boolean {
    if (status === PostStatus.PUBLISHED) return true;
    if (status === PostStatus.SCHEDULED && scheduledAt && scheduledAt <= new Date()) {
      return true;
    }
    return false;
  }

  private toPublicPost(post: PostPublicView) {
    const now = new Date();
    const visible =
      post.status === PostStatus.PUBLISHED ||
      (post.status === PostStatus.SCHEDULED && post.scheduledAt && post.scheduledAt <= now);

    if (!visible) {
      throw new NotFoundException('Article not found');
    }

    return {
      ...post,
      category: post.category?.isActive ? post.category : null,
      tags: post.tags.map((pt) => pt.tag),
      coverMedia: post.coverMedia,
      commentCount: post._count?.comments ?? 0,
    };
  }

  async listPublic(
    query: ListBlogPostsDto,
  ): Promise<PaginatedResult<ReturnType<BlogService['toPublicPost']>>> {
    const now = new Date();
    const where: Prisma.BlogPostWhereInput = {
      deletedAt: null,
      OR: [
        { status: PostStatus.PUBLISHED },
        {
          status: PostStatus.SCHEDULED,
          scheduledAt: { lte: now },
        },
      ],
    };

    if (query.search?.trim()) {
      where.OR = [
        { title: { contains: query.search.trim(), mode: 'insensitive' } },
        { excerpt: { contains: query.search.trim(), mode: 'insensitive' } },
        { content: { contains: query.search.trim(), mode: 'insensitive' } },
      ];
    }

    if (query.category) {
      where.category = { slug: query.category, isActive: true };
    }

    if (query.tag) {
      where.tags = { some: { tag: { slug: query.tag } } };
    }

    const orderBy: Prisma.BlogPostOrderByWithRelationInput[] = [];
    if (query.sort === 'POPULAR') {
      orderBy.push({ viewCount: 'desc' }, { publishedAt: 'desc' });
    } else {
      orderBy.push({ publishedAt: 'desc' }, { createdAt: 'desc' });
    }

    const [total, posts] = await this.prisma.$transaction([
      this.prisma.blogPost.count({ where }),
      this.prisma.blogPost.findMany({
        where,
        orderBy,
        skip: getPaginationSkip(query.page, query.limit),
        take: query.limit,
        select: publicPostSelect,
      }),
    ]);

    return {
      data: posts.map((post) => this.toPublicPost(post)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getPublicBySlug(slug: string): Promise<ReturnType<BlogService['toPublicPost']>> {
    const post = await this.prisma.blogPost.findFirst({
      where: { slug, deletedAt: null },
      select: publicPostSelect,
    });
    if (!post) {
      throw new NotFoundException('Article not found');
    }
    return this.toPublicPost(post);
  }

  async recordView(postId: string, request?: Request): Promise<void> {
    const visitorHash = this.visitorHash(request);
    const viewDate = new Date();
    viewDate.setUTCHours(0, 0, 0, 0);

    const existing = await this.prisma.blogPostView.findFirst({
      where: { postId, visitorHash, viewDate },
      select: { id: true },
    });
    if (existing) return;

    await this.prisma.$transaction([
      this.prisma.blogPostView.create({
        data: { postId, visitorHash, viewDate },
      }),
      this.prisma.blogPost.update({
        where: { id: postId },
        data: { viewCount: { increment: 1 } },
      }),
    ]);
  }

  private visitorHash(request?: Request): string {
    const ip = request?.ip ?? 'unknown';
    const ua = request?.get?.('user-agent') ?? 'unknown';
    return createHash('sha256').update(`${ip}|${ua}`).digest('hex');
  }

  async getRelated(postId: string, limit = 5) {
    const post = await this.prisma.blogPost.findUnique({
      where: { id: postId },
      select: { categoryId: true, tags: { select: { tagId: true } } },
    });
    if (!post) throw new NotFoundException('Article not found');

    const tagIds = post.tags.map((pt) => pt.tagId);

    const candidates = await this.prisma.blogPost.findMany({
      where: {
        id: { not: postId },
        deletedAt: null,
        status: PostStatus.PUBLISHED,
        ...(post.categoryId ? { categoryId: post.categoryId } : {}),
        ...(tagIds.length ? { tags: { some: { tagId: { in: tagIds } } } } : {}),
      },
      orderBy: [{ viewCount: 'desc' }, { publishedAt: 'desc' }],
      take: limit,
      select: {
        id: true,
        title: true,
        slug: true,
        excerpt: true,
        coverMedia: {
          select: { id: true, mimeType: true, publicUrl: true, altText: true },
        },
        publishedAt: true,
      },
    });
    return candidates;
  }

  async listAdmin(query: AdminListBlogPostsDto): Promise<PaginatedResult<PostWithRelations>> {
    const where: Prisma.BlogPostWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.authorId) where.authorId = query.authorId;
    if (query.search?.trim()) {
      where.OR = [
        { title: { contains: query.search.trim(), mode: 'insensitive' } },
        { content: { contains: query.search.trim(), mode: 'insensitive' } },
      ];
    }
    if (query.category) {
      where.category = { slug: query.category };
    }
    if (query.tag) {
      where.tags = { some: { tag: { slug: query.tag } } };
    }

    const orderBy: Prisma.BlogPostOrderByWithRelationInput[] = [
      { updatedAt: 'desc' },
      { createdAt: 'desc' },
    ];

    const [total, posts] = await this.prisma.$transaction([
      this.prisma.blogPost.count({ where }),
      this.prisma.blogPost.findMany({
        where,
        orderBy,
        skip: getPaginationSkip(query.page, query.limit),
        take: query.limit,
        include: {
          category: { select: { id: true, name: true, slug: true, isActive: true } },
          coverMedia: {
            select: {
              id: true,
              mimeType: true,
              publicUrl: true,
              objectKey: true,
              altText: true,
              width: true,
              height: true,
            },
          },
          tags: {
            include: { tag: { select: { id: true, name: true, slug: true } } },
            orderBy: { tag: { name: 'asc' } },
          },
          inlineMedia: {
            include: {
              mediaAsset: {
                select: {
                  id: true,
                  mimeType: true,
                  publicUrl: true,
                  objectKey: true,
                  altText: true,
                  width: true,
                  height: true,
                },
              },
            },
            orderBy: { sortOrder: 'asc' },
          },
          _count: { select: { comments: true } },
        },
      }),
    ]);

    return {
      data: posts,
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getAdmin(id: string): Promise<PostWithRelations> {
    const post = await this.prisma.blogPost.findUnique({
      where: { id },
      include: {
        category: { select: { id: true, name: true, slug: true, isActive: true } },
        coverMedia: {
          select: {
            id: true,
            mimeType: true,
            publicUrl: true,
            objectKey: true,
            altText: true,
            width: true,
            height: true,
          },
        },
        tags: {
          include: { tag: { select: { id: true, name: true, slug: true } } },
          orderBy: { tag: { name: 'asc' } },
        },
        inlineMedia: {
          include: {
            mediaAsset: {
              select: {
                id: true,
                mimeType: true,
                publicUrl: true,
                objectKey: true,
                altText: true,
                width: true,
                height: true,
              },
            },
          },
          orderBy: { sortOrder: 'asc' },
        },
        _count: { select: { comments: true } },
      },
    });
    if (!post) throw new NotFoundException('Article not found');
    return post;
  }

  canManagePost(permissions: string[], post: PostWithRelations | null): void {
    if (!post) throw new NotFoundException('Article not found');
    const canEditAll = permissions.includes('blog:edit_all');
    const canEditOwn = permissions.includes('blog:edit_own');
    if (!canEditAll && !canEditOwn) {
      throw new ForbiddenException('You can only edit your own articles');
    }
  }

  async create(
    actorId: string,
    permissions: string[],
    dto: CreateBlogPostDto,
    request?: Request,
  ): Promise<PostWithRelations> {
    this.requireEdit(permissions);
    const slug = resolveSlug(dto.title, dto.slug);
    const existing = await this.prisma.blogPost.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('An article with this slug already exists');
    }

    await this.assertMediaIds([dto.coverMediaId, ...(dto.inlineMediaIds ?? [])]);

    return await this.prisma.$transaction(async (tx) => {
      const createData: Prisma.BlogPostCreateInput = {
        title: dto.title,
        slug,
        excerpt: dto.excerpt ?? null,
        content: sanitizeRichText(dto.content),
        author: { connect: { id: actorId } },
        status: PostStatus.DRAFT,
        metaTitle: dto.metaTitle ?? null,
        metaDescription: dto.metaDescription ?? null,
        metaKeywords: dto.metaKeywords ?? [],
        socialTitle: dto.socialTitle ?? null,
        socialDescription: dto.socialDescription ?? null,
      };
      if (dto.coverMediaId) {
        createData.coverMedia = { connect: { id: dto.coverMediaId } };
      }
      if (dto.categoryId) {
        createData.category = { connect: { id: dto.categoryId } };
      }

      const post = await tx.blogPost.create({
        data: createData,
        include: {
          category: { select: { id: true, name: true, slug: true, isActive: true } },
          coverMedia: {
            select: {
              id: true,
              mimeType: true,
              publicUrl: true,
              objectKey: true,
              altText: true,
              width: true,
              height: true,
            },
          },
          tags: {
            include: { tag: { select: { id: true, name: true, slug: true } } },
          },
          inlineMedia: {
            include: {
              mediaAsset: {
                select: {
                  id: true,
                  mimeType: true,
                  publicUrl: true,
                  objectKey: true,
                  altText: true,
                  width: true,
                  height: true,
                },
              },
            },
          },
          _count: { select: { comments: true } },
        },
      });

      await this.syncTags(tx, post.id, dto.tagIds ?? []);
      await this.syncInlineMedia(tx, post.id, dto.inlineMediaIds ?? []);

      await this.audit.record(
        {
          actorId,
          action: 'blog.post.created',
          entityType: 'BlogPost',
          entityId: post.id,
          metadata: { slug, status: post.status },
          request,
        },
        tx,
      );

      return this.getAdminInTransaction(tx, post.id);
    });
  }

  async update(
    actorId: string,
    permissions: string[],
    id: string,
    dto: UpdateBlogPostDto,
    request?: Request,
  ): Promise<PostWithRelations> {
    this.requireEdit(permissions);
    const existing = await this.prisma.blogPost.findUnique({
      where: { id },
      select: { id: true, authorId: true, status: true, slug: true, title: true },
    });
    if (!existing) throw new NotFoundException('Article not found');

    const canEditAll = permissions.includes('blog:edit_all');
    const canEditOwn = permissions.includes('blog:edit_own') && existing.authorId === actorId;
    if (!canEditAll && !canEditOwn) {
      throw new ForbiddenException('You can only edit your own articles');
    }

    const updateData: Prisma.BlogPostUpdateInput = {};
    if (dto.title !== undefined) {
      updateData.title = dto.title;
    }
    if (dto.slug !== undefined) {
      const slug = resolveSlug(dto.title ?? existing.title, dto.slug);
      const conflict = await this.prisma.blogPost.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (conflict && conflict.id !== id) {
        throw new ConflictException('An article with this slug already exists');
      }
      updateData.slug = slug;
    } else if (dto.title !== undefined) {
      updateData.slug = resolveSlug(dto.title, existing.slug);
    }
    if (dto.excerpt !== undefined) updateData.excerpt = dto.excerpt;
    if (dto.content !== undefined) updateData.content = sanitizeRichText(dto.content);
    if (dto.coverMediaId !== undefined) {
      updateData.coverMedia = dto.coverMediaId
        ? { connect: { id: dto.coverMediaId } }
        : { disconnect: true };
    }
    if (dto.categoryId !== undefined) {
      updateData.category = dto.categoryId
        ? { connect: { id: dto.categoryId } }
        : { disconnect: true };
    }
    if (dto.metaTitle !== undefined) updateData.metaTitle = dto.metaTitle;
    if (dto.metaDescription !== undefined) updateData.metaDescription = dto.metaDescription;
    if (dto.metaKeywords !== undefined) updateData.metaKeywords = dto.metaKeywords;
    if (dto.socialTitle !== undefined) updateData.socialTitle = dto.socialTitle;
    if (dto.socialDescription !== undefined) updateData.socialDescription = dto.socialDescription;

    await this.assertMediaIds([dto.coverMediaId, ...(dto.inlineMediaIds ?? [])]);

    return await this.prisma.$transaction(async (tx) => {
      await tx.blogPost.update({
        where: { id },
        data: updateData,
        include: {
          category: { select: { id: true, name: true, slug: true, isActive: true } },
          coverMedia: {
            select: {
              id: true,
              mimeType: true,
              publicUrl: true,
              objectKey: true,
              altText: true,
              width: true,
              height: true,
            },
          },
          tags: {
            include: { tag: { select: { id: true, name: true, slug: true } } },
          },
          inlineMedia: {
            include: {
              mediaAsset: {
                select: {
                  id: true,
                  mimeType: true,
                  publicUrl: true,
                  objectKey: true,
                  altText: true,
                  width: true,
                  height: true,
                },
              },
            },
          },
          _count: { select: { comments: true } },
        },
      });

      if (dto.tagIds !== undefined) {
        await this.syncTags(tx, id, dto.tagIds);
      }
      if (dto.inlineMediaIds !== undefined) {
        await this.syncInlineMedia(tx, id, dto.inlineMediaIds);
      }

      await this.audit.record(
        {
          actorId,
          action: 'blog.post.updated',
          entityType: 'BlogPost',
          entityId: id,
          metadata: { fields: Object.keys(updateData) },
          request,
        },
        tx,
      );

      return this.getAdminInTransaction(tx, id);
    });
  }

  async publish(
    id: string,
    actorId: string,
    permissions: string[],
    request?: Request,
  ): Promise<PostWithRelations> {
    this.requirePublish(permissions);
    const existing = await this.prisma.blogPost.findUnique({
      where: { id },
      select: { id: true, authorId: true, status: true },
    });
    if (!existing) throw new NotFoundException('Article not found');

    return await this.prisma.$transaction(async (tx) => {
      const post = await tx.blogPost.update({
        where: { id },
        data: {
          status: PostStatus.PUBLISHED,
          publishedAt: new Date(),
        },
        include: {
          category: { select: { id: true, name: true, slug: true, isActive: true } },
          coverMedia: {
            select: {
              id: true,
              mimeType: true,
              publicUrl: true,
              objectKey: true,
              altText: true,
              width: true,
              height: true,
            },
          },
          tags: {
            include: { tag: { select: { id: true, name: true, slug: true } } },
          },
          inlineMedia: {
            include: {
              mediaAsset: {
                select: {
                  id: true,
                  mimeType: true,
                  publicUrl: true,
                  objectKey: true,
                  altText: true,
                  width: true,
                  height: true,
                },
              },
            },
          },
          _count: { select: { comments: true } },
        },
      });

      await this.audit.record(
        {
          actorId,
          action: 'blog.post.published',
          entityType: 'BlogPost',
          entityId: id,
          metadata: { from: existing.status, to: PostStatus.PUBLISHED },
          request,
        },
        tx,
      );

      return post;
    });
  }

  async schedule(
    id: string,
    dto: ScheduleBlogPostDto,
    actorId: string,
    permissions: string[],
    request?: Request,
  ): Promise<PostWithRelations> {
    this.requirePublish(permissions);
    const existing = await this.prisma.blogPost.findUnique({
      where: { id },
      select: { id: true, authorId: true, status: true, scheduledAt: true },
    });
    if (!existing) throw new NotFoundException('Article not found');

    const scheduledAt = new Date(dto.scheduledAt);
    if (isNaN(scheduledAt.getTime()) || scheduledAt <= new Date()) {
      throw new BadRequestException('scheduledAt must be a future date');
    }

    return await this.prisma.$transaction(async (tx) => {
      const post = await tx.blogPost.update({
        where: { id },
        data: {
          status: PostStatus.SCHEDULED,
          scheduledAt,
        },
        include: {
          category: { select: { id: true, name: true, slug: true, isActive: true } },
          coverMedia: {
            select: {
              id: true,
              mimeType: true,
              publicUrl: true,
              objectKey: true,
              altText: true,
              width: true,
              height: true,
            },
          },
          tags: {
            include: { tag: { select: { id: true, name: true, slug: true } } },
          },
          inlineMedia: {
            include: {
              mediaAsset: {
                select: {
                  id: true,
                  mimeType: true,
                  publicUrl: true,
                  objectKey: true,
                  altText: true,
                  width: true,
                  height: true,
                },
              },
            },
          },
          _count: { select: { comments: true } },
        },
      });

      await this.audit.record(
        {
          actorId,
          action: 'blog.post.scheduled',
          entityType: 'BlogPost',
          entityId: id,
          metadata: { from: existing.status, to: PostStatus.SCHEDULED, scheduledAt },
          request,
        },
        tx,
      );

      return post;
    });
  }

  async unpublish(
    id: string,
    actorId: string,
    permissions: string[],
    request?: Request,
  ): Promise<PostWithRelations> {
    this.requirePublish(permissions);
    const existing = await this.prisma.blogPost.findUnique({
      where: { id },
      select: { id: true, authorId: true, status: true },
    });
    if (!existing) throw new NotFoundException('Article not found');

    return await this.prisma.$transaction(async (tx) => {
      const post = await tx.blogPost.update({
        where: { id },
        data: {
          status: PostStatus.DRAFT,
          publishedAt: null,
        },
        include: {
          category: { select: { id: true, name: true, slug: true, isActive: true } },
          coverMedia: {
            select: {
              id: true,
              mimeType: true,
              publicUrl: true,
              objectKey: true,
              altText: true,
              width: true,
              height: true,
            },
          },
          tags: {
            include: { tag: { select: { id: true, name: true, slug: true } } },
          },
          inlineMedia: {
            include: {
              mediaAsset: {
                select: {
                  id: true,
                  mimeType: true,
                  publicUrl: true,
                  objectKey: true,
                  altText: true,
                  width: true,
                  height: true,
                },
              },
            },
          },
          _count: { select: { comments: true } },
        },
      });

      await this.audit.record(
        {
          actorId,
          action: 'blog.post.unpublished',
          entityType: 'BlogPost',
          entityId: id,
          metadata: { from: existing.status, to: PostStatus.DRAFT },
          request,
        },
        tx,
      );

      return post;
    });
  }

  async archive(
    id: string,
    actorId: string,
    permissions: string[],
    request?: Request,
  ): Promise<void> {
    this.requireArchive(permissions);
    const existing = await this.prisma.blogPost.findUnique({
      where: { id },
      select: { id: true, authorId: true, status: true, deletedAt: true },
    });
    if (!existing) throw new NotFoundException('Article not found');

    await this.prisma.$transaction(async (tx) => {
      await tx.blogPost.update({
        where: { id },
        data: {
          status: PostStatus.ARCHIVED,
          deletedAt: new Date(),
        },
      });

      await this.audit.record(
        {
          actorId,
          action: 'blog.post.archived',
          entityType: 'BlogPost',
          entityId: id,
          metadata: { from: existing.status, to: PostStatus.ARCHIVED },
          request,
        },
        tx,
      );
    });
  }

  async restore(
    id: string,
    actorId: string,
    permissions: string[],
    request?: Request,
  ): Promise<PostWithRelations> {
    this.requireArchive(permissions);
    const existing = await this.prisma.blogPost.findUnique({
      where: { id },
      select: { id: true, authorId: true, status: true, deletedAt: true },
    });
    if (!existing) throw new NotFoundException('Article not found');

    return await this.prisma.$transaction(async (tx) => {
      const post = await tx.blogPost.update({
        where: { id },
        data: {
          status: PostStatus.DRAFT,
          deletedAt: null,
        },
        include: {
          category: { select: { id: true, name: true, slug: true, isActive: true } },
          coverMedia: {
            select: {
              id: true,
              mimeType: true,
              publicUrl: true,
              objectKey: true,
              altText: true,
              width: true,
              height: true,
            },
          },
          tags: {
            include: { tag: { select: { id: true, name: true, slug: true } } },
          },
          inlineMedia: {
            include: {
              mediaAsset: {
                select: {
                  id: true,
                  mimeType: true,
                  publicUrl: true,
                  objectKey: true,
                  altText: true,
                  width: true,
                  height: true,
                },
              },
            },
          },
          _count: { select: { comments: true } },
        },
      });

      await this.audit.record(
        {
          actorId,
          action: 'blog.post.restored',
          entityType: 'BlogPost',
          entityId: id,
          metadata: { from: existing.status, to: PostStatus.DRAFT },
          request,
        },
        tx,
      );

      return post;
    });
  }

  // ------------------------------------------------------------------ Categories
  async listCategories() {
    return this.prisma.blogCategory.findMany({
      where: { isActive: true },
      orderBy: [{ name: 'asc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        isActive: true,
        _count: { select: { posts: true } },
      },
    });
  }

  async listCategoriesAdmin() {
    return this.prisma.blogCategory.findMany({
      orderBy: [{ name: 'asc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        isActive: true,
        _count: { select: { posts: true } },
      },
    });
  }

  async createCategory(actorId: string, dto: CreateBlogCategoryDto, request?: Request) {
    const slug = resolveSlug(dto.name, dto.slug);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const category = await tx.blogCategory.create({
          data: {
            name: dto.name,
            slug,
            description: dto.description ?? null,
            isActive: dto.isActive ?? true,
          },
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
            isActive: true,
            createdAt: true,
            updatedAt: true,
          },
        });
        await this.audit.record(
          {
            actorId,
            action: 'blog.category.created',
            entityType: 'BlogCategory',
            entityId: category.id,
            request,
          },
          tx,
        );
        return category;
      });
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2002') {
        throw new ConflictException('A category with this slug already exists');
      }
      throw error;
    }
  }

  async updateCategory(actorId: string, id: string, dto: UpdateBlogCategoryDto, request?: Request) {
    const existing = await this.prisma.blogCategory.findUnique({
      where: { id },
      select: { id: true, name: true },
    });
    if (!existing) throw new NotFoundException('Category not found');
    const data: Prisma.BlogCategoryUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.slug !== undefined) data.slug = resolveSlug(dto.name ?? existing.name, dto.slug);
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    try {
      const category = await this.prisma.blogCategory.update({
        where: { id },
        data,
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          isActive: true,
          updatedAt: true,
        },
      });
      await this.audit.record({
        actorId,
        action: 'blog.category.updated',
        entityType: 'BlogCategory',
        entityId: id,
        request,
      });
      return category;
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2002') {
        throw new ConflictException('A category with this slug already exists');
      }
      throw error;
    }
  }

  async deleteCategory(actorId: string, id: string, request?: Request): Promise<void> {
    const existing = await this.prisma.blogCategory.findUnique({
      where: { id },
      select: { id: true, _count: { select: { posts: true } } },
    });
    if (!existing) throw new NotFoundException('Category not found');
    if (existing._count.posts > 0) {
      throw new BadRequestException('Cannot delete a category that still has articles');
    }
    await this.prisma.blogCategory.delete({ where: { id } });
    await this.audit.record({
      actorId,
      action: 'blog.category.deleted',
      entityType: 'BlogCategory',
      entityId: id,
      request,
    });
  }

  // ------------------------------------------------------------------ Tags
  async listTags() {
    return this.prisma.blogTag.findMany({
      orderBy: [{ name: 'asc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        _count: { select: { posts: true } },
      },
    });
  }

  async createTag(actorId: string, dto: CreateBlogTagDto, request?: Request) {
    const slug = resolveSlug(dto.name, dto.slug);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const tag = await tx.blogTag.create({
          data: { name: dto.name, slug },
          select: { id: true, name: true, slug: true, createdAt: true, updatedAt: true },
        });
        await this.audit.record(
          {
            actorId,
            action: 'blog.tag.created',
            entityType: 'BlogTag',
            entityId: tag.id,
            request,
          },
          tx,
        );
        return tag;
      });
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2002') {
        throw new ConflictException('A tag with this slug already exists');
      }
      throw error;
    }
  }

  async updateTag(actorId: string, id: string, dto: UpdateBlogTagDto, request?: Request) {
    const existing = await this.prisma.blogTag.findUnique({
      where: { id },
      select: { id: true, name: true },
    });
    if (!existing) throw new NotFoundException('Tag not found');
    const data: Prisma.BlogTagUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.slug !== undefined) data.slug = resolveSlug(dto.name ?? existing.name, dto.slug);
    try {
      const tag = await this.prisma.blogTag.update({
        where: { id },
        data,
        select: { id: true, name: true, slug: true, updatedAt: true },
      });
      await this.audit.record({
        actorId,
        action: 'blog.tag.updated',
        entityType: 'BlogTag',
        entityId: id,
        request,
      });
      return tag;
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2002') {
        throw new ConflictException('A tag with this slug already exists');
      }
      throw error;
    }
  }

  async deleteTag(actorId: string, id: string, request?: Request): Promise<void> {
    const existing = await this.prisma.blogTag.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw new NotFoundException('Tag not found');
    await this.prisma.blogTag.delete({ where: { id } });
    await this.audit.record({
      actorId,
      action: 'blog.tag.deleted',
      entityType: 'BlogTag',
      entityId: id,
      request,
    });
  }

  // ------------------------------------------------------------------ Comments
  async createComment(
    actorId: string,
    postId: string,
    dto: CreateBlogCommentDto,
    request?: Request,
  ) {
    const post = await this.prisma.blogPost.findUnique({
      where: { id: postId },
      select: { id: true, status: true, slug: true },
    });
    if (!post || post.status !== PostStatus.PUBLISHED) {
      throw new NotFoundException('Article not found or not published');
    }

    if (dto.parentId) {
      const parent = await this.prisma.blogComment.findUnique({
        where: { id: dto.parentId },
        select: { id: true, postId: true, status: true, deletedAt: true },
      });
      if (!parent || parent.postId !== postId || parent.deletedAt) {
        throw new BadRequestException('Invalid parent comment');
      }
    }

    return await this.prisma.$transaction(async (tx) => {
      const comment = await tx.blogComment.create({
        data: {
          postId,
          authorId: actorId,
          parentId: dto.parentId ?? null,
          content: dto.content,
          status: CommentStatus.PENDING,
        },
        include: {
          author: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              avatarMediaId: true,
            },
          },
          replies: {
            select: { id: true, content: true, status: true, createdAt: true, updatedAt: true },
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      await this.audit.record(
        {
          actorId,
          action: 'blog.comment.created',
          entityType: 'BlogComment',
          entityId: comment.id,
          metadata: { postId, parentId: dto.parentId ?? null },
          request,
        },
        tx,
      );
      return comment;
    });
  }

  async listCommentsForPost(postId: string) {
    return this.prisma.blogComment.findMany({
      where: { postId, status: CommentStatus.APPROVED, deletedAt: null },
      orderBy: [{ createdAt: 'asc' }],
      include: {
        author: {
          select: { id: true, firstName: true, lastName: true, avatarMediaId: true },
        },
        replies: {
          where: { status: CommentStatus.APPROVED, deletedAt: null },
          select: {
            id: true,
            content: true,
            status: true,
            createdAt: true,
            updatedAt: true,
            author: {
              select: { id: true, firstName: true, lastName: true, avatarMediaId: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  async updateComment(
    actorId: string,
    commentId: string,
    dto: UpdateBlogCommentDto,
    request?: Request,
  ) {
    const comment = await this.prisma.blogComment.findUnique({
      where: { id: commentId },
      select: { id: true, authorId: true, deletedAt: true, status: true },
    });
    if (!comment || comment.deletedAt) throw new NotFoundException('Comment not found');
    if (comment.authorId !== actorId) {
      throw new ForbiddenException('You can only edit your own comments');
    }
    const updated = await this.prisma.blogComment.update({
      where: { id: commentId },
      data: { content: dto.content },
      include: {
        author: { select: { id: true, firstName: true, lastName: true, avatarMediaId: true } },
      },
    });
    await this.audit.record({
      actorId,
      action: 'blog.comment.updated',
      entityType: 'BlogComment',
      entityId: commentId,
      request,
    });
    return updated;
  }

  async deleteComment(actorId: string, commentId: string, request?: Request): Promise<void> {
    const comment = await this.prisma.blogComment.findUnique({
      where: { id: commentId },
      select: { id: true, authorId: true, deletedAt: true },
    });
    if (!comment || comment.deletedAt) throw new NotFoundException('Comment not found');
    if (comment.authorId !== actorId) {
      throw new ForbiddenException('You can only delete your own comments');
    }
    await this.prisma.blogComment.update({
      where: { id: commentId },
      data: { deletedAt: new Date(), status: CommentStatus.SPAM },
    });
    await this.audit.record({
      actorId,
      action: 'blog.comment.deleted',
      entityType: 'BlogComment',
      entityId: commentId,
      request,
    });
  }

  async reportComment(
    reporterId: string,
    commentId: string,
    dto: ReportBlogCommentDto,
    request?: Request,
  ) {
    const comment = await this.prisma.blogComment.findUnique({
      where: { id: commentId },
      select: { id: true, authorId: true },
    });
    if (!comment) throw new NotFoundException('Comment not found');
    if (comment.authorId === reporterId) {
      throw new BadRequestException('You cannot report your own comment');
    }
    try {
      const report = await this.prisma.blogCommentReport.create({
        data: {
          commentId,
          reporterId,
          reason: dto.reason,
          status: BlogCommentReportStatus.OPEN,
        },
        select: {
          id: true,
          commentId: true,
          reason: true,
          status: true,
          createdAt: true,
        },
      });
      await this.audit.record({
        actorId: reporterId,
        action: 'blog.comment.reported',
        entityType: 'BlogCommentReport',
        entityId: report.id,
        request,
      });
      return report;
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2002') {
        throw new ConflictException('You have already reported this comment');
      }
      throw error;
    }
  }

  async listCommentsAdmin(query: AdminListBlogCommentsDto) {
    const where: Prisma.BlogCommentWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.hasOpenReports === true) {
      where.reports = { some: { status: BlogCommentReportStatus.OPEN } };
    }

    const [total, comments] = await this.prisma.$transaction([
      this.prisma.blogComment.count({ where }),
      this.prisma.blogComment.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        skip: getPaginationSkip(query.page, query.limit),
        take: query.limit,
        include: {
          author: { select: { id: true, firstName: true, lastName: true, email: true } },
          post: { select: { id: true, title: true, slug: true } },
          reports: {
            where: { status: BlogCommentReportStatus.OPEN },
            select: { id: true, reason: true, status: true, createdAt: true },
          },
          _count: { select: { reports: true } },
        },
      }),
    ]);

    return {
      data: comments,
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async moderateComment(
    actorId: string,
    commentId: string,
    dto: ModerateBlogCommentDto,
    request?: Request,
  ) {
    const comment = await this.prisma.blogComment.findUnique({
      where: { id: commentId },
      select: { id: true, status: true, authorId: true },
    });
    if (!comment) throw new NotFoundException('Comment not found');
    const updated = await this.prisma.blogComment.update({
      where: { id: commentId },
      data: {
        status: dto.status,
        moderatedById: actorId,
        moderatedAt: new Date(),
        moderationNote: dto.note ?? null,
      },
      select: {
        id: true,
        status: true,
        moderatedById: true,
        moderatedAt: true,
        moderationNote: true,
        updatedAt: true,
      },
    });
    await this.audit.record({
      actorId,
      action: 'blog.comment.moderated',
      entityType: 'BlogComment',
      entityId: commentId,
      request,
    });
    return updated;
  }

  async listReportsAdmin() {
    return this.prisma.blogCommentReport.findMany({
      where: { status: BlogCommentReportStatus.OPEN },
      orderBy: [{ createdAt: 'desc' }],
      select: {
        id: true,
        commentId: true,
        reporterId: true,
        reason: true,
        status: true,
        createdAt: true,
        comment: { select: { id: true, content: true, postId: true, authorId: true } },
      },
    });
  }

  async reviewReport(
    actorId: string,
    reportId: string,
    dto: ReviewBlogCommentReportDto,
    request?: Request,
  ) {
    const report = await this.prisma.blogCommentReport.findUnique({
      where: { id: reportId },
      select: { id: true, status: true, commentId: true },
    });
    if (!report) throw new NotFoundException('Report not found');
    const updated = await this.prisma.blogCommentReport.update({
      where: { id: reportId },
      data: {
        status: dto.status,
        reviewedById: actorId,
        reviewedAt: new Date(),
        reviewNote: dto.note ?? null,
      },
      select: {
        id: true,
        status: true,
        reviewedById: true,
        reviewedAt: true,
        reviewNote: true,
        updatedAt: true,
      },
    });
    await this.audit.record({
      actorId,
      action: 'blog.comment.report.reviewed',
      entityType: 'BlogCommentReport',
      entityId: reportId,
      request,
    });
    return updated;
  }

  // ------------------------------------------------------------------ Analytics
  async analytics(query: BlogAnalyticsQueryDto) {
    const where: Prisma.BlogPostWhereInput = {};
    if (query.postId) where.id = query.postId;

    const posts = await this.prisma.blogPost.findMany({
      where: { ...where, status: PostStatus.PUBLISHED, deletedAt: null },
      orderBy: [{ viewCount: 'desc' }, { publishedAt: 'desc' }],
      take: query.limit,
      select: {
        id: true,
        title: true,
        slug: true,
        viewCount: true,
        publishedAt: true,
        createdAt: true,
        category: { select: { id: true, name: true } },
        _count: { select: { comments: true } },
      },
    });

    const totalViews = await this.prisma.blogPost.aggregate({
      where,
      _sum: { viewCount: true },
    });

    return {
      posts,
      totalViews: totalViews._sum.viewCount ?? 0,
      totalPosts: posts.length,
    };
  }

  // ------------------------------------------------------------------ Helpers
  private async assertMediaIds(mediaIds: (string | undefined | null)[]): Promise<void> {
    const ids = mediaIds.filter((id): id is string => Boolean(id));
    if (ids.length === 0) return;
    const found = await this.prisma.mediaAsset.findMany({
      where: { id: { in: ids }, deletedAt: null },
      select: { id: true },
    });
    if (found.length !== ids.length) {
      throw new BadRequestException('One or more media assets are invalid or deleted');
    }
  }

  private async syncTags(tx: Prisma.TransactionClient, postId: string, tagIds: string[]) {
    await tx.blogPostTag.deleteMany({ where: { postId } });
    if (tagIds.length) {
      await tx.blogPostTag.createMany({
        data: tagIds.map((tagId) => ({ postId, tagId })),
        skipDuplicates: true,
      });
    }
  }

  private async syncInlineMedia(tx: Prisma.TransactionClient, postId: string, mediaIds: string[]) {
    await tx.blogPostMedia.deleteMany({ where: { postId } });
    if (mediaIds.length) {
      await tx.blogPostMedia.createMany({
        data: mediaIds.map((mediaAssetId, index) => ({
          postId,
          mediaAssetId,
          sortOrder: index,
        })),
        skipDuplicates: true,
      });
    }
  }

  private async getAdminInTransaction(
    tx: Prisma.TransactionClient,
    id: string,
  ): Promise<PostWithRelations> {
    const post = await tx.blogPost.findUnique({
      where: { id },
      include: {
        category: { select: { id: true, name: true, slug: true, isActive: true } },
        coverMedia: {
          select: {
            id: true,
            mimeType: true,
            publicUrl: true,
            objectKey: true,
            altText: true,
            width: true,
            height: true,
          },
        },
        tags: {
          include: { tag: { select: { id: true, name: true, slug: true } } },
          orderBy: { tag: { name: 'asc' } },
        },
        inlineMedia: {
          include: {
            mediaAsset: {
              select: {
                id: true,
                mimeType: true,
                publicUrl: true,
                objectKey: true,
                altText: true,
                width: true,
                height: true,
              },
            },
          },
          orderBy: { sortOrder: 'asc' },
        },
        _count: { select: { comments: true } },
      },
    });
    if (!post) throw new NotFoundException('Article not found');
    return post;
  }
}
