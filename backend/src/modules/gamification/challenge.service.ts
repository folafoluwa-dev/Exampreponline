import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import {
  AttemptMode,
  ChallengeParticipantStatus,
  ChallengeStatus,
  CbtExamStatus,
  Prisma,
  QuestionStatus,
  UserRole,
  UserStatus,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { Request } from 'express';
import { buildPaginationMeta, getPaginationSkip } from '../../common/utils/pagination';
import { resolveSlug } from '../../common/utils/slug';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CbtService } from '../cbt/cbt.service';
import { ChallengeRulesConfig, DEFAULT_CHALLENGE_RULES } from './gamification.constants';
import { parseChallengeRules } from './gamification-rules';
import { GamificationService } from './gamification.service';
import { LeaderboardService } from './leaderboard.service';
import {
  AdminListChallengesDto,
  CompleteChallengeDto,
  CreateChallengeDto,
  SetChallengeQuestionsDto,
  StudentChallengesQueryDto,
  UpdateChallengeDto,
} from './dto/gamification.dto';

const challengeInclude = {
  examinationType: { select: { id: true, name: true, slug: true } },
  subject: { select: { id: true, name: true, slug: true } },
  _count: { select: { participants: true, questions: true } },
} satisfies Prisma.ChallengeInclude;

type ChallengeWithRelations = Prisma.ChallengeGetPayload<{
  include: typeof challengeInclude;
}>;

const adminChallengeInclude = {
  ...challengeInclude,
  createdBy: { select: { id: true, firstName: true, lastName: true, email: true } },
} satisfies Prisma.ChallengeInclude;

type AdminChallengeWithRelations = Prisma.ChallengeGetPayload<{
  include: typeof adminChallengeInclude;
}>;

@Injectable()
export class ChallengeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly gamification: GamificationService,
    private readonly leaderboard: LeaderboardService,
    @Inject(forwardRef(() => CbtService))
    private readonly cbt: CbtService,
  ) {}

  // ------------------------------------------------------------------ Helpers
  private async assertTaxonomy(
    examinationTypeId: string | null | undefined,
    subjectId: string | null | undefined,
    rules: ChallengeRulesConfig,
  ): Promise<void> {
    if (examinationTypeId) {
      const examType = await this.prisma.examinationType.findUnique({
        where: { id: examinationTypeId },
        select: { id: true },
      });
      if (!examType) throw new BadRequestException('Examination type was not found');
    }
    if (subjectId) {
      const subject = await this.prisma.subject.findUnique({
        where: { id: subjectId },
        select: { id: true },
      });
      if (!subject) throw new BadRequestException('Subject was not found');
    }
    if (rules.topicIds.length > 0) {
      const count = await this.prisma.topic.count({
        where: { id: { in: rules.topicIds } },
      });
      if (count !== rules.topicIds.length) {
        throw new BadRequestException('One or more challenge topics were not found');
      }
    }
    if (rules.subtopicIds.length > 0) {
      const count = await this.prisma.subtopic.count({
        where: { id: { in: rules.subtopicIds } },
      });
      if (count !== rules.subtopicIds.length) {
        throw new BadRequestException('One or more challenge subtopics were not found');
      }
    }
    if (rules.rewards.badgeSlug) {
      const badge = await this.prisma.badge.findUnique({
        where: { slug: rules.rewards.badgeSlug },
        select: { id: true, isActive: true },
      });
      if (!badge || !badge.isActive) {
        throw new BadRequestException('Reward badge was not found or is inactive');
      }
    }
  }

  private async assertPublishedQuestions(
    questionIds: string[],
    examinationTypeId: string | null | undefined,
    subjectId: string | null | undefined,
  ): Promise<void> {
    const unique = [...new Set(questionIds)];
    if (unique.length !== questionIds.length) {
      throw new BadRequestException('Question IDs must be unique');
    }
    if (unique.length === 0) return;
    const where: Prisma.QuestionWhereInput = {
      id: { in: unique },
      publicationStatus: QuestionStatus.PUBLISHED,
      deletedAt: null,
      ...(examinationTypeId ? { examinationTypeId } : {}),
      ...(subjectId ? { subjectId } : {}),
    };
    const count = await this.prisma.question.count({ where });
    if (count !== unique.length) {
      throw new BadRequestException(
        'Every challenge question must be published and match the challenge examination type and subject',
      );
    }
  }

  private normalizeParticipationRules(
    input: Partial<ChallengeRulesConfig['participationRules']> | undefined,
  ): ChallengeRulesConfig['participationRules'] {
    if (!input) return {};
    const rules: ChallengeRulesConfig['participationRules'] = {};
    if (input.minPoints !== undefined) rules.minPoints = input.minPoints;
    if (input.maxParticipants !== undefined) rules.maxParticipants = input.maxParticipants;
    if (input.allowLateJoin !== undefined) rules.allowLateJoin = input.allowLateJoin;
    if (input.eligibleExaminationTypeIds && input.eligibleExaminationTypeIds.length > 0) {
      rules.eligibleExaminationTypeIds = [...new Set(input.eligibleExaminationTypeIds)];
    }
    return rules;
  }

  private buildRules(
    existing: ChallengeRulesConfig | null,
    dto: Partial<CreateChallengeDto>,
  ): ChallengeRulesConfig {
    const base = existing ?? { ...DEFAULT_CHALLENGE_RULES };
    const questionIds =
      dto.questionIds !== undefined ? [...new Set(dto.questionIds)] : base.questionIds;
    let questionCount = base.questionCount;
    if (dto.questionCount !== undefined) {
      questionCount = dto.questionCount;
    } else if (dto.questionIds !== undefined && questionIds.length > 0) {
      questionCount = questionIds.length;
    }
    const difficulties =
      dto.difficulties !== undefined
        ? [...new Set(dto.difficulties)]
        : dto.difficulty !== undefined
          ? [dto.difficulty]
          : base.difficulties;
    const instructions =
      dto.instructions !== undefined ? (dto.instructions ?? undefined) : base.instructions;
    const participationRules =
      dto.participationRules !== undefined
        ? this.normalizeParticipationRules(dto.participationRules)
        : base.participationRules;
    const rewards =
      dto.rewardBadgeSlug !== undefined
        ? dto.rewardBadgeSlug
          ? { badgeSlug: dto.rewardBadgeSlug }
          : {}
        : base.rewards;
    return {
      instructions,
      topicIds: dto.topicIds !== undefined ? [...new Set(dto.topicIds)] : base.topicIds,
      subtopicIds: dto.subtopicIds !== undefined ? [...new Set(dto.subtopicIds)] : base.subtopicIds,
      difficulties,
      questionCount,
      questionIds,
      shuffleQuestions:
        dto.shuffleQuestions !== undefined ? dto.shuffleQuestions : base.shuffleQuestions,
      shuffleOptions: dto.shuffleOptions !== undefined ? dto.shuffleOptions : base.shuffleOptions,
      allowReview: dto.allowReview !== undefined ? dto.allowReview : base.allowReview,
      participationRules,
      rewards,
      cbtExamId: base.cbtExamId,
    };
  }

  private async resolveChallengeSlug(
    title: string,
    providedSlug: string | undefined,
    excludeId?: string,
  ): Promise<string> {
    const base = resolveSlug(title, providedSlug);
    const existing = await this.prisma.challenge.findUnique({
      where: { slug: base },
      select: { id: true },
    });
    if (existing && existing.id !== excludeId) {
      if (providedSlug) throw new ConflictException('A challenge with this slug already exists');
      return `${base}-${randomUUID().slice(0, 6)}`;
    }
    return base;
  }

  private parseDates(
    startsAt: string | Date,
    endsAt: string | Date,
  ): { startsAt: Date; endsAt: Date } {
    const start = startsAt instanceof Date ? startsAt : new Date(startsAt);
    const end = endsAt instanceof Date ? endsAt : new Date(endsAt);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new BadRequestException('Challenge start and end dates must be valid dates');
    }
    if (end.getTime() <= start.getTime()) {
      throw new BadRequestException('Challenge end date must be after the start date');
    }
    return { startsAt: start, endsAt: end };
  }

  private toStudentChallengeView(
    challenge: ChallengeWithRelations,
    participant?: {
      status: ChallengeParticipantStatus;
      score: Prisma.Decimal | null;
      rank: number | null;
      joinedAt: Date;
      completedAt: Date | null;
      correctCount?: number;
      totalAnswered?: number;
      timeSpentSeconds?: number;
    } | null,
  ) {
    const rules = parseChallengeRules(challenge.rules);
    return {
      id: challenge.id,
      title: challenge.title,
      slug: challenge.slug,
      description: challenge.description,
      challengeType: challenge.challengeType,
      status: challenge.status,
      examinationType: challenge.examinationType,
      subject: challenge.subject,
      startsAt: challenge.startsAt,
      endsAt: challenge.endsAt,
      durationMinutes: challenge.durationMinutes,
      rewardPoints: challenge.rewardPoints,
      instructions: rules.instructions ?? null,
      participationRules: rules.participationRules,
      rewards: rules.rewards,
      questionCount: challenge._count.questions || rules.questionCount,
      participantCount: challenge._count.participants,
      cbtExamId: rules.cbtExamId ?? null,
      participant: participant
        ? {
            status: participant.status,
            score: participant.score === null ? null : Number(participant.score),
            rank: participant.rank,
            joinedAt: participant.joinedAt,
            completedAt: participant.completedAt,
            correctCount: participant.correctCount ?? 0,
            totalAnswered: participant.totalAnswered ?? 0,
            timeSpentSeconds: participant.timeSpentSeconds ?? 0,
          }
        : null,
    };
  }

  private toAdminChallengeView(
    challenge: AdminChallengeWithRelations,
    extra?: Record<string, unknown>,
  ) {
    const rules = parseChallengeRules(challenge.rules);
    return {
      ...challenge,
      questionCount: challenge._count.questions || rules.questionCount,
      cbtExamId: rules.cbtExamId ?? null,
      rules,
      ...(extra ?? {}),
    };
  }

  // ------------------------------------------------------------------ Lifecycle
  private async syncLifecycle(now = new Date()): Promise<{ activated: number; completed: number }> {
    let activated = 0;
    let completed = 0;

    const activationCandidates = await this.prisma.challenge.findMany({
      where: {
        status: ChallengeStatus.SCHEDULED,
        startsAt: { lte: now },
        endsAt: { gt: now },
      },
      select: { id: true, rules: true },
    });
    for (const candidate of activationCandidates) {
      const rules = parseChallengeRules(candidate.rules);
      const updated = await this.prisma.$transaction(async (tx) => {
        const changed = await tx.challenge.updateMany({
          where: {
            id: candidate.id,
            status: ChallengeStatus.SCHEDULED,
            startsAt: { lte: now },
            endsAt: { gt: now },
          },
          data: { status: ChallengeStatus.ACTIVE },
        });
        if (changed.count === 0) return false;
        if (rules.cbtExamId) {
          await tx.cbtExam.updateMany({
            where: { id: rules.cbtExamId, deletedAt: null },
            data: { status: CbtExamStatus.ACTIVE },
          });
        }
        return true;
      });
      if (updated) activated += 1;
    }

    const completionCandidates = await this.prisma.challenge.findMany({
      where: {
        status: { in: [ChallengeStatus.SCHEDULED, ChallengeStatus.ACTIVE] },
        endsAt: { lte: now },
      },
      select: { id: true, rules: true },
    });
    for (const candidate of completionCandidates) {
      const rules = parseChallengeRules(candidate.rules);
      const didComplete = await this.prisma.$transaction(async (tx) => {
        const changed = await tx.challenge.updateMany({
          where: {
            id: candidate.id,
            status: { in: [ChallengeStatus.SCHEDULED, ChallengeStatus.ACTIVE] },
            endsAt: { lte: now },
          },
          data: { status: ChallengeStatus.COMPLETED },
        });
        if (changed.count === 0) return false;
        if (rules.cbtExamId) {
          await tx.cbtExam.updateMany({
            where: { id: rules.cbtExamId, deletedAt: null },
            data: { status: CbtExamStatus.CLOSED },
          });
        }
        await this.leaderboard.syncChallengeLeaderboardTx(tx, candidate.id);
        return true;
      });
      if (didComplete) completed += 1;
    }
    return { activated, completed };
  }

  async syncStatuses(now = new Date()): Promise<void> {
    await this.syncLifecycle(now);
  }

  async processLifecycle(now = new Date()): Promise<{ activated: number; completed: number }> {
    return this.syncLifecycle(now);
  }

  // ------------------------------------------------------------------ Admin CRUD
  async createChallenge(actorId: string, dto: CreateChallengeDto, request?: Request) {
    if (!dto.startsAt || !dto.endsAt) {
      throw new BadRequestException('Challenge start and end dates are required');
    }
    const { startsAt, endsAt } = this.parseDates(dto.startsAt, dto.endsAt);
    if (!dto.examinationTypeId && !dto.subjectId) {
      throw new BadRequestException('Provide an examination type or subject for the challenge');
    }
    const rules = this.buildRules(null, dto);
    await this.assertTaxonomy(dto.examinationTypeId ?? null, dto.subjectId ?? null, rules);
    if (rules.questionIds.length > 0) {
      await this.assertPublishedQuestions(
        rules.questionIds,
        dto.examinationTypeId ?? null,
        dto.subjectId ?? null,
      );
    }
    const slug = await this.resolveChallengeSlug(dto.title, dto.slug);
    const durationMinutes = dto.durationMinutes ?? 15;

    const created = await this.prisma.$transaction(async (tx) => {
      const challenge = await tx.challenge.create({
        data: {
          title: dto.title,
          slug,
          description: dto.description ?? null,
          challengeType: dto.challengeType ?? 'CUSTOM',
          status: ChallengeStatus.DRAFT,
          examinationTypeId: dto.examinationTypeId ?? null,
          subjectId: dto.subjectId ?? null,
          startsAt,
          endsAt,
          durationMinutes,
          rewardPoints: dto.rewardPoints ?? 0,
          rules: rules as unknown as Prisma.InputJsonValue,
          createdById: actorId,
        },
        include: adminChallengeInclude,
      });
      if (rules.questionIds.length > 0) {
        await tx.challengeQuestion.createMany({
          data: rules.questionIds.map((questionId, order) => ({
            challengeId: challenge.id,
            questionId,
            order,
          })),
        });
      }
      await this.audit.record(
        {
          actorId,
          action: 'gamification.challenge.created',
          entityType: 'Challenge',
          entityId: challenge.id,
          metadata: {
            slug,
            challengeType: challenge.challengeType,
            startsAt: startsAt.toISOString(),
            endsAt: endsAt.toISOString(),
          },
          request,
        },
        tx,
      );
      return challenge;
    });
    return this.toAdminChallengeView(created);
  }

  async updateChallenge(actorId: string, id: string, dto: UpdateChallengeDto, request?: Request) {
    const existing = await this.prisma.challenge.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Challenge not found');
    if (
      existing.status !== ChallengeStatus.DRAFT &&
      existing.status !== ChallengeStatus.SCHEDULED
    ) {
      throw new ConflictException('Only draft or scheduled challenges can be edited');
    }
    const currentRules = parseChallengeRules(existing.rules);
    const rules = this.buildRules(currentRules, dto);
    const nextStartsAt = dto.startsAt ? new Date(dto.startsAt) : existing.startsAt;
    const nextEndsAt = dto.endsAt ? new Date(dto.endsAt) : existing.endsAt;
    const { startsAt, endsAt } = this.parseDates(nextStartsAt, nextEndsAt);
    const nextExamTypeId =
      dto.examinationTypeId !== undefined ? dto.examinationTypeId : existing.examinationTypeId;
    const nextSubjectId = dto.subjectId !== undefined ? dto.subjectId : existing.subjectId;
    await this.assertTaxonomy(nextExamTypeId, nextSubjectId, rules);
    if (dto.questionIds !== undefined) {
      await this.assertPublishedQuestions(rules.questionIds, nextExamTypeId, nextSubjectId);
    }
    let slug = existing.slug;
    if (dto.slug !== undefined || dto.title !== undefined) {
      slug = await this.resolveChallengeSlug(dto.title ?? existing.title, dto.slug, id);
    }
    const durationMinutes =
      dto.durationMinutes !== undefined
        ? (dto.durationMinutes ?? 15)
        : (existing.durationMinutes ?? 15);

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.questionIds !== undefined) {
        await tx.challengeQuestion.deleteMany({ where: { challengeId: id } });
        if (rules.questionIds.length > 0) {
          await tx.challengeQuestion.createMany({
            data: rules.questionIds.map((questionId, order) => ({
              challengeId: id,
              questionId,
              order,
            })),
          });
        }
      }
      const challenge = await tx.challenge.update({
        where: { id },
        data: {
          title: dto.title ?? existing.title,
          slug,
          description: dto.description !== undefined ? dto.description : existing.description,
          challengeType: dto.challengeType ?? existing.challengeType,
          examinationTypeId: nextExamTypeId,
          subjectId: nextSubjectId,
          startsAt,
          endsAt,
          durationMinutes,
          rewardPoints: dto.rewardPoints ?? existing.rewardPoints,
          rules: rules as unknown as Prisma.InputJsonValue,
        },
        include: adminChallengeInclude,
      });
      if (currentRules.cbtExamId) {
        const examStatus = startsAt <= new Date() ? CbtExamStatus.ACTIVE : CbtExamStatus.SCHEDULED;
        await tx.cbtExam.updateMany({
          where: { id: currentRules.cbtExamId, deletedAt: null },
          data: {
            title: challenge.title,
            slug: `challenge-${slug}`,
            description: challenge.description,
            instructions: rules.instructions ?? challenge.description,
            durationMinutes: Math.max(1, durationMinutes),
            startsAt,
            endsAt,
            shuffleQuestions: rules.shuffleQuestions,
            shuffleOptions: rules.shuffleOptions,
            allowReview: rules.allowReview,
            status: examStatus,
          },
        });
        if (dto.questionIds !== undefined) {
          const links = await tx.challengeQuestion.findMany({
            where: { challengeId: id },
            orderBy: { order: 'asc' },
            select: { questionId: true, order: true },
          });
          await tx.cbtExamQuestion.deleteMany({ where: { cbtExamId: currentRules.cbtExamId } });
          if (links.length > 0) {
            await tx.cbtExamQuestion.createMany({
              data: links.map((link) => ({
                cbtExamId: currentRules.cbtExamId as string,
                questionId: link.questionId,
                order: link.order,
                points: new Prisma.Decimal(1),
              })),
            });
          }
          await tx.cbtExam.update({
            where: { id: currentRules.cbtExamId },
            data: { questionCount: links.length },
          });
        }
      }
      await this.audit.record(
        {
          actorId,
          action: 'gamification.challenge.updated',
          entityType: 'Challenge',
          entityId: id,
          metadata: { slug, rules: rules as unknown as Prisma.InputJsonValue },
          request,
        },
        tx,
      );
      return challenge;
    });
    return this.toAdminChallengeView(updated);
  }

  async setChallengeQuestions(
    actorId: string,
    id: string,
    dto: SetChallengeQuestionsDto,
    request?: Request,
  ) {
    const existing = await this.prisma.challenge.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Challenge not found');
    if (
      existing.status !== ChallengeStatus.DRAFT &&
      existing.status !== ChallengeStatus.SCHEDULED
    ) {
      throw new ConflictException('Questions can only be changed on draft or scheduled challenges');
    }
    if (dto.questionIds.length === 0) {
      throw new BadRequestException('At least one question is required');
    }
    await this.assertPublishedQuestions(
      dto.questionIds,
      existing.examinationTypeId,
      existing.subjectId,
    );
    const rules = parseChallengeRules(existing.rules);
    rules.questionIds = [...dto.questionIds];
    rules.questionCount = dto.questionIds.length;
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.challengeQuestion.deleteMany({ where: { challengeId: id } });
      await tx.challengeQuestion.createMany({
        data: dto.questionIds.map((questionId, order) => ({
          challengeId: id,
          questionId,
          order,
        })),
      });
      const challenge = await tx.challenge.update({
        where: { id },
        data: { rules: rules as unknown as Prisma.InputJsonValue },
        include: adminChallengeInclude,
      });
      if (rules.cbtExamId) {
        await tx.cbtExamQuestion.deleteMany({ where: { cbtExamId: rules.cbtExamId } });
        await tx.cbtExamQuestion.createMany({
          data: dto.questionIds.map((questionId, order) => ({
            cbtExamId: rules.cbtExamId as string,
            questionId,
            order,
            points: new Prisma.Decimal(1),
          })),
        });
        await tx.cbtExam.update({
          where: { id: rules.cbtExamId },
          data: { questionCount: dto.questionIds.length },
        });
      }
      await this.audit.record(
        {
          actorId,
          action: 'gamification.challenge.questions_updated',
          entityType: 'Challenge',
          entityId: id,
          metadata: { questionCount: dto.questionIds.length },
          request,
        },
        tx,
      );
      return challenge;
    });
    return this.toAdminChallengeView(updated);
  }

  private async selectQuestionsForPublish(
    challenge: { id: string; examinationTypeId: string; subjectId: string | null },
    rules: ChallengeRulesConfig,
    tx: Prisma.TransactionClient,
  ): Promise<Array<{ questionId: string; order: number }>> {
    const existingLinks = await tx.challengeQuestion.findMany({
      where: { challengeId: challenge.id },
      orderBy: { order: 'asc' },
      select: { questionId: true, order: true },
    });
    if (existingLinks.length > 0) {
      const count = await tx.question.count({
        where: {
          id: { in: existingLinks.map((link) => link.questionId) },
          publicationStatus: QuestionStatus.PUBLISHED,
          deletedAt: null,
          examinationTypeId: challenge.examinationTypeId,
          ...(challenge.subjectId ? { subjectId: challenge.subjectId } : {}),
        },
      });
      if (count !== existingLinks.length) {
        throw new BadRequestException(
          'Every challenge question must be published and match the challenge examination type and subject',
        );
      }
      if (rules.questionCount > existingLinks.length) {
        throw new BadRequestException('Question count exceeds the configured question set');
      }
      const selected = existingLinks.slice(0, rules.questionCount);
      if (selected.length < existingLinks.length) {
        await tx.challengeQuestion.deleteMany({
          where: { challengeId: challenge.id },
        });
        await tx.challengeQuestion.createMany({
          data: selected.map((link, order) => ({
            challengeId: challenge.id,
            questionId: link.questionId,
            order,
          })),
        });
      }
      return selected.map((link, order) => ({ questionId: link.questionId, order }));
    }

    const where: Prisma.QuestionWhereInput = {
      publicationStatus: QuestionStatus.PUBLISHED,
      deletedAt: null,
      examinationTypeId: challenge.examinationTypeId,
      ...(challenge.subjectId ? { subjectId: challenge.subjectId } : {}),
    };
    if (rules.topicIds.length > 0) {
      where.OR = [
        { topicId: { in: rules.topicIds } },
        { topicAssociations: { some: { topicId: { in: rules.topicIds } } } },
      ];
    }
    if (rules.subtopicIds.length > 0) {
      where.subtopicId = { in: rules.subtopicIds };
    }
    if (rules.difficulties.length > 0) {
      where.difficulty = { in: rules.difficulties };
    }
    const candidates = await tx.question.findMany({
      where,
      select: { id: true },
      orderBy: { id: 'asc' },
      take: Math.max(rules.questionCount, 1),
    });
    if (candidates.length < rules.questionCount) {
      throw new BadRequestException(
        `Not enough published questions match this challenge (need ${rules.questionCount}, found ${candidates.length})`,
      );
    }
    const selected = candidates.slice(0, rules.questionCount);
    await tx.challengeQuestion.createMany({
      data: selected.map((question, order) => ({
        challengeId: challenge.id,
        questionId: question.id,
        order,
      })),
    });
    return selected.map((question, order) => ({ questionId: question.id, order }));
  }

  async publishChallenge(actorId: string, id: string, request?: Request) {
    const existing = await this.prisma.challenge.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Challenge not found');
    const existingRules = parseChallengeRules(existing.rules);
    if (
      (existing.status === ChallengeStatus.ACTIVE ||
        existing.status === ChallengeStatus.SCHEDULED) &&
      existingRules.cbtExamId
    ) {
      return this.getAdminDetail(id);
    }
    if (existing.status === ChallengeStatus.CANCELLED) {
      throw new ConflictException('Cancelled challenges cannot be published');
    }
    if (existing.status === ChallengeStatus.COMPLETED) {
      throw new ConflictException('Completed challenges cannot be published');
    }
    const now = new Date();
    if (existing.endsAt.getTime() <= now.getTime()) {
      throw new BadRequestException('Cannot publish a challenge whose end date has passed');
    }
    if (!existing.examinationTypeId) {
      throw new BadRequestException(
        'An examination type is required before a challenge can be published',
      );
    }
    const rules = parseChallengeRules(existing.rules);
    await this.assertTaxonomy(existing.examinationTypeId, existing.subjectId, rules);

    const published = await this.prisma.$transaction(async (tx) => {
      const selected = await this.selectQuestionsForPublish(
        {
          id: existing.id,
          examinationTypeId: existing.examinationTypeId as string,
          subjectId: existing.subjectId,
        },
        rules,
        tx,
      );
      rules.questionIds = selected.map((item) => item.questionId);
      rules.questionCount = selected.length;
      const durationMinutes =
        existing.durationMinutes && existing.durationMinutes > 0 ? existing.durationMinutes : 15;
      const examSlug = `challenge-${existing.slug}`;
      const examData = {
        examinationTypeId: existing.examinationTypeId as string,
        subjectId: existing.subjectId,
        title: existing.title,
        slug: examSlug,
        description: existing.description,
        instructions: rules.instructions ?? existing.description,
        mode: AttemptMode.CBT,
        durationMinutes,
        questionCount: selected.length,
        maxAttempts: 1,
        shuffleQuestions: rules.shuffleQuestions,
        shuffleOptions: rules.shuffleOptions,
        allowReview: rules.allowReview,
        immediateFeedback: false,
        isTimed: true,
        startsAt: existing.startsAt,
        endsAt: existing.endsAt,
        status:
          existing.startsAt.getTime() > now.getTime()
            ? CbtExamStatus.SCHEDULED
            : CbtExamStatus.ACTIVE,
        publishedAt: now,
      };
      const exam = await tx.cbtExam.upsert({
        where: { slug: examSlug },
        create: { ...examData, createdById: actorId },
        update: { ...examData, deletedAt: null },
        select: { id: true },
      });
      await tx.cbtExamQuestion.deleteMany({ where: { cbtExamId: exam.id } });
      await tx.cbtExamQuestion.createMany({
        data: selected.map((item) => ({
          cbtExamId: exam.id,
          questionId: item.questionId,
          order: item.order,
          points: new Prisma.Decimal(1),
        })),
      });
      rules.cbtExamId = exam.id;
      const challenge = await tx.challenge.update({
        where: { id: existing.id },
        data: {
          status:
            existing.startsAt.getTime() > now.getTime()
              ? ChallengeStatus.SCHEDULED
              : ChallengeStatus.ACTIVE,
          rules: rules as unknown as Prisma.InputJsonValue,
        },
        include: adminChallengeInclude,
      });
      await this.audit.record(
        {
          actorId,
          action: 'gamification.challenge.published',
          entityType: 'Challenge',
          entityId: existing.id,
          metadata: { cbtExamId: exam.id, questionCount: selected.length },
          request,
        },
        tx,
      );
      return challenge;
    });
    return this.toAdminChallengeView(published);
  }

  async archiveChallenge(actorId: string, id: string, request?: Request) {
    const existing = await this.prisma.challenge.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Challenge not found');
    const rules = parseChallengeRules(existing.rules);
    if (existing.status === ChallengeStatus.CANCELLED) {
      return this.getAdminDetail(id);
    }
    const archived = await this.prisma.$transaction(async (tx) => {
      const challenge = await tx.challenge.update({
        where: { id },
        data: { status: ChallengeStatus.CANCELLED },
        include: adminChallengeInclude,
      });
      if (rules.cbtExamId) {
        await tx.cbtExam.updateMany({
          where: { id: rules.cbtExamId, deletedAt: null },
          data: { status: CbtExamStatus.ARCHIVED, deletedAt: new Date() },
        });
      }
      await this.audit.record(
        {
          actorId,
          action: 'gamification.challenge.archived',
          entityType: 'Challenge',
          entityId: id,
          metadata: { previousStatus: existing.status },
          request,
        },
        tx,
      );
      return challenge;
    });
    return this.toAdminChallengeView(archived);
  }

  private adminWhereFromQuery(query: AdminListChallengesDto): Prisma.ChallengeWhereInput {
    const where: Prisma.ChallengeWhereInput = {};
    if (query.challengeStatus) {
      where.status = query.challengeStatus;
    } else if (query.status === 'active') {
      where.status = ChallengeStatus.ACTIVE;
    } else if (query.status === 'upcoming') {
      where.status = ChallengeStatus.SCHEDULED;
    } else if (query.status === 'completed') {
      where.status = ChallengeStatus.COMPLETED;
    }
    if (query.challengeType) where.challengeType = query.challengeType;
    if (query.search) where.title = { contains: query.search, mode: 'insensitive' };
    return where;
  }

  async listAdmin(query: AdminListChallengesDto) {
    await this.syncLifecycle();
    const page = query.page;
    const limit = query.limit;
    const where = this.adminWhereFromQuery(query);
    const [total, challenges] = await Promise.all([
      this.prisma.challenge.count({ where }),
      this.prisma.challenge.findMany({
        where,
        orderBy: [{ startsAt: 'desc' }, { createdAt: 'desc' }],
        skip: getPaginationSkip(page, limit),
        take: limit,
        include: adminChallengeInclude,
      }),
    ]);
    return {
      data: challenges.map((challenge) => this.toAdminChallengeView(challenge)),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getAdminDetail(id: string) {
    const challenge = await this.prisma.challenge.findUnique({
      where: { id },
      include: {
        ...adminChallengeInclude,
        questions: {
          orderBy: { order: 'asc' },
          select: {
            id: true,
            order: true,
            points: true,
            question: {
              select: {
                id: true,
                stem: true,
                difficulty: true,
                questionType: true,
                publicationStatus: true,
              },
            },
          },
        },
      },
    });
    if (!challenge) throw new NotFoundException('Challenge not found');
    const rules = parseChallengeRules(challenge.rules);
    const cbtExam = rules.cbtExamId
      ? await this.prisma.cbtExam.findUnique({
          where: { id: rules.cbtExamId },
          select: {
            id: true,
            slug: true,
            status: true,
            questionCount: true,
            startsAt: true,
            endsAt: true,
            publishedAt: true,
          },
        })
      : null;
    const leaderboard = await this.leaderboard.getChallengeLeaderboardForAdmin(id, {
      page: 1,
      limit: 10,
    });
    return {
      ...this.toAdminChallengeView(challenge),
      cbtExam,
      leaderboard: {
        entries: leaderboard.entries,
        meta: leaderboard.meta,
        challenge: leaderboard.challenge,
      },
    };
  }

  async listAdminParticipants(id: string, page = 1, limit = 50) {
    const challenge = await this.prisma.challenge.findUnique({
      where: { id },
      select: { id: true, title: true },
    });
    if (!challenge) throw new NotFoundException('Challenge not found');
    const where = { challengeId: id };
    const [total, participants] = await Promise.all([
      this.prisma.challengeParticipant.count({ where }),
      this.prisma.challengeParticipant.findMany({
        where,
        orderBy: [{ score: 'desc' }, { completedAt: 'asc' }, { joinedAt: 'asc' }],
        skip: getPaginationSkip(page, limit),
        take: limit,
        select: {
          id: true,
          userId: true,
          status: true,
          score: true,
          correctCount: true,
          totalAnswered: true,
          timeSpentSeconds: true,
          rank: true,
          joinedAt: true,
          completedAt: true,
          user: { select: { id: true, firstName: true, lastName: true, email: true } },
        },
      }),
    ]);
    return {
      challenge,
      data: participants.map((participant) => ({
        ...participant,
        score: participant.score === null ? null : Number(participant.score),
      })),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  // ------------------------------------------------------------------ Student views
  async listForStudent(userId: string, query: StudentChallengesQueryDto) {
    await this.syncLifecycle();
    const page = query.page;
    const limit = query.limit;
    const where: Prisma.ChallengeWhereInput = {};
    if (query.status === 'active') {
      where.status = ChallengeStatus.ACTIVE;
    } else if (query.status === 'upcoming') {
      where.status = ChallengeStatus.SCHEDULED;
    } else if (query.status === 'completed') {
      where.OR = [
        { status: ChallengeStatus.COMPLETED },
        {
          participants: {
            some: { userId, status: ChallengeParticipantStatus.COMPLETED },
          },
        },
      ];
    } else {
      where.status = {
        in: [ChallengeStatus.SCHEDULED, ChallengeStatus.ACTIVE, ChallengeStatus.COMPLETED],
      };
    }
    if (query.search) {
      where.AND = [
        ...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []),
        { title: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    const [total, challenges] = await Promise.all([
      this.prisma.challenge.count({ where }),
      this.prisma.challenge.findMany({
        where,
        orderBy: [{ status: 'asc' }, { startsAt: 'asc' }],
        skip: getPaginationSkip(page, limit),
        take: limit,
        include: {
          ...challengeInclude,
          participants: {
            where: { userId },
            take: 1,
            select: {
              status: true,
              score: true,
              rank: true,
              joinedAt: true,
              completedAt: true,
              correctCount: true,
              totalAnswered: true,
              timeSpentSeconds: true,
            },
          },
        },
      }),
    ]);
    return {
      data: challenges.map((challenge) =>
        this.toStudentChallengeView(challenge, challenge.participants[0] ?? null),
      ),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getStudentChallengeDetail(userId: string, id: string) {
    await this.syncLifecycle();
    const challenge = await this.prisma.challenge.findFirst({
      where: {
        id,
        status: {
          in: [ChallengeStatus.SCHEDULED, ChallengeStatus.ACTIVE, ChallengeStatus.COMPLETED],
        },
      },
      include: {
        ...challengeInclude,
        participants: {
          where: { userId },
          take: 1,
          select: {
            status: true,
            score: true,
            rank: true,
            joinedAt: true,
            completedAt: true,
            correctCount: true,
            totalAnswered: true,
            timeSpentSeconds: true,
          },
        },
      },
    });
    if (!challenge) throw new NotFoundException('Challenge not found');
    const rules = parseChallengeRules(challenge.rules);
    const latestAttempt = rules.cbtExamId
      ? await this.prisma.examAttempt.findFirst({
          where: { userId, cbtExamId: rules.cbtExamId },
          orderBy: { startedAt: 'desc' },
          select: {
            id: true,
            status: true,
            startedAt: true,
            submittedAt: true,
            expiresAt: true,
            result: {
              select: {
                percentage: true,
                score: true,
                maxScore: true,
                correctCount: true,
                passed: true,
              },
            },
          },
        })
      : null;
    return {
      ...this.toStudentChallengeView(challenge, challenge.participants[0] ?? null),
      progress: {
        joined: Boolean(challenge.participants[0]),
        participantStatus: challenge.participants[0]?.status ?? null,
        latestAttempt: latestAttempt
          ? {
              id: latestAttempt.id,
              status: latestAttempt.status,
              startedAt: latestAttempt.startedAt,
              submittedAt: latestAttempt.submittedAt,
              expiresAt: latestAttempt.expiresAt,
              result: latestAttempt.result
                ? {
                    percentage: Number(latestAttempt.result.percentage),
                    score: Number(latestAttempt.result.score),
                    maxScore: Number(latestAttempt.result.maxScore),
                    correctCount: latestAttempt.result.correctCount,
                    passed: latestAttempt.result.passed,
                  }
                : null,
            }
          : null,
      },
    };
  }

  async joinChallenge(userId: string, challengeId: string) {
    await this.syncLifecycle();
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, role: true, status: true },
    });
    if (!user || user.role !== UserRole.STUDENT || user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('Only active students can join challenges');
    }
    const rulesSnapshot = await this.prisma.challenge.findUnique({
      where: { id: challengeId },
      select: { rules: true },
    });
    if (!rulesSnapshot) throw new NotFoundException('Challenge not found');

    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`join-challenge:${challengeId}`}, 0))`;
      const challenge = await tx.challenge.findUnique({
        where: { id: challengeId },
        include: { _count: { select: { participants: true } } },
      });
      if (!challenge) throw new NotFoundException('Challenge not found');
      if (
        challenge.status !== ChallengeStatus.SCHEDULED &&
        challenge.status !== ChallengeStatus.ACTIVE
      ) {
        throw new BadRequestException('This challenge is not open for participation');
      }
      const now = new Date();
      if (challenge.endsAt.getTime() <= now.getTime()) {
        throw new BadRequestException('This challenge has ended');
      }
      const rules = parseChallengeRules(challenge.rules);
      const participation = rules.participationRules;
      if (challenge.status === ChallengeStatus.ACTIVE && participation.allowLateJoin === false) {
        throw new BadRequestException('Late joining is disabled for this challenge');
      }
      const existing = await tx.challengeParticipant.findUnique({
        where: { challengeId_userId: { challengeId, userId } },
      });
      if (existing) {
        if (existing.status === ChallengeParticipantStatus.DISQUALIFIED) {
          throw new ForbiddenException('You are not eligible for this challenge');
        }
        return existing;
      }
      if (
        participation.maxParticipants !== undefined &&
        challenge._count.participants >= participation.maxParticipants
      ) {
        throw new ConflictException('This challenge is full');
      }
      if (
        participation.eligibleExaminationTypeIds &&
        participation.eligibleExaminationTypeIds.length > 0
      ) {
        const profile = await tx.studentProfile.findUnique({
          where: { userId },
          select: { targetExaminationTypeId: true },
        });
        const target = profile?.targetExaminationTypeId ?? null;
        if (!target || !participation.eligibleExaminationTypeIds.includes(target)) {
          throw new ForbiddenException('You are not eligible for this challenge');
        }
      }
      if (participation.minPoints !== undefined && participation.minPoints > 0) {
        const ledger = await tx.pointTransaction.aggregate({
          where: { userId },
          _sum: { delta: true },
        });
        if ((ledger._sum.delta ?? 0) < participation.minPoints) {
          throw new ForbiddenException(
            `At least ${participation.minPoints} points are required to join this challenge`,
          );
        }
      }
      return tx.challengeParticipant.create({
        data: { challengeId, userId, status: ChallengeParticipantStatus.REGISTERED },
      });
    });
    return this.getStudentChallengeDetail(userId, challengeId);
  }

  async startChallenge(userId: string, challengeId: string) {
    await this.syncLifecycle();
    const challenge = await this.prisma.challenge.findFirst({
      where: {
        id: challengeId,
        status: { in: [ChallengeStatus.SCHEDULED, ChallengeStatus.ACTIVE] },
      },
      include: {
        participants: { where: { userId }, take: 1 },
      },
    });
    if (!challenge) throw new NotFoundException('Challenge not found');
    const participant = challenge.participants[0];
    if (!participant) {
      throw new ForbiddenException('Join the challenge before starting it');
    }
    if (participant.status === ChallengeParticipantStatus.DISQUALIFIED) {
      throw new ForbiddenException('You are not eligible for this challenge');
    }
    if (participant.status === ChallengeParticipantStatus.COMPLETED) {
      throw new ConflictException('You have already completed this challenge');
    }
    if (challenge.status !== ChallengeStatus.ACTIVE) {
      throw new BadRequestException('This challenge has not started yet');
    }
    const now = new Date();
    if (now.getTime() < challenge.startsAt.getTime()) {
      throw new BadRequestException('This challenge has not started yet');
    }
    if (now.getTime() >= challenge.endsAt.getTime()) {
      throw new BadRequestException('This challenge has ended');
    }
    const rules = parseChallengeRules(challenge.rules);
    if (!rules.cbtExamId) {
      throw new ConflictException('This challenge examination is not published yet');
    }
    const attempt = await this.cbt.start(userId, rules.cbtExamId, {});
    await this.prisma.challengeParticipant.update({
      where: { id: participant.id },
      data: { status: ChallengeParticipantStatus.ACTIVE },
    });
    return {
      challengeId,
      cbtExamId: rules.cbtExamId,
      participantStatus: ChallengeParticipantStatus.ACTIVE,
      attempt,
    };
  }

  async completeChallenge(userId: string, challengeId: string, dto: CompleteChallengeDto) {
    const challenge = await this.prisma.challenge.findUnique({
      where: { id: challengeId },
      select: { id: true, rules: true, status: true },
    });
    if (!challenge) throw new NotFoundException('Challenge not found');
    if (
      challenge.status === ChallengeStatus.DRAFT ||
      challenge.status === ChallengeStatus.CANCELLED
    ) {
      throw new BadRequestException('Challenge is not open');
    }
    const rules = parseChallengeRules(challenge.rules);
    if (!rules.cbtExamId) {
      throw new BadRequestException('This challenge has no published examination');
    }
    const participant = await this.prisma.challengeParticipant.findUnique({
      where: { challengeId_userId: { challengeId, userId } },
    });
    if (!participant) throw new ForbiddenException('Join this challenge before completing it');
    if (participant.status === ChallengeParticipantStatus.DISQUALIFIED) {
      throw new ForbiddenException('You are not eligible for this challenge');
    }
    const attempt = await this.prisma.examAttempt.findFirst({
      where: { id: dto.attemptId, userId },
      include: { result: true },
    });
    if (!attempt) throw new NotFoundException('Exam attempt not found');
    if (attempt.cbtExamId !== rules.cbtExamId) {
      throw new BadRequestException('This attempt does not belong to the challenge');
    }
    if (!attempt.result) {
      throw new ConflictException('Submit the challenge examination before completing it');
    }
    const completion = await this.gamification.handleExamSubmitted(userId, dto.attemptId);
    const result = await this.getChallengeResult(userId, challengeId);
    return { ...result, completion };
  }

  async getChallengeResult(userId: string, challengeId: string) {
    const challenge = await this.prisma.challenge.findFirst({
      where: {
        id: challengeId,
        status: { notIn: [ChallengeStatus.DRAFT, ChallengeStatus.CANCELLED] },
      },
      include: challengeInclude,
    });
    if (!challenge) throw new NotFoundException('Challenge not found');
    const participant = await this.prisma.challengeParticipant.findUnique({
      where: { challengeId_userId: { challengeId, userId } },
    });
    if (!participant) throw new NotFoundException('You have not joined this challenge');
    const rules = parseChallengeRules(challenge.rules);
    const [attempt, pointReward, rewardBadges] = await Promise.all([
      rules.cbtExamId
        ? this.prisma.examAttempt.findFirst({
            where: {
              userId,
              cbtExamId: rules.cbtExamId,
              result: { isNot: null },
            },
            orderBy: { submittedAt: 'desc' },
            select: {
              id: true,
              status: true,
              submittedAt: true,
              timeSpentSeconds: true,
              result: true,
            },
          })
        : Promise.resolve(null),
      this.prisma.pointTransaction.findFirst({
        where: {
          userId,
          referenceType: 'challenge_participant',
          referenceId: participant.id,
        },
        select: { id: true, delta: true, reason: true, description: true, createdAt: true },
      }),
      this.prisma.userBadge.findMany({
        where: {
          userId,
          awardReason: { startsWith: `CHALLENGE_COMPLETION reward for ${challenge.title}` },
        },
        select: {
          id: true,
          awardedAt: true,
          awardReason: true,
          badge: { select: { id: true, name: true, slug: true, description: true } },
        },
      }),
    ]);
    const challengeView = this.toStudentChallengeView(challenge, {
      ...participant,
    });
    if (participant.status !== ChallengeParticipantStatus.COMPLETED) {
      return {
        challengeId,
        completed: false,
        challenge: {
          id: challenge.id,
          title: challenge.title,
          slug: challenge.slug,
          status: challenge.status,
        },
        participant: challengeView.participant,
        result: null,
        rewards: { points: 0, transaction: null, badges: [] },
      };
    }
    return {
      challengeId,
      completed: true,
      challenge: {
        id: challenge.id,
        title: challenge.title,
        slug: challenge.slug,
        status: challenge.status,
      },
      participant: challengeView.participant,
      result: attempt?.result
        ? {
            attemptId: attempt.id,
            status: attempt.status,
            submittedAt: attempt.submittedAt,
            timeSpentSeconds: attempt.timeSpentSeconds,
            totalQuestions: attempt.result.totalQuestions,
            score: Number(attempt.result.score),
            maxScore: Number(attempt.result.maxScore),
            percentage: Number(attempt.result.percentage),
            correctCount: attempt.result.correctCount,
            wrongCount: attempt.result.wrongCount,
            unansweredCount: attempt.result.unansweredCount,
            passed: attempt.result.passed,
          }
        : null,
      rewards: {
        points: pointReward?.delta ?? 0,
        transaction: pointReward,
        badges: rewardBadges.map((row) => ({
          id: row.id,
          badgeId: row.badge.id,
          name: row.badge.name,
          slug: row.badge.slug,
          description: row.badge.description,
          awardedAt: row.awardedAt,
          awardReason: row.awardReason,
        })),
      },
    };
  }
}
