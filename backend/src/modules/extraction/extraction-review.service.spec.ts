import {
  ExtractedQuestionStatus,
  QuestionDifficulty,
  QuestionType,
  ExtractionReviewDecision,
} from '@prisma/client';
import { ExtractionReviewService } from './extraction-review.service';

describe('ExtractionReviewService approval boundary', () => {
  const extracted = {
    id: 'candidate-id',
    status: ExtractedQuestionStatus.PENDING_REVIEW,
    approvedQuestionId: null,
    stem: 'Choose the correct answer.',
    options: [{ label: 'A', content: 'First option', isCorrect: null }],
    proposedAnswer: null,
    explanation: null,
    passageText: null,
    suggestedExaminationTypeId: 'exam-id',
    suggestedSubjectId: 'subject-id',
    suggestedTopicId: null,
    suggestedSubtopicId: null,
    suggestedYear: 2024,
    suggestedDifficulty: QuestionDifficulty.MEDIUM,
    suggestedQuestionType: QuestionType.SINGLE_CHOICE,
    scannedPageId: null,
    sourceQuestionNumber: '1',
    scanSource: { title: 'Licensed paper', year: 2024, pastQuestionPaperId: 'paper-id' },
    topicAssociations: [],
  };

  it('does not publish an extraction until a reviewer supplies a correct answer and approves it', async () => {
    const tx = {
      extractedQuestion: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ status: extracted.status, approvedQuestionId: null }),
      },
      extractionReview: { create: jest.fn() },
      extractedQuestionUpdate: jest.fn(),
    };
    const prisma = {
      extractedQuestion: { findUnique: jest.fn().mockResolvedValue(extracted) },
      examinationTypeSubject: { findUnique: jest.fn().mockResolvedValue({ id: 'link' }) },
      examinationType: { findFirst: jest.fn().mockResolvedValue({ id: 'exam-id' }) },
      subject: { findFirst: jest.fn().mockResolvedValue({ id: 'subject-id' }) },
      $transaction: jest.fn(),
    };
    const questions = { createPublishedFromExtraction: jest.fn() };
    const service = new ExtractionReviewService(prisma as never, questions as never, {} as never);
    await expect(
      service.approve({ id: 'reviewer-id' } as never, 'candidate-id', {} as never),
    ).rejects.toThrow('identify the correct answer');
    expect(questions.createPublishedFromExtraction).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.extractionReview.create).not.toHaveBeenCalled();
  });

  it('creates the published question only during an explicit human approval', async () => {
    const options = [{ label: 'A', content: 'First option', isCorrect: true }];
    const tx = {
      extractedQuestion: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ status: extracted.status, approvedQuestionId: null }),
        update: jest.fn().mockResolvedValue({}),
      },
      extractionReview: {
        create: jest.fn().mockResolvedValue({ decision: ExtractionReviewDecision.APPROVED }),
      },
    };
    const prisma = {
      extractedQuestion: { findUnique: jest.fn().mockResolvedValue({ ...extracted, options }) },
      examinationTypeSubject: { findUnique: jest.fn().mockResolvedValue({ id: 'link' }) },
      examinationType: { findFirst: jest.fn().mockResolvedValue({ id: 'exam-id' }) },
      subject: { findFirst: jest.fn().mockResolvedValue({ id: 'subject-id' }) },
      $transaction: jest.fn((callback: (client: unknown) => unknown) => callback(tx)),
    };
    const questions = {
      createPublishedFromExtraction: jest.fn().mockResolvedValue({ id: 'published-question-id' }),
    };
    const service = new ExtractionReviewService(prisma as never, questions as never, {} as never);
    const result = await service.approve(
      { id: 'reviewer-id' } as never,
      'candidate-id',
      {} as never,
    );
    expect(questions.createPublishedFromExtraction).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      extractedQuestionId: 'candidate-id',
      questionId: 'published-question-id',
      publicationStatus: 'PUBLISHED',
    });
    expect(tx.extractedQuestion.update).toHaveBeenCalled();
  });
});
