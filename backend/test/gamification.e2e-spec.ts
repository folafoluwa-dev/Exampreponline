// Set required env vars before AppModule import triggers ConfigModule validation.
process.env.AI_EXTRACTION_PROVIDER = 'openai-compatible';
process.env.AI_EXTRACTION_MODEL = 'gpt-4o-mini';
process.env.REDIS_URL ??= 'redis://127.0.0.1:6379';
process.env.GAMIFICATION_SCHEDULERS_ENABLED = 'false';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  CbtExamStatus,
  ChallengeParticipantStatus,
  ChallengeStatus,
  ChallengeType,
  Leaderboard,
  PlatformSetting,
  PointReason,
  Prisma,
  QuestionDifficulty,
  QuestionStatus,
  UserRole,
  UserStatus,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { Server } from 'node:http';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuthEmailService } from '../src/modules/auth/services/auth-email.service';
import { PasswordService } from '../src/modules/auth/services/password.service';
import { seedRbac } from '../src/modules/auth/rbac.seed';
import { PrismaService } from '../src/prisma/prisma.service';
import { configureApp } from '../src/setup-app';

jest.setTimeout(300_000);

const API = '/api/v1';
const TEST_PASSWORD = 'StrongPass!2026';
const runId = randomUUID().slice(0, 8);
const slugPrefix = `phase11-${runId}-`;
const emailPrefix = `phase11.${Date.now()}.${runId}.`;
const testEmail = (label: string): string => `${emailPrefix}${label}@example.test`;

interface Session {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
  id: string;
  email: string;
  firstName: string;
  lastName: string;
}

interface BadgeView {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  criteria: { type: string };
}

interface ChallengeView {
  id: string;
  title: string;
  slug: string;
  status: ChallengeStatus;
  questionCount: number;
  rewardPoints: number;
  cbtExamId: string | null;
  rules: {
    instructions?: string;
    rewards: { badgeSlug?: string };
    cbtExamId?: string;
  };
  cbtExam?: { id: string; status: CbtExamStatus } | null;
  participant: { status: ChallengeParticipantStatus; score: number | null } | null;
  progress?: { joined: boolean; participantStatus: ChallengeParticipantStatus | null };
  instructions: string | null;
  rewards: { badgeSlug?: string };
}

interface AttemptQuestionView {
  id: string;
  options: Array<{ id: string; content: string }>;
}

interface AttemptView {
  id: string;
  status: string;
  questions: AttemptQuestionView[];
}

interface StartedChallengeView {
  challengeId: string;
  cbtExamId: string;
  participantStatus: ChallengeParticipantStatus;
  attempt: AttemptView;
}

interface ChallengeResultView {
  challengeId: string;
  completed: boolean;
  participant: { score: number | null; status: ChallengeParticipantStatus } | null;
  result: { percentage: number; totalQuestions: number } | null;
  rewards: {
    points: number;
    badges: Array<{ badgeId: string; slug: string }>;
  };
  completion?: { processed: boolean; alreadyProcessed: boolean; awardedPoints: number };
}

interface LeaderboardEntryView {
  rank: number;
  displayName: string;
  avatarUrl: string | null;
  score: number;
  isCurrentUser: boolean;
}

interface PointsLeaderboardView {
  scope: string;
  entries: LeaderboardEntryView[];
  meta: { page: number; limit: number; total: number; totalPages: number };
  currentUser: {
    rank: number | null;
    score: number;
    hidden: boolean;
    optedOut: boolean;
  } | null;
}

interface ChallengeLeaderboardView {
  scope: string;
  challenge: { id: string; status: ChallengeStatus };
  entries: Array<
    LeaderboardEntryView & {
      correctCount: number;
      timeSpentSeconds: number;
      completedAt: string | null;
    }
  >;
  meta: { total: number };
}

interface StudentPointsView {
  balance: number;
  totalEarned: number;
  totalDeducted: number;
  history: Array<{
    id: string;
    delta: number;
    reason: PointReason;
    description: string | null;
    referenceType: string | null;
    referenceId: string | null;
  }>;
}

interface StudentBadgesView {
  earned: Array<{ badgeId: string; slug: string; name: string }>;
  total: number;
}

interface StudentStreaksView {
  currentStreakDays: number;
  longestStreakDays: number;
  lastActivityAt: string | null;
  timezone: string;
  qualifyingActivities: string[];
  todayActive: boolean;
  today: string;
}

interface StudentRankingsView {
  leaderboards: Record<
    string,
    { rank: number | null; score: number; hidden: boolean; leaderboardEnabled: boolean }
  >;
  challenges: Array<{ challengeId: string; rank: number | null; hidden: boolean; score: number }>;
}

interface AdjustPointsView {
  created: boolean;
  balance: number;
  transaction: { id: string; delta: number; reason: PointReason; referenceId: string | null };
}

let app: INestApplication;
let server: Server;
let prisma: PrismaService;

let superAdmin: Session;
let gamificationAdmin: Session;
let challengeAdmin: Session;
let noPermissionsAdmin: Session;
let student1: Session;
let student2: Session;
let student3: Session;
let optOutStudent: Session;

const adminIds: string[] = [];
const studentIds: string[] = [];
const badgeIds: string[] = [];
const badgeSlugByKey: Record<string, string> = {};

let examTypeId: string;
let subjectId: string;
let topicId: string;
const questionIds: string[] = [];
let challengeId: string;
let archivedChallengeId: string;
let linkedCbtExamId: string;
let standaloneExamId: string;
let student1AttemptId: string;
let preExistingLeaderboardIds: string[] = [];
let originalSettings: PlatformSetting[] = [];

const login = async (email: string): Promise<Session> => {
  const agent = request.agent(server);
  const response = await agent
    .post(`${API}/auth/login`)
    .send({ email, password: TEST_PASSWORD })
    .expect(200);
  const body = response.body as {
    user: { id: string; email: string; firstName: string; lastName: string };
    csrfToken: string;
  };
  return {
    agent,
    csrfToken: body.csrfToken,
    id: body.user.id,
    email: body.user.email,
    firstName: body.user.firstName,
    lastName: body.user.lastName,
  };
};

const createStaff = async (
  label: string,
  roleSlug: string | null,
): Promise<{ id: string; email: string; firstName: string; lastName: string }> => {
  const email = testEmail(label);
  const firstName = `P11Staff${runId}`;
  const lastName = label;
  const passwordHash = await new PasswordService().hash(TEST_PASSWORD);
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      firstName,
      lastName,
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
    },
    select: { id: true, email: true, firstName: true, lastName: true },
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

const createStudentUser = async (
  label: string,
  firstName: string,
  lastName: string,
  status: UserStatus = UserStatus.ACTIVE,
): Promise<{ id: string; email: string; firstName: string; lastName: string }> => {
  const email = testEmail(label);
  const passwordHash = await new PasswordService().hash(TEST_PASSWORD);
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      firstName,
      lastName,
      role: UserRole.STUDENT,
      status,
      emailVerifiedAt: new Date(),
    },
    select: { id: true, email: true, firstName: true, lastName: true },
  });
  studentIds.push(user.id);
  return user;
};

const displayName = (session: Session): string =>
  `${session.firstName} ${session.lastName.charAt(0).toUpperCase()}.`;

const answerAttempt = async (
  session: Session,
  attempt: AttemptView,
  mode: 'all-correct' | 'half-correct',
): Promise<void> => {
  for (const [index, question] of attempt.questions.entries()) {
    const shouldBeCorrect = mode === 'all-correct' || index === 0;
    const chosen = question.options.find(
      (option) => option.content === (shouldBeCorrect ? 'Correct' : 'Wrong'),
    );
    if (!chosen) throw new Error('Expected a snapshot answer option in attempt question');
    await session.agent
      .put(`${API}/exam-attempts/${attempt.id}/answers/${question.id}`)
      .set('X-CSRF-Token', session.csrfToken)
      .send({ optionId: chosen.id })
      .expect(200);
  }
};

const startAndSubmitChallenge = async (
  session: Session,
  mode: 'all-correct' | 'half-correct',
): Promise<{ attemptId: string; resultPercentage: number }> => {
  const startResponse = await session.agent
    .post(`${API}/students/me/gamification/challenges/${challengeId}/start`)
    .set('X-CSRF-Token', session.csrfToken)
    .expect(201);
  const started = startResponse.body as StartedChallengeView;
  expect(started.participantStatus).toBe(ChallengeParticipantStatus.ACTIVE);
  await answerAttempt(session, started.attempt, mode);
  const submitResponse = await session.agent
    .post(`${API}/exam-attempts/${started.attempt.id}/submit`)
    .set('X-CSRF-Token', session.csrfToken)
    .send({ idempotencyKey: `${runId}-${session.id}-challenge-submit` })
    .expect(201);
  const submission = submitResponse.body as { percentage: number };
  return { attemptId: started.attempt.id, resultPercentage: Number(submission.percentage) };
};

const adjustPoints = async (
  session: Session,
  userId: string,
  delta: number,
  idempotencyKey?: string,
): Promise<AdjustPointsView> => {
  const response = await session.agent
    .post(`${API}/admin/gamification/points/adjust`)
    .set('X-CSRF-Token', session.csrfToken)
    .send({
      userId,
      delta,
      description: 'Phase 11 e2e points adjustment',
      ...(idempotencyKey ? { idempotencyKey } : {}),
    })
    .expect(201);
  return response.body as AdjustPointsView;
};

describe('Challenges, points, badges, streaks and leaderboards (e2e)', () => {
  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET ??= 'test-jwt-access-secret-that-is-at-least-32-chars';
    process.env.CSRF_SECRET ??= 'test-csrf-secret-that-is-at-least-32-chars';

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

    preExistingLeaderboardIds = (await prisma.leaderboard.findMany({ select: { id: true } })).map(
      (row) => row.id,
    );
    originalSettings = await prisma.platformSetting.findMany({
      where: {
        key: {
          in: ['gamification.rewards', 'gamification.rules', 'gamification.leaderboard'],
        },
      },
    });

    const examType = await prisma.examinationType.create({
      data: { name: `Phase11 Exam Type ${runId}`, slug: `${slugPrefix}exam-type` },
      select: { id: true },
    });
    examTypeId = examType.id;
    const subject = await prisma.subject.create({
      data: { name: `Phase11 Subject ${runId}`, slug: `${slugPrefix}subject` },
      select: { id: true },
    });
    subjectId = subject.id;
    const topic = await prisma.topic.create({
      data: {
        subjectId,
        name: `Phase11 Topic ${runId}`,
        slug: `${slugPrefix}topic`,
      },
      select: { id: true },
    });
    topicId = topic.id;

    const superAdminUser = await createStaff('super-admin', 'super_admin');
    const gamificationAdminUser = await createStaff('gamification-admin', 'gamification_admin');
    const challengeAdminUser = await createStaff('challenge-admin', 'challenge_admin');
    const noPermissionsAdminUser = await createStaff('no-permissions', null);

    const questionCreatorId = gamificationAdminUser.id;
    for (let index = 0; index < 2; index += 1) {
      const question = await prisma.question.create({
        data: {
          examinationTypeId: examTypeId,
          subjectId,
          topicId,
          stem: `Phase11 question ${index + 1} ${runId}`,
          difficulty: QuestionDifficulty.EASY,
          publicationStatus: QuestionStatus.PUBLISHED,
          createdById: questionCreatorId,
          publishedById: questionCreatorId,
          publishedAt: new Date(),
          options: {
            create: [
              { label: 'A', content: 'Correct', isCorrect: true, sortOrder: 0 },
              { label: 'B', content: 'Wrong', isCorrect: false, sortOrder: 1 },
            ],
          },
        },
        select: { id: true },
      });
      questionIds.push(question.id);
    }

    const student1User = await createStudentUser('student1', `Alpha${runId}`, 'Student');
    const student2User = await createStudentUser('student2', `Beta${runId}`, 'Student');
    const student3User = await createStudentUser('student3', `Gamma${runId}`, 'Student');
    const optOutUser = await createStudentUser('optout', `Delta${runId}`, 'Student');
    await createStudentUser('suspended', `Epsilon${runId}`, 'Student', UserStatus.SUSPENDED);

    superAdmin = await login(superAdminUser.email);
    gamificationAdmin = await login(gamificationAdminUser.email);
    challengeAdmin = await login(challengeAdminUser.email);
    noPermissionsAdmin = await login(noPermissionsAdminUser.email);
    student1 = await login(student1User.email);
    student2 = await login(student2User.email);
    student3 = await login(student3User.email);
    optOutStudent = await login(optOutUser.email);
  });

  afterAll(async () => {
    try {
      if (prisma) {
        await prisma.examAttempt.deleteMany({
          where: { userId: { in: studentIds } },
        });
        await prisma.challenge.deleteMany({
          where: { slug: { startsWith: slugPrefix } },
        });
        await prisma.cbtExam.deleteMany({
          where: { createdById: { in: adminIds } },
        });
        await prisma.question.deleteMany({
          where: { id: { in: questionIds } },
        });
        await prisma.badge.deleteMany({
          where: { slug: { startsWith: slugPrefix } },
        });
        await prisma.leaderboard.deleteMany({
          where: {
            id: {
              notIn: preExistingLeaderboardIds,
            },
          },
        });
        await prisma.auditLog.deleteMany({
          where: { actorId: { in: adminIds } },
        });
        if (originalSettings.length > 0) {
          for (const setting of originalSettings) {
            await prisma.platformSetting.update({
              where: { id: setting.id },
              data: {
                value: setting.value as Prisma.InputJsonValue,
                description: setting.description,
                category: setting.category,
                updatedById: setting.updatedById,
              },
            });
          }
        }
        await prisma.platformSetting.deleteMany({
          where: {
            key: {
              in: ['gamification.rewards', 'gamification.rules', 'gamification.leaderboard'],
            },
            ...(originalSettings.length > 0
              ? { id: { notIn: originalSettings.map((setting) => setting.id) } }
              : {}),
          },
        });
        await prisma.user.deleteMany({
          where: { email: { startsWith: emailPrefix } },
        });
        await prisma.subject.deleteMany({
          where: { slug: { startsWith: slugPrefix } },
        });
        await prisma.examinationType.deleteMany({
          where: { slug: { startsWith: slugPrefix } },
        });
      }
    } finally {
      if (app) {
        await app.close();
      }
    }
  });

  it('1. enforces authentication and granular admin permissions', async () => {
    await request(server).get(`${API}/students/me/gamification/points`).expect(401);
    await request(server).get(`${API}/admin/gamification/challenges`).expect(401);

    await student1.agent.get(`${API}/admin/gamification/challenges`).expect(403);
    await student1.agent.get(`${API}/admin/gamification/config/rewards`).expect(403);
    await noPermissionsAdmin.agent.get(`${API}/admin/gamification/challenges`).expect(403);
    await noPermissionsAdmin.agent.get(`${API}/admin/gamification/reports`).expect(403);

    await challengeAdmin.agent.get(`${API}/admin/gamification/config/rewards`).expect(403);
    await challengeAdmin.agent
      .patch(`${API}/admin/gamification/config/leaderboard`)
      .set('X-CSRF-Token', challengeAdmin.csrfToken)
      .send({ minPointsToAppear: 1 })
      .expect(403);
    await challengeAdmin.agent
      .post(`${API}/admin/gamification/points/adjust`)
      .set('X-CSRF-Token', challengeAdmin.csrfToken)
      .send({ userId: student1.id, delta: 10 })
      .expect(403);

    await challengeAdmin.agent.get(`${API}/admin/gamification/challenges`).expect(200);
    await gamificationAdmin.agent.get(`${API}/admin/gamification/challenges`).expect(200);
  });

  it('2. lets gamification admins create, update and deactivate badges', async () => {
    const specs: Array<{
      key: string;
      name: string;
      slug: string;
      criteria: Record<string, unknown>;
    }> = [
      {
        key: 'first',
        name: `Phase11 First Exam ${runId}`,
        slug: `${slugPrefix}first-exam`,
        criteria: { type: 'FIRST_EXAM_COMPLETED' },
      },
      {
        key: 'high',
        name: `Phase11 High Score ${runId}`,
        slug: `${slugPrefix}high-score`,
        criteria: { type: 'HIGH_EXAM_SCORE', minPercentage: 80, minQuestions: 2 },
      },
      {
        key: 'challenge',
        name: `Phase11 Challenge Completion ${runId}`,
        slug: `${slugPrefix}challenge-completion`,
        criteria: { type: 'CHALLENGE_COMPLETION', count: 1 },
      },
      {
        key: 'streak',
        name: `Phase11 Consistent Practice ${runId}`,
        slug: `${slugPrefix}consistent-practice`,
        criteria: { type: 'CONSISTENT_DAILY_PRACTICE', days: 2 },
      },
      {
        key: 'winner',
        name: `Phase11 Challenge Winner ${runId}`,
        slug: `${slugPrefix}challenge-winner`,
        criteria: { type: 'POINTS_THRESHOLD', minPoints: 999_999 },
      },
      {
        key: 'temp',
        name: `Phase11 Temporary ${runId}`,
        slug: `${slugPrefix}temporary`,
        criteria: { type: 'FIRST_EXAM_COMPLETED' },
      },
    ];

    for (const spec of specs) {
      const response = await gamificationAdmin.agent
        .post(`${API}/admin/gamification/badges`)
        .set('X-CSRF-Token', gamificationAdmin.csrfToken)
        .send({
          name: spec.name,
          slug: spec.slug,
          description: `Phase 11 e2e ${spec.key} badge`,
          criteria: spec.criteria,
        })
        .expect(201);
      const badge = response.body as BadgeView;
      badgeIds.push(badge.id);
      badgeSlugByKey[spec.key] = badge.slug;
      expect(badge.criteria.type).toBe(spec.criteria.type);
    }

    const tempId = badgeIds[badgeIds.length - 1];
    const updated = await gamificationAdmin.agent
      .patch(`${API}/admin/gamification/badges/${tempId}`)
      .set('X-CSRF-Token', gamificationAdmin.csrfToken)
      .send({ description: 'Updated temporary badge', isActive: true })
      .expect(200);
    expect((updated.body as { description: string }).description).toBe('Updated temporary badge');

    const deactivated = await gamificationAdmin.agent
      .delete(`${API}/admin/gamification/badges/${tempId}`)
      .set('X-CSRF-Token', gamificationAdmin.csrfToken)
      .expect(200);
    expect((deactivated.body as BadgeView).isActive).toBe(false);

    const list = await gamificationAdmin.agent.get(`${API}/admin/gamification/badges`).expect(200);
    const listed = list.body as BadgeView[];
    expect(listed.some((badge) => badge.slug === badgeSlugByKey.first)).toBe(true);
    expect(listed.find((badge) => badge.id === tempId)?.isActive).toBe(false);
  });

  it('3. validates and updates reward configuration for deterministic server awards', async () => {
    const invalid = await gamificationAdmin.agent
      .patch(`${API}/admin/gamification/config/rewards`)
      .set('X-CSRF-Token', gamificationAdmin.csrfToken)
      .send({ cbtExamPoints: -1 })
      .expect(400);
    expect((invalid.body as { message: unknown }).message).toBeDefined();

    const response = await gamificationAdmin.agent
      .patch(`${API}/admin/gamification/config/rewards`)
      .set('X-CSRF-Token', gamificationAdmin.csrfToken)
      .send({
        practiceExamPoints: 11,
        cbtExamPoints: 7,
        challengeCompletionFallbackPoints: 0,
        streakDailyPoints: 5,
        badgeAwardPoints: 3,
        streakMilestones: [{ days: 2, points: 15 }],
        performanceMilestones: [
          { key: 'high-score', metric: 'PERCENTAGE', threshold: 80, points: 20 },
          { key: 'perfect-score', metric: 'PERCENTAGE', threshold: 100, points: 50 },
        ],
      })
      .expect(200);
    const config = response.body as {
      challengeCompletionFallbackPoints: number;
      cbtExamPoints: number;
      badgeAwardPoints: number;
      streakDailyPoints: number;
      performanceMilestones: Array<{ key: string; points: number }>;
    };
    expect(config).toMatchObject({
      practiceExamPoints: 11,
      cbtExamPoints: 7,
      challengeCompletionFallbackPoints: 0,
      streakDailyPoints: 5,
      badgeAwardPoints: 3,
    });
    expect(config.performanceMilestones).toHaveLength(2);

    const rules = await gamificationAdmin.agent
      .get(`${API}/admin/gamification/config/rules`)
      .expect(200);
    expect(rules.body as { timezone: string }).toMatchObject({ timezone: 'UTC' });
  });

  it('4. lets challenge admins create, edit, publish and archive challenges', async () => {
    const now = Date.now();
    const response = await challengeAdmin.agent
      .post(`${API}/admin/gamification/challenges`)
      .set('X-CSRF-Token', challengeAdmin.csrfToken)
      .send({
        title: `Phase11 Daily Sprint ${runId}`,
        slug: `${slugPrefix}daily-sprint`,
        description: 'Initial challenge description',
        instructions: 'Answer every question before submitting.',
        challengeType: ChallengeType.DAILY,
        examinationTypeId: examTypeId,
        subjectId,
        topicIds: [topicId],
        questionIds,
        questionCount: questionIds.length,
        durationMinutes: 10,
        startsAt: new Date(now - 60 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
        rewardPoints: 40,
        rewardBadgeSlug: badgeSlugByKey.winner,
        participationRules: { allowLateJoin: true },
      })
      .expect(201);
    const created = response.body as ChallengeView;
    challengeId = created.id;
    expect(created.status).toBe(ChallengeStatus.DRAFT);
    expect(created.slug).toBe(`${slugPrefix}daily-sprint`);
    expect(created.questionCount).toBe(2);
    expect(created.rules.rewards.badgeSlug).toBe(badgeSlugByKey.winner);

    const updated = await challengeAdmin.agent
      .patch(`${API}/admin/gamification/challenges/${challengeId}`)
      .set('X-CSRF-Token', challengeAdmin.csrfToken)
      .send({
        description: 'Updated challenge description',
        durationMinutes: 12,
        instructions: 'Read the instructions and submit before time expires.',
      })
      .expect(200);
    expect((updated.body as ChallengeView).rules.instructions).toContain(
      'submit before time expires',
    );

    await student1.agent
      .get(`${API}/students/me/gamification/challenges/${challengeId}`)
      .expect(404);
    const draftList = await student1.agent
      .get(`${API}/students/me/gamification/challenges`)
      .expect(200);
    expect(
      (draftList.body as { data: ChallengeView[] }).data.some((item) => item.id === challengeId),
    ).toBe(false);

    const published = await challengeAdmin.agent
      .post(`${API}/admin/gamification/challenges/${challengeId}/publish`)
      .set('X-CSRF-Token', challengeAdmin.csrfToken)
      .expect(201);
    const publishedBody = published.body as ChallengeView;
    expect(publishedBody.status).toBe(ChallengeStatus.ACTIVE);
    linkedCbtExamId = publishedBody.cbtExamId ?? publishedBody.cbtExam?.id ?? '';
    expect(linkedCbtExamId).toBeTruthy();

    const exam = await prisma.cbtExam.findUniqueOrThrow({
      where: { id: linkedCbtExamId },
      select: { id: true, status: true, slug: true, questionCount: true },
    });
    expect(exam.status).toBe(CbtExamStatus.ACTIVE);
    expect(exam.slug).toBe(`challenge-${slugPrefix}daily-sprint`);
    expect(exam.questionCount).toBe(2);

    const publishAgain = await challengeAdmin.agent
      .post(`${API}/admin/gamification/challenges/${challengeId}/publish`)
      .set('X-CSRF-Token', challengeAdmin.csrfToken)
      .expect(201);
    expect((publishAgain.body as ChallengeView).id).toBe(challengeId);

    const archiveDraftResponse = await challengeAdmin.agent
      .post(`${API}/admin/gamification/challenges`)
      .set('X-CSRF-Token', challengeAdmin.csrfToken)
      .send({
        title: `Phase11 Archived Challenge ${runId}`,
        slug: `${slugPrefix}archived`,
        challengeType: ChallengeType.CUSTOM,
        examinationTypeId: examTypeId,
        subjectId,
        questionIds: [questionIds[0]],
        questionCount: 1,
        durationMinutes: 5,
        startsAt: new Date(now + 60 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
      })
      .expect(201);
    archivedChallengeId = (archiveDraftResponse.body as ChallengeView).id;

    const archived = await challengeAdmin.agent
      .post(`${API}/admin/gamification/challenges/${archivedChallengeId}/archive`)
      .set('X-CSRF-Token', challengeAdmin.csrfToken)
      .expect(201);
    expect((archived.body as ChallengeView).status).toBe(ChallengeStatus.CANCELLED);

    await student1.agent
      .get(`${API}/students/me/gamification/challenges/${archivedChallengeId}`)
      .expect(404);
  });

  it('5. lets students browse, join, read instructions and start a challenge attempt', async () => {
    const list = await student1.agent
      .get(`${API}/students/me/gamification/challenges?status=active`)
      .expect(200);
    expect(
      (list.body as { data: ChallengeView[] }).data.some((item) => item.id === challengeId),
    ).toBe(true);

    await student3.agent
      .post(`${API}/students/me/gamification/challenges/${challengeId}/start`)
      .set('X-CSRF-Token', student3.csrfToken)
      .expect(403);

    const detail = await student1.agent
      .get(`${API}/students/me/gamification/challenges/${challengeId}`)
      .expect(200);
    const detailBody = detail.body as ChallengeView;
    expect(detailBody.instructions).toContain('Read the instructions');
    expect(detailBody.rewards.badgeSlug).toBe(badgeSlugByKey.winner);
    expect(detailBody.progress?.joined).toBe(false);

    const joined = await student1.agent
      .post(`${API}/students/me/gamification/challenges/${challengeId}/join`)
      .set('X-CSRF-Token', student1.csrfToken)
      .expect(201);
    const joinedBody = joined.body as ChallengeView;
    expect(joinedBody.participant?.status).toBe(ChallengeParticipantStatus.REGISTERED);
    expect(joinedBody.progress?.joined).toBe(true);

    const joinedAgain = await student1.agent
      .post(`${API}/students/me/gamification/challenges/${challengeId}/join`)
      .set('X-CSRF-Token', student1.csrfToken)
      .expect(201);
    expect((joinedAgain.body as ChallengeView).participant?.status).toBe(
      ChallengeParticipantStatus.REGISTERED,
    );

    const start = await student1.agent
      .post(`${API}/students/me/gamification/challenges/${challengeId}/start`)
      .set('X-CSRF-Token', student1.csrfToken)
      .expect(201);
    const started = start.body as StartedChallengeView;
    student1AttemptId = started.attempt.id;
    expect(started.participantStatus).toBe(ChallengeParticipantStatus.ACTIVE);
    expect(started.attempt.questions).toHaveLength(2);

    await student3.agent
      .post(`${API}/students/me/gamification/challenges/${challengeId}/complete`)
      .set('X-CSRF-Token', student3.csrfToken)
      .send({ attemptId: student1AttemptId })
      .expect(403);

    await answerAttempt(student1, started.attempt, 'all-correct');
    const progress = await student1.agent
      .get(`${API}/exam-attempts/${student1AttemptId}/progress`)
      .expect(200);
    expect(progress.body as { answered: number }).toMatchObject({
      answered: 2,
      unanswered: 0,
      total: 2,
    });
  });

  it('6. scores challenge attempts through CBT, awards points/badges once and exposes results', async () => {
    const submitBody = { idempotencyKey: `${runId}-client-submit-key` };
    const submitResponse = await student1.agent
      .post(`${API}/exam-attempts/${student1AttemptId}/submit`)
      .set('X-CSRF-Token', student1.csrfToken)
      .send(submitBody)
      .expect(201);
    const result = submitResponse.body as { percentage: number; totalQuestions: number };
    expect(Number(result.percentage)).toBe(100);
    expect(result.totalQuestions).toBe(2);

    const duplicateSubmit = await student1.agent
      .post(`${API}/exam-attempts/${student1AttemptId}/submit`)
      .set('X-CSRF-Token', student1.csrfToken)
      .send(submitBody)
      .expect(201);
    expect(Number((duplicateSubmit.body as { percentage: number }).percentage)).toBe(100);

    const duplicateComplete = await student1.agent
      .post(`${API}/students/me/gamification/challenges/${challengeId}/complete`)
      .set('X-CSRF-Token', student1.csrfToken)
      .send({ attemptId: student1AttemptId })
      .expect(201);
    const completedBody = duplicateComplete.body as ChallengeResultView;
    expect(completedBody.completed).toBe(true);
    expect(completedBody.participant?.status).toBe(ChallengeParticipantStatus.COMPLETED);
    expect(completedBody.participant?.score).toBe(100);
    expect(completedBody.result?.percentage).toBe(100);
    expect(completedBody.rewards.points).toBe(40);
    expect(completedBody.rewards.badges.map((badge) => badge.slug)).toContain(
      badgeSlugByKey.winner,
    );
    expect(completedBody.completion).toMatchObject({
      processed: false,
      alreadyProcessed: true,
      awardedPoints: 0,
    });

    const points = await student1.agent
      .get(`${API}/students/me/gamification/points?limit=100`)
      .expect(200);
    const pointsBody = points.body as StudentPointsView;
    expect(pointsBody.balance).toBe(134);
    expect(pointsBody.totalEarned).toBe(134);
    expect(pointsBody.history).toHaveLength(9);
    expect(
      pointsBody.history.filter((entry) => entry.referenceType === 'exam_attempt'),
    ).toHaveLength(1);
    expect(
      pointsBody.history.filter((entry) => entry.referenceType === 'challenge_participant'),
    ).toHaveLength(1);
    expect(
      pointsBody.history.find((entry) => entry.referenceType === 'challenge_participant')?.delta,
    ).toBe(40);
    expect(
      pointsBody.history.filter((entry) => entry.reason === PointReason.STUDY_STREAK),
    ).toHaveLength(1);

    const badges = await student1.agent.get(`${API}/students/me/gamification/badges`).expect(200);
    const earnedSlugs = (badges.body as StudentBadgesView).earned.map((badge) => badge.slug);
    expect(earnedSlugs).toEqual(
      expect.arrayContaining([
        badgeSlugByKey.first,
        badgeSlugByKey.high,
        badgeSlugByKey.challenge,
        badgeSlugByKey.winner,
      ]),
    );
    expect(earnedSlugs).not.toContain(badgeSlugByKey.streak);

    const streaks = await student1.agent.get(`${API}/students/me/gamification/streaks`).expect(200);
    const streaksBody = streaks.body as StudentStreaksView;
    expect(streaksBody).toMatchObject({
      currentStreakDays: 1,
      longestStreakDays: 1,
      timezone: 'UTC',
      todayActive: true,
    });
    expect(streaksBody.qualifyingActivities).toEqual(
      expect.arrayContaining(['EXAM_COMPLETED', 'CHALLENGE_COMPLETED']),
    );
  });

  it('7. keeps the points ledger immutable and idempotent for admin adjustments', async () => {
    const first = await adjustPoints(
      gamificationAdmin,
      optOutStudent.id,
      150,
      'phase11-optout-credit',
    );
    expect(first).toMatchObject({ created: true, balance: 150 });
    expect(first.transaction).toMatchObject({
      delta: 150,
      reason: PointReason.ADMIN_ADJUSTMENT,
    });

    const duplicate = await adjustPoints(
      gamificationAdmin,
      optOutStudent.id,
      150,
      'phase11-optout-credit',
    );
    expect(duplicate.created).toBe(false);
    expect(duplicate.transaction.id).toBe(first.transaction.id);
    expect(duplicate.balance).toBe(150);

    const transactions = await gamificationAdmin.agent
      .get(`${API}/admin/gamification/points/transactions?userId=${optOutStudent.id}`)
      .expect(200);
    const ledger = transactions.body as { data: Array<{ referenceType: string | null }> };
    expect(ledger.data.filter((entry) => entry.referenceType === 'admin_adjustment')).toHaveLength(
      1,
    );

    const overdraw = await gamificationAdmin.agent
      .post(`${API}/admin/gamification/points/adjust`)
      .set('X-CSRF-Token', gamificationAdmin.csrfToken)
      .send({ userId: student3.id, delta: -10 })
      .expect(400);
    expect((overdraw.body as { message: string }).message).toContain('negative');

    const suspendedId = studentIds[4];
    const suspendedCredit = await adjustPoints(
      gamificationAdmin,
      suspendedId,
      200,
      'phase11-suspended-credit',
    );
    expect(suspendedCredit.balance).toBe(200);
  });

  it('8. uses one ledger entry per exam and does not double streak rewards on the same UTC day', async () => {
    const examResponse = await superAdmin.agent
      .post(`${API}/admin/cbt-exams`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({
        examinationTypeId: examTypeId,
        subjectId,
        title: `Phase11 Practice Exam ${runId}`,
        durationMinutes: 10,
        questionCount: 1,
        maxAttempts: 5,
        allowReview: true,
      })
      .expect(201);
    standaloneExamId = (examResponse.body as { id: string }).id;

    await superAdmin.agent
      .post(`${API}/admin/cbt-exams/${standaloneExamId}/questions`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .send({ questions: [{ questionId: questionIds[0], points: 1 }] })
      .expect(201);
    await superAdmin.agent
      .post(`${API}/admin/cbt-exams/${standaloneExamId}/publish`)
      .set('X-CSRF-Token', superAdmin.csrfToken)
      .expect(201);

    const start = await student1.agent
      .post(`${API}/cbt-exams/${standaloneExamId}/start`)
      .set('X-CSRF-Token', student1.csrfToken)
      .send({})
      .expect(201);
    const attempt = start.body as AttemptView;
    await answerAttempt(student1, attempt, 'all-correct');
    await student1.agent
      .post(`${API}/exam-attempts/${attempt.id}/submit`)
      .set('X-CSRF-Token', student1.csrfToken)
      .send({ idempotencyKey: `${runId}-practice-submit` })
      .expect(201);

    const points = await student1.agent
      .get(`${API}/students/me/gamification/points?limit=100`)
      .expect(200);
    const pointsBody = points.body as StudentPointsView;
    expect(pointsBody.balance).toBe(141);
    expect(
      pointsBody.history.filter((entry) => entry.reason === PointReason.STUDY_STREAK),
    ).toHaveLength(1);
    expect(
      pointsBody.history.filter(
        (entry) =>
          entry.referenceType === 'exam_attempt' &&
          entry.description?.startsWith('Completed Phase11 Practice Exam'),
      ),
    ).toHaveLength(1);
    expect(
      pointsBody.history.filter((entry) => entry.referenceType === 'performance_milestone'),
    ).toHaveLength(2);

    const badges = await student1.agent.get(`${API}/students/me/gamification/badges`).expect(200);
    const earned = (badges.body as StudentBadgesView).earned;
    expect(earned.filter((badge) => badge.slug === badgeSlugByKey.first)).toHaveLength(1);
    expect(earned.filter((badge) => badge.slug === badgeSlugByKey.high)).toHaveLength(1);
  });

  it('9. completes the challenge for two more students and verifies challenge scores', async () => {
    for (const [session, mode, expectedPoints] of [
      [student2, 'all-correct', 134],
      [student3, 'half-correct', 61],
    ] as const) {
      await session.agent
        .post(`${API}/students/me/gamification/challenges/${challengeId}/join`)
        .set('X-CSRF-Token', session.csrfToken)
        .expect(201);
      const submission = await startAndSubmitChallenge(session, mode);
      expect(submission.resultPercentage).toBe(mode === 'all-correct' ? 100 : 50);
      if (session.id === student2.id) {
        const wrongAttempt = await session.agent
          .post(`${API}/students/me/gamification/challenges/${challengeId}/complete`)
          .set('X-CSRF-Token', session.csrfToken)
          .send({ attemptId: student1AttemptId })
          .expect(404);
        expect((wrongAttempt.body as { message: string }).message).toContain(
          'Exam attempt not found',
        );
      }
      const result = await session.agent
        .get(`${API}/students/me/gamification/challenges/${challengeId}/result`)
        .expect(200);
      expect((result.body as ChallengeResultView).completed).toBe(true);
      expect((result.body as ChallengeResultView).participant?.score).toBe(
        mode === 'all-correct' ? 100 : 50,
      );
      const points = await session.agent.get(`${API}/students/me/gamification/points`).expect(200);
      expect((points.body as StudentPointsView).balance).toBe(expectedPoints);
    }
  });

  it('10. exposes privacy-safe point leaderboards with ties and excludes ineligible students', async () => {
    await gamificationAdmin.agent
      .patch(`${API}/admin/gamification/config/leaderboard`)
      .set('X-CSRF-Token', gamificationAdmin.csrfToken)
      .send({
        enabled: true,
        defaultLimit: 50,
        maxLimit: 100,
        minPointsToAppear: 120,
        publicChallengeLeaderboards: true,
      })
      .expect(200);

    const optOut = await optOutStudent.agent
      .patch(`${API}/students/me/gamification/privacy`)
      .set('X-CSRF-Token', optOutStudent.csrfToken)
      .send({ leaderboardOptOut: true })
      .expect(200);
    expect(optOut.body as { leaderboardOptOut: boolean }).toMatchObject({
      leaderboardOptOut: true,
      hiddenFromLeaderboards: true,
    });

    const publicResponse = await request(server)
      .get(`${API}/leaderboards?scope=all_time&limit=100`)
      .expect(200);
    const publicBody = publicResponse.body as PointsLeaderboardView;
    const alpha = publicBody.entries.find((entry) => entry.displayName === displayName(student1));
    const beta = publicBody.entries.find((entry) => entry.displayName === displayName(student2));
    expect(alpha).toBeDefined();
    expect(beta).toBeDefined();
    expect(alpha?.score).toBe(134);
    expect(beta?.score).toBe(134);
    expect(alpha?.rank).toBe(beta?.rank);
    expect(
      publicBody.entries.some((entry) => entry.displayName === displayName(optOutStudent)),
    ).toBe(false);
    expect(publicBody.entries.some((entry) => entry.displayName === displayName(student3))).toBe(
      false,
    );
    expect(publicBody.entries.some((entry) => entry.displayName.includes('Epsilon'))).toBe(false);
    for (const entry of publicBody.entries) {
      expect(Object.keys(entry).sort()).toEqual([
        'avatarUrl',
        'displayName',
        'isCurrentUser',
        'rank',
        'score',
      ]);
      expect(entry.displayName).not.toContain('@');
    }

    const daily = await request(server)
      .get(`${API}/leaderboards?scope=daily&limit=100`)
      .expect(200);
    const weekly = await request(server)
      .get(`${API}/leaderboards?scope=weekly&limit=100`)
      .expect(200);
    const monthly = await request(server)
      .get(`${API}/leaderboards?scope=monthly&limit=100`)
      .expect(200);
    for (const response of [daily, weekly, monthly]) {
      expect(
        (response.body as PointsLeaderboardView).entries.some(
          (entry) => entry.displayName === displayName(student1),
        ),
      ).toBe(true);
    }

    const authenticated = await student1.agent
      .get(`${API}/leaderboards?scope=all_time&limit=100`)
      .expect(200);
    const authenticatedBody = authenticated.body as PointsLeaderboardView;
    expect(authenticatedBody.currentUser).toMatchObject({
      rank: alpha?.rank,
      score: 134,
      hidden: false,
      optedOut: false,
    });
    expect(
      authenticatedBody.entries.find((entry) => entry.displayName === displayName(student1))
        ?.isCurrentUser,
    ).toBe(true);

    const optedOutView = await optOutStudent.agent
      .get(`${API}/leaderboards?scope=all_time&limit=100`)
      .expect(200);
    expect((optedOutView.body as PointsLeaderboardView).currentUser).toMatchObject({
      hidden: true,
      optedOut: true,
      rank: null,
    });

    await request(server).get(`${API}/leaderboards?scope=challenge`).expect(400);
  });

  it('11. ranks challenge leaderboards with ties and removes opted-out students safely', async () => {
    const response = await request(server)
      .get(`${API}/leaderboards/challenges/${challengeId}?limit=100`)
      .expect(200);
    const body = response.body as ChallengeLeaderboardView;
    const alpha = body.entries.find((entry) => entry.displayName === displayName(student1));
    const beta = body.entries.find((entry) => entry.displayName === displayName(student2));
    const gamma = body.entries.find((entry) => entry.displayName === displayName(student3));
    expect(alpha).toMatchObject({ rank: 1, score: 100 });
    expect(beta).toMatchObject({ rank: 1, score: 100 });
    expect(gamma).toMatchObject({ rank: 3, score: 50 });
    expect(alpha?.rank).toBe(beta?.rank);
    for (const entry of body.entries) {
      expect(Object.keys(entry).sort()).toEqual([
        'avatarUrl',
        'completedAt',
        'correctCount',
        'displayName',
        'isCurrentUser',
        'rank',
        'score',
        'timeSpentSeconds',
      ]);
    }

    const viaQuery = await request(server)
      .get(`${API}/leaderboards?scope=challenge&challengeId=${challengeId}`)
      .expect(200);
    expect((viaQuery.body as ChallengeLeaderboardView).challenge.id).toBe(challengeId);

    const hide = await student2.agent
      .patch(`${API}/students/me/gamification/privacy`)
      .set('X-CSRF-Token', student2.csrfToken)
      .send({ leaderboardOptOut: true })
      .expect(200);
    expect((hide.body as { leaderboardOptOut: boolean }).leaderboardOptOut).toBe(true);

    const refreshed = await request(server)
      .get(`${API}/leaderboards/challenges/${challengeId}?limit=100`)
      .expect(200);
    const refreshedBody = refreshed.body as ChallengeLeaderboardView;
    expect(
      refreshedBody.entries.find((entry) => entry.displayName === displayName(student2)),
    ).toBeUndefined();
    expect(
      refreshedBody.entries.find((entry) => entry.displayName === displayName(student1)),
    ).toMatchObject({ rank: 1, score: 100 });
    expect(
      refreshedBody.entries.find((entry) => entry.displayName === displayName(student3)),
    ).toMatchObject({ rank: 2, score: 50 });

    const pointsAfterOptOut = await request(server)
      .get(`${API}/leaderboards?scope=all_time&limit=100`)
      .expect(200);
    expect(
      (pointsAfterOptOut.body as PointsLeaderboardView).entries.some(
        (entry) => entry.displayName === displayName(student2),
      ),
    ).toBe(false);

    const rankings = await student2.agent
      .get(`${API}/students/me/gamification/rankings`)
      .expect(200);
    const rankingsBody = rankings.body as StudentRankingsView;
    for (const scope of ['daily', 'weekly', 'monthly', 'all_time']) {
      expect(rankingsBody.leaderboards[scope]).toMatchObject({
        rank: null,
        hidden: true,
      });
    }
    expect(rankingsBody.challenges[0]).toMatchObject({
      challengeId,
      rank: null,
      hidden: true,
    });
  });

  it('12. runs idempotent background jobs for badges, leaderboards and streaks', async () => {
    await challengeAdmin.agent
      .post(`${API}/admin/gamification/jobs/run`)
      .set('X-CSRF-Token', challengeAdmin.csrfToken)
      .send({ job: 'badge-evaluation', userId: student2.id })
      .expect(403);

    await prisma.studentStatistics.update({
      where: { userId: student2.id },
      data: { currentStreakDays: 2, longestStreakDays: 2 },
    });
    const badgeJob = await gamificationAdmin.agent
      .post(`${API}/admin/gamification/jobs/run`)
      .set('X-CSRF-Token', gamificationAdmin.csrfToken)
      .send({ job: 'badge-evaluation', userId: student2.id })
      .expect(201);
    expect(badgeJob.body as { badgesAwarded: number }).toMatchObject({ badgesAwarded: 1 });
    const repeatBadgeJob = await gamificationAdmin.agent
      .post(`${API}/admin/gamification/jobs/run`)
      .set('X-CSRF-Token', gamificationAdmin.csrfToken)
      .send({ job: 'badge-evaluation', userId: student2.id })
      .expect(201);
    expect(repeatBadgeJob.body as { badgesAwarded: number }).toMatchObject({
      badgesAwarded: 0,
    });

    const student2Badges = await student2.agent
      .get(`${API}/students/me/gamification/badges`)
      .expect(200);
    expect(
      (student2Badges.body as StudentBadgesView).earned.some(
        (badge) => badge.slug === badgeSlugByKey.streak,
      ),
    ).toBe(true);
    const student2Points = await student2.agent
      .get(`${API}/students/me/gamification/points?limit=100`)
      .expect(200);
    expect((student2Points.body as StudentPointsView).balance).toBe(137);
    expect(
      (student2Points.body as StudentPointsView).history.filter(
        (entry) => entry.referenceType === 'user_badge',
      ),
    ).toHaveLength(5);

    const beforeRecalculate = await prisma.leaderboard.count();
    const recalc = await gamificationAdmin.agent
      .post(`${API}/admin/gamification/leaderboards/recalculate`)
      .set('X-CSRF-Token', gamificationAdmin.csrfToken)
      .send({})
      .expect(201);
    const recalcBody = recalc.body as {
      periods: Array<{ kind: string; entries: number }>;
      challenges: number;
      challengeEntries: number;
    };
    expect(recalcBody.periods.map((period) => period.kind)).toEqual([
      'daily',
      'weekly',
      'monthly',
      'all_time',
    ]);
    expect(recalcBody.challenges).toBeGreaterThanOrEqual(1);
    expect(recalcBody.challengeEntries).toBe(2);
    const afterFirstRecalc = await prisma.leaderboard.count();
    expect(afterFirstRecalc).toBeGreaterThanOrEqual(beforeRecalculate);
    await gamificationAdmin.agent
      .post(`${API}/admin/gamification/leaderboards/recalculate`)
      .set('X-CSRF-Token', gamificationAdmin.csrfToken)
      .send({})
      .expect(201);
    const afterSecondRecalc = await prisma.leaderboard.count();
    expect(afterSecondRecalc).toBe(afterFirstRecalc);

    const persisted = await gamificationAdmin.agent
      .get(`${API}/admin/gamification/leaderboards`)
      .expect(200);
    const persistedBoards = persisted.body as Leaderboard[];
    expect(persistedBoards.some((board) => board.scope === 'CHALLENGE')).toBe(true);
    expect(
      persistedBoards.filter((board) => board.scope === 'GLOBAL').length,
    ).toBeGreaterThanOrEqual(1);

    await prisma.studentStatistics.update({
      where: { userId: student3.id },
      data: {
        currentStreakDays: 4,
        longestStreakDays: 6,
        lastActivityAt: new Date(Date.now() - 3 * 86_400_000),
      },
    });
    const maintenance = await gamificationAdmin.agent
      .post(`${API}/admin/gamification/jobs/run`)
      .set('X-CSRF-Token', gamificationAdmin.csrfToken)
      .send({ job: 'streak-maintenance' })
      .expect(201);
    expect((maintenance.body as { reset: number }).reset).toBeGreaterThanOrEqual(1);
    const student3Streaks = await student3.agent
      .get(`${API}/students/me/gamification/streaks`)
      .expect(200);
    expect(student3Streaks.body as StudentStreaksView).toMatchObject({
      currentStreakDays: 0,
      longestStreakDays: 6,
      todayActive: false,
    });
  });

  it('13. runs challenge lifecycle and exposes admin reporting and job permissions', async () => {
    await prisma.challenge.update({
      where: { id: challengeId },
      data: { endsAt: new Date(Date.now() - 60_000) },
    });
    const lifecycle = await gamificationAdmin.agent
      .post(`${API}/admin/gamification/jobs/run`)
      .set('X-CSRF-Token', gamificationAdmin.csrfToken)
      .send({ job: 'challenge-lifecycle' })
      .expect(201);
    expect((lifecycle.body as { completed: number }).completed).toBeGreaterThanOrEqual(1);

    const exam = await prisma.cbtExam.findUniqueOrThrow({
      where: { id: linkedCbtExamId },
      select: { status: true },
    });
    expect(exam.status).toBe(CbtExamStatus.CLOSED);
    const challenge = await prisma.challenge.findUniqueOrThrow({
      where: { id: challengeId },
      select: { status: true },
    });
    expect(challenge.status).toBe(ChallengeStatus.COMPLETED);

    const adminDetail = await challengeAdmin.agent
      .get(`${API}/admin/gamification/challenges/${challengeId}`)
      .expect(200);
    expect((adminDetail.body as ChallengeView).cbtExam?.status).toBe(CbtExamStatus.CLOSED);

    const participants = await challengeAdmin.agent
      .get(`${API}/admin/gamification/challenges/${challengeId}/participants`)
      .expect(200);
    expect((participants.body as { data: unknown[] }).data).toHaveLength(3);

    const finalLeaderboard = await request(server)
      .get(`${API}/leaderboards/challenges/${challengeId}`)
      .expect(200);
    expect((finalLeaderboard.body as ChallengeLeaderboardView).entries).toHaveLength(2);

    const reports = await challengeAdmin.agent.get(`${API}/admin/gamification/reports`).expect(200);
    expect(
      (reports.body as { totals: { ledgerEntries: number } }).totals.ledgerEntries,
    ).toBeGreaterThan(0);

    await optOutStudent.agent
      .post(`${API}/students/me/gamification/challenges/${challengeId}/join`)
      .set('X-CSRF-Token', optOutStudent.csrfToken)
      .expect(400);
  });
});
