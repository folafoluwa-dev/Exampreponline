import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { ExtractionJobStatus, Prisma } from '@prisma/client';
import { Queue } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { Request } from 'express';
import { EXTRACTION_JOB, EXTRACTION_QUEUE } from './extraction.constants';

@Injectable()
export class ExtractionJobsService {
  private readonly provider: string;
  private readonly model: string;
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
    @InjectQueue(EXTRACTION_QUEUE) private readonly queue: Queue,
  ) {
    this.provider = config.get('extraction.provider', 'openai-compatible');
    this.model = config.get('extraction.model', 'gpt-4o-mini');
  }

  async start(
    actorId: string,
    sourceId: string,
    request: Request,
    retryOfId?: string,
    forceReprocess = false,
  ) {
    const result = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${sourceId}, 0))`;
        const source = await tx.scanSource.findFirst({
          where: { id: sourceId, deletedAt: null },
          select: { id: true },
        });
        if (!source) throw new NotFoundException('Scan source not found');
        const active = await tx.extractionJob.findFirst({
          where: {
            scanSourceId: sourceId,
            status: { in: [ExtractionJobStatus.QUEUED, ExtractionJobStatus.RUNNING] },
          },
          orderBy: { createdAt: 'desc' },
          select: { id: true },
        });
        if (active)
          throw new ConflictException(
            'An extraction job is already queued or running for this source',
          );
        const latest = await tx.extractionJob.findFirst({
          where: { scanSourceId: sourceId },
          orderBy: { createdAt: 'desc' },
          select: { id: true, status: true, attemptNumber: true },
        });
        const retryableStatuses = new Set<ExtractionJobStatus>([
          ExtractionJobStatus.FAILED,
          ExtractionJobStatus.PARTIAL,
        ]);
        if (
          retryOfId &&
          (!latest ||
            latest.id !== retryOfId ||
            (!forceReprocess && !retryableStatuses.has(latest.status)))
        )
          throw new ConflictException('Only the latest failed or partial job can be retried');
        if (!retryOfId && latest?.status === ExtractionJobStatus.COMPLETED)
          throw new ConflictException('This source has already been extracted');
        const job = await tx.extractionJob.create({
          data: {
            scanSourceId: sourceId,
            requestedById: actorId,
            provider: this.provider,
            model: this.model,
            retryOfId: retryOfId ?? null,
            attemptNumber: retryOfId && latest ? latest.attemptNumber + 1 : 1,
            requestPayload: { pageWise: true, sourceId, forceReprocess },
          },
          select: { id: true, status: true, createdAt: true, attemptNumber: true },
        });
        await this.audit.record(
          {
            actorId,
            action: retryOfId ? 'extraction.retry_queued' : 'extraction.queued',
            entityType: 'ExtractionJob',
            entityId: job.id,
            metadata: {
              scanSourceId: sourceId,
              retryOfId: retryOfId ?? null,
              attemptNumber: job.attemptNumber,
            },
            request,
          },
          tx,
        );
        return job;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    try {
      await this.queue.add(
        EXTRACTION_JOB,
        { extractionJobId: result.id },
        {
          jobId: result.id,
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: 100,
          removeOnFail: 500,
        },
      );
      return result;
    } catch {
      await this.prisma.extractionJob.update({
        where: { id: result.id },
        data: {
          status: ExtractionJobStatus.FAILED,
          errorCode: 'QUEUE_UNAVAILABLE',
          errorMessage: 'Extraction queue is unavailable. Check Redis and retry.',
          completedAt: new Date(),
        },
      });
      throw new ConflictException('Extraction queue is temporarily unavailable');
    }
  }

  async reprocessSource(actorId: string, sourceId: string, request: Request) {
    const latest = await this.prisma.extractionJob.findFirst({
      where: { scanSourceId: sourceId },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    return this.start(actorId, sourceId, request, latest?.id, true);
  }

  list() {
    return this.prisma.extractionJob.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        scanSourceId: true,
        requestedById: true,
        status: true,
        provider: true,
        model: true,
        attemptNumber: true,
        totalPages: true,
        processedPages: true,
        failedPages: true,
        errorCode: true,
        errorMessage: true,
        startedAt: true,
        completedAt: true,
        createdAt: true,
        scanSource: { select: { title: true, year: true } },
      },
    });
  }

  async get(id: string) {
    const job = await this.prisma.extractionJob.findUnique({
      where: { id },
      select: {
        id: true,
        scanSourceId: true,
        requestedById: true,
        status: true,
        provider: true,
        model: true,
        attemptNumber: true,
        totalPages: true,
        processedPages: true,
        failedPages: true,
        errorCode: true,
        errorMessage: true,
        metadata: true,
        startedAt: true,
        completedAt: true,
        createdAt: true,
        scanSource: { select: { title: true, year: true, sourceType: true, totalPages: true } },
        _count: { select: { extractedQuestions: true } },
      },
    });
    if (!job) throw new NotFoundException('Extraction job not found');
    return job;
  }

  async listQuestions(jobId: string, status?: string) {
    await this.get(jobId);
    return this.prisma.extractedQuestion.findMany({
      where: { extractionJobId: jobId, ...(status ? { status: status as never } : {}) },
      orderBy: [{ scannedPage: { pageNumber: 'asc' } }, { sourceOrdinal: 'asc' }],
      select: {
        id: true,
        scanSourceId: true,
        scannedPageId: true,
        sourceOrdinal: true,
        sourceQuestionNumber: true,
        stem: true,
        options: true,
        proposedAnswer: true,
        explanation: true,
        passageText: true,
        confidence: true,
        status: true,
        suggestedExaminationTypeId: true,
        suggestedSubjectId: true,
        suggestedTopicId: true,
        suggestedSubtopicId: true,
        suggestedYear: true,
        suggestedDifficulty: true,
        suggestedQuestionType: true,
        approvedQuestionId: true,
        scannedPage: { select: { pageNumber: true } },
        topicAssociations: { select: { topicId: true, isPrimary: true } },
      },
    });
  }
}
