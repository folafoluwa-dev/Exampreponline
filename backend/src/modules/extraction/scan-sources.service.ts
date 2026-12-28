import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ContentLicenseStatus,
  PaperStatus,
  Prisma,
  ScanSourceStatus,
  ScanSourceType,
} from '@prisma/client';
import { createHash } from 'node:crypto';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MediaService } from '../media/media.service';
import { UploadedMediaFile, validateMediaFile } from '../media/media-file';
import { CreateSourceAuthorizationDto, UploadScanDto } from './dto/scan.dto';

@Injectable()
export class ScanSourcesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly audit: AuditService,
  ) {}

  async createAuthorization(actorId: string, dto: CreateSourceAuthorizationDto, request: Request) {
    if (
      dto.licenseStatus === ContentLicenseStatus.LICENSED ||
      dto.licenseStatus === ContentLicenseStatus.PERMISSION_GRANTED
    ) {
      if (!dto.licenseReference?.trim())
        throw new BadRequestException('A license or permission reference is required');
    }
    return this.prisma.$transaction(async (tx) => {
      const authorization = await tx.sourceAuthorization.create({
        data: {
          name: dto.name,
          publisher: dto.publisher ?? null,
          sourceUrl: dto.sourceUrl ?? null,
          rightsHolder: dto.rightsHolder,
          licenseStatus: dto.licenseStatus,
          licenseReference: dto.licenseReference ?? null,
          publicationPermission: true,
          permissionGrantedAt: new Date(),
          permissionExpiresAt: dto.permissionExpiresAt ? new Date(dto.permissionExpiresAt) : null,
          permissionNotes: dto.permissionNotes,
          verifiedById: actorId,
        },
        select: {
          id: true,
          name: true,
          publisher: true,
          rightsHolder: true,
          licenseStatus: true,
          licenseReference: true,
          publicationPermission: true,
          permissionGrantedAt: true,
          permissionExpiresAt: true,
          verifiedById: true,
          createdAt: true,
        },
      });
      await this.audit.record(
        {
          actorId,
          action: 'source_authorization.created',
          entityType: 'SourceAuthorization',
          entityId: authorization.id,
          metadata: { licenseStatus: authorization.licenseStatus, publicationPermission: true },
          request,
        },
        tx,
      );
      return authorization;
    });
  }

  async upload(
    actorId: string,
    file: UploadedMediaFile | undefined,
    dto: UploadScanDto,
    request: Request,
  ) {
    const extension = validateMediaFile(file, 50 * 1024 * 1024);
    const uploaded = file!;
    const mimeType = uploaded.mimetype.trim().toLowerCase();
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(mimeType))
      throw new BadRequestException('Only PDF, JPG, and PNG sources are accepted');
    const sourceHash = createHash('sha256').update(uploaded.buffer).digest('hex');
    if (await this.prisma.scanSource.findUnique({ where: { sourceHash }, select: { id: true } }))
      throw new ConflictException('This source document has already been uploaded');
    const [examType, subject, authorization] = await Promise.all([
      this.prisma.examinationType.findFirst({
        where: { id: dto.examinationTypeId, isActive: true },
        select: { id: true },
      }),
      this.prisma.subject.findFirst({
        where: { id: dto.subjectId, isActive: true },
        select: { id: true },
      }),
      this.prisma.sourceAuthorization.findUnique({ where: { id: dto.sourceAuthorizationId } }),
    ]);
    if (!examType || !subject)
      throw new BadRequestException('Examination type and subject must exist and be active');
    const permittedLicenses = new Set<ContentLicenseStatus>([
      ContentLicenseStatus.OWNED,
      ContentLicenseStatus.LICENSED,
      ContentLicenseStatus.PUBLIC_DOMAIN,
      ContentLicenseStatus.PERMISSION_GRANTED,
    ]);
    if (
      !authorization ||
      !authorization.verifiedById ||
      !authorization.publicationPermission ||
      !permittedLicenses.has(authorization.licenseStatus) ||
      (authorization.permissionExpiresAt && authorization.permissionExpiresAt <= new Date())
    ) {
      throw new BadRequestException(
        'A current source authorization that permits publication is required',
      );
    }
    const association = await this.prisma.examinationTypeSubject.findUnique({
      where: {
        examinationTypeId_subjectId: { examinationTypeId: examType.id, subjectId: subject.id },
      },
      select: { id: true },
    });
    if (!association)
      throw new BadRequestException('Subject is not associated with this examination type');
    const asset = await this.media.upload(
      actorId,
      uploaded,
      { altText: `Restricted source document: ${dto.title}` },
      request,
    );
    try {
      return await this.prisma.$transaction(async (tx) => {
        const paper = await tx.pastQuestionPaper.create({
          data: {
            examinationTypeId: examType.id,
            subjectId: subject.id,
            year: dto.year,
            title: dto.title,
            description: dto.description ?? null,
            fileMediaId: asset.id,
            sourceAuthorizationId: authorization.id,
            status: PaperStatus.DRAFT,
            uploadedById: actorId,
          },
          select: { id: true },
        });
        const source = await tx.scanSource.create({
          data: {
            title: dto.title,
            description: dto.description ?? null,
            sourceType: mimeType === 'application/pdf' ? ScanSourceType.PDF : ScanSourceType.IMAGES,
            status: ScanSourceStatus.UPLOADED,
            sourceFileMediaId: asset.id,
            pastQuestionPaperId: paper.id,
            sourceAuthorizationId: authorization.id,
            examinationTypeId: examType.id,
            subjectId: subject.id,
            year: dto.year,
            sourceHash,
            uploadedById: actorId,
            metadata: {
              mimeType,
              extension,
              originalFilename: uploaded.originalname.slice(0, 255),
              fileSize: uploaded.size,
            },
          },
          select: {
            id: true,
            title: true,
            sourceType: true,
            status: true,
            examinationTypeId: true,
            subjectId: true,
            year: true,
            totalPages: true,
            createdAt: true,
          },
        });
        await this.audit.record(
          {
            actorId,
            action: 'scan_source.uploaded',
            entityType: 'ScanSource',
            entityId: source.id,
            metadata: {
              sourceHash,
              mimeType,
              year: dto.year,
              examinationTypeId: examType.id,
              subjectId: subject.id,
            },
            request,
          },
          tx,
        );
        return source;
      });
    } catch (error) {
      await this.media.softDelete(actorId, asset.id, request).catch(() => undefined);
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        throw new ConflictException('This source has already been registered');
      throw error;
    }
  }

  list(filters: { examinationTypeId?: string; subjectId?: string }) {
    return this.prisma.scanSource.findMany({
      where: {
        deletedAt: null,
        ...(filters.examinationTypeId ? { examinationTypeId: filters.examinationTypeId } : {}),
        ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        title: true,
        description: true,
        sourceType: true,
        status: true,
        examinationTypeId: true,
        subjectId: true,
        year: true,
        totalPages: true,
        sourceFileMediaId: true,
        uploadedById: true,
        createdAt: true,
        examinationType: { select: { id: true, name: true } },
        subject: { select: { id: true, name: true } },
        extractionJobs: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            id: true,
            status: true,
            processedPages: true,
            totalPages: true,
            failedPages: true,
            createdAt: true,
          },
        },
      },
    });
  }

  async get(id: string) {
    const source = await this.prisma.scanSource.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        title: true,
        description: true,
        sourceType: true,
        status: true,
        examinationTypeId: true,
        subjectId: true,
        year: true,
        totalPages: true,
        sourceFileMediaId: true,
        sourceAuthorizationId: true,
        uploadedById: true,
        createdAt: true,
        metadata: true,
        examinationType: { select: { id: true, name: true, slug: true } },
        subject: { select: { id: true, name: true, slug: true } },
        pages: {
          orderBy: { pageNumber: 'asc' },
          select: {
            id: true,
            pageNumber: true,
            mediaAssetId: true,
            status: true,
            processingError: true,
            processedAt: true,
          },
        },
        extractionJobs: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            status: true,
            provider: true,
            model: true,
            processedPages: true,
            totalPages: true,
            failedPages: true,
            errorCode: true,
            errorMessage: true,
            createdAt: true,
            completedAt: true,
          },
        },
      },
    });
    if (!source) throw new NotFoundException('Scan source not found');
    return source;
  }
}
