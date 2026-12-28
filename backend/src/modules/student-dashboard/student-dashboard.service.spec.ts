import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { StudentDashboardService } from './student-dashboard.service';

describe('StudentDashboardService', () => {
  const resultRow = (percentage: number, submittedAt: Date, isCorrect = true) => ({
    percentage: percentage as never,
    correctCount: isCorrect ? 1 : 0,
    wrongCount: isCorrect ? 0 : 1,
    unansweredCount: 0,
    timeSpentSeconds: 75,
    submittedAt,
    attempt: {
      startedAt: submittedAt,
      cbtExam: {
        examinationType: { id: 'exam-type', name: 'JAMB' },
        subject: { id: 'subject', name: 'Mathematics' },
      },
      questions: [
        {
          answer: { isCorrect, answeredAt: submittedAt },
          sourceQuestion: {
            subjectId: 'subject',
            subject: { id: 'subject', name: 'Mathematics' },
            topic: { id: 'topic', name: 'Algebra' },
            topicAssociations: [{ topic: { id: 'topic', name: 'Algebra' } }],
          },
        },
      ],
    },
  });

  function createService() {
    const prisma = {
      examResult: { aggregate: jest.fn(), findMany: jest.fn() },
      examAttempt: { count: jest.fn(), findMany: jest.fn() },
      bookmark: { findMany: jest.fn(), count: jest.fn(), upsert: jest.fn(), deleteMany: jest.fn() },
      studyPlan: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      studyPlanItem: {
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        deleteMany: jest.fn(),
      },
      userBadge: { findMany: jest.fn() },
      examinationType: { findFirst: jest.fn() },
      examinationTypeSubject: { findFirst: jest.fn() },
      subject: { findFirst: jest.fn() },
      topic: { findFirst: jest.fn() },
      subtopic: { findFirst: jest.fn() },
      question: { findFirst: jest.fn(), findMany: jest.fn() },
      cbtExam: { findMany: jest.fn() },
    };
    return { prisma, service: new StudentDashboardService(prisma as never) };
  }

  it('uses stored exam results for dashboard averages and recent activity', async () => {
    const { prisma, service } = createService();
    prisma.examResult.aggregate.mockResolvedValue({
      _count: { _all: 2 },
      _avg: { percentage: 72.5 },
      _max: { percentage: 90 },
    });
    prisma.examAttempt.count.mockResolvedValue(2);
    prisma.examAttempt.findMany.mockResolvedValue([]);
    prisma.examResult.findMany.mockResolvedValue([]);
    prisma.bookmark.findMany.mockResolvedValue([]);
    prisma.studyPlan.findFirst.mockResolvedValue(null);
    prisma.userBadge.findMany.mockResolvedValue([]);

    const dashboard = await service.dashboard('student-a');

    expect(dashboard.summary).toEqual({
      totalExamsAttempted: 2,
      averageScore: 72.5,
      highestScore: 90,
    });
    expect(prisma.examResult.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { attempt: { userId: 'student-a' }, submittedAt: { not: null } },
      }),
    );
  });

  it('calculates subject, topic, exam type and trend analytics from completed results', async () => {
    const { prisma, service } = createService();
    const rows = Array.from({ length: 6 }, (_, index) =>
      resultRow(index < 3 ? 50 : 80, new Date(Date.UTC(2026, 0, index + 1)), index >= 3),
    );
    prisma.examResult.findMany.mockResolvedValue(rows);

    const analytics = await service.analytics('student-a');

    expect(analytics.totals).toMatchObject({
      completedExams: 6,
      correct: 3,
      incorrect: 3,
      unanswered: 0,
      timeSpentSeconds: 450,
    });
    expect(analytics.bySubject[0]).toMatchObject({
      id: 'subject',
      name: 'Mathematics',
      correct: 3,
      incorrect: 3,
      averageScore: 50,
    });
    expect(analytics.byTopic[0]).toMatchObject({ id: 'topic', name: 'Algebra', questions: 6 });
    expect(analytics.byExaminationType[0]).toMatchObject({ id: 'exam-type', completedExams: 6 });
    expect(analytics.trendDirection).toBe('IMPROVING');
  });

  it('scopes bookmark operations to the authenticated student and only exposes published questions', async () => {
    const { prisma, service } = createService();
    prisma.question.findFirst.mockResolvedValue({ id: 'question-a' });
    prisma.bookmark.upsert.mockResolvedValue({ id: 'bookmark-a', questionId: 'question-a' });
    prisma.bookmark.deleteMany.mockResolvedValue({ count: 1 });

    await service.addBookmark('student-a', 'question-a');
    await service.removeBookmark('student-a', 'question-a');

    expect(prisma.question.findFirst).toHaveBeenCalledTimes(1);
    const questionCalls = prisma.question.findFirst.mock as unknown as { calls: unknown[][] };
    const questionQuery = questionCalls.calls[0]?.[0] as {
      where: { id: string; publicationStatus: string };
    };
    expect(questionQuery.where).toMatchObject({ id: 'question-a', publicationStatus: 'PUBLISHED' });
    expect(prisma.bookmark.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId_questionId: { userId: 'student-a', questionId: 'question-a' } },
      }),
    );
    expect(prisma.bookmark.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'student-a', questionId: 'question-a' },
    });
  });

  it('filters bookmarks by taxonomy with paginated results', async () => {
    const { prisma, service } = createService();
    prisma.bookmark.count.mockResolvedValue(1);
    prisma.bookmark.findMany.mockResolvedValue([]);

    const result = await service.listBookmarks('student-a', {
      page: 2,
      limit: 10,
      examinationTypeId: 'exam-type',
      subjectId: 'subject',
      topicId: 'topic',
    });

    expect(result.meta).toMatchObject({ page: 2, limit: 10, total: 1 });
    const bookmarkCalls = prisma.bookmark.findMany.mock as unknown as { calls: unknown[][] };
    const query = bookmarkCalls.calls[0]?.[0] as {
      skip: number;
      where: { userId: string; question: { OR: unknown[] } };
    };
    expect(query.skip).toBe(10);
    expect(query.where.userId).toBe('student-a');
    expect(query.where.question.OR).toHaveLength(2);
  });

  it('rejects access to another student study plan', async () => {
    const { prisma, service } = createService();
    prisma.studyPlan.findFirst.mockResolvedValue(null);

    await expect(service.getStudyPlan('student-a', 'plan-b')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.studyPlan.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'plan-b', userId: 'student-a' } }),
    );
  });

  it('rejects duplicate named tasks for a plan and deadline', async () => {
    const { prisma, service } = createService();
    prisma.studyPlan.findFirst.mockResolvedValue({
      id: 'plan-a',
      userId: 'student-a',
      examinationTypeId: null,
    });
    prisma.studyPlanItem.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate task', {
        code: 'P2002',
        clientVersion: '7.10.1',
      }),
    );

    await expect(
      service.addStudyTask('student-a', 'plan-a', {
        title: 'Algebra',
        scheduledDate: '2027-01-05',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('recommends published questions and practice exams for measured weak areas', async () => {
    const { prisma, service } = createService();
    prisma.examResult.findMany.mockResolvedValue([
      resultRow(40, new Date('2026-01-01T00:00:00Z'), false),
    ]);
    prisma.question.findMany.mockResolvedValue([{ id: 'published-question' }]);
    prisma.cbtExam.findMany.mockResolvedValue([{ id: 'practice-exam' }]);

    const recommendations = await service.recommendations('student-a');

    expect(recommendations.reviewAreas).toContainEqual(
      expect.objectContaining({ subject: 'Mathematics', averageScore: 0 }),
    );
    expect(recommendations.recommendedQuestions).toEqual([{ id: 'published-question' }]);
    expect(recommendations.practiceExaminations).toEqual([{ id: 'practice-exam' }]);
  });
});
