import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  AttemptStatus,
  CbtExamStatus,
  Prisma,
  QuestionStatus,
  StudyPlanStatus,
} from '@prisma/client';
import { buildPaginationMeta, getPaginationSkip } from '../../common/utils/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { EntitlementsService } from '../payments/entitlements.service';
import {
  CreateStudyPlanDto,
  CreateStudyTaskDto,
  ListBookmarksDto,
  UpdateStudyPlanDto,
  UpdateStudyTaskDto,
} from './dto/student-dashboard.dto';

const publishedQuestionWhere = {
  publicationStatus: QuestionStatus.PUBLISHED,
  deletedAt: null,
} satisfies Prisma.QuestionWhereInput;

const bookmarkQuestionSelect = {
  id: true,
  stem: true,
  passageText: true,
  difficulty: true,
  questionType: true,
  examinationYear: true,
  examinationType: { select: { id: true, name: true, slug: true } },
  subject: { select: { id: true, name: true, slug: true } },
  topic: { select: { id: true, name: true } },
  topicAssociations: {
    select: { topic: { select: { id: true, name: true } } },
  },
  options: {
    orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
    select: { id: true, label: true, content: true, imageMedia: { select: { publicUrl: true } } },
  },
} satisfies Prisma.QuestionSelect;

type ExamResultRow = {
  percentage: Prisma.Decimal;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  timeSpentSeconds: number;
  submittedAt: Date | null;
  attempt: {
    startedAt: Date;
    cbtExam: null | {
      examinationType: { id: string; name: string };
      subject: null | { id: string; name: string };
    };
    questions: Array<{
      answer: { isCorrect: boolean | null; answeredAt: Date | null } | null;
      sourceQuestion: null | {
        subjectId: string;
        subject: { id: string; name: string };
        topic: null | { id: string; name: string };
        topicAssociations: Array<{ topic: { id: string; name: string } }>;
      };
    }>;
  };
};

type Bucket = {
  id: string;
  name: string;
  attemptCount: number;
  sampleCount: number;
  scoreTotal: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  timeSpentSeconds: number;
};

@Injectable()
export class StudentDashboardService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly entitlements?: EntitlementsService,
  ) {}

  async dashboard(userId: string) {
    const since = new Date();
    since.setUTCDate(since.getUTCDate() - 29);
    since.setUTCHours(0, 0, 0, 0);
    const [
      resultSummary,
      totalExamAttempts,
      recentAttempts,
      activityAttempts,
      bookmarks,
      plan,
      badges,
    ] = await Promise.all([
      this.prisma.examResult.aggregate({
        where: { attempt: { userId }, submittedAt: { not: null } },
        _count: { _all: true },
        _avg: { percentage: true },
        _max: { percentage: true },
      }),
      this.prisma.examAttempt.count({ where: { userId } }),
      this.prisma.examAttempt.findMany({
        where: { userId },
        orderBy: { startedAt: 'desc' },
        take: 10,
        select: {
          id: true,
          mode: true,
          status: true,
          examTitleSnapshot: true,
          startedAt: true,
          submittedAt: true,
          timeSpentSeconds: true,
          cbtExam: {
            select: {
              examinationType: { select: { id: true, name: true } },
              subject: { select: { id: true, name: true } },
            },
          },
          result: {
            select: {
              score: true,
              maxScore: true,
              percentage: true,
              correctCount: true,
              wrongCount: true,
              unansweredCount: true,
              passed: true,
              submittedAt: true,
            },
          },
        },
      }),
      this.prisma.examAttempt.findMany({
        where: { userId, startedAt: { gte: since } },
        orderBy: { startedAt: 'asc' },
        select: { startedAt: true, submittedAt: true, status: true, timeSpentSeconds: true },
      }),
      this.prisma.bookmark.findMany({
        where: { userId, question: publishedQuestionWhere },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { id: true, createdAt: true, question: { select: bookmarkQuestionSelect } },
      }),
      this.prisma.studyPlan.findFirst({
        where: { userId, status: StudyPlanStatus.ACTIVE },
        orderBy: [{ endDate: 'asc' }, { updatedAt: 'desc' }],
        include: {
          examinationType: { select: { id: true, name: true } },
          items: {
            orderBy: [{ scheduledDate: 'asc' }, { createdAt: 'asc' }],
            include: {
              subject: { select: { id: true, name: true } },
              topic: { select: { id: true, name: true } },
              subtopic: { select: { id: true, name: true } },
            },
          },
        },
      }),
      this.prisma.userBadge.findMany({
        where: { userId },
        orderBy: { awardedAt: 'desc' },
        take: 20,
        select: {
          awardedAt: true,
          awardReason: true,
          badge: {
            select: {
              id: true,
              name: true,
              slug: true,
              description: true,
              iconMedia: { select: { publicUrl: true } },
            },
          },
        },
      }),
    ]);

    const activityByDay = new Map<
      string,
      { attemptsStarted: number; attemptsCompleted: number; timeSpentSeconds: number }
    >();
    for (let offset = 0; offset < 30; offset++) {
      const date = new Date(since);
      date.setUTCDate(since.getUTCDate() + offset);
      activityByDay.set(date.toISOString().slice(0, 10), {
        attemptsStarted: 0,
        attemptsCompleted: 0,
        timeSpentSeconds: 0,
      });
    }
    for (const attempt of activityAttempts) {
      const key = attempt.startedAt.toISOString().slice(0, 10);
      const day = activityByDay.get(key);
      if (!day) continue;
      day.attemptsStarted += 1;
      if (attempt.submittedAt || attempt.status === AttemptStatus.GRADED)
        day.attemptsCompleted += 1;
      day.timeSpentSeconds += attempt.timeSpentSeconds;
    }

    const currentStudyPlan = plan
      ? {
          ...plan,
          targetScore: plan.targetScore === null ? null : Number(plan.targetScore),
          progress: {
            totalTasks: plan.items.length,
            completedTasks: plan.items.filter((item) => item.status === 'COMPLETED').length,
            outstandingTasks: plan.items.filter(
              (item) => item.status !== 'COMPLETED' && item.status !== 'SKIPPED',
            ).length,
            targetQuestions: plan.items.reduce((sum, item) => sum + item.targetQuestionCount, 0),
            completedQuestions: plan.items.reduce(
              (sum, item) => sum + item.completedQuestionCount,
              0,
            ),
          },
        }
      : null;

    return {
      summary: {
        totalExamsAttempted: totalExamAttempts,
        averageScore:
          resultSummary._avg.percentage === null ? null : Number(resultSummary._avg.percentage),
        highestScore:
          resultSummary._max.percentage === null ? null : Number(resultSummary._max.percentage),
      },
      recentAttempts,
      scoreTrend: await this.scoreTrend(userId, 90),
      studyActivity: [...activityByDay.entries()].map(([date, values]) => ({ date, ...values })),
      bookmarks,
      currentStudyPlan,
      achievements: badges,
    };
  }

  async advancedAnalytics(userId: string) {
    if (!this.entitlements) {
      throw new ForbiddenException(
        'An active subscription with advanced analytics access is required',
      );
    }
    await this.entitlements.assertAdvancedAnalytics(userId);
    const analytics = await this.analytics(userId);
    return {
      ...analytics,
      premium: {
        generatedAt: new Date().toISOString(),
        feature: 'advanced_analytics',
        insight: 'Advanced analytics is enabled for your current plan.',
      },
    };
  }

  async analytics(userId: string) {
    const rows = (await this.prisma.examResult.findMany({
      where: { attempt: { userId }, submittedAt: { not: null } },
      orderBy: [{ submittedAt: 'asc' }, { computedAt: 'asc' }],
      select: {
        percentage: true,
        correctCount: true,
        wrongCount: true,
        unansweredCount: true,
        timeSpentSeconds: true,
        submittedAt: true,
        attempt: {
          select: {
            startedAt: true,
            cbtExam: {
              select: {
                examinationType: { select: { id: true, name: true } },
                subject: { select: { id: true, name: true } },
              },
            },
            questions: {
              select: {
                answer: { select: { isCorrect: true, answeredAt: true } },
                sourceQuestion: {
                  select: {
                    subjectId: true,
                    subject: { select: { id: true, name: true } },
                    topic: { select: { id: true, name: true } },
                    topicAssociations: { select: { topic: { select: { id: true, name: true } } } },
                  },
                },
              },
            },
          },
        },
      },
    })) as ExamResultRow[];

    const examTypes = new Map<string, Bucket>();
    const subjects = new Map<string, Bucket>();
    const topics = new Map<string, Bucket>();
    let correct = 0;
    let incorrect = 0;
    let unanswered = 0;
    let timeSpentSeconds = 0;
    for (const row of rows) {
      const percentage = Number(row.percentage);
      const type = row.attempt.cbtExam?.examinationType;
      if (type) this.addResultToBucket(examTypes, type.id, type.name, percentage, row);
      const examSubject = row.attempt.cbtExam?.subject;
      for (const q of row.attempt.questions) {
        const subject = q.sourceQuestion?.subject ?? examSubject;
        if (subject) {
          this.addQuestionToBucket(subjects, subject.id, subject.name, q.answer);
        }
        if (q.sourceQuestion) {
          const associatedTopics = q.sourceQuestion.topicAssociations.map(
            (association) => association.topic,
          );
          if (q.sourceQuestion.topic) associatedTopics.push(q.sourceQuestion.topic);
          for (const topic of new Map(associatedTopics.map((item) => [item.id, item])).values()) {
            this.addQuestionToBucket(topics, topic.id, topic.name, q.answer);
          }
        }
      }
      correct += row.correctCount;
      incorrect += row.wrongCount;
      unanswered += row.unansweredCount;
      timeSpentSeconds += row.timeSpentSeconds;
    }

    const subjectPerformance = this.finalizeBuckets(subjects);
    const topicPerformance = this.finalizeBuckets(topics);
    const examinationTypePerformance = this.finalizeBuckets(examTypes);
    const orderedSubjects = [...subjectPerformance].sort((a, b) => b.averageScore - a.averageScore);
    const orderedTopics = [...topicPerformance].sort((a, b) => a.averageScore - b.averageScore);
    return {
      totals: {
        completedExams: rows.length,
        correct,
        incorrect,
        unanswered,
        timeSpentSeconds,
        averageScore: rows.length
          ? rows.reduce((sum, row) => sum + Number(row.percentage), 0) / rows.length
          : null,
      },
      byExaminationType: examinationTypePerformance,
      bySubject: subjectPerformance,
      byTopic: topicPerformance,
      strongestSubjects: orderedSubjects.slice(0, 3),
      weakestSubjects: [...orderedSubjects].reverse().slice(0, 3),
      areasForImprovement: [
        ...orderedTopics,
        ...[...subjectPerformance].filter((item) => item.averageScore < 60),
      ]
        .filter((item) => item.averageScore < 60 && item.questions >= 3)
        .sort((a, b) => a.averageScore - b.averageScore),
      scoreTrend: this.buildScoreTrend(rows),
      trendDirection: this.getTrendDirection(rows),
    };
  }

  async listBookmarks(userId: string, query: ListBookmarksDto) {
    const where: Prisma.BookmarkWhereInput = {
      userId,
      question: {
        ...publishedQuestionWhere,
        ...(query.examinationTypeId ? { examinationTypeId: query.examinationTypeId } : {}),
        ...(query.subjectId ? { subjectId: query.subjectId } : {}),
        ...(query.topicId
          ? {
              OR: [
                { topicId: query.topicId },
                { topicAssociations: { some: { topicId: query.topicId } } },
              ],
            }
          : {}),
      },
    };
    const [total, data] = await Promise.all([
      this.prisma.bookmark.count({ where }),
      this.prisma.bookmark.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: getPaginationSkip(query.page, query.limit),
        take: query.limit,
        select: { id: true, createdAt: true, question: { select: bookmarkQuestionSelect } },
      }),
    ]);
    return { data, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async addBookmark(userId: string, questionId: string) {
    const question = await this.prisma.question.findFirst({
      where: { id: questionId, ...publishedQuestionWhere },
      select: { id: true },
    });
    if (!question) throw new NotFoundException('Published question not found');
    return this.prisma.bookmark.upsert({
      where: { userId_questionId: { userId, questionId } },
      create: { userId, questionId },
      update: {},
      select: { id: true, questionId: true, createdAt: true },
    });
  }

  async removeBookmark(userId: string, questionId: string) {
    const result = await this.prisma.bookmark.deleteMany({ where: { userId, questionId } });
    return { questionId, removed: result.count > 0 };
  }

  async listStudyPlans(userId: string) {
    return this.prisma.studyPlan.findMany({
      where: { userId },
      orderBy: [{ status: 'asc' }, { endDate: 'asc' }, { updatedAt: 'desc' }],
      include: {
        examinationType: { select: { id: true, name: true } },
        _count: { select: { items: true } },
      },
    });
  }

  async getStudyPlan(userId: string, planId: string) {
    const plan = await this.prisma.studyPlan.findFirst({
      where: { id: planId, userId },
      include: {
        examinationType: { select: { id: true, name: true } },
        items: {
          orderBy: [{ scheduledDate: 'asc' }, { createdAt: 'asc' }],
          include: {
            subject: { select: { id: true, name: true } },
            topic: { select: { id: true, name: true } },
            subtopic: { select: { id: true, name: true } },
          },
        },
      },
    });
    if (!plan) throw new NotFoundException('Study plan not found');
    return plan;
  }

  async createStudyPlan(userId: string, dto: CreateStudyPlanDto) {
    this.assertPlanDates(dto.startDate, dto.endDate);
    if (dto.examinationTypeId) await this.assertActiveExamType(dto.examinationTypeId);
    return this.prisma.studyPlan.create({
      data: {
        userId,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        examinationTypeId: dto.examinationTypeId ?? null,
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        targetScore: dto.targetScore ?? null,
        dailyQuestionGoal: dto.dailyQuestionGoal ?? 0,
        status: dto.status ?? StudyPlanStatus.ACTIVE,
      },
    });
  }

  async updateStudyPlan(userId: string, planId: string, dto: UpdateStudyPlanDto) {
    const current = await this.getStudyPlan(userId, planId);
    const startDate = dto.startDate ?? current.startDate.toISOString().slice(0, 10);
    const endDate = dto.endDate ?? current.endDate.toISOString().slice(0, 10);
    this.assertPlanDates(startDate, endDate);
    if (dto.examinationTypeId) await this.assertActiveExamType(dto.examinationTypeId);
    return this.prisma.studyPlan.update({
      where: { id: planId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
        ...(dto.examinationTypeId !== undefined
          ? { examinationTypeId: dto.examinationTypeId }
          : {}),
        ...(dto.startDate !== undefined ? { startDate: new Date(dto.startDate) } : {}),
        ...(dto.endDate !== undefined ? { endDate: new Date(dto.endDate) } : {}),
        ...(dto.targetScore !== undefined ? { targetScore: dto.targetScore } : {}),
        ...(dto.dailyQuestionGoal !== undefined
          ? { dailyQuestionGoal: dto.dailyQuestionGoal }
          : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });
  }

  async deleteStudyPlan(userId: string, planId: string) {
    await this.getStudyPlan(userId, planId);
    await this.prisma.studyPlan.delete({ where: { id: planId } });
    return { id: planId, deleted: true };
  }

  async addStudyTask(userId: string, planId: string, dto: CreateStudyTaskDto) {
    const plan = await this.getStudyPlan(userId, planId);
    await this.assertTaskTaxonomy(
      plan.examinationTypeId,
      dto.subjectId,
      dto.topicId,
      dto.subtopicId,
    );
    try {
      return await this.prisma.studyPlanItem.create({
        data: {
          studyPlanId: planId,
          title: dto.title.trim(),
          scheduledDate: new Date(dto.scheduledDate),
          subjectId: dto.subjectId ?? null,
          topicId: dto.topicId ?? null,
          subtopicId: dto.subtopicId ?? null,
          targetQuestionCount: dto.targetQuestionCount ?? 0,
          completedQuestionCount: dto.completedQuestionCount ?? 0,
          status: dto.status ?? 'PENDING',
          notes: dto.notes?.trim() || null,
        },
      });
    } catch (error) {
      this.throwOnDuplicateTask(error);
      throw error;
    }
  }

  async updateStudyTask(userId: string, planId: string, taskId: string, dto: UpdateStudyTaskDto) {
    const plan = await this.getStudyPlan(userId, planId);
    const current = await this.prisma.studyPlanItem.findFirst({
      where: { id: taskId, studyPlanId: planId },
    });
    if (!current) throw new NotFoundException('Study task not found');
    const subjectId = dto.subjectId === undefined ? current.subjectId : dto.subjectId;
    const topicId = dto.topicId === undefined ? current.topicId : dto.topicId;
    const subtopicId = dto.subtopicId === undefined ? current.subtopicId : dto.subtopicId;
    await this.assertTaskTaxonomy(
      plan.examinationTypeId,
      subjectId ?? undefined,
      topicId ?? undefined,
      subtopicId ?? undefined,
    );
    try {
      return await this.prisma.studyPlanItem.update({
        where: { id: taskId },
        data: {
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.scheduledDate !== undefined
            ? { scheduledDate: new Date(dto.scheduledDate) }
            : {}),
          ...(dto.subjectId !== undefined ? { subjectId: dto.subjectId } : {}),
          ...(dto.topicId !== undefined ? { topicId: dto.topicId } : {}),
          ...(dto.subtopicId !== undefined ? { subtopicId: dto.subtopicId } : {}),
          ...(dto.targetQuestionCount !== undefined
            ? { targetQuestionCount: dto.targetQuestionCount }
            : {}),
          ...(dto.completedQuestionCount !== undefined
            ? { completedQuestionCount: dto.completedQuestionCount }
            : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes.trim() || null } : {}),
        },
      });
    } catch (error) {
      this.throwOnDuplicateTask(error);
      throw error;
    }
  }

  async deleteStudyTask(userId: string, planId: string, taskId: string) {
    await this.getStudyPlan(userId, planId);
    const result = await this.prisma.studyPlanItem.deleteMany({
      where: { id: taskId, studyPlanId: planId },
    });
    if (!result.count) throw new NotFoundException('Study task not found');
    return { id: taskId, deleted: true };
  }

  async recommendations(userId: string) {
    const analytics = await this.analytics(userId);
    const weakSubjects = analytics.bySubject.filter((item) => item.averageScore < 65);
    const weakTopics = analytics.byTopic.filter((item) => item.averageScore < 65);
    const subjectIds = weakSubjects.map((item) => item.id);
    const topicIds = weakTopics.map((item) => item.id);
    const questionWhere: Prisma.QuestionWhereInput = {
      ...publishedQuestionWhere,
      OR: [
        ...(subjectIds.length ? [{ subjectId: { in: subjectIds } }] : []),
        ...(topicIds.length
          ? [
              { topicId: { in: topicIds } },
              { topicAssociations: { some: { topicId: { in: topicIds } } } },
            ]
          : []),
      ],
    };
    const weakExamTypeIds = analytics.byExaminationType
      .filter((item) => item.averageScore < 65)
      .map((item) => item.id);
    const [questions, practiceExams] = await Promise.all([
      subjectIds.length || topicIds.length
        ? this.prisma.question.findMany({
            where: questionWhere,
            orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
            take: 20,
            select: bookmarkQuestionSelect,
          })
        : Promise.resolve([]),
      weakExamTypeIds.length || subjectIds.length
        ? this.prisma.cbtExam.findMany({
            where: {
              status: CbtExamStatus.ACTIVE,
              deletedAt: null,
              mode: 'PRACTICE',
              AND: [
                { OR: [{ startsAt: null }, { startsAt: { lte: new Date() } }] },
                { OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] },
                {
                  OR: [
                    ...(weakExamTypeIds.length
                      ? [{ examinationTypeId: { in: weakExamTypeIds } }]
                      : []),
                    ...(subjectIds.length ? [{ subjectId: { in: subjectIds } }] : []),
                  ],
                },
              ],
            },
            orderBy: { publishedAt: 'desc' },
            take: 10,
            select: {
              id: true,
              title: true,
              description: true,
              durationMinutes: true,
              questionCount: true,
              examinationType: { select: { id: true, name: true } },
              subject: { select: { id: true, name: true } },
            },
          })
        : Promise.resolve([]),
    ]);
    const lowSubjects = weakSubjects.map((item) => ({
      subject: item.name,
      averageScore: item.averageScore,
      completedQuestions: item.questions,
    }));
    const lowTopics = weakTopics.map((item) => ({
      topic: item.name,
      averageScore: item.averageScore,
      completedQuestions: item.questions,
    }));
    return {
      generatedAt: new Date(),
      reviewAreas: [...lowSubjects, ...lowTopics],
      recommendedQuestions: questions,
      practiceExaminations: practiceExams,
      performanceDirection: analytics.trendDirection,
      messages: [
        ...(lowSubjects.length || lowTopics.length
          ? ['Review the listed subjects and topics using the recommended published questions.']
          : []),
        ...(analytics.trendDirection === 'IMPROVING'
          ? ['Recent exam scores are improving. Keep your current study routine consistent.']
          : analytics.trendDirection === 'DECLINING'
            ? [
                'Recent exam scores have declined. Review recent mistakes and schedule focused practice.',
              ]
            : []),
        ...(!lowSubjects.length && !lowTopics.length
          ? ['There is not enough completed exam data to identify weak areas yet.']
          : []),
      ],
    };
  }

  private async scoreTrend(userId: string, days: number) {
    const since = new Date();
    since.setUTCDate(since.getUTCDate() - days + 1);
    since.setUTCHours(0, 0, 0, 0);
    const rows = await this.prisma.examResult.findMany({
      where: { attempt: { userId }, submittedAt: { gte: since } },
      orderBy: [{ submittedAt: 'asc' }, { computedAt: 'asc' }],
      select: { percentage: true, submittedAt: true },
    });
    return this.buildScoreTrend(rows);
  }

  private buildScoreTrend(rows: Array<{ percentage: Prisma.Decimal; submittedAt: Date | null }>) {
    const byDate = new Map<string, { count: number; scoreTotal: number }>();
    for (const row of rows) {
      if (!row.submittedAt) continue;
      const date = row.submittedAt.toISOString().slice(0, 10);
      const current = byDate.get(date) ?? { count: 0, scoreTotal: 0 };
      current.count += 1;
      current.scoreTotal += Number(row.percentage);
      byDate.set(date, current);
    }
    return [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, row]) => ({ date, exams: row.count, averageScore: row.scoreTotal / row.count }));
  }

  private getTrendDirection(rows: Array<{ percentage: Prisma.Decimal }>) {
    if (rows.length < 6) return 'INSUFFICIENT_DATA';
    const recent = rows.slice(-3).reduce((sum, row) => sum + Number(row.percentage), 0) / 3;
    const previous = rows.slice(-6, -3).reduce((sum, row) => sum + Number(row.percentage), 0) / 3;
    if (recent - previous >= 3) return 'IMPROVING';
    if (previous - recent >= 3) return 'DECLINING';
    return 'STABLE';
  }

  private addResultToBucket(
    map: Map<string, Bucket>,
    id: string,
    name: string,
    score: number,
    row: ExamResultRow,
  ) {
    const bucket = map.get(id) ?? {
      id,
      name,
      attemptCount: 0,
      sampleCount: 0,
      scoreTotal: 0,
      correct: 0,
      incorrect: 0,
      unanswered: 0,
      timeSpentSeconds: 0,
    };
    bucket.attemptCount += 1;
    bucket.sampleCount += row.correctCount + row.wrongCount + row.unansweredCount;
    bucket.scoreTotal += score;
    bucket.correct += row.correctCount;
    bucket.incorrect += row.wrongCount;
    bucket.unanswered += row.unansweredCount;
    bucket.timeSpentSeconds += row.timeSpentSeconds;
    map.set(id, bucket);
  }

  private addQuestionToBucket(
    map: Map<string, Bucket>,
    id: string,
    name: string,
    answer: { isCorrect: boolean | null; answeredAt: Date | null } | null,
  ) {
    const bucket = map.get(id) ?? {
      id,
      name,
      attemptCount: 0,
      sampleCount: 0,
      scoreTotal: 0,
      correct: 0,
      incorrect: 0,
      unanswered: 0,
      timeSpentSeconds: 0,
    };
    bucket.sampleCount += 1;
    bucket.scoreTotal += answer?.isCorrect ? 100 : 0;
    if (!answer?.answeredAt) bucket.unanswered += 1;
    else if (answer.isCorrect) bucket.correct += 1;
    else bucket.incorrect += 1;
    map.set(id, bucket);
  }

  private finalizeBuckets(map: Map<string, Bucket>) {
    return [...map.values()].map((bucket) => {
      const questions = bucket.sampleCount;
      return {
        id: bucket.id,
        name: bucket.name,
        completedExams: bucket.attemptCount,
        questions,
        correct: bucket.correct,
        incorrect: bucket.incorrect,
        unanswered: bucket.unanswered,
        averageScore: bucket.scoreTotal / Math.max(1, bucket.attemptCount || bucket.sampleCount),
        timeSpentSeconds: bucket.timeSpentSeconds,
      };
    });
  }

  private assertPlanDates(startDate: string, endDate: string) {
    if (new Date(endDate).getTime() < new Date(startDate).getTime()) {
      throw new BadRequestException('Study plan end date must be on or after its start date');
    }
  }

  private async assertActiveExamType(examinationTypeId: string) {
    const type = await this.prisma.examinationType.findFirst({
      where: { id: examinationTypeId, isActive: true },
      select: { id: true },
    });
    if (!type) throw new BadRequestException('Examination type is not available');
  }

  private async assertTaskTaxonomy(
    examinationTypeId: string | null,
    subjectId?: string | null,
    topicId?: string | null,
    subtopicId?: string | null,
  ) {
    if (topicId && !subjectId) {
      const topic = await this.prisma.topic.findFirst({
        where: { id: topicId, isActive: true },
        select: { subjectId: true },
      });
      if (!topic) throw new BadRequestException('Topic is not available');
      subjectId = topic.subjectId;
    }
    if (subjectId) {
      const subject = await this.prisma.subject.findFirst({
        where: { id: subjectId, isActive: true },
        select: { id: true },
      });
      if (!subject) throw new BadRequestException('Subject is not available');
      if (examinationTypeId) {
        const association = await this.prisma.examinationTypeSubject.findFirst({
          where: { examinationTypeId, subjectId },
          select: { id: true },
        });
        if (!association)
          throw new BadRequestException('Subject is not part of this examination type');
      }
    }
    if (topicId) {
      const topic = await this.prisma.topic.findFirst({
        where: { id: topicId, isActive: true, ...(subjectId ? { subjectId } : {}) },
        select: { id: true },
      });
      if (!topic) throw new BadRequestException('Topic does not belong to this subject');
    }
    if (subtopicId) {
      const subtopic = await this.prisma.subtopic.findFirst({
        where: { id: subtopicId, isActive: true, ...(topicId ? { topicId } : {}) },
        select: { id: true },
      });
      if (!subtopic) throw new BadRequestException('Subtopic does not belong to this topic');
    }
  }

  private throwOnDuplicateTask(error: unknown): never | void {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictException('A task with this title is already scheduled for this date');
    }
  }
}
