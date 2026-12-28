import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Prisma,
  QuestionDifficulty,
  QuestionSource,
  QuestionStatus,
  QuestionType,
} from '@prisma/client';
import { randomInt } from 'node:crypto';
import { Request } from 'express';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import {
  buildPaginationMeta,
  getPaginationSkip,
  PaginatedResult,
} from '../../common/utils/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { isPrismaUniqueConstraintError, PERMISSIONS } from '../auth/rbac.constants';
import { AuditService } from '../audit/audit.service';
import { MediaService } from '../media/media.service';
import { EntitlementsService } from '../payments/entitlements.service';
import { PREMIUM_FEATURES } from '../payments/payments.constants';
import {
  AdminListQuestionsQueryDto,
  BulkCreateQuestionsDto,
  CreateQuestionDto,
  ListQuestionsQueryDto,
  QuestionExplanationInputDto,
  QuestionFilterQueryDto,
  RandomQuestionQueryDto,
  ReplaceQuestionOptionsDto,
  SearchQuestionsQueryDto,
  UpdateQuestionDto,
} from './dto/question.dto';
import {
  normalizeAndValidateOptions,
  NormalizedQuestionOption,
  QuestionOptionDraft,
} from './question-rules';

const mediaSelect = {
  id: true,
  mimeType: true,
  altText: true,
  publicUrl: true,
  width: true,
  height: true,
} satisfies Prisma.MediaAssetSelect;

const publicQuestionSelect = {
  id: true,
  examinationTypeId: true,
  subjectId: true,
  topicId: true,
  subtopicId: true,
  stem: true,
  passageText: true,
  difficulty: true,
  questionType: true,
  source: true,
  sourceReference: true,
  examinationYear: true,
  imageMediaId: true,
  pastQuestionPaperId: true,
  pastQuestionPaper: {
    select: { id: true, title: true, year: true, isPremium: true },
  },
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
  examinationType: { select: { id: true, name: true, slug: true } },
  subject: { select: { id: true, name: true, slug: true } },
  topic: { select: { id: true, name: true, slug: true } },
  topicAssociations: { select: { topic: { select: { id: true, name: true, slug: true } } } },
  subtopic: { select: { id: true, name: true, slug: true } },
  imageMedia: { select: mediaSelect },
  options: {
    orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
    select: {
      id: true,
      label: true,
      content: true,
      sortOrder: true,
      imageMediaId: true,
      imageMedia: { select: mediaSelect },
    },
  },
} satisfies Prisma.QuestionSelect;

const adminQuestionSelect = {
  id: true,
  examinationTypeId: true,
  subjectId: true,
  topicId: true,
  subtopicId: true,
  pastQuestionPaperId: true,
  stem: true,
  passageText: true,
  difficulty: true,
  questionType: true,
  publicationStatus: true,
  source: true,
  sourceReference: true,
  examinationYear: true,
  imageMediaId: true,
  createdById: true,
  reviewedById: true,
  reviewedAt: true,
  publishedById: true,
  publishedAt: true,
  version: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  examinationType: { select: { id: true, name: true, slug: true, isActive: true } },
  subject: { select: { id: true, name: true, slug: true, isActive: true } },
  topic: { select: { id: true, name: true, slug: true, isActive: true } },
  topicAssociations: {
    select: { topic: { select: { id: true, name: true, slug: true, isActive: true } } },
  },
  subtopic: { select: { id: true, name: true, slug: true, isActive: true } },
  imageMedia: { select: mediaSelect },
  options: {
    orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
    select: {
      id: true,
      label: true,
      content: true,
      isCorrect: true,
      sortOrder: true,
      imageMediaId: true,
      imageMedia: { select: mediaSelect },
      createdAt: true,
      updatedAt: true,
    },
  },
  explanation: {
    select: {
      id: true,
      questionId: true,
      content: true,
      imageMediaId: true,
      imageMedia: { select: mediaSelect },
      createdAt: true,
      updatedAt: true,
    },
  },
} satisfies Prisma.QuestionSelect;

const explanationSelect = {
  id: true,
  questionId: true,
  content: true,
  imageMediaId: true,
  imageMedia: { select: mediaSelect },
  createdAt: true,
  updatedAt: true,
  question: {
    select: {
      pastQuestionPaper: { select: { isPremium: true } },
    },
  },
} satisfies Prisma.QuestionExplanationSelect;

type MediaRow = Prisma.MediaAssetGetPayload<{ select: typeof mediaSelect }>;
type PublicQuestionRow = Prisma.QuestionGetPayload<{ select: typeof publicQuestionSelect }>;
type AdminQuestionRow = Prisma.QuestionGetPayload<{ select: typeof adminQuestionSelect }>;
type ExplanationRow = Prisma.QuestionExplanationGetPayload<{ select: typeof explanationSelect }>;
type ExplanationViewRow = Omit<ExplanationRow, 'question'> & {
  question?: ExplanationRow['question'];
};

type QuestionFilterFields = Pick<
  QuestionFilterQueryDto,
  | 'examinationTypeId'
  | 'subjectId'
  | 'topicId'
  | 'subtopicId'
  | 'year'
  | 'difficulty'
  | 'questionType'
  | 'search'
>;

interface ResolvedReferences {
  examinationTypeId: string | null;
  subjectId: string;
  topicId: string | null;
  subtopicId: string | null;
  pastQuestionPaperId: string | null;
  imageMediaId: string | null;
}

const ALLOWED_STATUS_TRANSITIONS: Record<QuestionStatus, QuestionStatus[]> = {
  [QuestionStatus.DRAFT]: [
    QuestionStatus.IN_REVIEW,
    QuestionStatus.REJECTED,
    QuestionStatus.APPROVED,
  ],
  [QuestionStatus.IN_REVIEW]: [
    QuestionStatus.DRAFT,
    QuestionStatus.REJECTED,
    QuestionStatus.APPROVED,
  ],
  [QuestionStatus.APPROVED]: [QuestionStatus.IN_REVIEW],
  [QuestionStatus.REJECTED]: [QuestionStatus.IN_REVIEW],
  [QuestionStatus.PUBLISHED]: [
    QuestionStatus.DRAFT,
    QuestionStatus.IN_REVIEW,
    QuestionStatus.APPROVED,
  ],
  [QuestionStatus.ARCHIVED]: [
    QuestionStatus.DRAFT,
    QuestionStatus.IN_REVIEW,
    QuestionStatus.APPROVED,
    QuestionStatus.REJECTED,
    QuestionStatus.PUBLISHED,
  ],
};

@Injectable()
export class QuestionsService {
  private readonly apiPrefix: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly mediaService: MediaService,
    configService: ConfigService,
    @Optional() private readonly entitlements?: EntitlementsService,
  ) {
    this.apiPrefix = configService.get<string>('app.apiPrefix', 'api/v1').replace(/^\/+|\/+$/g, '');
  }

  private async canAccessPremiumPastQuestions(userId?: string): Promise<boolean> {
    if (!userId || !this.entitlements) return false;
    return this.entitlements.hasFeature(userId, PREMIUM_FEATURES.PREMIUM_PAST_QUESTIONS);
  }

  private premiumPastQuestionWhere(canAccessPremium: boolean): Prisma.QuestionWhereInput {
    if (canAccessPremium) return {};
    return {
      AND: [
        {
          OR: [
            { pastQuestionPaperId: null },
            { pastQuestionPaper: { isPremium: false } },
          ],
        },
      ],
    };
  }

  async listPublic(
    query: ListQuestionsQueryDto,
    userId?: string,
  ): Promise<PaginatedResult<ReturnType<QuestionsService['toPublicQuestion']>>> {
    const canAccessPremium = await this.canAccessPremiumPastQuestions(userId);
    return this.queryPublished(query, query.page, query.limit, canAccessPremium);
  }

  async getPublic(id: string, userId?: string) {
    const question = await this.prisma.question.findFirst({
      where: {
        id,
        publicationStatus: QuestionStatus.PUBLISHED,
        deletedAt: null,
        subject: { isActive: true },
      },
      select: publicQuestionSelect,
    });
    if (!question) {
      throw new NotFoundException('Question not found');
    }
    if (question.pastQuestionPaper?.isPremium) {
      const allowed = await this.canAccessPremiumPastQuestions(userId);
      if (!allowed) {
        throw new ForbiddenException(
          'An active subscription with premium past-question access is required for this question',
        );
      }
    }
    return this.toPublicQuestion(question);
  }

  async searchPublished(query: SearchQuestionsQueryDto, userId?: string) {
    const search = (query.q ?? query.search)?.trim();
    if (!search) {
      throw new BadRequestException('Search query q is required');
    }
    const filters: QuestionFilterFields = {
      examinationTypeId: query.examinationTypeId,
      subjectId: query.subjectId,
      topicId: query.topicId,
      subtopicId: query.subtopicId,
      year: query.year,
      difficulty: query.difficulty,
      questionType: query.questionType,
      search,
    };
    const canAccessPremium = await this.canAccessPremiumPastQuestions(userId);
    return this.queryPublished(filters, query.page, query.limit, canAccessPremium);
  }

  async getRandom(query: RandomQuestionQueryDto, userId?: string) {
    const canAccessPremium = await this.canAccessPremiumPastQuestions(userId);
    const where = this.buildPublicWhere(query, canAccessPremium);
    const candidates = await this.prisma.question.findMany({
      where,
      select: { id: true },
    });
    if (candidates.length === 0) {
      throw new NotFoundException('No published questions found');
    }
    const selected = candidates[randomInt(candidates.length)];
    return this.getPublic(selected.id, userId);
  }

  async getExplanation(id: string, userId?: string) {
    const explanation = await this.prisma.questionExplanation.findFirst({
      where: {
        question: {
          id,
          publicationStatus: QuestionStatus.PUBLISHED,
          deletedAt: null,
          subject: { isActive: true },
        },
      },
      select: explanationSelect,
    });
    if (!explanation) {
      throw new NotFoundException('Explanation not found');
    }
    if (explanation.question.pastQuestionPaper?.isPremium) {
      const allowed = await this.canAccessPremiumPastQuestions(userId);
      if (!allowed) {
        throw new ForbiddenException(
          'An active subscription with premium past-question access is required for this explanation',
        );
      }
    }
    return this.toExplanationView(explanation);
  }

  async listAdmin(query: AdminListQuestionsQueryDto) {
    const publicationStatus = query.publicationStatus ?? query.status;
    const where: Prisma.QuestionWhereInput = {
      deletedAt: null,
      ...this.buildCommonFilters(query),
      ...(publicationStatus ? { publicationStatus } : {}),
    };

    const [total, questions] = await this.prisma.$transaction([
      this.prisma.question.count({ where }),
      this.prisma.question.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: getPaginationSkip(query.page, query.limit),
        take: query.limit,
        select: adminQuestionSelect,
      }),
    ]);

    return {
      data: questions.map((question) => this.toAdminQuestion(question)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getAdmin(id: string) {
    const question = await this.prisma.question.findFirst({
      where: { id, deletedAt: null },
      select: adminQuestionSelect,
    });
    if (!question) {
      throw new NotFoundException('Question not found');
    }
    return this.toAdminQuestion(question);
  }

  async create(actorId: string, dto: CreateQuestionDto, request?: Request) {
    try {
      return await this.prisma.$transaction(
        async (tx) => this.createQuestionInTransaction(tx, actorId, dto, request, true),
        { timeout: 15000 },
      );
    } catch (error) {
      return this.rethrowWriteError(error);
    }
  }

  async createPublishedFromExtraction(
    tx: Prisma.TransactionClient,
    actorId: string,
    dto: CreateQuestionDto,
    request?: Request,
  ) {
    const created = await this.createQuestionInTransaction(tx, actorId, dto, request, false);
    const now = new Date();
    await tx.question.update({
      where: { id: created.id },
      data: {
        publicationStatus: QuestionStatus.PUBLISHED,
        reviewedById: actorId,
        reviewedAt: now,
        publishedById: actorId,
        publishedAt: now,
        version: { increment: 1 },
      },
    });
    await this.audit.record(
      {
        actorId,
        action: 'question.extraction_published',
        entityType: 'Question',
        entityId: created.id,
        metadata: {
          source: QuestionSource.PAST_PAPER,
          publicationStatus: QuestionStatus.PUBLISHED,
        },
        request,
      },
      tx,
    );
    return this.toAdminQuestion(await this.getAdminInTransaction(tx, created.id));
  }

  async bulkCreate(actorId: string, dto: BulkCreateQuestionsDto, request?: Request) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const items = [];
          for (const questionDto of dto.questions) {
            items.push(
              await this.createQuestionInTransaction(tx, actorId, questionDto, request, false),
            );
          }
          await this.audit.record(
            {
              actorId,
              action: 'question.bulk_created',
              entityType: 'Question',
              entityId: null,
              metadata: {
                count: items.length,
                questionIds: items.map((item) => item.id),
              },
              request,
            },
            tx,
          );
          return { count: items.length, items };
        },
        { timeout: 30000 },
      );
    } catch (error) {
      return this.rethrowWriteError(error);
    }
  }

  async update(actorId: string, id: string, dto: UpdateQuestionDto, request?: Request) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const existing = await tx.question.findFirst({
            where: { id, deletedAt: null },
            select: {
              id: true,
              examinationTypeId: true,
              subjectId: true,
              topicId: true,
              subtopicId: true,
              pastQuestionPaperId: true,
              stem: true,
              passageText: true,
              difficulty: true,
              questionType: true,
              source: true,
              sourceReference: true,
              examinationYear: true,
              imageMediaId: true,
              topicAssociations: { select: { topicId: true } },
              options: {
                select: {
                  label: true,
                  content: true,
                  isCorrect: true,
                  sortOrder: true,
                  imageMediaId: true,
                },
              },
            },
          });
          if (!existing) {
            throw new NotFoundException('Question not found');
          }

          const nextSubjectId = dto.subjectId === undefined ? existing.subjectId : dto.subjectId;
          if (!nextSubjectId) {
            throw new BadRequestException('subjectId is required');
          }
          const nextExaminationTypeId =
            dto.examinationTypeId !== undefined
              ? dto.examinationTypeId
              : existing.examinationTypeId;
          const nextTopicId = dto.topicId !== undefined ? dto.topicId : existing.topicId;
          const nextSubtopicId =
            dto.subtopicId !== undefined ? dto.subtopicId : existing.subtopicId;
          const nextTopicIds =
            dto.topicIds ?? existing.topicAssociations.map((item) => item.topicId);
          const nextPastQuestionPaperId =
            dto.pastQuestionPaperId !== undefined
              ? dto.pastQuestionPaperId
              : existing.pastQuestionPaperId;
          const nextImageMediaId =
            dto.imageMediaId !== undefined ? dto.imageMediaId : existing.imageMediaId;
          const nextQuestionType = dto.questionType ?? existing.questionType;
          const optionDrafts: QuestionOptionDraft[] =
            dto.options !== undefined ? dto.options : existing.options;
          const normalizedOptions = normalizeAndValidateOptions(nextQuestionType, optionDrafts);

          const references = await this.resolveReferences(tx, {
            examinationTypeId: nextExaminationTypeId,
            subjectId: nextSubjectId,
            topicId: nextTopicId,
            subtopicId: nextSubtopicId,
            pastQuestionPaperId: nextPastQuestionPaperId,
            imageMediaId: nextImageMediaId,
          });
          const uniqueTopicIds = [
            ...new Set([
              ...(nextTopicIds ?? []),
              ...(references.topicId ? [references.topicId] : []),
            ]),
          ];
          if (uniqueTopicIds.length) {
            const count = await tx.topic.count({
              where: {
                id: { in: uniqueTopicIds },
                subjectId: references.subjectId,
                isActive: true,
              },
            });
            if (count !== uniqueTopicIds.length)
              throw new BadRequestException(
                'Every topic must be active and belong to the selected subject',
              );
          }

          if (dto.options !== undefined) {
            await this.assertOptionMedia(tx, normalizedOptions);
          }
          if (dto.explanation && dto.explanation.imageMediaId) {
            await this.mediaService.assertUsableMedia(tx, dto.explanation.imageMediaId);
          }

          await tx.question.update({
            where: { id },
            data: {
              examinationTypeId: references.examinationTypeId,
              subjectId: references.subjectId,
              topicId: references.topicId,
              subtopicId: references.subtopicId,
              pastQuestionPaperId: references.pastQuestionPaperId,
              stem: dto.stem ?? existing.stem,
              passageText: dto.passageText !== undefined ? dto.passageText : existing.passageText,
              difficulty: dto.difficulty ?? existing.difficulty,
              questionType: nextQuestionType,
              source: dto.source ?? existing.source,
              sourceReference:
                dto.sourceReference !== undefined ? dto.sourceReference : existing.sourceReference,
              examinationYear:
                dto.examinationYear !== undefined ? dto.examinationYear : existing.examinationYear,
              imageMediaId: references.imageMediaId,
              version: { increment: 1 },
            },
          });
          if (
            dto.topicIds !== undefined ||
            dto.topicId !== undefined ||
            dto.subjectId !== undefined
          ) {
            await tx.questionTopic.deleteMany({ where: { questionId: id } });
            if (uniqueTopicIds.length)
              await tx.questionTopic.createMany({
                data: uniqueTopicIds.map((topicId) => ({ questionId: id, topicId })),
                skipDuplicates: true,
              });
          }

          if (dto.options !== undefined) {
            await tx.questionOption.deleteMany({ where: { questionId: id } });
            await tx.questionOption.createMany({
              data: normalizedOptions.map((option) => ({
                questionId: id,
                label: option.label,
                content: option.content,
                isCorrect: option.isCorrect,
                sortOrder: option.sortOrder,
                imageMediaId: option.imageMediaId,
              })),
            });
          }

          if (dto.explanation !== undefined) {
            if (dto.explanation === null) {
              await tx.questionExplanation.deleteMany({ where: { questionId: id } });
            } else {
              await this.upsertExplanationInTransaction(tx, id, dto.explanation);
            }
          }

          const changedFields = Object.entries(dto)
            .filter(([, value]) => value !== undefined)
            .map(([key]) => key);
          await this.audit.record(
            {
              actorId,
              action: 'question.updated',
              entityType: 'Question',
              entityId: id,
              metadata: { changedFields },
              request,
            },
            tx,
          );

          const updated = await this.getAdminInTransaction(tx, id);
          return this.toAdminQuestion(updated);
        },
        { timeout: 15000 },
      );
    } catch (error) {
      return this.rethrowWriteError(error);
    }
  }

  async updateStatus(
    actor: AuthenticatedUser,
    id: string,
    status: QuestionStatus,
    request?: Request,
  ) {
    const requiredPermission = this.permissionForStatus(status);
    if (!actor.permissions.includes(requiredPermission)) {
      throw new ForbiddenException('You do not have the permission for this status change');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const existing = await tx.question.findFirst({
          where: { id, deletedAt: null },
          select: {
            id: true,
            publicationStatus: true,
            questionType: true,
            options: {
              select: {
                label: true,
                content: true,
                isCorrect: true,
                sortOrder: true,
                imageMediaId: true,
              },
            },
          },
        });
        if (!existing) {
          throw new NotFoundException('Question not found');
        }

        const allowedPrevious = ALLOWED_STATUS_TRANSITIONS[status];
        if (!allowedPrevious.includes(existing.publicationStatus)) {
          throw new BadRequestException(
            `Cannot change question status from ${existing.publicationStatus} to ${status}`,
          );
        }

        if (status === QuestionStatus.PUBLISHED) {
          normalizeAndValidateOptions(existing.questionType, existing.options);
        }

        const now = new Date();
        const data: Prisma.QuestionUncheckedUpdateInput = {
          publicationStatus: status,
          version: { increment: 1 },
        };
        if (status === QuestionStatus.IN_REVIEW) {
          data.reviewedById = null;
          data.reviewedAt = null;
        }
        if (status === QuestionStatus.APPROVED || status === QuestionStatus.REJECTED) {
          data.reviewedById = actor.id;
          data.reviewedAt = now;
        }
        if (status === QuestionStatus.PUBLISHED) {
          data.publishedById = actor.id;
          data.publishedAt = now;
        }

        await tx.question.update({ where: { id }, data });
        await this.audit.record(
          {
            actorId: actor.id,
            action: 'question.status_changed',
            entityType: 'Question',
            entityId: id,
            metadata: { from: existing.publicationStatus, to: status },
            request,
          },
          tx,
        );

        const updated = await this.getAdminInTransaction(tx, id);
        return this.toAdminQuestion(updated);
      });
    } catch (error) {
      return this.rethrowWriteError(error);
    }
  }

  async replaceOptions(
    actorId: string,
    id: string,
    dto: ReplaceQuestionOptionsDto,
    request?: Request,
  ) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const question = await tx.question.findFirst({
          where: { id, deletedAt: null },
          select: { id: true, questionType: true },
        });
        if (!question) {
          throw new NotFoundException('Question not found');
        }

        const normalizedOptions = normalizeAndValidateOptions(question.questionType, dto.options);
        await this.assertOptionMedia(tx, normalizedOptions);

        await tx.questionOption.deleteMany({ where: { questionId: id } });
        await tx.questionOption.createMany({
          data: normalizedOptions.map((option) => ({
            questionId: id,
            label: option.label,
            content: option.content,
            isCorrect: option.isCorrect,
            sortOrder: option.sortOrder,
            imageMediaId: option.imageMediaId,
          })),
        });
        await tx.question.update({
          where: { id },
          data: { version: { increment: 1 } },
        });
        await this.audit.record(
          {
            actorId,
            action: 'question.options_replaced',
            entityType: 'Question',
            entityId: id,
            metadata: { optionCount: normalizedOptions.length },
            request,
          },
          tx,
        );

        const updated = await this.getAdminInTransaction(tx, id);
        return this.toAdminQuestion(updated);
      });
    } catch (error) {
      return this.rethrowWriteError(error);
    }
  }

  async upsertExplanation(
    actorId: string,
    id: string,
    dto: QuestionExplanationInputDto,
    request?: Request,
  ) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const question = await tx.question.findFirst({
          where: { id, deletedAt: null },
          select: { id: true },
        });
        if (!question) {
          throw new NotFoundException('Question not found');
        }
        if (dto.imageMediaId) {
          await this.mediaService.assertUsableMedia(tx, dto.imageMediaId);
        }
        await this.upsertExplanationInTransaction(tx, id, dto);
        await tx.question.update({
          where: { id },
          data: { version: { increment: 1 } },
        });
        await this.audit.record(
          {
            actorId,
            action: 'question.explanation_updated',
            entityType: 'Question',
            entityId: id,
            request,
          },
          tx,
        );
        const explanation = await tx.questionExplanation.findUniqueOrThrow({
          where: { questionId: id },
          select: explanationSelect,
        });
        return this.toExplanationView(explanation);
      });
    } catch (error) {
      return this.rethrowWriteError(error);
    }
  }

  async deleteExplanation(actorId: string, id: string, request?: Request): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const question = await tx.question.findFirst({
        where: { id, deletedAt: null },
        select: { id: true },
      });
      if (!question) {
        throw new NotFoundException('Question not found');
      }
      await tx.questionExplanation.deleteMany({ where: { questionId: id } });
      await tx.question.update({
        where: { id },
        data: { version: { increment: 1 } },
      });
      await this.audit.record(
        {
          actorId,
          action: 'question.explanation_deleted',
          entityType: 'Question',
          entityId: id,
          request,
        },
        tx,
      );
    });
  }

  async remove(actorId: string, id: string, request?: Request): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.question.findFirst({
        where: { id, deletedAt: null },
        select: { id: true },
      });
      if (!existing) {
        throw new NotFoundException('Question not found');
      }
      await tx.question.update({
        where: { id },
        data: {
          deletedAt: new Date(),
          publicationStatus: QuestionStatus.ARCHIVED,
          version: { increment: 1 },
        },
      });
      await this.audit.record(
        {
          actorId,
          action: 'question.deleted',
          entityType: 'Question',
          entityId: id,
          request,
        },
        tx,
      );
    });
  }

  private async createQuestionInTransaction(
    tx: Prisma.TransactionClient,
    actorId: string,
    dto: CreateQuestionDto,
    request: Request | undefined,
    recordAudit: boolean,
  ) {
    const questionType = dto.questionType ?? QuestionType.SINGLE_CHOICE;
    const difficulty = dto.difficulty ?? QuestionDifficulty.MEDIUM;
    const source = dto.source ?? QuestionSource.MANUAL;
    const normalizedOptions = normalizeAndValidateOptions(questionType, dto.options);
    const references = await this.resolveReferences(tx, {
      examinationTypeId: dto.examinationTypeId ?? null,
      subjectId: dto.subjectId,
      topicId: dto.topicId ?? null,
      subtopicId: dto.subtopicId ?? null,
      pastQuestionPaperId: dto.pastQuestionPaperId ?? null,
      imageMediaId: dto.imageMediaId ?? null,
    });
    const topicIds = [
      ...new Set([...(dto.topicIds ?? []), ...(references.topicId ? [references.topicId] : [])]),
    ];
    if (topicIds.length) {
      const topicCount = await tx.topic.count({
        where: { id: { in: topicIds }, subjectId: references.subjectId, isActive: true },
      });
      if (topicCount !== topicIds.length) {
        throw new BadRequestException(
          'Every topic must be active and belong to the selected subject',
        );
      }
    }
    await this.assertOptionMedia(tx, normalizedOptions);
    if (dto.explanation?.imageMediaId) {
      await this.mediaService.assertUsableMedia(tx, dto.explanation.imageMediaId);
    }

    const question = await tx.question.create({
      data: {
        examinationTypeId: references.examinationTypeId,
        subjectId: references.subjectId,
        topicId: references.topicId,
        subtopicId: references.subtopicId,
        pastQuestionPaperId: references.pastQuestionPaperId,
        stem: dto.stem,
        passageText: dto.passageText ?? null,
        difficulty,
        questionType,
        publicationStatus: QuestionStatus.DRAFT,
        source,
        sourceReference: dto.sourceReference ?? null,
        examinationYear: dto.examinationYear ?? null,
        imageMediaId: references.imageMediaId,
        createdById: actorId,
      },
      select: { id: true },
    });

    await tx.questionOption.createMany({
      data: normalizedOptions.map((option) => ({
        questionId: question.id,
        label: option.label,
        content: option.content,
        isCorrect: option.isCorrect,
        sortOrder: option.sortOrder,
        imageMediaId: option.imageMediaId,
      })),
    });
    if (topicIds.length) {
      await tx.questionTopic.createMany({
        data: topicIds.map((topicId) => ({ questionId: question.id, topicId })),
        skipDuplicates: true,
      });
    }

    if (dto.explanation) {
      await tx.questionExplanation.create({
        data: {
          questionId: question.id,
          content: dto.explanation.content,
          imageMediaId: dto.explanation.imageMediaId ?? null,
        },
      });
    }

    if (recordAudit) {
      await this.audit.record(
        {
          actorId,
          action: 'question.created',
          entityType: 'Question',
          entityId: question.id,
          metadata: {
            subjectId: references.subjectId,
            examinationTypeId: references.examinationTypeId,
            publicationStatus: QuestionStatus.DRAFT,
          },
          request,
        },
        tx,
      );
    }

    const created = await this.getAdminInTransaction(tx, question.id);
    return this.toAdminQuestion(created);
  }

  private async upsertExplanationInTransaction(
    tx: Prisma.TransactionClient,
    questionId: string,
    dto: QuestionExplanationInputDto,
  ): Promise<void> {
    await tx.questionExplanation.upsert({
      where: { questionId },
      create: {
        questionId,
        content: dto.content,
        imageMediaId: dto.imageMediaId ?? null,
      },
      update: {
        content: dto.content,
        imageMediaId: dto.imageMediaId ?? null,
      },
    });
  }

  private async assertOptionMedia(
    tx: Prisma.TransactionClient | PrismaService,
    options: NormalizedQuestionOption[],
  ): Promise<void> {
    for (const option of options) {
      if (option.imageMediaId) {
        await this.mediaService.assertUsableMedia(tx, option.imageMediaId);
      }
    }
  }

  private async resolveReferences(
    tx: Prisma.TransactionClient | PrismaService,
    input: ResolvedReferences,
  ): Promise<ResolvedReferences> {
    const subject = await tx.subject.findUnique({
      where: { id: input.subjectId },
      select: { id: true },
    });
    if (!subject) {
      throw new BadRequestException('Subject does not exist');
    }

    if (input.examinationTypeId) {
      const examinationType = await tx.examinationType.findUnique({
        where: { id: input.examinationTypeId },
        select: { id: true },
      });
      if (!examinationType) {
        throw new BadRequestException('Examination type does not exist');
      }
      const association = await tx.examinationTypeSubject.findUnique({
        where: {
          examinationTypeId_subjectId: {
            examinationTypeId: input.examinationTypeId,
            subjectId: input.subjectId,
          },
        },
        select: { id: true },
      });
      if (!association) {
        throw new BadRequestException(
          'Subject is not associated with the specified examination type',
        );
      }
    }

    let topicId = input.topicId;
    const subtopicId = input.subtopicId;

    if (subtopicId) {
      const subtopic = await tx.subtopic.findUnique({
        where: { id: subtopicId },
        select: { id: true, topicId: true },
      });
      if (!subtopic) {
        throw new BadRequestException('Subtopic does not exist');
      }
      if (topicId && subtopic.topicId !== topicId) {
        throw new BadRequestException('Subtopic does not belong to the specified topic');
      }
      topicId = subtopic.topicId;
    }

    if (topicId) {
      const topic = await tx.topic.findUnique({
        where: { id: topicId },
        select: { id: true, subjectId: true },
      });
      if (!topic) {
        throw new BadRequestException('Topic does not exist');
      }
      if (topic.subjectId !== input.subjectId) {
        throw new BadRequestException('Topic does not belong to the specified subject');
      }
    }

    if (input.pastQuestionPaperId) {
      const paper = await tx.pastQuestionPaper.findUnique({
        where: { id: input.pastQuestionPaperId },
        select: { id: true, subjectId: true, examinationTypeId: true },
      });
      if (!paper) {
        throw new BadRequestException('Past question paper does not exist');
      }
      if (paper.subjectId !== input.subjectId) {
        throw new BadRequestException(
          'Past question paper does not belong to the specified subject',
        );
      }
      if (input.examinationTypeId && paper.examinationTypeId !== input.examinationTypeId) {
        throw new BadRequestException(
          'Past question paper does not belong to the specified examination type',
        );
      }
    }

    if (input.imageMediaId) {
      await this.mediaService.assertUsableMedia(tx, input.imageMediaId);
    }

    return {
      ...input,
      topicId,
      subtopicId,
    };
  }

  private buildCommonFilters(filters: QuestionFilterFields): Prisma.QuestionWhereInput {
    const where: Prisma.QuestionWhereInput = {};
    if (filters.examinationTypeId) {
      where.examinationTypeId = filters.examinationTypeId;
    }
    if (filters.subjectId) {
      where.subjectId = filters.subjectId;
    }
    if (filters.topicId) {
      where.topicId = filters.topicId;
    }
    if (filters.subtopicId) {
      where.subtopicId = filters.subtopicId;
    }
    if (filters.year !== undefined) {
      where.examinationYear = filters.year;
    }
    if (filters.difficulty) {
      where.difficulty = filters.difficulty;
    }
    if (filters.questionType) {
      where.questionType = filters.questionType;
    }
    if (filters.search?.trim()) {
      where.stem = { contains: filters.search.trim(), mode: 'insensitive' };
    }
    return where;
  }

  private buildPublicWhere(
    filters: QuestionFilterFields,
    canAccessPremium = false,
  ): Prisma.QuestionWhereInput {
    const common = this.buildCommonFilters(filters);
    const premiumFilter = this.premiumPastQuestionWhere(canAccessPremium);
    return {
      publicationStatus: QuestionStatus.PUBLISHED,
      deletedAt: null,
      subject: { isActive: true },
      ...common,
      ...(premiumFilter.AND
        ? { AND: [...(Array.isArray(common.AND) ? common.AND : []), ...(premiumFilter.AND as Prisma.QuestionWhereInput[])] }
        : {}),
    };
  }

  private async queryPublished(
    filters: QuestionFilterFields,
    page: number,
    limit: number,
    canAccessPremium = false,
  ): Promise<PaginatedResult<ReturnType<QuestionsService['toPublicQuestion']>>> {
    const where = this.buildPublicWhere(filters, canAccessPremium);
    const [total, questions] = await this.prisma.$transaction([
      this.prisma.question.count({ where }),
      this.prisma.question.findMany({
        where,
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
        skip: getPaginationSkip(page, limit),
        take: limit,
        select: publicQuestionSelect,
      }),
    ]);

    return {
      data: questions.map((question) => this.toPublicQuestion(question)),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  private async getAdminInTransaction(
    tx: Prisma.TransactionClient,
    id: string,
  ): Promise<AdminQuestionRow> {
    const question = await tx.question.findFirst({
      where: { id, deletedAt: null },
      select: adminQuestionSelect,
    });
    if (!question) {
      throw new NotFoundException('Question not found');
    }
    return question;
  }

  private permissionForStatus(status: QuestionStatus): string {
    switch (status) {
      case QuestionStatus.DRAFT:
      case QuestionStatus.IN_REVIEW:
        return PERMISSIONS.QUESTIONS_UPDATE;
      case QuestionStatus.APPROVED:
      case QuestionStatus.REJECTED:
        return PERMISSIONS.QUESTIONS_REVIEW;
      case QuestionStatus.PUBLISHED:
        return PERMISSIONS.QUESTIONS_PUBLISH;
      case QuestionStatus.ARCHIVED:
        return PERMISSIONS.QUESTIONS_ARCHIVE;
    }
  }

  private toMediaReference(media: MediaRow | null) {
    if (!media) {
      return null;
    }
    return {
      ...media,
      url: media.publicUrl ?? `/${this.apiPrefix}/media/${media.id}`,
    };
  }

  private toExplanationView(explanation: ExplanationViewRow) {
    const { imageMedia, question: _question, ...rest } = explanation;
    return {
      ...rest,
      imageMedia: this.toMediaReference(imageMedia),
    };
  }

  private toPublicQuestion(question: PublicQuestionRow) {
    const { imageMedia, options, topicAssociations, ...rest } = question;
    return {
      ...rest,
      imageMedia: this.toMediaReference(imageMedia),
      topics: [
        ...(rest.topic && !topicAssociations.some(({ topic }) => topic.id === rest.topic?.id)
          ? [rest.topic]
          : []),
        ...topicAssociations.map(({ topic }) => topic),
      ],
      options: options.map((option) => {
        const { imageMedia: optionMedia, ...optionRest } = option;
        return {
          ...optionRest,
          imageMedia: this.toMediaReference(optionMedia),
        };
      }),
    };
  }

  private toAdminQuestion(question: AdminQuestionRow) {
    const { imageMedia, options, explanation, topicAssociations, ...rest } = question;
    return {
      ...rest,
      imageMedia: this.toMediaReference(imageMedia),
      topics: [
        ...(rest.topic && !topicAssociations.some(({ topic }) => topic.id === rest.topic?.id)
          ? [rest.topic]
          : []),
        ...topicAssociations.map(({ topic }) => topic),
      ],
      options: options.map((option) => {
        const { imageMedia: optionMedia, ...optionRest } = option;
        return {
          ...optionRest,
          imageMedia: this.toMediaReference(optionMedia),
        };
      }),
      explanation: explanation ? this.toExplanationView(explanation) : null,
    };
  }

  private rethrowWriteError(error: unknown): never {
    if (isPrismaUniqueConstraintError(error)) {
      throw new ConflictException('Question conflicts with an existing record');
    }
    throw error;
  }
}
