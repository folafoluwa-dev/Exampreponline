import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import {
  ExtractionJobStatus,
  ExtractedQuestionStatus,
  ScannedPageStatus,
  ScanSourceStatus,
  Prisma,
} from '@prisma/client';
import { readFile } from 'node:fs/promises';
import { PrismaService } from '../../prisma/prisma.service';
import { MediaService } from '../media/media.service';
import { AiExtractionService } from './ai-extraction.service';
import { EXTRACTION_QUEUE } from './extraction.constants';

interface RenderedPage {
  pageNumber: number;
  totalPages: number;
  text: string;
  imageBase64: string;
  imageMimeType: string;
}

@Processor(EXTRACTION_QUEUE)
@Injectable()
export class ExtractionProcessor extends WorkerHost {
  private readonly logger = new Logger(ExtractionProcessor.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly ai: AiExtractionService,
  ) {
    super();
  }

  async process(
    queueJob: Job<{ extractionJobId: string }>,
  ): Promise<{ questions: number; pages: number }> {
    const jobId = queueJob.data.extractionJobId;
    const job = await this.prisma.extractionJob.findUnique({
      where: { id: jobId },
      include: {
        scanSource: {
          include: {
            sourceFileMedia: true,
            examinationType: { select: { id: true, name: true, slug: true } },
            subject: { select: { id: true, name: true } },
          },
        },
      },
    });
    const sourceMedia = job?.scanSource.sourceFileMedia;
    if (!job || !sourceMedia) throw new Error('Extraction source unavailable');
    const source = job.scanSource;
    if (!source.examinationTypeId || !source.subjectId || source.year === null)
      throw new Error('Source academic metadata is incomplete');
    await this.prisma.$transaction([
      this.prisma.extractionJob.update({
        where: { id: jobId },
        data: {
          status: ExtractionJobStatus.RUNNING,
          startedAt: new Date(),
          errorCode: null,
          errorMessage: null,
        },
      }),
      this.prisma.scanSource.update({
        where: { id: source.id },
        data: { status: ScanSourceStatus.PROCESSING },
      }),
    ]);
    const filePath = this.media.resolveObjectPath(sourceMedia.objectKey);
    const bytes = await readFile(filePath);
    const pages =
      source.sourceType === 'PDF'
        ? this.readPdfPages(bytes)
        : this.singleImagePage(bytes, sourceMedia.mimeType);
    const taxonomy = await this.prisma.topic.findMany({
      where: { subjectId: source.subjectId, isActive: true },
      select: {
        id: true,
        name: true,
        subtopics: { where: { isActive: true }, select: { id: true, name: true, topicId: true } },
      },
    });
    const topicIds = new Set(taxonomy.map((item) => item.id));
    const subtopics = taxonomy.flatMap((item) => item.subtopics);
    const rawPages: unknown[] = [];
    let processed = 0;
    let failed = 0;
    let totalQuestions = 0;
    let totalPages = 0;
    for await (const page of pages) {
      totalPages = page.totalPages;
      if (processed + failed === 0) {
        await this.prisma.scanSource.update({ where: { id: source.id }, data: { totalPages } });
      }
      const priorPage = await this.prisma.scannedPage.findUnique({
        where: {
          scanSourceId_pageNumber: { scanSourceId: source.id, pageNumber: page.pageNumber },
        },
        select: { mediaAssetId: true },
      });
      let pageMediaId =
        source.sourceType === 'IMAGES' ? source.sourceFileMediaId : priorPage?.mediaAssetId;
      if (source.sourceType === 'PDF' && !pageMediaId) {
        const imageBytes = Buffer.from(page.imageBase64, 'base64');
        const pageAsset = await this.media.upload(
          source.uploadedById,
          {
            originalname: `scan-${source.id}-page-${page.pageNumber}.png`,
            mimetype: 'image/png',
            size: imageBytes.length,
            buffer: imageBytes,
          },
          { altText: `${source.title}, page ${page.pageNumber}` },
        );
        pageMediaId = pageAsset.id;
      }
      const scannedPage = await this.prisma.scannedPage.upsert({
        where: {
          scanSourceId_pageNumber: { scanSourceId: source.id, pageNumber: page.pageNumber },
        },
        create: {
          scanSourceId: source.id,
          pageNumber: page.pageNumber,
          mediaAssetId: pageMediaId,
          status: ScannedPageStatus.PROCESSING,
        },
        update: {
          status: ScannedPageStatus.PROCESSING,
          processingError: null,
          mediaAssetId: pageMediaId,
        },
      });
      try {
        const result = await this.ai.extractPage({
          pageNumber: page.pageNumber,
          text: page.text,
          imageBase64: page.imageBase64,
          imageMimeType: page.imageMimeType,
          sourceTitle: source.title,
          sourceYear: source.year,
          taxonomy: {
            examinationTypeId: source.examinationTypeId,
            subjectId: source.subjectId,
            topics: taxonomy.map(({ id, name }) => ({ id, name })),
            subtopics,
          },
        });
        rawPages.push({ pageNumber: page.pageNumber, response: result.rawResponse });
        for (const [index, extracted] of result.data.questions.entries()) {
          const safeTopicIds = (extracted.topicIds ?? []).filter((id) => topicIds.has(id));
          const subtopicId =
            extracted.subtopicId &&
            subtopics.some(
              (item) => item.id === extracted.subtopicId && safeTopicIds.includes(item.topicId),
            )
              ? extracted.subtopicId
              : null;
          const incomplete =
            extracted.stem.trim().length < 3 ||
            (extracted.questionType !== 'NUMERIC' && extracted.options.length < 2) ||
            extracted.confidence < 0.65;
          const questionStatus = incomplete
            ? ExtractedQuestionStatus.NEEDS_CORRECTION
            : ExtractedQuestionStatus.PENDING_REVIEW;
          const payload = {
            ...extracted,
            sourcePage: page.pageNumber,
            sourceTitle: source.title,
            sourceYear: source.year,
          };
          const existing = await this.prisma.extractedQuestion.findUnique({
            where: {
              scanSourceId_scannedPageId_sourceOrdinal: {
                scanSourceId: source.id,
                scannedPageId: scannedPage.id,
                sourceOrdinal: index + 1,
              },
            },
            select: { id: true, status: true, approvedQuestionId: true },
          });
          if (
            existing &&
            (existing.approvedQuestionId ||
              existing.status === ExtractedQuestionStatus.APPROVED ||
              existing.status === ExtractedQuestionStatus.REJECTED)
          )
            continue;
          const upserted = await this.prisma.extractedQuestion.upsert({
            where: {
              scanSourceId_scannedPageId_sourceOrdinal: {
                scanSourceId: source.id,
                scannedPageId: scannedPage.id,
                sourceOrdinal: index + 1,
              },
            },
            create: {
              extractionJobId: jobId,
              scanSourceId: source.id,
              scannedPageId: scannedPage.id,
              sourceOrdinal: index + 1,
              sourceQuestionNumber: extracted.questionNumber ?? null,
              passageText: extracted.passageText ?? null,
              rawPayload: payload,
              stem: extracted.stem,
              options: extracted.options,
              proposedAnswer: extracted.correctAnswer ?? null,
              explanation: extracted.explanation ?? null,
              confidence: extracted.confidence,
              suggestedExaminationTypeId: source.examinationTypeId,
              suggestedSubjectId: source.subjectId,
              suggestedTopicId: safeTopicIds[0] ?? null,
              suggestedSubtopicId: subtopicId,
              suggestedYear: source.year,
              suggestedDifficulty: extracted.difficulty ?? null,
              suggestedQuestionType: extracted.questionType ?? null,
              status: questionStatus,
            },
            update: {
              sourceQuestionNumber: extracted.questionNumber ?? null,
              passageText: extracted.passageText ?? null,
              rawPayload: payload,
              stem: extracted.stem,
              options: extracted.options,
              proposedAnswer: extracted.correctAnswer ?? null,
              explanation: extracted.explanation ?? null,
              confidence: extracted.confidence,
              suggestedTopicId: safeTopicIds[0] ?? null,
              suggestedSubtopicId: subtopicId,
              suggestedYear: source.year,
              suggestedDifficulty: extracted.difficulty ?? null,
              suggestedQuestionType: extracted.questionType ?? null,
              status: questionStatus,
              processingError: null,
              processedAt: new Date(),
            },
          });
          await this.prisma.extractedQuestionTopic.deleteMany({
            where: { extractedQuestionId: upserted.id },
          });
          if (safeTopicIds.length)
            await this.prisma.extractedQuestionTopic.createMany({
              data: safeTopicIds.map((id, topicIndex) => ({
                extractedQuestionId: upserted.id,
                topicId: id,
                isPrimary: topicIndex === 0,
              })),
              skipDuplicates: true,
            });
          totalQuestions++;
        }
        await this.prisma.scannedPage.update({
          where: { id: scannedPage.id },
          data: {
            status: ScannedPageStatus.EXTRACTED,
            rawText: page.text || null,
            processedAt: new Date(),
          },
        });
        processed++;
        await this.prisma.extractionJob.update({
          where: { id: jobId },
          data: {
            processedPages: processed,
            rawResponse: { pages: rawPages } as Prisma.InputJsonValue,
          },
        });
      } catch {
        failed++;
        await this.prisma.scannedPage.update({
          where: { id: scannedPage.id },
          data: {
            status: ScannedPageStatus.FAILED,
            processingError: 'This page could not be processed. Retry the extraction job.',
          },
        });
      }
    }
    const status =
      failed === 0
        ? ExtractionJobStatus.COMPLETED
        : processed > 0
          ? ExtractionJobStatus.PARTIAL
          : ExtractionJobStatus.FAILED;
    await this.prisma.$transaction([
      this.prisma.extractionJob.update({
        where: { id: jobId },
        data: {
          status,
          totalPages,
          processedPages: processed,
          failedPages: failed,
          completedAt: new Date(),
          rawResponse: { pages: rawPages } as Prisma.InputJsonValue,
          metadata: {
            history: [
              {
                event: 'processed',
                at: new Date().toISOString(),
                pages: processed,
                failedPages: failed,
                questionCount: totalQuestions,
              },
            ],
          },
        },
      }),
      this.prisma.scanSource.update({
        where: { id: source.id },
        data: {
          status:
            totalPages > 0 && failed === totalPages
              ? ScanSourceStatus.FAILED
              : ScanSourceStatus.COMPLETED,
        },
      }),
    ]);
    return { questions: totalQuestions, pages: processed };
  }

  @OnWorkerEvent('failed')
  async onFailed(job: Job<{ extractionJobId: string }> | undefined) {
    if (!job || job.attemptsMade < Number(job.opts.attempts ?? 1)) return;
    const id = job.data.extractionJobId;
    this.logger.error(`Extraction job ${id} exhausted its retry policy`);
    await this.prisma.$transaction([
      this.prisma.extractionJob.updateMany({
        where: { id, status: { in: [ExtractionJobStatus.QUEUED, ExtractionJobStatus.RUNNING] } },
        data: {
          status: ExtractionJobStatus.FAILED,
          errorCode: 'PROCESSING_FAILED',
          errorMessage:
            'Extraction failed after automatic retries. Check AI and Redis configuration, then retry.',
          completedAt: new Date(),
        },
      }),
      this.prisma.scanSource.updateMany({
        where: { extractionJobs: { some: { id } } },
        data: { status: ScanSourceStatus.FAILED },
      }),
    ]);
  }

  private *singleImagePage(bytes: Buffer, mimeType: string): Generator<RenderedPage> {
    yield {
      pageNumber: 1,
      totalPages: 1,
      text: '',
      imageBase64: bytes.toString('base64'),
      imageMimeType: mimeType,
    };
  }

  private async *readPdfPages(bytes: Buffer): AsyncGenerator<RenderedPage> {
    interface Viewport {
      width: number;
      height: number;
    }
    interface PdfPageLike {
      getTextContent(): Promise<{ items: Array<{ str?: string }> }>;
      getViewport(options: { scale: number }): Viewport;
      render(options: { canvasContext: unknown; viewport: Viewport }): { promise: Promise<void> };
    }
    interface PdfDocumentLike {
      numPages: number;
      getPage(pageNumber: number): Promise<PdfPageLike>;
    }
    interface CanvasLike {
      getContext(type: '2d'): unknown;
      toBuffer(type: 'image/png'): Buffer;
    }
    interface CanvasModuleLike {
      DOMMatrix: unknown;
      ImageData: unknown;
      Path2D: unknown;
      createCanvas(width: number, height: number): CanvasLike;
    }
    interface PdfJsModuleLike {
      getDocument(options: { data: Uint8Array; useSystemFonts: boolean }): {
        promise: Promise<PdfDocumentLike>;
      };
    }
    // Native import is retained at runtime because pdfjs-dist ships as ESM.
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    const load = new Function('specifier', 'return import(specifier)') as (
      specifier: string,
    ) => Promise<unknown>;
    const canvasModule = (await load('@napi-rs/canvas')) as CanvasModuleLike;
    Object.assign(globalThis, {
      DOMMatrix: canvasModule.DOMMatrix,
      ImageData: canvasModule.ImageData,
      Path2D: canvasModule.Path2D,
    });
    const pdfjs = (await load('pdfjs-dist/legacy/build/pdf.mjs')) as PdfJsModuleLike;
    const document = await pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true })
      .promise;
    if (document.numPages < 1 || document.numPages > 500) {
      throw new Error('PDF page count is outside the supported range');
    }
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => item.str ?? '')
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      const initialViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(1.5, 2800 / Math.max(initialViewport.width, initialViewport.height));
      const viewport = page.getViewport({ scale });
      const canvas = canvasModule.createCanvas(
        Math.ceil(viewport.width),
        Math.ceil(viewport.height),
      );
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      yield {
        pageNumber,
        totalPages: document.numPages,
        text,
        imageBase64: canvas.toBuffer('image/png').toString('base64'),
        imageMimeType: 'image/png',
      };
    }
  }
}
