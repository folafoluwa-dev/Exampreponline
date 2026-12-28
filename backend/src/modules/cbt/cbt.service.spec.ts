import { AttemptMode, AttemptStatus } from '@prisma/client';
import { CbtService } from './cbt.service';
import { ExamScoringService } from './exam-scoring.service';

describe('CbtService attempt access and answer visibility', () => {
  const findFirst = jest.fn();
  const prisma = { examAttempt: { findFirst } };
  const service = new CbtService(prisma as never, new ExamScoringService());

  beforeEach(() => findFirst.mockReset());

  it('scopes every attempt read to the authenticated user', async () => {
    findFirst.mockResolvedValue(null);
    await expect(service.getAttemptView('attempt-id', 'student-id')).rejects.toThrow('Exam attempt not found');
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'attempt-id', userId: 'student-id' } }));
  });

  it('does not reveal correctness or explanations during a mock attempt', async () => {
    findFirst.mockResolvedValue({
      id: 'attempt-id', cbtExamId: 'exam-id', mode: AttemptMode.CBT,
      status: AttemptStatus.IN_PROGRESS, examTitleSnapshot: 'Mock', startedAt: new Date(),
      expiresAt: null, submittedAt: null, questions: [{ sourceQuestionId: 'question-id', order: 0,
        stem: 'Question?', imageUrl: null, questionTypeSnapshot: 'SINGLE_CHOICE', isFlagged: false,
        answer: null, explanation: 'Private explanation', options: [
          { id: 'option-id', label: 'A', content: 'Answer', imageUrl: null, isCorrect: true, sortOrder: 0 },
        ],
      }], result: null,
    });
    const view = await service.getAttemptView('attempt-id', 'student-id');
    expect(view.questions[0].options[0]).not.toHaveProperty('isCorrect');
    expect(view.questions[0]).not.toHaveProperty('explanation');
  });

  it('triggers gamification only after the submit transaction commits', async () => {
    const events: string[] = [];
    const result = { id: 'result-id', attemptId: 'attempt-id' };
    const $transaction = jest.fn(async (callback: (tx: unknown) => Promise<unknown>) => {
      const tx = { marker: 'tx' };
      const value = await callback(tx);
      events.push('committed');
      return value;
    });
    const submitPrisma = {
      $transaction,
      examAttempt: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'attempt-id',
          userId: 'student-id',
          status: AttemptStatus.IN_PROGRESS,
          questions: [],
          result: null,
          startedAt: new Date(),
          expiresAt: null,
          durationMinutesSnapshot: 10,
          examTitleSnapshot: 'Test',
          mode: AttemptMode.CBT,
          negativeMarkingEnabledSnapshot: false,
          negativeMarksPerWrongSnapshot: null,
          submissionIdempotencyKey: null,
          passMarkSnapshot: null,
          scoringRulesSnapshot: null,
          configSnapshot: null,
        }),
      },
    };
    const gamification = {
      handleExamSubmitted: jest.fn(async () => {
        events.push('gamification');
      }),
    };
    const prismaTx = {
      examAttempt: {
        findFirst: submitPrisma.examAttempt.findFirst,
        update: jest.fn().mockResolvedValue({}),
      },
      examResult: { create: jest.fn().mockResolvedValue(result) },
    };
    $transaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) => {
      const value = await callback(prismaTx);
      events.push('committed');
      return value;
    });
    const submitService = new CbtService(
      submitPrisma as never,
      new ExamScoringService(),
      gamification as never,
    );

    await submitService.submit('student-id', 'attempt-id', 'idem-1');

    expect(gamification.handleExamSubmitted).toHaveBeenCalledWith('student-id', 'attempt-id');
    expect(events).toEqual(['committed', 'gamification']);
  });

  it('does not fail a submitted exam when gamification processing throws', async () => {
    const result = { id: 'result-id', attemptId: 'attempt-id' };
    const prismaTx = {
      examAttempt: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'attempt-id',
          userId: 'student-id',
          status: AttemptStatus.IN_PROGRESS,
          questions: [],
          result: null,
          startedAt: new Date(),
          expiresAt: null,
          durationMinutesSnapshot: 10,
          examTitleSnapshot: 'Test',
          mode: AttemptMode.CBT,
          negativeMarkingEnabledSnapshot: false,
          negativeMarksPerWrongSnapshot: null,
          passMarkSnapshot: null,
          scoringRulesSnapshot: null,
          configSnapshot: null,
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      examResult: { create: jest.fn().mockResolvedValue(result) },
    };
    const submitPrisma = {
      $transaction: jest.fn(async (callback: (tx: unknown) => Promise<unknown>) =>
        callback(prismaTx),
      ),
    };
    const gamification = {
      handleExamSubmitted: jest.fn().mockRejectedValue(new Error('gamification down')),
    };
    const submitService = new CbtService(
      submitPrisma as never,
      new ExamScoringService(),
      gamification as never,
    );

    await expect(
      submitService.submit('student-id', 'attempt-id', 'idem-1'),
    ).resolves.toEqual(result);
    expect(gamification.handleExamSubmitted).toHaveBeenCalledTimes(1);
  });
});
