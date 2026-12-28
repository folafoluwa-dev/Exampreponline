import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ExtractedQuestionStatus,
  ExtractionReviewDecision,
  QuestionDifficulty,
  QuestionSource,
  QuestionType,
  Prisma,
} from '@prisma/client';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { QuestionsService } from '../questions/questions.service';
import { EditExtractedQuestionDto } from './dto/extraction.dto';
import { ExtractionJobsService } from './extraction-jobs.service';

@Injectable()
export class ExtractionReviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly questions: QuestionsService,
    private readonly jobs: ExtractionJobsService,
  ) {}

  async get(id: string) {
    const row = await this.prisma.extractedQuestion.findUnique({
      where: { id },
      include: {
        scanSource: { select: { id: true, title: true, year: true, sourceFileMediaId: true } },
        scannedPage: {
          select: {
            id: true,
            pageNumber: true,
            rawText: true,
            status: true,
            processingError: true,
          },
        },
        reviews: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            reviewerId: true,
            decision: true,
            notes: true,
            editedPayload: true,
            createdAt: true,
          },
        },
        topicAssociations: {
          select: { topicId: true, isPrimary: true, topic: { select: { name: true } } },
        },
      },
    });
    if (!row) throw new NotFoundException('Extracted question not found');
    return row;
  }

  async edit(actorId: string, id: string, dto: EditExtractedQuestionDto) {
    const row = await this.prisma.extractedQuestion.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        suggestedTopicId: true,
        topicAssociations: { select: { topicId: true } },
      },
    });
    if (!row) throw new NotFoundException('Extracted question not found');
    if (
      new Set<ExtractedQuestionStatus>([
        ExtractedQuestionStatus.APPROVED,
        ExtractedQuestionStatus.REJECTED,
        ExtractedQuestionStatus.DUPLICATE,
      ]).has(row.status)
    )
      throw new ConflictException('This extraction is no longer editable');
    const topicIds = dto.topicIds ?? row.topicAssociations.map((topic) => topic.topicId);
    await this.validateTaxonomy(
      dto.examinationTypeId,
      dto.subjectId,
      topicIds,
      dto.subtopicId ?? null,
    );
    return this.prisma.$transaction(async (tx) => {
      const primaryTopicId = topicIds[0] ?? null;
      const updated = await tx.extractedQuestion.update({
        where: { id },
        data: {
          stem: dto.stem.trim(),
          options: dto.options as unknown as Prisma.InputJsonValue,
          proposedAnswer: dto.proposedAnswer ?? null,
          explanation: dto.explanation ?? null,
          passageText: dto.passageText ?? null,
          suggestedExaminationTypeId: dto.examinationTypeId,
          suggestedSubjectId: dto.subjectId,
          suggestedTopicId: primaryTopicId,
          suggestedSubtopicId: dto.subtopicId ?? null,
          suggestedDifficulty: dto.difficulty ?? QuestionDifficulty.MEDIUM,
          suggestedQuestionType: dto.questionType ?? QuestionType.SINGLE_CHOICE,
          suggestedYear: dto.year ?? null,
          status: ExtractedQuestionStatus.PENDING_REVIEW,
          processingError: null,
        },
        select: { id: true, status: true, updatedAt: true },
      });
      await tx.extractedQuestionTopic.deleteMany({ where: { extractedQuestionId: id } });
      if (topicIds.length)
        await tx.extractedQuestionTopic.createMany({
          data: topicIds.map((topicId, index) => ({
            extractedQuestionId: id,
            topicId,
            isPrimary: index === 0,
          })),
        });
      await tx.extractionReview.create({
        data: {
          extractedQuestionId: id,
          reviewerId: actorId,
          decision: ExtractionReviewDecision.NEEDS_CORRECTION,
          notes: 'Candidate edited by reviewer',
          editedPayload: { ...dto } as unknown as Prisma.InputJsonValue,
        },
      });
      return updated;
    });
  }

  async approve(actor: AuthenticatedUser, id: string, request: Request, notes?: string) {
    const row = await this.prisma.extractedQuestion.findUnique({
      where: { id },
      include: {
        scanSource: { select: { title: true, pastQuestionPaperId: true, year: true } },
        topicAssociations: { orderBy: { isPrimary: 'desc' }, select: { topicId: true } },
      },
    });
    if (!row) throw new NotFoundException('Extracted question not found');
    if (row.approvedQuestionId || row.status === ExtractedQuestionStatus.APPROVED)
      throw new ConflictException('This extraction has already been approved');
    const reviewable = new Set<ExtractedQuestionStatus>([
      ExtractedQuestionStatus.PENDING_REVIEW,
      ExtractedQuestionStatus.NEEDS_CORRECTION,
    ]);
    if (!reviewable.has(row.status))
      throw new ConflictException('This extraction is not eligible for approval');
    const examinationTypeId = row.suggestedExaminationTypeId;
    const subjectId = row.suggestedSubjectId;
    if (!examinationTypeId || !subjectId || !row.stem?.trim())
      throw new BadRequestException(
        'Examination type, subject, and question text are required before approval',
      );
    const topicIds = row.topicAssociations.map((topic) => topic.topicId);
    await this.validateTaxonomy(examinationTypeId, subjectId, topicIds, row.suggestedSubtopicId);
    const rawOptions = Array.isArray(row.options)
      ? (row.options as Array<{ label?: string; content?: string; isCorrect?: boolean | null }>)
      : [];
    const proposed = row.proposedAnswer?.trim().toLowerCase();
    const options = rawOptions.map((option, index) => {
      const answerMatches = Boolean(
        proposed &&
        (option.label?.trim().toLowerCase() === proposed ||
          option.content?.trim().toLowerCase() === proposed),
      );
      return {
        label: option.label?.trim() || String.fromCharCode(65 + index),
        content: option.content?.trim() || '',
        isCorrect: option.isCorrect === true || answerMatches,
        sortOrder: index,
      };
    });
    if (!options.length || !options.some((option) => option.isCorrect))
      throw new BadRequestException('A reviewer must identify the correct answer before approval');
    const dto = {
      examinationTypeId,
      subjectId,
      topicId: topicIds[0] ?? null,
      topicIds,
      subtopicId: row.suggestedSubtopicId,
      pastQuestionPaperId: row.scanSource.pastQuestionPaperId,
      stem: row.stem,
      passageText: row.passageText,
      difficulty: row.suggestedDifficulty ?? QuestionDifficulty.MEDIUM,
      questionType: row.suggestedQuestionType ?? QuestionType.SINGLE_CHOICE,
      source: QuestionSource.PAST_PAPER,
      sourceReference: `Scan ${row.scanSource.title} (${row.suggestedYear ?? row.scanSource.year}), page ${row.scannedPageId ? ((await this.prisma.scannedPage.findUnique({ where: { id: row.scannedPageId }, select: { pageNumber: true } }))?.pageNumber ?? 'unknown') : 'unknown'}${row.sourceQuestionNumber ? `, question ${row.sourceQuestionNumber}` : ''}; extraction ${row.id}`,
      examinationYear: row.suggestedYear ?? row.scanSource.year,
      options,
      ...(row.explanation ? { explanation: { content: row.explanation } } : {}),
    };
    return this.prisma.$transaction(
      async (tx) => {
        const current = await tx.extractedQuestion.findUnique({
          where: { id },
          select: { status: true, approvedQuestionId: true },
        });
        if (!current || current.approvedQuestionId || !reviewable.has(current.status))
          throw new ConflictException('Extraction is no longer eligible for approval');
        const question = await this.questions.createPublishedFromExtraction(
          tx,
          actor.id,
          dto,
          request,
        );
        await tx.extractedQuestion.update({
          where: { id },
          data: {
            status: ExtractedQuestionStatus.APPROVED,
            reviewedById: actor.id,
            reviewedAt: new Date(),
            approvedQuestionId: question.id,
            reviewNotes: notes ?? null,
          },
        });
        await tx.extractionReview.create({
          data: {
            extractedQuestionId: id,
            reviewerId: actor.id,
            decision: ExtractionReviewDecision.APPROVED,
            notes: notes ?? null,
            editedPayload: { ...dto },
          },
        });
        return { extractedQuestionId: id, questionId: question.id, publicationStatus: 'PUBLISHED' };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async reject(actorId: string, id: string, notes?: string) {
    const row = await this.prisma.extractedQuestion.findUnique({
      where: { id },
      select: { status: true },
    });
    if (!row) throw new NotFoundException('Extracted question not found');
    if (row.status === ExtractedQuestionStatus.APPROVED)
      throw new ConflictException('An approved extraction cannot be rejected');
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.extractedQuestion.update({
        where: { id },
        data: {
          status: ExtractedQuestionStatus.REJECTED,
          reviewedById: actorId,
          reviewedAt: new Date(),
          reviewNotes: notes ?? null,
        },
        select: { id: true, status: true, reviewedAt: true },
      });
      await tx.extractionReview.create({
        data: {
          extractedQuestionId: id,
          reviewerId: actorId,
          decision: ExtractionReviewDecision.REJECTED,
          notes: notes ?? null,
        },
      });
      return updated;
    });
  }

  async requestReprocessing(
    actor: AuthenticatedUser,
    id: string,
    request: Request,
    notes?: string,
  ) {
    const row = await this.prisma.extractedQuestion.findUnique({
      where: { id },
      select: { scanSourceId: true, status: true },
    });
    if (!row) throw new NotFoundException('Extracted question not found');
    if (row.status === ExtractedQuestionStatus.APPROVED)
      throw new ConflictException('Approved questions cannot be reprocessed');
    await this.prisma.$transaction(async (tx) => {
      await tx.extractedQuestion.update({
        where: { id },
        data: {
          status: ExtractedQuestionStatus.NEEDS_CORRECTION,
          reviewedById: actor.id,
          reviewedAt: new Date(),
          reviewNotes: notes ?? 'Requested reprocessing',
        },
      });
      await tx.extractionReview.create({
        data: {
          extractedQuestionId: id,
          reviewerId: actor.id,
          decision: ExtractionReviewDecision.NEEDS_CORRECTION,
          notes: notes ?? 'Requested reprocessing',
        },
      });
    });
    return this.jobs.reprocessSource(actor.id, row.scanSourceId, request);
  }

  async bulkApprove(actor: AuthenticatedUser, ids: string[], request: Request, notes?: string) {
    const results = await Promise.all(
      ids.map(async (id) => {
        try {
          return { id, result: await this.approve(actor, id, request, notes) };
        } catch (error) {
          return {
            id,
            error: error instanceof Error ? error.message : 'Unable to approve candidate',
          };
        }
      }),
    );
    return {
      approved: results.filter((item) => 'result' in item).length,
      failed: results.filter((item) => 'error' in item).length,
      results,
    };
  }

  async bulkReject(actorId: string, ids: string[], notes?: string) {
    const results = await Promise.all(
      ids.map(async (id) => {
        try {
          return { id, result: await this.reject(actorId, id, notes) };
        } catch (error) {
          return {
            id,
            error: error instanceof Error ? error.message : 'Unable to reject candidate',
          };
        }
      }),
    );
    return {
      rejected: results.filter((item) => 'result' in item).length,
      failed: results.filter((item) => 'error' in item).length,
      results,
    };
  }

  private async validateTaxonomy(
    examinationTypeId: string,
    subjectId: string,
    topicIds: string[],
    subtopicId: string | null,
  ) {
    const association = await this.prisma.examinationTypeSubject.findUnique({
      where: { examinationTypeId_subjectId: { examinationTypeId, subjectId } },
      select: { id: true },
    });
    const [examType, subject] = await Promise.all([
      this.prisma.examinationType.findFirst({
        where: { id: examinationTypeId, isActive: true },
        select: { id: true },
      }),
      this.prisma.subject.findFirst({
        where: { id: subjectId, isActive: true },
        select: { id: true },
      }),
    ]);
    if (!association || !examType || !subject)
      throw new BadRequestException(
        'Classification must use active examination types and subjects already linked in the catalogue',
      );
    if (topicIds.length) {
      const count = await this.prisma.topic.count({
        where: { id: { in: topicIds }, subjectId, isActive: true },
      });
      if (count !== new Set(topicIds).size)
        throw new BadRequestException(
          'Every topic must be active and belong to the selected subject',
        );
    }
    if (subtopicId) {
      const subtopic = await this.prisma.subtopic.findFirst({
        where: { id: subtopicId, isActive: true, topic: { subjectId, isActive: true } },
        select: { id: true, topicId: true },
      });
      if (!subtopic || !topicIds.includes(subtopic.topicId))
        throw new BadRequestException('Subtopic must belong to one of the selected topics');
    }
  }
}
