import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  AttemptMode,
  AttemptStatus,
  QuestionDifficulty,
  QuestionSource,
  QuestionStatus,
  QuestionType,
  StorageProvider,
  UserRole,
  UserStatus,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { mkdir, rm } from 'node:fs/promises';
import { Server } from 'node:http';
import path from 'node:path';
import request from 'supertest';
import type { Response } from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/setup-app';
import { PrismaService } from '../src/prisma/prisma.service';
import { AuthEmailService } from '../src/modules/auth/services/auth-email.service';
import { PasswordService } from '../src/modules/auth/services/password.service';
import { seedRbac } from '../src/modules/auth/rbac.seed';
import { seedExaminationTypes } from '../src/modules/examination-types/examination-types.seed';

interface SessionBody {
  user: { id: string; email: string };
  csrfToken: string;
}

interface ExaminationTypeView {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
}

interface SubjectView {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  examinationTypes: ExaminationTypeView[];
}

interface TopicView {
  id: string;
  subjectId: string;
  name: string;
  slug: string;
  isActive: boolean;
}

interface SubtopicView {
  id: string;
  topicId: string;
  name: string;
  slug: string;
  isActive: boolean;
}

interface MediaView {
  id: string;
  mimeType: string;
  sizeBytes: number;
  storageProvider: StorageProvider;
  publicUrl: string | null;
  objectKey: string;
  uploadedById: string;
}

interface MediaReference {
  id: string;
  mimeType: string;
  url: string;
}

interface QuestionOptionView {
  id: string;
  label: string;
  content: string;
  isCorrect?: boolean;
  imageMediaId: string | null;
  imageMedia?: MediaReference | null;
}

interface ExplanationView {
  id: string;
  questionId: string;
  content: string;
  imageMediaId: string | null;
  imageMedia?: MediaReference | null;
}

interface QuestionAdminView {
  id: string;
  publicationStatus: QuestionStatus;
  questionType: QuestionType;
  difficulty: QuestionDifficulty;
  stem: string;
  version: number;
  createdById: string;
  reviewedById: string | null;
  publishedById: string | null;
  imageMediaId: string | null;
  imageMedia: MediaReference | null;
  options: QuestionOptionView[];
  explanation: ExplanationView | null;
}

interface QuestionPublicView {
  id: string;
  stem: string;
  difficulty: QuestionDifficulty;
  examinationYear: number | null;
  imageMedia: MediaReference | null;
  options: QuestionOptionView[];
}

interface Paginated<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

interface BulkCreateResult {
  count: number;
  items: QuestionAdminView[];
}

interface ErrorBody {
  message: string | string[];
  statusCode: number;
}

type Agent = ReturnType<typeof request.agent>;

interface AdminSession {
  agent: Agent;
  csrfToken: string;
  id: string;
  email: string;
}

jest.setTimeout(180_000);

const API = '/api/v1';
const TEST_PASSWORD = 'StrongPass!2026';
const PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2Z7sAAAAASUVORK5CYII=',
  'base64',
);

function expectNoAnswerLeak(payload: unknown, secretExplanation?: string): void {
  const serialized = JSON.stringify(payload);
  expect(serialized).not.toContain('"isCorrect"');
  if (secretExplanation) {
    expect(serialized).not.toContain(secretExplanation);
  }
}

describe('Academic catalogue and question bank (e2e)', () => {
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;
  const runId = randomUUID().slice(0, 8);
  const slugPrefix = `phase4-${runId}-`;
  const emailPrefix = `phase4.${Date.now()}.${runId}.`;
  const mediaRoot = `storage/media-e2e-${runId}`;
  const testEmail = (label: string): string => `${emailPrefix}${label}@example.test`;

  const adminIds: string[] = [];
  let superAdmin: AdminSession;
  let editor: AdminSession;
  let student: AdminSession;
  let studentId: string;

  let examTypeA: ExaminationTypeView;
  let examTypeB: ExaminationTypeView;
  let subjectId: string;
  let topicId: string;
  let subtopicId: string;

  let questionId: string;
  let rejectedQuestionId: string;
  let archivedDeletedQuestionId: string;
  let mediaId: string;
  let bulkIds: string[] = [];
  let bulkSearchStem: string;
  let explanationSecret: string;
  let frozenStem: string;

  const login = async (email: string, password = TEST_PASSWORD): Promise<AdminSession> => {
    const agent = request.agent(server);
    const response = await agent.post(`${API}/auth/login`).send({ email, password }).expect(200);
    const body = response.body as SessionBody;
    return {
      agent,
      csrfToken: body.csrfToken,
      id: body.user.id,
      email: body.user.email,
    };
  };

  const createAdmin = async (
    label: string,
    roleSlug: string | null,
  ): Promise<{ id: string; email: string }> => {
    const email = testEmail(label);
    const passwordHash = await new PasswordService().hash(TEST_PASSWORD);
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        firstName: 'Phase4',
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

  const createStudent = async (): Promise<{ id: string; email: string }> => {
    const email = testEmail('student');
    const passwordHash = await new PasswordService().hash(TEST_PASSWORD);
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        firstName: 'Phase4',
        lastName: 'Student',
        role: UserRole.STUDENT,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
      },
      select: { id: true, email: true },
    });
    return user;
  };

  const validSingleChoicePayload = (
    overrides: Record<string, unknown> = {},
  ): Record<string, unknown> => ({
    examinationTypeId: examTypeA.id,
    subjectId,
    topicId,
    subtopicId,
    stem: `Phase4 question ${runId} ${randomUUID().slice(0, 6)}: solve 2x + 3 = 7`,
    difficulty: QuestionDifficulty.MEDIUM,
    questionType: QuestionType.SINGLE_CHOICE,
    source: QuestionSource.PAST_PAPER,
    sourceReference: 'Phase4 2024 Paper 1 Question 12',
    examinationYear: 2024,
    options: [
      { label: 'A', content: 'x = 1', isCorrect: false },
      { label: 'B', content: 'x = 2', isCorrect: true },
      { label: 'C', content: 'x = 3', isCorrect: false },
    ],
    ...overrides,
  });

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET ??= 'test-jwt-access-secret-that-is-at-least-32-chars';
    process.env.CSRF_SECRET ??= 'test-csrf-secret-that-is-at-least-32-chars';
    process.env.MEDIA_STORAGE_ROOT = mediaRoot;
    process.env.MEDIA_MAX_UPLOAD_BYTES = '4096';
    await mkdir(path.resolve(process.cwd(), mediaRoot), { recursive: true });

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AuthEmailService)
      .useValue({
        sendVerificationEmail: () => Promise.resolve(),
        sendPasswordResetEmail: () => Promise.resolve(),
      })
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    server = app.getHttpServer() as Server;
    prisma = app.get(PrismaService);
    await seedRbac(prisma);
    await seedExaminationTypes(prisma);

    const superAdminUser = await createAdmin('super-admin', 'super_admin');
    const editorUser = await createAdmin('question-editor', 'question_editor');
    await createAdmin('no-permissions', null);
    const studentUser = await createStudent();
    studentId = studentUser.id;

    superAdmin = await login(superAdminUser.email);
    superAdmin.id = superAdminUser.id;
    editor = await login(editorUser.email);
    editor.id = editorUser.id;
    student = await login(studentUser.email);
    student.id = studentUser.id;
  });

  afterAll(async () => {
    if (prisma) {
      if (adminIds.length > 0) {
        await prisma.question.deleteMany({
          where: { createdById: { in: adminIds } },
        });
        await prisma.auditLog.deleteMany({
          where: { actorId: { in: adminIds } },
        });
        await prisma.mediaAsset.deleteMany({
          where: { uploadedById: { in: adminIds } },
        });
      }
      await prisma.subject.deleteMany({
        where: { slug: { startsWith: slugPrefix } },
      });
      await prisma.examinationType.deleteMany({
        where: { slug: { startsWith: slugPrefix } },
      });
      await prisma.user.deleteMany({
        where: { email: { startsWith: emailPrefix } },
      });
    }
    if (app) {
      await app.close();
    }
    await rm(path.resolve(process.cwd(), mediaRoot), {
      recursive: true,
      force: true,
    });
  });

  it('1. lets authorized admins CRUD examination types, subjects, topics and subtopics', async () => {
    const createExamResponse = await superAdmin.agent
      .post(`${API}/examination-types`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({
        name: `Phase4 Exam A ${runId}`,
        slug: `${slugPrefix}exam-a`,
        description: 'Created by Phase 4 e2e test',
        sortOrder: 10,
      })
      .expect(201);
    examTypeA = createExamResponse.body as ExaminationTypeView;
    expect(examTypeA.slug).toBe(`${slugPrefix}exam-a`);

    const updateExamResponse = await superAdmin.agent
      .patch(`${API}/examination-types/${examTypeA.id}`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ name: `Phase4 Exam A Updated ${runId}` })
      .expect(200);
    expect((updateExamResponse.body as ExaminationTypeView).name).toContain('Updated');

    const examBResponse = await superAdmin.agent
      .post(`${API}/examination-types`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ name: `Phase4 Exam B ${runId}`, slug: `${slugPrefix}exam-b` })
      .expect(201);
    examTypeB = examBResponse.body as ExaminationTypeView;

    const tempExamResponse = await superAdmin.agent
      .post(`${API}/examination-types`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ name: `Phase4 Temp Exam ${runId}`, slug: `${slugPrefix}exam-temp` })
      .expect(201);
    const tempExamId = (tempExamResponse.body as ExaminationTypeView).id;

    await superAdmin.agent
      .delete(`${API}/examination-types/${tempExamId}`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .expect(204);
    await request(server).get(`${API}/examination-types/${tempExamId}`).expect(404);
    const inactiveExam = await superAdmin.agent
      .get(`${API}/examination-types/admin/${tempExamId}`)
      .expect(200);
    expect((inactiveExam.body as ExaminationTypeView).isActive).toBe(false);

    const createSubjectResponse = await superAdmin.agent
      .post(`${API}/subjects`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({
        name: `Phase4 Mathematics ${runId}`,
        slug: `${slugPrefix}mathematics`,
        examinationTypeIds: [examTypeA.id],
      })
      .expect(201);
    const subject = createSubjectResponse.body as SubjectView;
    subjectId = subject.id;
    expect(subject.examinationTypes.map((item) => item.id)).toContain(examTypeA.id);

    await superAdmin.agent
      .patch(`${API}/subjects/${subjectId}`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ description: 'Updated subject description' })
      .expect(200);

    await superAdmin.agent
      .post(`${API}/subjects/${subjectId}/examination-types`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ examinationTypeId: examTypeB.id })
      .expect(201);
    const linkedB = await superAdmin.agent.get(`${API}/subjects/admin/${subjectId}`).expect(200);
    expect((linkedB.body as SubjectView).examinationTypes.map((item) => item.id).sort()).toEqual(
      [examTypeA.id, examTypeB.id].sort(),
    );

    await superAdmin.agent
      .delete(`${API}/subjects/${subjectId}/examination-types/${examTypeB.id}`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .expect(204);
    const unlinkedB = await superAdmin.agent.get(`${API}/subjects/admin/${subjectId}`).expect(200);
    expect((unlinkedB.body as SubjectView).examinationTypes.map((item) => item.id)).toEqual([
      examTypeA.id,
    ]);

    const tempSubjectResponse = await superAdmin.agent
      .post(`${API}/subjects`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ name: `Phase4 Temp Subject ${runId}`, slug: `${slugPrefix}temp-subject` })
      .expect(201);
    const tempSubjectId = (tempSubjectResponse.body as SubjectView).id;
    await superAdmin.agent
      .delete(`${API}/subjects/${tempSubjectId}`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .expect(204);
    await request(server).get(`${API}/subjects/${tempSubjectId}`).expect(404);
    const inactiveSubject = await superAdmin.agent
      .get(`${API}/subjects/admin/${tempSubjectId}`)
      .expect(200);
    expect((inactiveSubject.body as SubjectView).isActive).toBe(false);

    const topicResponse = await superAdmin.agent
      .post(`${API}/topics`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({
        subjectId,
        name: `Phase4 Algebra ${runId}`,
        slug: `${slugPrefix}algebra`,
        sortOrder: 1,
      })
      .expect(201);
    const topic = topicResponse.body as TopicView;
    topicId = topic.id;

    await superAdmin.agent
      .patch(`${API}/topics/${topicId}`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ description: 'Updated topic description' })
      .expect(200);

    const subtopicResponse = await superAdmin.agent
      .post(`${API}/subtopics`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({
        topicId,
        name: `Phase4 Linear Equations ${runId}`,
        slug: `${slugPrefix}linear-equations`,
        sortOrder: 2,
      })
      .expect(201);
    const subtopic = subtopicResponse.body as SubtopicView;
    subtopicId = subtopic.id;

    await superAdmin.agent
      .patch(`${API}/subtopics/${subtopicId}`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ sortOrder: 5 })
      .expect(200);

    const tempTopicResponse = await superAdmin.agent
      .post(`${API}/topics`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ subjectId, name: `Phase4 Temp Topic ${runId}`, slug: `${slugPrefix}topic-temp` })
      .expect(201);
    const tempTopicId = (tempTopicResponse.body as TopicView).id;
    await superAdmin.agent
      .delete(`${API}/topics/${tempTopicId}`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .expect(204);
    await request(server).get(`${API}/topics/${tempTopicId}`).expect(404);
    const inactiveTopic = await superAdmin.agent
      .get(`${API}/topics/admin/${tempTopicId}`)
      .expect(200);
    expect((inactiveTopic.body as TopicView).isActive).toBe(false);

    const tempSubtopicResponse = await superAdmin.agent
      .post(`${API}/subtopics`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({
        topicId,
        name: `Phase4 Temp Subtopic ${runId}`,
        slug: `${slugPrefix}subtopic-temp`,
      })
      .expect(201);
    const tempSubtopicId = (tempSubtopicResponse.body as SubtopicView).id;
    await superAdmin.agent
      .delete(`${API}/subtopics/${tempSubtopicId}`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .expect(204);
    await request(server).get(`${API}/subtopics/${tempSubtopicId}`).expect(404);
    const inactiveSubtopic = await superAdmin.agent
      .get(`${API}/subtopics/admin/${tempSubtopicId}`)
      .expect(200);
    expect((inactiveSubtopic.body as SubtopicView).isActive).toBe(false);

    const adminLists = await Promise.all([
      superAdmin.agent.get(`${API}/examination-types/admin`).expect(200),
      superAdmin.agent.get(`${API}/subjects/admin`).expect(200),
      superAdmin.agent.get(`${API}/topics/admin?subjectId=${subjectId}`).expect(200),
      superAdmin.agent.get(`${API}/subtopics/admin?topicId=${topicId}`).expect(200),
    ]);
    expect((adminLists[0].body as ExaminationTypeView[]).map((item) => item.id)).toContain(
      examTypeA.id,
    );
    expect((adminLists[1].body as SubjectView[]).map((item) => item.id)).toContain(subjectId);
    expect((adminLists[2].body as TopicView[]).map((item) => item.id)).toContain(topicId);
    expect((adminLists[3].body as SubtopicView[]).map((item) => item.id)).toContain(subtopicId);
  });

  it('2. serves the active public catalogue and excludes inactive entities', async () => {
    const examTypesResponse = await request(server).get(`${API}/examination-types`).expect(200);
    const examTypes = examTypesResponse.body as ExaminationTypeView[];
    const seededSlugs = examTypes.map((item) => item.slug);
    expect(seededSlugs).toEqual(expect.arrayContaining(['jamb', 'waec', 'neco', 'post-utme']));
    expect(examTypes.map((item) => item.id)).toContain(examTypeA.id);
    expect(seededSlugs).not.toContain(`${slugPrefix}exam-temp`);

    const examTypeResponse = await request(server)
      .get(`${API}/examination-types/${examTypeA.id}`)
      .expect(200);
    expect((examTypeResponse.body as ExaminationTypeView).id).toBe(examTypeA.id);

    const filteredSubjects = await request(server)
      .get(`${API}/subjects?examinationTypeId=${examTypeA.id}`)
      .expect(200);
    expect((filteredSubjects.body as SubjectView[]).map((item) => item.id)).toContain(subjectId);

    const subjectResponse = await request(server).get(`${API}/subjects/${subjectId}`).expect(200);
    const subject = subjectResponse.body as SubjectView;
    expect(subject.examinationTypes.map((item) => item.id)).toEqual([examTypeA.id]);

    const subjectTopics = await request(server)
      .get(`${API}/subjects/${subjectId}/topics`)
      .expect(200);
    expect((subjectTopics.body as TopicView[]).map((item) => item.id)).toContain(topicId);

    const subjectExamTypes = await request(server)
      .get(`${API}/subjects/${subjectId}/examination-types`)
      .expect(200);
    expect((subjectExamTypes.body as ExaminationTypeView[]).map((item) => item.id)).toContain(
      examTypeA.id,
    );

    const topicsResponse = await request(server)
      .get(`${API}/topics?subjectId=${subjectId}`)
      .expect(200);
    expect((topicsResponse.body as TopicView[]).map((item) => item.id)).toContain(topicId);

    const topicResponse = await request(server).get(`${API}/topics/${topicId}`).expect(200);
    expect((topicResponse.body as TopicView).id).toBe(topicId);

    const topicSubtopics = await request(server)
      .get(`${API}/topics/${topicId}/subtopics`)
      .expect(200);
    expect((topicSubtopics.body as SubtopicView[]).map((item) => item.id)).toContain(subtopicId);

    const subtopicsResponse = await request(server)
      .get(`${API}/subtopics?topicId=${topicId}`)
      .expect(200);
    expect((subtopicsResponse.body as SubtopicView[]).map((item) => item.id)).toContain(subtopicId);

    const subtopicResponse = await request(server)
      .get(`${API}/subtopics/${subtopicId}`)
      .expect(200);
    expect((subtopicResponse.body as SubtopicView).id).toBe(subtopicId);
  });

  it('3. blocks students and unprivileged admins from admin catalogue and question endpoints', async () => {
    await student.agent.get(`${API}/questions/admin`).expect(403);
    await student.agent.get(`${API}/examination-types/admin`).expect(403);
    await student.agent.get(`${API}/subjects/admin`).expect(403);
    await student.agent.get(`${API}/topics/admin`).expect(403);
    await student.agent.get(`${API}/subtopics/admin`).expect(403);

    await student.agent
      .post(`${API}/questions`)
      .set('X-CSRF-Token', student.csrfToken)
      .send(validSingleChoicePayload())
      .expect(403);
    await student.agent
      .post(`${API}/examination-types`)
      .set('X-CSRF-Token', student.csrfToken)
      .send({ name: 'Student Exam', slug: `${slugPrefix}student-exam` })
      .expect(403);
    await student.agent
      .post(`${API}/subjects`)
      .set('X-CSRF-Token', student.csrfToken)
      .send({ name: 'Student Subject', slug: `${slugPrefix}student-subject` })
      .expect(403);
    await student.agent
      .post(`${API}/topics`)
      .set('X-CSRF-Token', student.csrfToken)
      .send({ subjectId, name: 'Student Topic' })
      .expect(403);
    await student.agent
      .post(`${API}/media`)
      .set('X-CSRF-Token', student.csrfToken)
      .attach('file', PNG_BUFFER, {
        filename: 'diagram.png',
        contentType: 'image/png',
      })
      .expect(403);

    const noPermissionsAdmin = await login(testEmail('no-permissions'));
    await noPermissionsAdmin.agent.get(`${API}/questions/admin`).expect(403);
    await noPermissionsAdmin.agent.get(`${API}/subjects/admin`).expect(403);

    await student.agent.get(`${API}/questions`).expect(200);
    await student.agent.get(`${API}/subjects`).expect(200);
  });

  it('4. validates, stores and protects uploaded media assets', async () => {
    const uploadResponse = await superAdmin.agent
      .post(`${API}/media`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .field('altText', 'Right-angled triangle diagram')
      .attach('file', PNG_BUFFER, {
        filename: 'diagram.png',
        contentType: 'image/png',
      })
      .expect(201);
    const media = uploadResponse.body as MediaView;
    mediaId = media.id;
    expect(media.mimeType).toBe('image/png');
    expect(media.sizeBytes).toBe(PNG_BUFFER.length);
    expect(typeof media.sizeBytes).toBe('number');
    expect(media.storageProvider).toBe(StorageProvider.LOCAL);
    expect(media.publicUrl).toBeNull();
    expect(media.uploadedById).toBe(superAdmin.id);

    const spoofedResponse = await superAdmin.agent
      .post(`${API}/media`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .attach('file', Buffer.from('this is not a png'), {
        filename: 'fake.png',
        contentType: 'image/png',
      })
      .expect(400);
    expect((spoofedResponse.body as ErrorBody).statusCode).toBe(400);

    await superAdmin.agent
      .post(`${API}/media`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .attach('file', Buffer.from('plain text'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      })
      .expect(400);

    await superAdmin.agent
      .post(`${API}/media`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .attach('file', Buffer.concat([PNG_BUFFER, Buffer.alloc(5000)]), {
        filename: 'large.png',
        contentType: 'image/png',
      })
      .expect(413);

    await request(server).get(`${API}/media/${mediaId}`).expect(403);
    await student.agent.get(`${API}/media/${mediaId}`).expect(403);
    await request(server).get(`${API}/media/${mediaId}/meta`).expect(401);
    await student.agent.get(`${API}/media/${mediaId}/meta`).expect(403);

    const editorRead = await editor.agent.get(`${API}/media/${mediaId}`).expect(200);
    expect(editorRead.headers['content-type']).toContain('image/png');
    expect(editorRead.headers['x-content-type-options']).toBe('nosniff');
    const editorMeta = await editor.agent.get(`${API}/media/${mediaId}/meta`).expect(200);
    expect((editorMeta.body as MediaView).id).toBe(mediaId);

    const secondUpload = await superAdmin.agent
      .post(`${API}/media`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .attach('file', PNG_BUFFER, {
        filename: 'unused.png',
        contentType: 'image/png',
      })
      .expect(201);
    const secondMediaId = (secondUpload.body as MediaView).id;

    await editor.agent
      .delete(`${API}/media/${secondMediaId}`)
      .set('X-CSRF-Token', editor.csrfToken)
      .expect(403);
    await superAdmin.agent
      .delete(`${API}/media/${secondMediaId}`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .expect(204);
    await superAdmin.agent.get(`${API}/media/${secondMediaId}/meta`).expect(404);
    await request(server).get(`${API}/media/${secondMediaId}`).expect(404);
    const softDeleted = await prisma.mediaAsset.findUniqueOrThrow({
      where: { id: secondMediaId },
      select: { deletedAt: true },
    });
    expect(softDeleted.deletedAt).not.toBeNull();
  });

  it('5. rejects invalid catalogue and question relationships without writing data', async () => {
    const subjectTwoResponse = await superAdmin.agent
      .post(`${API}/subjects`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({
        name: `Phase4 Subject Two ${runId}`,
        slug: `${slugPrefix}subject-two`,
        examinationTypeIds: [examTypeB.id],
      })
      .expect(201);
    const subjectTwoId = (subjectTwoResponse.body as SubjectView).id;

    const topicTwoResponse = await superAdmin.agent
      .post(`${API}/topics`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({
        subjectId: subjectTwoId,
        name: `Phase4 Topic Two ${runId}`,
        slug: `${slugPrefix}topic-two`,
      })
      .expect(201);
    const topicTwoId = (topicTwoResponse.body as TopicView).id;

    const subtopicTwoResponse = await superAdmin.agent
      .post(`${API}/subtopics`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({
        topicId: topicTwoId,
        name: `Phase4 Subtopic Two ${runId}`,
        slug: `${slugPrefix}subtopic-two`,
      })
      .expect(201);
    const subtopicTwoId = (subtopicTwoResponse.body as SubtopicView).id;

    await superAdmin.agent
      .post(`${API}/topics`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ subjectId: randomUUID(), name: 'Orphan topic' })
      .expect(400);
    await superAdmin.agent
      .post(`${API}/subtopics`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ topicId: randomUUID(), name: 'Orphan subtopic' })
      .expect(400);
    await superAdmin.agent
      .post(`${API}/subjects`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({
        name: `Invalid link ${runId}`,
        slug: `${slugPrefix}invalid-link`,
        examinationTypeIds: [randomUUID()],
      })
      .expect(400);
    await superAdmin.agent
      .post(`${API}/subjects/${subjectId}/examination-types`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ examinationTypeId: randomUUID() })
      .expect(400);

    const countBefore = await prisma.question.count({ where: { subjectId } });

    await editor.agent
      .post(`${API}/questions`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send(validSingleChoicePayload({ examinationTypeId: examTypeB.id }))
      .expect(400);
    await editor.agent
      .post(`${API}/questions`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send(validSingleChoicePayload({ topicId: topicTwoId }))
      .expect(400);
    await editor.agent
      .post(`${API}/questions`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send(validSingleChoicePayload({ subtopicId: subtopicTwoId }))
      .expect(400);
    await editor.agent
      .post(`${API}/questions`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send(validSingleChoicePayload({ pastQuestionPaperId: randomUUID() }))
      .expect(400);
    await editor.agent
      .post(`${API}/questions`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send(validSingleChoicePayload({ imageMediaId: randomUUID() }))
      .expect(400);
    await editor.agent
      .post(`${API}/questions`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send(validSingleChoicePayload({ subjectId: randomUUID() }))
      .expect(400);
    await editor.agent
      .post(`${API}/questions`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send(
        validSingleChoicePayload({
          explanation: { content: 'Explanation', imageMediaId: randomUUID() },
        }),
      )
      .expect(400);
    await editor.agent
      .post(`${API}/questions`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send(
        validSingleChoicePayload({
          options: [
            { label: 'A', content: 'One', isCorrect: true, imageMediaId: randomUUID() },
            { label: 'B', content: 'Two', isCorrect: false },
          ],
        }),
      )
      .expect(400);
    await editor.agent
      .post(`${API}/questions`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send(
        validSingleChoicePayload({
          options: [
            { label: 'A', content: 'One', isCorrect: true },
            { label: 'B', content: 'Two', isCorrect: true },
          ],
        }),
      )
      .expect(400);
    await editor.agent
      .post(`${API}/questions`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send(
        validSingleChoicePayload({
          options: [
            { label: 'A', content: 'One', isCorrect: true },
            { label: 'a', content: 'Duplicate label', isCorrect: false },
          ],
        }),
      )
      .expect(400);

    const countAfter = await prisma.question.count({ where: { subjectId } });
    expect(countAfter).toBe(countBefore);
  });

  it('6. prevents duplicate slugs and duplicate subject-examination links', async () => {
    await superAdmin.agent
      .post(`${API}/examination-types`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ name: 'Duplicate Exam', slug: `${slugPrefix}exam-a` })
      .expect(409);

    await superAdmin.agent
      .post(`${API}/subjects`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ name: 'Duplicate Subject', slug: `${slugPrefix}mathematics` })
      .expect(409);

    await superAdmin.agent
      .post(`${API}/topics`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ subjectId, name: 'Duplicate Topic', slug: `${slugPrefix}algebra` })
      .expect(409);

    await superAdmin.agent
      .post(`${API}/subtopics`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({
        topicId,
        name: 'Duplicate Subtopic',
        slug: `${slugPrefix}linear-equations`,
      })
      .expect(409);

    const duplicateLink = await superAdmin.agent
      .post(`${API}/subjects/${subjectId}/examination-types`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ examinationTypeId: examTypeA.id })
      .expect(409);
    expect((duplicateLink.body as ErrorBody).statusCode).toBe(409);
  });

  it('7. manages draft question content, enforces workflow permissions and publishes safely', async () => {
    const publicRandomBefore = await request(server)
      .get(`${API}/questions/random?subjectId=${subjectId}&year=2044`)
      .expect(404);
    expect((publicRandomBefore.body as ErrorBody).statusCode).toBe(404);

    explanationSecret = `EXPLANATION-SECRET-${runId}`;
    const stemToken = `PHASE4-STEM-${runId}`;
    const createdResponse = await editor.agent
      .post(`${API}/questions`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send(
        validSingleChoicePayload({
          stem: `Solve ${stemToken}: 2x + 3 = 7`,
          difficulty: QuestionDifficulty.MEDIUM,
          examinationYear: 2044,
          imageMediaId: mediaId,
          explanation: { content: explanationSecret, imageMediaId: mediaId },
        }),
      )
      .expect(201);
    const created = createdResponse.body as QuestionAdminView;
    questionId = created.id;
    expect(created.publicationStatus).toBe(QuestionStatus.DRAFT);
    expect(created.createdById).toBe(editor.id);
    expect(created.version).toBe(1);
    expect(created.imageMedia?.url).toContain(`/${API.replace(/^\//, '')}/media/${mediaId}`);
    expect(created.options).toHaveLength(3);
    expect(created.options.find((option) => option.isCorrect)?.label).toBe('B');
    expect(created.explanation?.content).toBe(explanationSecret);
    expect(created.explanation?.imageMedia?.url).toContain(mediaId);

    await request(server).get(`${API}/questions/${questionId}`).expect(404);
    const hiddenSearch = await request(server)
      .get(`${API}/questions/search?q=${stemToken}`)
      .expect(200);
    expect((hiddenSearch.body as Paginated<QuestionPublicView>).data).toHaveLength(0);
    const adminDraftList = await superAdmin.agent
      .get(`${API}/questions/admin?publicationStatus=DRAFT&search=${stemToken}`)
      .expect(200);
    expect((adminDraftList.body as Paginated<QuestionAdminView>).meta.total).toBe(1);

    const patchedResponse = await editor.agent
      .patch(`${API}/questions/${questionId}`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send({
        difficulty: QuestionDifficulty.HARD,
        sourceReference: `Phase4 2044 Paper Updated ${runId}`,
      })
      .expect(200);
    const patched = patchedResponse.body as QuestionAdminView;
    expect(patched.difficulty).toBe(QuestionDifficulty.HARD);
    expect(patched.version).toBe(2);

    const replacedOptionsResponse = await editor.agent
      .put(`${API}/questions/${questionId}/options`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send({
        options: [
          { label: 'A', content: 'x = 1', isCorrect: false, sortOrder: 0 },
          { label: 'B', content: 'x = 2', isCorrect: true, sortOrder: 1 },
          { label: 'C', content: 'x = 3', isCorrect: false, sortOrder: 2 },
          { label: 'D', content: 'x = 4', isCorrect: false, sortOrder: 3 },
        ],
      })
      .expect(200);
    const replacedOptions = replacedOptionsResponse.body as QuestionAdminView;
    expect(replacedOptions.options).toHaveLength(4);
    expect(replacedOptions.version).toBe(3);

    const explanationSecretFinal = `EXPLANATION-FINAL-${runId}`;
    const explanationResponse = await editor.agent
      .put(`${API}/questions/${questionId}/explanation`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send({ content: explanationSecretFinal, imageMediaId: mediaId })
      .expect(200);
    expect((explanationResponse.body as ExplanationView).content).toBe(explanationSecretFinal);
    explanationSecret = explanationSecretFinal;

    const adminDetail = await superAdmin.agent
      .get(`${API}/questions/admin/${questionId}`)
      .expect(200);
    const detail = adminDetail.body as QuestionAdminView;
    expect(detail.version).toBe(4);
    expect(detail.options.find((option) => option.isCorrect)?.label).toBe('B');

    const submitted = await editor.agent
      .post(`${API}/questions/${questionId}/submit-review`)
      .set('X-CSRF-Token', editor.csrfToken)
      .expect(200);
    expect((submitted.body as QuestionAdminView).publicationStatus).toBe(QuestionStatus.IN_REVIEW);
    await request(server).get(`${API}/questions/${questionId}`).expect(404);

    await editor.agent
      .post(`${API}/questions/${questionId}/approve`)
      .set('X-CSRF-Token', editor.csrfToken)
      .expect(403);
    await editor.agent
      .post(`${API}/questions/${questionId}/publish`)
      .set('X-CSRF-Token', editor.csrfToken)
      .expect(403);
    await editor.agent
      .patch(`${API}/questions/${questionId}/status`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send({ status: QuestionStatus.APPROVED })
      .expect(403);

    const approvedResponse = await superAdmin.agent
      .patch(`${API}/questions/${questionId}/status`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ status: QuestionStatus.APPROVED })
      .expect(200);
    const approved = approvedResponse.body as QuestionAdminView;
    expect(approved.publicationStatus).toBe(QuestionStatus.APPROVED);
    expect(approved.reviewedById).toBe(superAdmin.id);
    await request(server).get(`${API}/questions/${questionId}`).expect(404);

    const publishedResponse = await superAdmin.agent
      .post(`${API}/questions/${questionId}/publish`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .expect(200);
    const published = publishedResponse.body as QuestionAdminView;
    expect(published.publicationStatus).toBe(QuestionStatus.PUBLISHED);
    expect(published.publishedById).toBe(superAdmin.id);
    await request(server).get(`${API}/questions/${questionId}`).expect(200);

    const rejectedCreate = await editor.agent
      .post(`${API}/questions`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send(
        validSingleChoicePayload({
          stem: `Rejected question ${runId}`,
          explanation: { content: `REJECTED-SECRET-${runId}` },
        }),
      )
      .expect(201);
    rejectedQuestionId = (rejectedCreate.body as QuestionAdminView).id;
    await editor.agent
      .post(`${API}/questions/${rejectedQuestionId}/submit-review`)
      .set('X-CSRF-Token', editor.csrfToken)
      .expect(200);
    const rejectedResponse = await superAdmin.agent
      .post(`${API}/questions/${rejectedQuestionId}/reject`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .expect(200);
    expect((rejectedResponse.body as QuestionAdminView).publicationStatus).toBe(
      QuestionStatus.REJECTED,
    );
    await request(server).get(`${API}/questions/${rejectedQuestionId}`).expect(404);
    await request(server).get(`${API}/questions/${rejectedQuestionId}/explanation`).expect(404);

    const archivedCreate = await editor.agent
      .post(`${API}/questions`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send(validSingleChoicePayload({ stem: `Archived question ${runId}` }))
      .expect(201);
    archivedDeletedQuestionId = (archivedCreate.body as QuestionAdminView).id;

    await editor.agent
      .post(`${API}/questions/${archivedDeletedQuestionId}/archive`)
      .set('X-CSRF-Token', editor.csrfToken)
      .expect(403);
    const archivedResponse = await superAdmin.agent
      .post(`${API}/questions/${archivedDeletedQuestionId}/archive`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .expect(200);
    expect((archivedResponse.body as QuestionAdminView).publicationStatus).toBe(
      QuestionStatus.ARCHIVED,
    );
    await request(server).get(`${API}/questions/${archivedDeletedQuestionId}`).expect(404);

    await superAdmin.agent
      .delete(`${API}/questions/${archivedDeletedQuestionId}`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .expect(204);
    await superAdmin.agent.get(`${API}/questions/admin/${archivedDeletedQuestionId}`).expect(404);
    const softDeletedQuestion = await prisma.question.findUniqueOrThrow({
      where: { id: archivedDeletedQuestionId },
      select: { deletedAt: true, publicationStatus: true },
    });
    expect(softDeletedQuestion.deletedAt).not.toBeNull();
    expect(softDeletedQuestion.publicationStatus).toBe(QuestionStatus.ARCHIVED);

    const createdAudit = await prisma.auditLog.findFirst({
      where: { entityId: questionId, action: 'question.created' },
      select: { actorId: true, entityType: true },
    });
    expect(createdAudit).toMatchObject({ actorId: editor.id, entityType: 'Question' });
    const statusAudit = await prisma.auditLog.findFirst({
      where: {
        entityId: questionId,
        action: 'question.status_changed',
        actorId: superAdmin.id,
      },
      select: { actorId: true },
    });
    expect(statusAudit?.actorId).toBe(superAdmin.id);
    const submitAudit = await prisma.auditLog.findFirst({
      where: {
        entityId: questionId,
        action: 'question.status_changed',
        actorId: editor.id,
      },
      select: { actorId: true },
    });
    expect(submitAudit?.actorId).toBe(editor.id);
    const mediaAudit = await prisma.auditLog.findFirst({
      where: { entityId: mediaId, action: 'media.uploaded' },
      select: { actorId: true },
    });
    expect(mediaAudit?.actorId).toBe(superAdmin.id);
  });

  it('8. hides answers and explanations from public question responses while explanations stay available separately', async () => {
    const publicDetail = await request(server).get(`${API}/questions/${questionId}`).expect(200);
    const detail = publicDetail.body as QuestionPublicView;
    expect(detail.id).toBe(questionId);
    expect(detail.options).toHaveLength(4);
    expect(detail).not.toHaveProperty('explanation');
    expect(detail).not.toHaveProperty('publicationStatus');
    expectNoAnswerLeak(detail, explanationSecret);

    const publicList = await request(server)
      .get(`${API}/questions?subjectId=${subjectId}&year=2044`)
      .expect(200);
    const list = publicList.body as Paginated<QuestionPublicView>;
    expect(list.meta.total).toBe(1);
    expect(list.data[0].id).toBe(questionId);
    expectNoAnswerLeak(list, explanationSecret);

    const searchResponse = await request(server)
      .get(`${API}/questions/search?q=PHASE4-STEM-${runId}`)
      .expect(200);
    const searchResult = searchResponse.body as Paginated<QuestionPublicView>;
    expect(searchResult.meta.total).toBe(1);
    expect(searchResult.data[0].id).toBe(questionId);
    expectNoAnswerLeak(searchResult, explanationSecret);

    await request(server).get(`${API}/questions/search`).expect(400);

    const randomResponse = await request(server)
      .get(`${API}/questions/random?subjectId=${subjectId}&year=2044`)
      .expect(200);
    expect((randomResponse.body as QuestionPublicView).id).toBe(questionId);
    expectNoAnswerLeak(randomResponse.body, explanationSecret);

    const emptyRandom = await request(server)
      .get(`${API}/questions/random?subjectId=${subjectId}&year=2030`)
      .expect(404);
    expect((emptyRandom.body as ErrorBody).statusCode).toBe(404);

    const explanationResponse = await request(server)
      .get(`${API}/questions/${questionId}/explanation`)
      .expect(200);
    const explanation = explanationResponse.body as ExplanationView;
    expect(explanation.content).toBe(explanationSecret);
    expect(explanation.questionId).toBe(questionId);
    expect(explanation.imageMedia?.url).toContain(mediaId);

    const adminDetail = await superAdmin.agent
      .get(`${API}/questions/admin/${questionId}`)
      .expect(200);
    const adminQuestion = adminDetail.body as QuestionAdminView;
    expect(adminQuestion.options.filter((option) => option.isCorrect)).toHaveLength(1);
    expect(adminQuestion.explanation?.content).toBe(explanationSecret);

    const publicMediaResponse = await request(server).get(`${API}/media/${mediaId}`).expect(200);
    expect(publicMediaResponse.headers['content-type']).toContain('image/png');
    expect(publicMediaResponse.headers['content-length']).toBe(String(PNG_BUFFER.length));
  });

  it('9. creates questions in bulk transactionally and rolls back the whole batch on failure', async () => {
    const bulkToken = `PHASE4-BULK-${runId}`;
    bulkSearchStem = `${bulkToken}-2`;
    const validBulk = [
      validSingleChoicePayload({
        stem: `${bulkToken}-1 algebra question`,
        difficulty: QuestionDifficulty.EASY,
        examinationYear: 2022,
      }),
      validSingleChoicePayload({
        stem: `${bulkToken}-2 algebra question`,
        difficulty: QuestionDifficulty.MEDIUM,
        examinationYear: 2022,
      }),
      validSingleChoicePayload({
        stem: `${bulkToken}-3 algebra question`,
        difficulty: QuestionDifficulty.HARD,
        examinationYear: 2023,
      }),
    ];

    const bulkResponse = await editor.agent
      .post(`${API}/questions/bulk`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send({ questions: validBulk })
      .expect(201);
    const bulkResult = bulkResponse.body as BulkCreateResult;
    expect(bulkResult.count).toBe(3);
    expect(bulkResult.items).toHaveLength(3);
    expect(bulkResult.items.every((item) => item.publicationStatus === QuestionStatus.DRAFT)).toBe(
      true,
    );
    bulkIds = bulkResult.items.map((item) => item.id);

    const rollbackToken = `PHASE4-ROLLBACK-${runId}`;
    const countBefore = await prisma.question.count({
      where: { stem: { contains: rollbackToken } },
    });
    const failedBulk = await editor.agent
      .post(`${API}/questions/bulk`)
      .set('X-CSRF-Token', editor.csrfToken)
      .send({
        questions: [
          validSingleChoicePayload({ stem: `${rollbackToken}-valid-first` }),
          validSingleChoicePayload({
            stem: `${rollbackToken}-invalid-second`,
            subjectId: randomUUID(),
          }),
        ],
      })
      .expect(400);
    expect((failedBulk.body as ErrorBody).statusCode).toBe(400);

    const countAfter = await prisma.question.count({
      where: { stem: { contains: rollbackToken } },
    });
    expect(countAfter).toBe(countBefore);
    expect(countAfter).toBe(0);

    for (const id of bulkIds) {
      await superAdmin.agent
        .patch(`${API}/questions/${id}/status`)
        .set('X-CSRF-Token', superAdmin.csrfToken)
        .send({ status: QuestionStatus.PUBLISHED })
        .expect(200);
    }
  });

  it('10. paginates and filters public questions by catalogue fields, year, difficulty and text search', async () => {
    const pageOne = await request(server)
      .get(`${API}/questions?subjectId=${subjectId}&limit=2&page=1`)
      .expect(200);
    const firstPage = pageOne.body as Paginated<QuestionPublicView>;
    expect(firstPage.meta).toMatchObject({
      page: 1,
      limit: 2,
      total: 4,
      totalPages: 2,
      hasNextPage: true,
      hasPreviousPage: false,
    });
    expect(firstPage.data).toHaveLength(2);
    expectNoAnswerLeak(firstPage, explanationSecret);

    const pageTwo = await request(server)
      .get(`${API}/questions?subjectId=${subjectId}&limit=2&page=2`)
      .expect(200);
    const secondPage = pageTwo.body as Paginated<QuestionPublicView>;
    expect(secondPage.meta).toMatchObject({
      page: 2,
      limit: 2,
      total: 4,
      totalPages: 2,
      hasNextPage: false,
      hasPreviousPage: true,
    });
    expect(secondPage.data).toHaveLength(2);
    const allPageIds = [...firstPage.data, ...secondPage.data].map((item) => item.id);
    expect(new Set(allPageIds).size).toBe(4);

    await request(server).get(`${API}/questions?limit=101`).expect(400);

    const byExamType = await request(server)
      .get(`${API}/questions?subjectId=${subjectId}&examinationTypeId=${examTypeA.id}`)
      .expect(200);
    expect((byExamType.body as Paginated<QuestionPublicView>).meta.total).toBe(4);

    const byTopicAndSubtopic = await request(server)
      .get(
        `${API}/questions?topicId=${topicId}&subtopicId=${subtopicId}&questionType=${QuestionType.SINGLE_CHOICE}`,
      )
      .expect(200);
    expect((byTopicAndSubtopic.body as Paginated<QuestionPublicView>).meta.total).toBe(4);

    const byYear = await request(server)
      .get(`${API}/questions?subjectId=${subjectId}&year=2022`)
      .expect(200);
    const yearResult = byYear.body as Paginated<QuestionPublicView>;
    expect(yearResult.meta.total).toBe(2);
    expect(yearResult.data.every((item) => item.examinationYear === 2022)).toBe(true);

    const byDifficulty = await request(server)
      .get(`${API}/questions?subjectId=${subjectId}&difficulty=${QuestionDifficulty.EASY}`)
      .expect(200);
    const difficultyResult = byDifficulty.body as Paginated<QuestionPublicView>;
    expect(difficultyResult.meta.total).toBe(1);
    expect(difficultyResult.data[0].difficulty).toBe(QuestionDifficulty.EASY);

    const searchResponse = await request(server)
      .get(`${API}/questions/search?q=${bulkSearchStem}&subjectId=${subjectId}&year=2022`)
      .expect(200);
    const searchResult = searchResponse.body as Paginated<QuestionPublicView>;
    expect(searchResult.meta.total).toBe(1);
    expect(searchResult.data[0].id).toBe(bulkIds[1]);

    const listSearchResponse = await request(server)
      .get(`${API}/questions?subjectId=${subjectId}&search=${bulkSearchStem}`)
      .expect(200);
    expect((listSearchResponse.body as Paginated<QuestionPublicView>).meta.total).toBe(1);

    const randomResponse = await request(server)
      .get(`${API}/questions/random?subjectId=${subjectId}&year=2022`)
      .expect(200);
    const randomQuestion = randomResponse.body as QuestionPublicView;
    expect([bulkIds[0], bulkIds[1]]).toContain(randomQuestion.id);
    expectNoAnswerLeak(randomQuestion);

    const filteredRandom = await request(server)
      .get(
        `${API}/questions/random?subjectId=${subjectId}&year=2023&difficulty=${QuestionDifficulty.HARD}`,
      )
      .expect(200);
    expect((filteredRandom.body as QuestionPublicView).id).toBe(bulkIds[2]);

    const adminDraftList = await superAdmin.agent
      .get(`${API}/questions/admin?publicationStatus=DRAFT&subjectId=${subjectId}`)
      .expect(200);
    expect((adminDraftList.body as Paginated<QuestionAdminView>).meta.total).toBe(0);
    const adminPublishedList = await superAdmin.agent
      .get(`${API}/questions/admin?status=PUBLISHED&subjectId=${subjectId}&limit=2`)
      .expect(200);
    const adminPublished = adminPublishedList.body as Paginated<QuestionAdminView>;
    expect(adminPublished.meta.total).toBe(4);
    expect(adminPublished.data).toHaveLength(2);
    expect(adminPublished.data.every((item) => item.options.some((o) => o.isCorrect))).toBe(true);
  });

  it('11. keeps historical exam attempt snapshots intact when the source question is edited', async () => {
    const attempt = await prisma.examAttempt.create({
      data: {
        userId: studentId,
        mode: AttemptMode.PRACTICE,
        status: AttemptStatus.IN_PROGRESS,
      },
      select: { id: true },
    });

    frozenStem = `Frozen snapshot stem ${runId}`;
    const snapshot = await prisma.examAttemptQuestion.create({
      data: {
        attemptId: attempt.id,
        sourceQuestionId: questionId,
        order: 1,
        stem: frozenStem,
        explanation: `Frozen snapshot explanation ${runId}`,
        questionTypeSnapshot: QuestionType.SINGLE_CHOICE,
        options: {
          create: [
            { label: 'A', content: 'Frozen option A', isCorrect: false, sortOrder: 0 },
            { label: 'B', content: 'Frozen option B', isCorrect: true, sortOrder: 1 },
          ],
        },
      },
      select: {
        id: true,
        options: {
          orderBy: { sortOrder: 'asc' },
          select: {
            id: true,
            label: true,
            content: true,
            isCorrect: true,
            sortOrder: true,
          },
        },
      },
    });

    const beforeEdit = await prisma.question.findUniqueOrThrow({
      where: { id: questionId },
      select: { version: true },
    });

    const updatedStem = `Updated source stem after snapshot ${runId}`;
    const editResponse = await superAdmin.agent
      .patch(`${API}/questions/${questionId}`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ stem: updatedStem, difficulty: QuestionDifficulty.EASY })
      .expect(200);
    expect((editResponse.body as QuestionAdminView).stem).toBe(updatedStem);

    await superAdmin.agent
      .put(`${API}/questions/${questionId}/options`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({
        options: [
          { label: 'X', content: 'New option X', isCorrect: false, sortOrder: 0 },
          { label: 'Y', content: 'New option Y', isCorrect: true, sortOrder: 1 },
        ],
      })
      .expect(200);

    await superAdmin.agent
      .put(`${API}/questions/${questionId}/explanation`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ content: `Updated explanation ${runId}` })
      .expect(200);

    const afterEdit = await prisma.question.findUniqueOrThrow({
      where: { id: questionId },
      select: {
        version: true,
        stem: true,
        options: { orderBy: { sortOrder: 'asc' }, select: { label: true } },
      },
    });
    expect(afterEdit.version).toBeGreaterThan(beforeEdit.version);
    expect(afterEdit.stem).toBe(updatedStem);
    expect(afterEdit.options.map((option) => option.label)).toEqual(['X', 'Y']);

    const frozen = await prisma.examAttemptQuestion.findUniqueOrThrow({
      where: { id: snapshot.id },
      select: {
        sourceQuestionId: true,
        stem: true,
        explanation: true,
        options: {
          orderBy: { sortOrder: 'asc' },
          select: {
            id: true,
            label: true,
            content: true,
            isCorrect: true,
            sortOrder: true,
          },
        },
      },
    });
    expect(frozen.sourceQuestionId).toBe(questionId);
    expect(frozen.stem).toBe(frozenStem);
    expect(frozen.explanation).toBe(`Frozen snapshot explanation ${runId}`);
    expect(frozen.options).toEqual(snapshot.options);

    const publicAfterEdit = await request(server).get(`${API}/questions/${questionId}`).expect(200);
    const publicQuestion = publicAfterEdit.body as QuestionPublicView;
    expect(publicQuestion.stem).toBe(updatedStem);
    expect(publicQuestion.options.map((option) => option.label)).toEqual(['X', 'Y']);
    expectNoAnswerLeak(publicQuestion, `Updated explanation ${runId}`);

    const snapshotOptionIds = await prisma.examAttemptOption.findMany({
      where: { attemptQuestionId: snapshot.id },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, label: true, content: true, isCorrect: true, sortOrder: true },
    });
    expect(snapshotOptionIds).toEqual(snapshot.options);
    expect(
      await prisma.examAttempt.count({
        where: { id: attempt.id, userId: studentId },
      }),
    ).toBe(1);
  });
});
