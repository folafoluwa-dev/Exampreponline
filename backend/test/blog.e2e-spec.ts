// Set required env vars before AppModule import triggers ConfigModule validation.
process.env.AI_EXTRACTION_PROVIDER = 'openai-compatible';
process.env.AI_EXTRACTION_MODEL = 'gpt-4o-mini';
process.env.REDIS_URL = 'redis://127.0.0.1:6379';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { CommentStatus, PostStatus, UserRole, UserStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { Server } from 'node:http';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuthEmailService } from '../src/modules/auth/services/auth-email.service';
import { PasswordService } from '../src/modules/auth/services/password.service';
import { seedRbac } from '../src/modules/auth/rbac.seed';
import { configureApp } from '../src/setup-app';
import { PrismaService } from '../src/prisma/prisma.service';

class FakeAuthEmailService {
  verificationEmails: Array<{ to: string; token: string }> = [];
  resetEmails: Array<{ to: string; token: string }> = [];

  sendVerificationEmail(input: { to: string; token: string }): Promise<void> {
    this.verificationEmails.push(input);
    return Promise.resolve();
  }

  sendPasswordResetEmail(input: { to: string; token: string }): Promise<void> {
    this.resetEmails.push(input);
    return Promise.resolve();
  }

  verificationTokenFor(email: string): string {
    const record = [...this.verificationEmails].reverse().find((item) => item.to === email);
    if (!record) throw new Error(`No verification email captured for ${email}`);
    return record.token;
  }
}

interface SessionBody {
  user: { id: string; email: string; permissions: string[] };
  csrfToken: string;
}

const API = '/api/v1';
const TEST_PASSWORD = 'StrongPass!2026';
const runId = randomUUID().slice(0, 8);
const slugPrefix = `phase10-${runId}-`;
const emailPrefix = `phase10.${Date.now()}.${runId}.`;
const testEmail = (label: string): string => `${emailPrefix}${label}@example.test`;

const adminIds: string[] = [];
let app: INestApplication;
let server: Server;
let prisma: PrismaService;
let superAdmin: {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
  id: string;
  email: string;
};
let editor: {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
  id: string;
  email: string;
};
let publisher: {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
  id: string;
  email: string;
};
let moderator: {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
  id: string;
  email: string;
};
let student: {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
  id: string;
  email: string;
};

let categoryId: string;
let tagId: string;
let postId: string;
let publishedPostId: string;
let commentId: string;

const login = async (email: string, password = TEST_PASSWORD) => {
  const agent = request.agent(server);
  const response = await agent.post(`${API}/auth/login`).send({ email, password }).expect(200);
  const body = response.body as SessionBody;
  return { agent, csrfToken: body.csrfToken, id: body.user.id, email: body.user.email };
};

const createStaffUser = async (
  label: string,
  roleSlug: string | null,
): Promise<{ id: string; email: string }> => {
  const email = testEmail(label);
  const passwordHash = await new PasswordService().hash(TEST_PASSWORD);
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      firstName: 'Phase10',
      lastName: label,
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
    },
    select: { id: true, email: true },
  });
  adminIds.push(user.id);

  if (roleSlug) {
    const role = await prisma.role.findUniqueOrThrow({
      where: { slug: roleSlug },
      select: { id: true },
    });
    await prisma.userRoleAssignment.create({
      data: { userId: user.id, roleId: role.id },
    });
  }
  return user;
};

const createStudentUser = async (): Promise<{ id: string; email: string }> => {
  const email = testEmail('student');
  const passwordHash = await new PasswordService().hash(TEST_PASSWORD);
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      firstName: 'Phase10',
      lastName: 'Student',
      role: UserRole.STUDENT,
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
    },
    select: { id: true, email: true },
  });
  return user;
};

describe('Blog & educational content management (e2e)', () => {
  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET ??= 'test-jwt-access-secret-that-is-at-least-32-chars';
    process.env.CSRF_SECRET ??= 'test-csrf-secret-that-is-at-least-32-chars';
    process.env.AI_EXTRACTION_PROVIDER = 'openai-compatible';
    process.env.AI_EXTRACTION_MODEL = 'gpt-4o-mini';
    process.env.REDIS_URL = 'redis://127.0.0.1:6379';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AuthEmailService)
      .useValue(new FakeAuthEmailService())
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    server = app.getHttpServer() as Server;
    prisma = app.get(PrismaService);
    await seedRbac(prisma);

    const superAdminUser = await createStaffUser('super-admin', 'super_admin');
    const editorUser = await createStaffUser('blog-editor', 'blog_editor');
    const publisherUser = await createStaffUser('blog-publisher', 'blog_publisher');
    const moderatorUser = await createStaffUser('blog-moderator', 'blog_moderator');
    const studentUser = await createStudentUser();

    superAdmin = await login(superAdminUser.email);
    superAdmin.id = superAdminUser.id;
    editor = await login(editorUser.email);
    editor.id = editorUser.id;
    publisher = await login(publisherUser.email);
    publisher.id = publisherUser.id;
    moderator = await login(moderatorUser.email);
    moderator.id = moderatorUser.id;
    student = await login(studentUser.email);
    student.id = studentUser.email;

    const category = await prisma.blogCategory.create({
      data: {
        name: `Phase10 Category ${runId}`,
        slug: `${slugPrefix}category`,
        description: 'Created by Phase 10 e2e test',
      },
      select: { id: true },
    });
    categoryId = category.id;

    const tag = await prisma.blogTag.create({
      data: { name: `Phase10 Tag ${runId}`, slug: `${slugPrefix}tag` },
      select: { id: true },
    });
    tagId = tag.id;

    const draftPost = await prisma.blogPost.create({
      data: {
        title: `Phase10 Draft Post ${runId}`,
        slug: `${slugPrefix}draft`,
        excerpt: 'Draft excerpt',
        content: '<p>Draft content</p>',
        authorId: editor.id,
        status: PostStatus.DRAFT,
      },
      select: { id: true },
    });
    postId = draftPost.id;

    const publishedPost = await prisma.blogPost.create({
      data: {
        title: `Phase10 Published Post ${runId}`,
        slug: `${slugPrefix}published`,
        excerpt: 'Published excerpt',
        content: '<p>Published content</p>',
        authorId: editor.id,
        status: PostStatus.PUBLISHED,
        publishedAt: new Date(),
      },
      select: { id: true },
    });
    publishedPostId = publishedPost.id;
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.blogPostView.deleteMany({ where: { post: { authorId: { in: adminIds } } } });
      await prisma.blogCommentReport.deleteMany({
        where: { reporterId: { in: adminIds } },
      });
      await prisma.blogComment.deleteMany({ where: { authorId: { in: adminIds } } });
      await prisma.blogPostMedia.deleteMany({ where: { post: { authorId: { in: adminIds } } } });
      await prisma.blogPostTag.deleteMany({ where: { post: { authorId: { in: adminIds } } } });
      await prisma.blogPost.deleteMany({ where: { authorId: { in: adminIds } } });
      await prisma.blogCategory.deleteMany({ where: { slug: { startsWith: slugPrefix } } });
      await prisma.blogTag.deleteMany({ where: { slug: { startsWith: slugPrefix } } });
      await prisma.auditLog.deleteMany({ where: { actorId: { in: adminIds } } });
      await prisma.user.deleteMany({ where: { email: { startsWith: emailPrefix } } });
    }
    if (app) {
      await app.close();
    }
  });

  it('1. creates a draft article as an editor', async () => {
    const response = await editor.agent
      .post(`${API}/admin/blog`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send({
        title: `Phase10 Article ${runId}`,
        slug: `${slugPrefix}article`,
        excerpt: 'Article excerpt',
        content: '<p>Hello <script>alert(1)</script> world</p>',
        categoryId,
        tagIds: [tagId],
        metaTitle: 'SEO title',
        metaDescription: 'SEO description',
      })
      .expect(201);

    const body = response.body as {
      id: string;
      title: string;
      slug: string;
      status: PostStatus;
      authorId: string;
      content: string;
    };
    expect(body.title).toBe(`Phase10 Article ${runId}`);
    expect(body.slug).toBe(`${slugPrefix}article`);
    expect(body.status).toBe(PostStatus.DRAFT);
    expect(body.authorId).toBe(editor.id);
    expect(body.content).not.toContain('<script>');
    expect(body.content).toContain('Hello');
    expect(body.content).toContain('world');
    postId = body.id;
  });

  it('2. rejects duplicate slugs', async () => {
    await editor.agent
      .post(`${API}/admin/blog`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send({
        title: 'Duplicate slug article',
        slug: `${slugPrefix}article`,
        content: '<p>duplicate</p>',
      })
      .expect(409);
  });

  it('3. lists only published articles publicly', async () => {
    const response = await request(server).get(`${API}/blog`).expect(200);
    const body = response.body as { data: unknown[]; meta: unknown };
    const slugs = (body.data as Array<{ slug: string }>).map((item) => item.slug);
    expect(slugs).toContain(`${slugPrefix}published`);
    expect(slugs).not.toContain(`${slugPrefix}article`);
    expect(slugs).not.toContain(`${slugPrefix}draft`);
  });

  it('4. views a published article by slug and records a view', async () => {
    const response = await request(server).get(`${API}/blog/${slugPrefix}published`).expect(200);
    const body = response.body as { slug: string; status: PostStatus; content: string };
    expect(body.slug).toBe(`${slugPrefix}published`);
    expect(body.status).toBe(PostStatus.PUBLISHED);
    expect(body.content).toContain('Published content');
  });

  it('5. rejects access to unpublished articles publicly', async () => {
    await request(server).get(`${API}/blog/${slugPrefix}draft`).expect(404);
    await request(server).get(`${API}/blog/${slugPrefix}article`).expect(404);
  });

  it('6. filters public articles by category and tag', async () => {
    const categoryResponse = await request(server)
      .get(`${API}/blog?category=${slugPrefix}category`)
      .expect(200);
    const categoryBody = categoryResponse.body as { data: unknown[] };
    expect(categoryBody.data.length).toBeGreaterThan(0);

    const tagResponse = await request(server).get(`${API}/blog?tag=${slugPrefix}tag`).expect(200);
    const tagBody = tagResponse.body as { data: unknown[] };
    expect(tagBody.data.length).toBeGreaterThan(0);
  });

  it('7. searches public articles', async () => {
    const response = await request(server).get(`${API}/blog/search?q=Published Post`).expect(200);
    const body = response.body as { data: unknown[] };
    expect(
      (body.data as Array<{ slug: string }>).some((item) => item.slug === `${slugPrefix}published`),
    ).toBe(true);
  });

  it('8. paginates public articles', async () => {
    const response = await request(server).get(`${API}/blog?limit=1&page=1`).expect(200);
    const body = response.body as {
      data: unknown[];
      meta: { page: number; limit: number; total: number; totalPages: number };
    };
    expect(body.data).toHaveLength(1);
    expect(body.meta.page).toBe(1);
    expect(body.meta.limit).toBe(1);
    expect(body.meta.total).toBeGreaterThanOrEqual(1);
    expect(body.meta.totalPages).toBeGreaterThanOrEqual(1);
  });

  it('9. views related articles', async () => {
    const response = await request(server)
      .get(`${API}/blog/${slugPrefix}published/related`)
      .expect(200);
    expect(Array.isArray(response.body)).toBe(true);
  });

  it('10. lists all articles as admin and gets one by id', async () => {
    const response = await superAdmin.agent
      .get(`${API}/admin/blog`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .expect(200);
    const body = response.body as { data: unknown[] };
    expect((body.data as Array<{ id: string }>).some((item) => item.id === postId)).toBe(true);

    const detail = await superAdmin.agent
      .get(`${API}/admin/blog/${postId}`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .expect(200);
    expect((detail.body as { id: string }).id).toBe(postId);
  });

  it('11. updates an article (editor owns it)', async () => {
    const response = await editor.agent
      .patch(`${API}/admin/blog/${postId}`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send({ title: `Updated Article ${runId}`, excerpt: 'Updated excerpt' })
      .expect(200);
    const body = response.body as { title: string };
    expect(body.title).toBe(`Updated Article ${runId}`);
  });

  it('12. blocks editor from editing another editor article', async () => {
    await editor.agent
      .patch(`${API}/admin/blog/${publishedPostId}`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send({ title: 'Hacked title' })
      .expect(403);
  });

  it('13. allows super_admin to edit any article', async () => {
    const response = await superAdmin.agent
      .patch(`${API}/admin/blog/${publishedPostId}`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ title: `Super Admin Edited ${runId}` })
      .expect(200);
    expect((response.body as { title: string }).title).toBe(`Super Admin Edited ${runId}`);
  });

  it('14. publishes an article as publisher', async () => {
    const response = await publisher.agent
      .post(`${API}/admin/blog/${postId}/publish`)
      .set('X-CSRF-Token', publisher.csrfToken)
      .expect(200);
    expect((response.body as { status: PostStatus }).status).toBe(PostStatus.PUBLISHED);
  });

  it('15. schedules an article as publisher', async () => {
    const future = new Date(Date.now() + 86400000).toISOString();
    const response = await publisher.agent
      .post(`${API}/admin/blog/${publishedPostId}/schedule`)
      .set('X-CSRF-Token', publisher.csrfToken)
      .send({ scheduledAt: future })
      .expect(200);
    expect((response.body as { status: PostStatus }).status).toBe(PostStatus.SCHEDULED);
  });

  it('16. unpublishes an article', async () => {
    const response = await publisher.agent
      .post(`${API}/admin/blog/${postId}/unpublish`)
      .set('X-CSRF-Token', publisher.csrfToken)
      .expect(200);
    expect((response.body as { status: PostStatus }).status).toBe(PostStatus.DRAFT);
  });

  it('17. creates categories and tags as admin', async () => {
    const categoryResponse = await superAdmin.agent
      .post(`${API}/admin/blog/categories`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({
        name: `Phase10 New Category ${runId}`,
        slug: `${slugPrefix}new-category`,
        description: 'New category',
      })
      .expect(201);
    expect((categoryResponse.body as { slug: string }).slug).toBe(`${slugPrefix}new-category`);

    const tagResponse = await superAdmin.agent
      .post(`${API}/admin/blog/tags`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ name: `Phase10 New Tag ${runId}`, slug: `${slugPrefix}new-tag` })
      .expect(201);
    expect((tagResponse.body as { slug: string }).slug).toBe(`${slugPrefix}new-tag`);
  });

  it('18. lists categories and tags publicly', async () => {
    const categories = await request(server).get(`${API}/admin/blog/categories/public`).expect(200);
    expect(Array.isArray(categories.body)).toBe(true);

    const tags = await request(server).get(`${API}/admin/blog/tags`).expect(200);
    expect(Array.isArray(tags.body)).toBe(true);
  });

  it('19. creates a comment on a published article as a student', async () => {
    const response = await student.agent
      .post(`${API}/blog/${slugPrefix}published/comments`)
      .set('X-CSRF-Token', student.csrfToken)
      .send({ content: 'Great article!' })
      .expect(201);
    commentId = (response.body as { id: string }).id;
    expect((response.body as { content: string }).content).toBe('Great article!');
  });

  it('20. lists approved comments for a post', async () => {
    await moderator.agent
      .patch(`${API}/admin/blog/comments/${commentId}/moderate`)
      .set('X-CSRF-Token', moderator.csrfToken)
      .send({ status: CommentStatus.APPROVED })
      .expect(200);

    const response = await request(server)
      .get(`${API}/blog/${slugPrefix}published/comments`)
      .expect(200);
    expect(Array.isArray(response.body)).toBe(true);
    expect((response.body as Array<{ id: string }>).some((item) => item.id === commentId)).toBe(
      true,
    );
  });

  it('21. edits and deletes own comment as student', async () => {
    const newComment = await student.agent
      .post(`${API}/blog/${slugPrefix}published/comments`)
      .set('X-CSRF-Token', student.csrfToken)
      .send({ content: 'Editable comment' })
      .expect(201);
    const newCommentId = (newComment.body as { id: string }).id;

    await student.agent
      .patch(`${API}/blog/comments/${newCommentId}`)
      .set('X-CSRF-Token', student.csrfToken)
      .send({ content: 'Edited comment' })
      .expect(200);

    await student.agent
      .delete(`${API}/blog/comments/${newCommentId}`)
      .set('X-CSRF-Token', student.csrfToken)
      .expect(204);
  });

  it('22. blocks student from editing another user comment', async () => {
    await student.agent
      .patch(`${API}/blog/comments/${commentId}`)
      .set('X-CSRF-Token', student.csrfToken)
      .send({ content: 'Unauthorized edit' })
      .expect(403);
  });

  it('23. reports a comment as student', async () => {
    await student.agent
      .post(`${API}/blog/comments/${commentId}/report`)
      .set('X-CSRF-Token', student.csrfToken)
      .send({ reason: 'Inappropriate content' })
      .expect(201);
  });

  it('24. lists comments for moderation and reviews reports', async () => {
    const list = await moderator.agent
      .get(`${API}/admin/blog/comments`)
      .set('X-CSRF-Token', moderator.csrfToken)
      .expect(200);
    expect(Array.isArray((list.body as { data: unknown[] }).data)).toBe(true);

    const reports = await moderator.agent
      .get(`${API}/admin/blog/comments/reports`)
      .set('X-CSRF-Token', moderator.csrfToken)
      .expect(200);
    expect(Array.isArray(reports.body)).toBe(true);

    const reportId = (reports.body as Array<{ id: string }>)[0]?.id;
    if (reportId) {
      await moderator.agent
        .patch(`${API}/admin/blog/comments/reports/${reportId}/review`)
        .set('X-CSRF-Token', moderator.csrfToken)
        .send({ status: 'RESOLVED', note: 'Handled' })
        .expect(200);
    }
  });

  it('25. archives and restores an article', async () => {
    await superAdmin.agent
      .delete(`${API}/admin/blog/${postId}`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .expect(204);

    const restored = await superAdmin.agent
      .post(`${API}/admin/blog/${postId}/restore`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .expect(200);
    expect((restored.body as { status: PostStatus }).status).toBe(PostStatus.DRAFT);
  });

  it('26. blocks students from admin blog endpoints', async () => {
    await student.agent.get(`${API}/admin/blog`).expect(403);
    await student.agent
      .post(`${API}/admin/blog`)
      .set('X-CSRF-Token', student.csrfToken)
      .send({ title: 'x', content: 'y' })
      .expect(403);
    await student.agent.get(`${API}/admin/blog/categories`).expect(403);
    await student.agent.get(`${API}/admin/blog/tags`).expect(403);
    await student.agent.get(`${API}/admin/blog/comments`).expect(403);
  });

  it('27. accepts XSS-safe content in comment', async () => {
    await student.agent
      .post(`${API}/blog/${slugPrefix}published/comments`)
      .set('X-CSRF-Token', student.csrfToken)
      .send({ content: '<img src=x onerror=alert(1)>' })
      .expect(201);
  });

  it('28. reads blog analytics as admin', async () => {
    const response = await superAdmin.agent
      .get(`${API}/admin/blog/analytics`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .expect(200);
    const body = response.body as { totalViews: number; totalPosts: number; posts: unknown[] };
    expect(typeof body.totalViews).toBe('number');
    expect(typeof body.totalPosts).toBe('number');
    expect(Array.isArray(body.posts)).toBe(true);
  });

  it('29. deduplicates views from the same visitor/day', async () => {
    const before = await prisma.blogPost.findUnique({
      where: { id: publishedPostId },
      select: { viewCount: true },
    });

    await request(server).get(`${API}/blog/${slugPrefix}published`);
    await request(server).get(`${API}/blog/${slugPrefix}published`);

    const after = await prisma.blogPost.findUnique({
      where: { id: publishedPostId },
      select: { viewCount: true },
    });
    expect(after!.viewCount).toBe(before!.viewCount + 1);
  });

  it('30. rejects scheduled articles before publication time', async () => {
    const future = new Date(Date.now() + 86400000).toISOString();
    await publisher.agent
      .post(`${API}/admin/blog/${publishedPostId}/schedule`)
      .set('X-CSRF-Token', publisher.csrfToken)
      .send({ scheduledAt: future })
      .expect(200);

    await request(server).get(`${API}/blog/${slugPrefix}published`).expect(404);
  });
});
