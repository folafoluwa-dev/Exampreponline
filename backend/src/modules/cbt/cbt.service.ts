import {
  BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, Optional, forwardRef,
} from '@nestjs/common';
import { AttemptMode, AttemptStatus, CbtExamStatus, Prisma, QuestionStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { GamificationService } from '../gamification/gamification.service';
import { EntitlementsService } from '../payments/entitlements.service';
import { CreateCbtExamDto, SaveAnswerDto, SetExamQuestionsDto, StartExamDto, UpdateCbtExamDto } from './dto/cbt.dto';
import { ExamScoringService } from './exam-scoring.service';

const optionSnapshot = { orderBy: [{ sortOrder: 'asc' as const }, { label: 'asc' as const }], select: { label: true, content: true, isCorrect: true, sortOrder: true, imageMedia: { select: { publicUrl: true } } } };
const questionSnapshot = { select: { id: true, stem: true, questionType: true, examinationYear: true, imageMedia: { select: { publicUrl: true } }, explanation: { select: { content: true } }, options: optionSnapshot } };
const activeStatuses = [AttemptStatus.IN_PROGRESS];

@Injectable()
export class CbtService {
  private readonly logger = new Logger(CbtService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly scoring: ExamScoringService,
    @Optional()
    @Inject(forwardRef(() => GamificationService))
    private readonly gamification?: GamificationService,
    @Optional()
    private readonly entitlements?: EntitlementsService,
  ) {}

  async listExams() {
    const now = new Date();
    return this.prisma.cbtExam.findMany({ where: { deletedAt: null, status: { in: [CbtExamStatus.ACTIVE, CbtExamStatus.SCHEDULED] }, OR: [{ startsAt: null }, { startsAt: { lte: now } }], AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }] }, orderBy: [{ startsAt: 'asc' }, { createdAt: 'desc' }], select: this.examPublicSelect() });
  }

  async getExam(id: string) {
    const exam = await this.prisma.cbtExam.findFirst({ where: { id, deletedAt: null, status: { in: [CbtExamStatus.ACTIVE, CbtExamStatus.SCHEDULED] } }, select: this.examPublicSelect() });
    if (!exam) throw new NotFoundException('Examination not found');
    return exam;
  }

  async createExam(actorId: string, dto: CreateCbtExamDto) {
    const slugBase = dto.title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 130) || 'exam';
    const { startsAt, endsAt, practiceFilters, ...fields } = dto;
    return this.prisma.cbtExam.create({ data: { ...fields, ...(practiceFilters ? { practiceFilters: practiceFilters as Prisma.InputJsonValue } : {}), maxAttempts: dto.maxAttempts ?? (dto.mode === AttemptMode.PRACTICE ? 100 : 1), slug: `${slugBase}-${randomUUID().slice(0, 8)}`, createdById: actorId, startsAt: startsAt ? new Date(startsAt) : null, endsAt: endsAt ? new Date(endsAt) : null, status: CbtExamStatus.DRAFT } });
  }

  async updateExam(id: string, dto: UpdateCbtExamDto) {
    const exam = await this.prisma.cbtExam.findFirst({ where: { id, deletedAt: null } });
    if (!exam) throw new NotFoundException('Examination not found');
    if (exam.status !== CbtExamStatus.DRAFT && exam.status !== CbtExamStatus.SCHEDULED) throw new ConflictException('Only draft or scheduled examinations can be edited');
    const { startsAt, endsAt, practiceFilters, ...fields } = dto;
    const data: Prisma.CbtExamUpdateInput = { ...fields, ...(practiceFilters ? { practiceFilters: practiceFilters as Prisma.InputJsonValue } : {}) };
    if (startsAt !== undefined) data.startsAt = startsAt ? new Date(startsAt) : null;
    if (endsAt !== undefined) data.endsAt = endsAt ? new Date(endsAt) : null;
    return this.prisma.cbtExam.update({ where: { id }, data });
  }

  async archiveExam(id: string) {
    const exam = await this.prisma.cbtExam.findFirst({ where: { id, deletedAt: null } });
    if (!exam) throw new NotFoundException('Examination not found');
    return this.prisma.cbtExam.update({ where: { id }, data: { status: CbtExamStatus.ARCHIVED, deletedAt: new Date() } });
  }

  async setQuestions(examId: string, dto: SetExamQuestionsDto) {
    const exam = await this.prisma.cbtExam.findFirst({ where: { id: examId, deletedAt: null } });
    if (!exam) throw new NotFoundException('Examination not found');
    if (exam.status !== CbtExamStatus.DRAFT) throw new ConflictException('Questions can only be changed on a draft examination');
    const ids = [...new Set(dto.questions.map((q) => q.questionId))];
    if (ids.length !== dto.questions.length) throw new BadRequestException('Question IDs must be unique');
    const valid = await this.prisma.question.count({ where: { id: { in: ids }, publicationStatus: QuestionStatus.PUBLISHED, deletedAt: null, ...(exam.subjectId ? { subjectId: exam.subjectId } : {}), examinationTypeId: exam.examinationTypeId } });
    if (valid !== ids.length) throw new BadRequestException('Every question must be published and belong to this exam type and subject');
    return this.prisma.$transaction(async (tx) => {
      await tx.cbtExamQuestion.deleteMany({ where: { cbtExamId: examId } });
      await tx.cbtExamQuestion.createMany({ data: dto.questions.map((q, order) => ({ cbtExamId: examId, questionId: q.questionId, order, points: q.points ?? 1 })) });
      return tx.cbtExamQuestion.findMany({ where: { cbtExamId: examId }, orderBy: { order: 'asc' } });
    });
  }

  async publishExam(id: string) {
    const exam = await this.prisma.cbtExam.findFirst({ where: { id, deletedAt: null }, include: { questions: true } });
    if (!exam) throw new NotFoundException('Examination not found');
    if (exam.questions.length === 0 && !exam.questionCount) throw new BadRequestException('Add questions or configure a question count for random selection');
    if (exam.questionCount && exam.questions.length && exam.questionCount > exam.questions.length) throw new BadRequestException('Question count exceeds the configured question set');
    const now = new Date();
    return this.prisma.cbtExam.update({ where: { id }, data: { status: exam.startsAt && exam.startsAt > now ? CbtExamStatus.SCHEDULED : CbtExamStatus.ACTIVE, publishedAt: now } });
  }

  async start(userId: string, examId: string, dto: StartExamDto = {}) {
    const now = new Date();
    if (this.entitlements) {
      const premiumExam = await this.prisma.cbtExam.findFirst({
        where: { id: examId, deletedAt: null },
        select: { isPremium: true },
      });
      if (premiumExam?.isPremium) {
        await this.entitlements.assertPremiumCbtAccess(userId, true);
      }
    }
    let expiredAttemptId: string | null = null;
    const attemptId = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${userId}:${examId}`}, 0))`;
      const exam = await tx.cbtExam.findFirst({ where: { id: examId, deletedAt: null, status: { in: [CbtExamStatus.ACTIVE, CbtExamStatus.SCHEDULED] } } });
      if (!exam || (exam.startsAt && exam.startsAt > now) || (exam.endsAt && exam.endsAt <= now)) throw new NotFoundException('Published examination is not available');
      if (exam.subjectId && dto.subjectId && dto.subjectId !== exam.subjectId) throw new BadRequestException('Subject does not match this examination');
      const existing = await tx.examAttempt.findFirst({ where: { userId, cbtExamId: exam.id, status: { in: activeStatuses } }, orderBy: { startedAt: 'desc' } });
      if (existing) {
        if (!existing.expiresAt || existing.expiresAt > now) return existing.id;
        await this.submitInTransaction(tx, existing.id, userId, 'expired');
        expiredAttemptId = existing.id;
      }
      const priorCount = await tx.examAttempt.count({ where: { userId, cbtExamId: exam.id, status: { in: [AttemptStatus.SUBMITTED, AttemptStatus.GRADED, AttemptStatus.EXPIRED] } } });
      if (priorCount >= exam.maxAttempts) throw new ForbiddenException('Maximum attempts reached');
      const filters = (exam.practiceFilters && typeof exam.practiceFilters === 'object' ? exam.practiceFilters : {}) as Record<string, unknown>;
      const where: Prisma.QuestionWhereInput = { publicationStatus: QuestionStatus.PUBLISHED, deletedAt: null, examinationTypeId: exam.examinationTypeId, ...((exam.subjectId ?? dto.subjectId ?? (typeof filters.subjectId === 'string' ? filters.subjectId : undefined)) ? { subjectId: exam.subjectId ?? dto.subjectId ?? String(filters.subjectId) } : {}), ...(dto.topicId ? { topicId: dto.topicId } : typeof filters.topicId === 'string' ? { topicId: filters.topicId } : {}), ...(dto.subtopicId ? { subtopicId: dto.subtopicId } : typeof filters.subtopicId === 'string' ? { subtopicId: filters.subtopicId } : {}), ...(dto.difficulty ? { difficulty: dto.difficulty } : typeof filters.difficulty === 'string' ? { difficulty: filters.difficulty as never } : {}) };
      let questions: Array<{ questionId: string; points: Prisma.Decimal }>;
      const links = await tx.cbtExamQuestion.findMany({ where: { cbtExamId: exam.id, question: { ...where } }, orderBy: { order: 'asc' }, select: { questionId: true, points: true } });
      if (links.length === 0) {
        const pool = await tx.question.findMany({ where, select: { id: true }, take: 5000 });
        const count = Math.min(dto.questionCount ?? exam.questionCount ?? 10, pool.length);
        if (count === 0) throw new BadRequestException('No published questions match these filters');
        questions = pool.map((x) => x.id).sort(() => Math.random() - 0.5).slice(0, count).map((questionId) => ({ questionId, points: new Prisma.Decimal(1) }));
      } else {
        questions = links.sort(() => exam.shuffleQuestions ? Math.random() - 0.5 : 0).slice(0, dto.questionCount ?? exam.questionCount ?? links.length);
      }
      if (!questions.length) throw new BadRequestException('This examination has no available questions');
      const fullQuestions = await tx.question.findMany({ where: { id: { in: questions.map((x) => x.questionId) } }, ...questionSnapshot });
      const ordered = questions.map((link) => ({ ...fullQuestions.find((q) => q.id === link.questionId)!, points: link.points })).filter((q) => q.id);
      const expiresAt = exam.isTimed && exam.durationMinutes > 0 ? new Date(now.getTime() + exam.durationMinutes * 60_000) : null;
      const attempt = await tx.examAttempt.create({ data: { userId, cbtExamId: exam.id, mode: exam.mode, examTitleSnapshot: exam.title, durationMinutesSnapshot: exam.durationMinutes, passMarkSnapshot: exam.passMark, negativeMarkingEnabledSnapshot: exam.negativeMarkingEnabled, negativeMarksPerWrongSnapshot: exam.negativeMarksPerWrong, scoringRulesSnapshot: exam.scoringRules ?? Prisma.JsonNull, configSnapshot: { instructions: exam.instructions, allowReview: exam.allowReview, immediateFeedback: exam.immediateFeedback, shuffleQuestions: exam.shuffleQuestions, shuffleOptions: exam.shuffleOptions, questionCount: ordered.length, examinationTypeId: exam.examinationTypeId }, startedAt: now, expiresAt, lastActivityAt: now, questions: { create: ordered.map((q, index) => ({ sourceQuestionId: q.id, order: index, stem: q.stem, explanation: q.explanation?.content ?? null, imageUrl: q.imageMedia?.publicUrl ?? null, points: q.points, questionTypeSnapshot: q.questionType, examinationYearSnapshot: q.examinationYear, options: { create: (exam.shuffleOptions ? [...q.options].sort(() => Math.random() - 0.5) : q.options).map((o, i) => ({ label: o.label, content: o.content, isCorrect: o.isCorrect, sortOrder: i, imageUrl: o.imageMedia?.publicUrl ?? null })) } })) } }, select: { id: true } });
      return attempt.id;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (expiredAttemptId) {
      await this.notifyGamification(userId, expiredAttemptId);
    }
    return this.getAttemptView(attemptId, userId);
  }

  private async notifyGamification(userId: string, attemptId: string): Promise<void> {
    if (!this.gamification) return;
    try {
      await this.gamification.handleExamSubmitted(userId, attemptId);
    } catch (error) {
      this.logger.warn(
        `Gamification processing failed for attempt ${attemptId}: ${(error as Error).message}`,
      );
    }
  }

  async getAttempt(userId: string, attemptId: string) {
    await this.expireIfNeeded(attemptId, userId);
    return this.getAttemptView(attemptId, userId);
  }

  async getAttemptView(attemptId: string, userId: string) {
    const attempt = await this.prisma.examAttempt.findFirst({ where: { id: attemptId, userId }, include: { questions: { orderBy: { order: 'asc' }, include: { options: { orderBy: { sortOrder: 'asc' } }, answer: true } }, result: true } });
    if (!attempt) throw new NotFoundException('Exam attempt not found');
    const reveal = attempt.status !== AttemptStatus.IN_PROGRESS && Boolean((attempt.configSnapshot as any)?.allowReview);
    return { id: attempt.id, cbtExamId: attempt.cbtExamId, mode: attempt.mode, status: attempt.status, title: attempt.examTitleSnapshot, startedAt: attempt.startedAt, expiresAt: attempt.expiresAt, submittedAt: attempt.submittedAt, remainingSeconds: attempt.expiresAt ? Math.max(0, Math.floor((attempt.expiresAt.getTime() - Date.now()) / 1000)) : null, questions: attempt.questions.map((q) => ({ id: q.sourceQuestionId, order: q.order, stem: q.stem, imageUrl: q.imageUrl, questionType: q.questionTypeSnapshot, isFlagged: q.isFlagged, selectedOptionId: q.answer?.selectedOptionId ?? null, answered: Boolean(q.answer?.answeredAt), options: q.options.map((o) => ({ id: o.id, label: o.label, content: o.content, imageUrl: o.imageUrl, ...(reveal ? { isCorrect: o.isCorrect } : {}) })), ...(reveal ? { explanation: q.explanation } : {}) })), result: attempt.result };
  }

  async saveAnswer(userId: string, attemptId: string, questionId: string, dto: SaveAnswerDto) {
    await this.expireIfNeeded(attemptId, userId);
    return this.prisma.$transaction(async (tx) => {
      const attempt = await this.ownedAttempt(tx, userId, attemptId);
      this.assertActive(attempt);
      const question = await tx.examAttemptQuestion.findFirst({ where: { attemptId, sourceQuestionId: questionId }, include: { options: true } });
      if (!question) throw new NotFoundException('Question not found in this attempt');
      const option = dto.optionId ? question.options.find((x) => x.id === dto.optionId) : undefined;
      if (dto.optionId && !option) throw new BadRequestException('Option does not belong to this question');
      const answer = await tx.examAttemptAnswer.upsert({ where: { attemptQuestionId: question.id }, create: { attemptId, attemptQuestionId: question.id, selectedOptionId: option?.id ?? null, answeredAt: option ? new Date() : null }, update: { selectedOptionId: option?.id ?? null, answeredAt: option ? new Date() : null, isCorrect: null, gradedAt: null, marksAwarded: 0 } });
      await tx.examAttempt.update({ where: { id: attemptId }, data: { lastActivityAt: new Date() } });
      const feedback = attempt.mode === AttemptMode.PRACTICE && Boolean((attempt.configSnapshot as any)?.immediateFeedback) && option ? { isCorrect: option.isCorrect, explanation: question.explanation } : undefined;
      return { questionId, selectedOptionId: answer.selectedOptionId, answered: Boolean(answer.answeredAt), ...(feedback ?? {}) };
    });
  }

  async flag(userId: string, attemptId: string, questionId: string, flagged: boolean) {
    await this.expireIfNeeded(attemptId, userId);
    return this.prisma.$transaction(async (tx) => {
      const attempt = await this.ownedAttempt(tx, userId, attemptId); this.assertActive(attempt);
      const q = await tx.examAttemptQuestion.findFirst({ where: { attemptId, sourceQuestionId: questionId }, select: { id: true } });
      if (!q) throw new NotFoundException('Question not found in this attempt');
      await tx.examAttemptQuestion.update({ where: { id: q.id }, data: { isFlagged: flagged, flaggedAt: flagged ? new Date() : null } });
      return { questionId, isFlagged: flagged };
    });
  }

  async progress(userId: string, attemptId: string) {
    const view = await this.getAttempt(userId, attemptId);
    return { attemptId, status: view.status, total: view.questions.length, answered: view.questions.filter((q) => q.answered).length, unanswered: view.questions.filter((q) => !q.answered).length, flagged: view.questions.filter((q) => q.isFlagged).length, remainingSeconds: view.remainingSeconds };
  }

  async submit(userId: string, attemptId: string, idempotencyKey: string) {
    const result = await this.prisma.$transaction(async (tx) => this.submitInTransaction(tx, attemptId, userId, idempotencyKey));
    await this.notifyGamification(userId, attemptId);
    return result;
  }

  async submitInTransaction(tx: Prisma.TransactionClient, attemptId: string, userId: string, idempotencyKey: string) {
    const attempt = await tx.examAttempt.findFirst({ where: { id: attemptId, userId }, include: { questions: { include: { options: true, answer: true, sourceQuestion: { select: { subjectId: true, topicId: true } } } }, result: true } });
    if (!attempt) throw new NotFoundException('Exam attempt not found');
    if (attempt.result) return attempt.result;
    if (attempt.status !== AttemptStatus.IN_PROGRESS) throw new ConflictException('Attempt has already been submitted');
    const submittedAt = new Date();
    const timeSpentSeconds = Math.max(0, Math.floor((submittedAt.getTime() - attempt.startedAt.getTime()) / 1000));
    let score = 0; let maxScore = 0; let correctCount = 0; let wrongCount = 0; let unansweredCount = 0;
    const bySubject = new Map<string, { total: number; correct: number; wrong: number; unanswered: number; score: number; maxScore: number }>();
    const byTopic = new Map<string, { total: number; correct: number; wrong: number; unanswered: number }>();
    for (const q of attempt.questions) {
      const points = Number(q.points); maxScore += points;
      const sid = q.sourceQuestion?.subjectId ?? 'unknown'; const tid = q.sourceQuestion?.topicId ?? 'untagged';
      const subject = bySubject.get(sid) ?? { total: 0, correct: 0, wrong: 0, unanswered: 0, score: 0, maxScore: 0 }; subject.total++; subject.maxScore += points;
      const topic = byTopic.get(tid) ?? { total: 0, correct: 0, wrong: 0, unanswered: 0 }; topic.total++;
      const chosen = q.options.find((o) => o.id === q.answer?.selectedOptionId);
      const graded = this.scoring.gradeAnswer(chosen?.id ?? null, q.options, points, Boolean(attempt.negativeMarkingEnabledSnapshot), Number(attempt.negativeMarksPerWrongSnapshot ?? 0));
      const isCorrect = graded.isCorrect === true; const marks = graded.marks;
      if (!chosen) { unansweredCount++; subject.unanswered++; topic.unanswered++; }
      else if (isCorrect) { correctCount++; subject.correct++; topic.correct++; }
      else { wrongCount++; subject.wrong++; topic.wrong++; }
      score += marks; subject.score += marks; bySubject.set(sid, subject); byTopic.set(tid, topic);
      await tx.examAttemptAnswer.upsert({ where: { attemptQuestionId: q.id }, create: { attemptId, attemptQuestionId: q.id, selectedOptionId: chosen?.id ?? null, answeredAt: chosen ? submittedAt : null, isCorrect: chosen ? isCorrect : null, marksAwarded: marks, gradedAt: submittedAt }, update: { isCorrect: chosen ? isCorrect : null, marksAwarded: marks, gradedAt: submittedAt } });
    }
    const percentage = this.scoring.percentage(score, maxScore);
    const elapsed = attempt.expiresAt ? Math.min(timeSpentSeconds, attempt.durationMinutesSnapshot! * 60) : timeSpentSeconds;
    const configurationSnapshot = {
      examTitle: attempt.examTitleSnapshot,
      mode: attempt.mode,
      durationMinutes: attempt.durationMinutesSnapshot,
      passMark: attempt.passMarkSnapshot === null ? null : Number(attempt.passMarkSnapshot),
      negativeMarkingEnabled: attempt.negativeMarkingEnabledSnapshot,
      negativeMarksPerWrong: attempt.negativeMarksPerWrongSnapshot === null ? null : Number(attempt.negativeMarksPerWrongSnapshot),
      scoringRules: attempt.scoringRulesSnapshot,
      configuration: attempt.configSnapshot,
    };
    await tx.examAttempt.update({ where: { id: attemptId }, data: { status: AttemptStatus.GRADED, submittedAt, timeSpentSeconds: elapsed, submissionIdempotencyKey: idempotencyKey } });
    return tx.examResult.create({ data: { attemptId, totalQuestions: attempt.questions.length, score, maxScore, percentage, correctCount, wrongCount, unansweredCount, timeSpentSeconds: elapsed, passed: this.scoring.passed(percentage, attempt.passMarkSnapshot === null ? null : Number(attempt.passMarkSnapshot)), statistics: { subjects: Object.fromEntries(bySubject), topics: Object.fromEntries(byTopic) }, configurationSnapshot: configurationSnapshot as Prisma.InputJsonValue, submittedAt } });
  }

  async result(userId: string, attemptId: string) {
    await this.expireIfNeeded(attemptId, userId);
    const attempt = await this.prisma.examAttempt.findFirst({ where: { id: attemptId, userId }, include: { result: true } });
    if (!attempt) throw new NotFoundException('Exam attempt not found');
    if (!attempt.result) throw new ConflictException('Result is available after submission');
    return attempt.result;
  }

  async history(userId: string) {
    return this.prisma.examAttempt.findMany({ where: { userId }, orderBy: { startedAt: 'desc' }, take: 100, select: { id: true, cbtExamId: true, examTitleSnapshot: true, mode: true, status: true, startedAt: true, submittedAt: true, timeSpentSeconds: true, result: { select: { score: true, maxScore: true, percentage: true, correctCount: true, wrongCount: true, unansweredCount: true, passed: true } } } });
  }

  async review(userId: string, attemptId: string) {
    const result = await this.result(userId, attemptId);
    const attempt = await this.prisma.examAttempt.findFirst({ where: { id: attemptId, userId }, include: { questions: { orderBy: { order: 'asc' }, include: { answer: true, options: { orderBy: { sortOrder: 'asc' } } } } } });
    if (!attempt) throw new NotFoundException('Exam attempt not found');
    if (!(attempt.configSnapshot as any)?.allowReview) throw new ForbiddenException('Answer review is disabled for this examination');
    return { result, questions: attempt.questions.map((q) => ({ id: q.sourceQuestionId, stem: q.stem, explanation: q.explanation, selectedOptionId: q.answer?.selectedOptionId ?? null, isCorrect: q.answer?.isCorrect ?? null, marksAwarded: q.answer?.marksAwarded ?? 0, options: q.options.map((o) => ({ id: o.id, label: o.label, content: o.content, isCorrect: o.isCorrect })) })) };
  }

  private async expireIfNeeded(attemptId: string, userId: string) {
    const row = await this.prisma.examAttempt.findFirst({ where: { id: attemptId, userId }, select: { status: true, expiresAt: true } });
    if (!row) throw new NotFoundException('Exam attempt not found');
    if (row.status === AttemptStatus.IN_PROGRESS && row.expiresAt && row.expiresAt <= new Date()) await this.submit(userId, attemptId, 'expired');
  }

  private async ownedAttempt(tx: Prisma.TransactionClient, userId: string, attemptId: string) {
    const attempt = await tx.examAttempt.findFirst({ where: { id: attemptId, userId } });
    if (!attempt) throw new NotFoundException('Exam attempt not found'); return attempt;
  }
  private assertActive(attempt: { status: AttemptStatus; expiresAt: Date | null }) {
    if (attempt.status !== AttemptStatus.IN_PROGRESS) throw new ConflictException('Attempt is no longer active');
    if (attempt.expiresAt && attempt.expiresAt <= new Date()) throw new ConflictException('Attempt has expired');
  }
  private examPublicSelect() { return { id: true, examinationTypeId: true, subjectId: true, title: true, description: true, instructions: true, mode: true, durationMinutes: true, questionCount: true, passMark: true, negativeMarkingEnabled: true, maxAttempts: true, allowReview: true, immediateFeedback: true, isTimed: true, isPremium: true, startsAt: true, endsAt: true, status: true, publishedAt: true, examinationType: { select: { id: true, name: true, slug: true } }, subject: { select: { id: true, name: true, slug: true } } } as const; }
}
