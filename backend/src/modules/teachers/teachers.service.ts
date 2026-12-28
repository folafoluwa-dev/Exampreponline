import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  TeacherVerificationStatus,
  UserRole,
  VerificationDocumentStatus,
} from '@prisma/client';
import { Request } from 'express';
import { buildPaginationMeta, getPaginationSkip } from '../../common/utils/pagination';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { AuditService } from '../audit/audit.service';
import { UploadedMediaFile, validateMediaFile } from '../media/media-file';
import { MediaService } from '../media/media.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateTeacherProfileDto,
  ListPublicTeachersDto,
  ListTeachersDto,
  ReviewTeacherApplicationDto,
  SubmitTeacherVerificationDto,
  UpdateTeacherProfileDto,
  UploadTeacherDocumentDto,
} from './dto/teacher.dto';

const publicTeacherSelect = {
  id: true,
  headline: true,
  bio: true,
  yearsOfExperience: true,
  qualifications: true,
  qualificationSummary: true,
  teachingLanguages: true,
  publicEmail: true,
  publicPhone: true,
  hourlyRate: true,
  currency: true,
  verifiedAt: true,
  profilePhotoMediaId: true,
  profilePhoto: { select: { id: true, mimeType: true } },
  user: { select: { firstName: true, lastName: true } },
  subjects: { select: { subject: { select: { id: true, name: true, slug: true } } } },
  examinationTypes: {
    select: { examinationType: { select: { id: true, name: true, slug: true } } },
  },
  availability: {
    where: { isActive: true },
    orderBy: [{ dayOfWeek: 'asc' as const }, { startMinute: 'asc' as const }],
    select: { dayOfWeek: true, startMinute: true, endMinute: true, timezone: true },
  },
} satisfies Prisma.TeacherProfileSelect;

const privateTeacherSelect = {
  ...publicTeacherSelect,
  userId: true,
  identityLegalName: true,
  identityDocumentType: true,
  identityCountry: true,
  verificationStatus: true,
  verificationSubmittedAt: true,
  verifiedById: true,
  rejectionReason: true,
  reviewNotes: true,
  reviewedAt: true,
  informationRequestedAt: true,
  verificationDocuments: {
    orderBy: { createdAt: 'desc' as const },
    select: {
      id: true,
      documentType: true,
      status: true,
      reviewedById: true,
      reviewedAt: true,
      reviewNotes: true,
      createdAt: true,
      mediaAsset: { select: { id: true, mimeType: true } },
    },
  },
} satisfies Prisma.TeacherProfileSelect;

@Injectable()
export class TeachersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly audit: AuditService,
  ) {}

  async listPublic(query: ListPublicTeachersDto) {
    if (
      query.verificationStatus &&
      query.verificationStatus !== TeacherVerificationStatus.VERIFIED
    ) {
      return { data: [], meta: buildPaginationMeta(query.page, query.limit, 0) };
    }
    const where = this.teacherFilter(query, true);
    const [total, rows] = await Promise.all([
      this.prisma.teacherProfile.count({ where }),
      this.prisma.teacherProfile.findMany({
        where,
        orderBy: [{ verifiedAt: 'desc' }, { id: 'asc' }],
        skip: getPaginationSkip(query.page, query.limit),
        take: query.limit,
        select: publicTeacherSelect,
      }),
    ]);
    return {
      data: rows.map((row) => this.toPublicProfile(row)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getPublic(profileId: string) {
    const profile = await this.prisma.teacherProfile.findFirst({
      where: { id: profileId, verificationStatus: TeacherVerificationStatus.VERIFIED },
      select: publicTeacherSelect,
    });
    if (!profile) throw new NotFoundException('Verified teacher not found');
    return this.toPublicProfile(profile);
  }

  async getMine(userId: string) {
    const profile = await this.ensureProfile(userId);
    return this.prisma.teacherProfile.findUniqueOrThrow({
      where: { id: profile.id },
      select: privateTeacherSelect,
    });
  }

  async createMine(userId: string, dto: CreateTeacherProfileDto, request: Request) {
    await this.ensureProfile(userId);
    return this.updateMine(userId, dto, request);
  }

  async updateMine(userId: string, dto: UpdateTeacherProfileDto, request: Request) {
    const profile = await this.ensureProfile(userId);
    await this.validateTaxonomies(dto.subjectIds, dto.examinationTypeIds);
    this.validateAvailability(dto.availability);
    if (
      dto.hourlyRate !== undefined &&
      dto.hourlyRate !== null &&
      profile.verificationStatus !== TeacherVerificationStatus.VERIFIED
    ) {
      throw new ForbiddenException('Only verified teachers may set paid lesson rates');
    }
    const mustReverify =
      (profile.verificationStatus === TeacherVerificationStatus.VERIFIED ||
        profile.verificationStatus === TeacherVerificationStatus.UNDER_REVIEW) &&
      (dto.qualifications !== undefined ||
        dto.qualificationSummary !== undefined ||
        dto.yearsOfExperience !== undefined);

    await this.prisma.$transaction(async (tx) => {
      if (dto.firstName !== undefined || dto.lastName !== undefined) {
        await tx.user.update({
          where: { id: userId },
          data: {
            ...(dto.firstName !== undefined ? { firstName: dto.firstName } : {}),
            ...(dto.lastName !== undefined ? { lastName: dto.lastName } : {}),
          },
        });
      }
      await tx.teacherProfile.update({
        where: { id: profile.id },
        data: {
          ...(dto.headline !== undefined ? { headline: dto.headline } : {}),
          ...(dto.bio !== undefined ? { bio: dto.bio } : {}),
          ...(dto.yearsOfExperience !== undefined
            ? { yearsOfExperience: dto.yearsOfExperience }
            : {}),
          ...(dto.qualifications !== undefined
            ? { qualifications: this.cleanStringArray(dto.qualifications) }
            : {}),
          ...(dto.qualificationSummary !== undefined
            ? { qualificationSummary: dto.qualificationSummary }
            : {}),
          ...(dto.teachingLanguages !== undefined
            ? { teachingLanguages: this.cleanStringArray(dto.teachingLanguages) }
            : {}),
          ...(dto.publicEmail !== undefined ? { publicEmail: dto.publicEmail } : {}),
          ...(dto.publicPhone !== undefined ? { publicPhone: dto.publicPhone } : {}),
          ...(dto.hourlyRate !== undefined ? { hourlyRate: dto.hourlyRate } : {}),
          ...(mustReverify
            ? {
                verificationStatus: TeacherVerificationStatus.PENDING,
                verificationSubmittedAt: null,
                verifiedAt: null,
                verifiedById: null,
                reviewNotes:
                  'Qualifications or teaching experience changed; resubmission is required.',
              }
            : {}),
        },
      });
      if (mustReverify) {
        await tx.teacherVerificationDocument.updateMany({
          where: { teacherProfileId: profile.id },
          data: {
            status: VerificationDocumentStatus.PENDING,
            reviewedAt: null,
            reviewedById: null,
            reviewNotes: null,
          },
        });
      }
      if (dto.subjectIds !== undefined) {
        await tx.teacherSubject.deleteMany({ where: { teacherProfileId: profile.id } });
        if (dto.subjectIds.length) {
          await tx.teacherSubject.createMany({
            data: dto.subjectIds.map((subjectId) => ({ teacherProfileId: profile.id, subjectId })),
          });
        }
      }
      if (dto.examinationTypeIds !== undefined) {
        await tx.teacherExaminationType.deleteMany({ where: { teacherProfileId: profile.id } });
        if (dto.examinationTypeIds.length) {
          await tx.teacherExaminationType.createMany({
            data: dto.examinationTypeIds.map((examinationTypeId) => ({
              teacherProfileId: profile.id,
              examinationTypeId,
            })),
          });
        }
      }
      if (dto.availability !== undefined) {
        await tx.teacherAvailability.deleteMany({ where: { teacherProfileId: profile.id } });
        if (dto.availability.length) {
          await tx.teacherAvailability.createMany({
            data: dto.availability.map((slot) => ({
              teacherProfileId: profile.id,
              dayOfWeek: slot.dayOfWeek,
              startMinute: slot.startMinute,
              endMinute: slot.endMinute,
              timezone: slot.timezone ?? 'Africa/Lagos',
              isActive: slot.isActive ?? true,
            })),
          });
        }
      }
      await this.audit.record(
        {
          actorId: userId,
          action: 'teacher.profile_updated',
          entityType: 'TeacherProfile',
          entityId: profile.id,
          request,
        },
        tx,
      );
    });
    return this.getMine(userId);
  }

  async uploadProfilePhoto(userId: string, file: UploadedMediaFile | undefined, request: Request) {
    const profile = await this.ensureProfile(userId);
    validateMediaFile(file, 20 * 1024 * 1024);
    if (!file || !file.mimetype.toLowerCase().startsWith('image/')) {
      throw new BadRequestException('Profile photo must be a PNG, JPG, GIF or WEBP image');
    }
    const asset = await this.media.upload(
      userId,
      file,
      { altText: 'Teacher profile photo' },
      request,
    );
    await this.prisma.teacherProfile.update({
      where: { id: profile.id },
      data: { profilePhotoMediaId: asset.id },
    });
    return {
      profilePhotoMediaId: asset.id,
      publicAfterVerification: profile.verificationStatus !== TeacherVerificationStatus.VERIFIED,
    };
  }

  async addDocument(
    userId: string,
    file: UploadedMediaFile | undefined,
    dto: UploadTeacherDocumentDto,
    request: Request,
  ) {
    const profile = await this.ensureProfile(userId);
    if (
      profile.verificationStatus === TeacherVerificationStatus.UNDER_REVIEW ||
      profile.verificationStatus === TeacherVerificationStatus.VERIFIED
    ) {
      throw new ConflictException(
        'Documents cannot be changed while an application is under review or verified',
      );
    }
    validateMediaFile(file, 50 * 1024 * 1024);
    if (
      !file ||
      !['application/pdf', 'image/jpeg', 'image/png'].includes(file.mimetype.toLowerCase())
    ) {
      throw new BadRequestException('Verification documents must be PDF, JPG or PNG files');
    }
    const asset = await this.media.upload(
      userId,
      file,
      { altText: `Teacher verification: ${dto.documentType}` },
      request,
    );
    try {
      const document = await this.prisma.teacherVerificationDocument.create({
        data: {
          teacherProfileId: profile.id,
          mediaAssetId: asset.id,
          documentType: dto.documentType,
        },
        select: { id: true, documentType: true, status: true, createdAt: true },
      });
      return document;
    } catch (error) {
      await this.media.softDelete(userId, asset.id, request).catch(() => undefined);
      throw error;
    }
  }

  async removeDocument(userId: string, documentId: string, request: Request) {
    const profile = await this.ensureProfile(userId);
    if (
      profile.verificationStatus !== TeacherVerificationStatus.PENDING &&
      profile.verificationStatus !== TeacherVerificationStatus.REJECTED
    ) {
      throw new ConflictException(
        'Documents can only be removed while the application is pending or rejected',
      );
    }
    const document = await this.prisma.teacherVerificationDocument.findFirst({
      where: { id: documentId, teacherProfileId: profile.id },
      select: { id: true, mediaAssetId: true },
    });
    if (!document) throw new NotFoundException('Verification document not found');
    await this.prisma.teacherVerificationDocument.delete({ where: { id: document.id } });
    await this.media.softDelete(userId, document.mediaAssetId, request);
    return { id: document.id, removed: true };
  }

  async submitVerification(userId: string, dto: SubmitTeacherVerificationDto, request: Request) {
    const profile = await this.ensureProfile(userId);
    if (
      profile.verificationStatus === TeacherVerificationStatus.UNDER_REVIEW ||
      profile.verificationStatus === TeacherVerificationStatus.VERIFIED
    ) {
      throw new ConflictException('This application cannot be resubmitted in its current state');
    }
    const identityDocumentCount = await this.prisma.teacherVerificationDocument.count({
      where: { teacherProfileId: profile.id, documentType: 'IDENTITY' },
    });
    if (!identityDocumentCount)
      throw new BadRequestException('Upload an identity document before submitting verification');
    const submittedAt = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.teacherProfile.update({
        where: { id: profile.id },
        data: {
          verificationStatus: TeacherVerificationStatus.PENDING,
          verificationSubmittedAt: submittedAt,
          identityLegalName: dto.legalName.trim(),
          identityDocumentType: dto.identityDocumentType,
          identityCountry: dto.identityCountry.trim(),
          verifiedAt: null,
          verifiedById: null,
          rejectionReason: null,
          reviewNotes: null,
          reviewedAt: null,
          informationRequestedAt: null,
        },
      });
      await tx.teacherVerificationDocument.updateMany({
        where: { teacherProfileId: profile.id },
        data: {
          status: VerificationDocumentStatus.PENDING,
          reviewedById: null,
          reviewedAt: null,
          reviewNotes: null,
        },
      });
      await this.audit.record(
        {
          actorId: userId,
          action: 'teacher.verification_submitted',
          entityType: 'TeacherProfile',
          entityId: profile.id,
          request,
        },
        tx,
      );
    });
    return this.getMine(userId);
  }

  async listAdmin(query: ListTeachersDto) {
    const where = this.teacherFilter(query, false);
    const [total, data] = await Promise.all([
      this.prisma.teacherProfile.count({ where }),
      this.prisma.teacherProfile.findMany({
        where,
        orderBy: [{ verificationSubmittedAt: 'desc' }, { updatedAt: 'desc' }],
        skip: getPaginationSkip(query.page, query.limit),
        take: query.limit,
        select: privateTeacherSelect,
      }),
    ]);
    return { data, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async getAdmin(profileId: string) {
    const profile = await this.prisma.teacherProfile.findUnique({
      where: { id: profileId },
      select: {
        ...privateTeacherSelect,
        user: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
      },
    });
    if (!profile) throw new NotFoundException('Teacher profile not found');
    return profile;
  }

  async review(
    actor: AuthenticatedUser,
    profileId: string,
    dto: ReviewTeacherApplicationDto,
    request: Request,
  ) {
    const profile = await this.prisma.teacherProfile.findUnique({
      where: { id: profileId },
      select: {
        id: true,
        verificationStatus: true,
        userId: true,
        identityLegalName: true,
        identityDocumentType: true,
        verificationSubmittedAt: true,
      },
    });
    if (!profile) throw new NotFoundException('Teacher profile not found');
    if (
      profile.verificationStatus !== TeacherVerificationStatus.PENDING &&
      profile.verificationStatus !== TeacherVerificationStatus.UNDER_REVIEW
    ) {
      throw new ConflictException('Teacher must have a pending application before review');
    }
    if (dto.action === 'REJECT' && !dto.notes?.trim())
      throw new BadRequestException('Review notes are required when rejecting');
    if (dto.action === 'REQUEST_INFORMATION' && !dto.notes?.trim()) {
      throw new BadRequestException(
        'Review notes are required when requesting additional information',
      );
    }
    if (!profile.verificationSubmittedAt) {
      throw new ConflictException('Teacher must submit or resubmit the application before review');
    }
    if (dto.action === 'APPROVE') {
      if (!profile.identityLegalName || !profile.identityDocumentType) {
        throw new ConflictException('Identity details are required before approval');
      }
      const identityCount = await this.prisma.teacherVerificationDocument.count({
        where: { teacherProfileId: profileId, documentType: 'IDENTITY' },
      });
      if (!identityCount)
        throw new ConflictException('An identity document is required before approval');
    }
    const now = new Date();
    const targetStatus =
      dto.action === 'APPROVE'
        ? TeacherVerificationStatus.VERIFIED
        : dto.action === 'REJECT'
          ? TeacherVerificationStatus.REJECTED
          : dto.action === 'UNDER_REVIEW'
            ? TeacherVerificationStatus.UNDER_REVIEW
            : TeacherVerificationStatus.PENDING;
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.teacherProfile.update({
        where: { id: profileId },
        data: {
          verificationStatus: targetStatus,
          verifiedAt: targetStatus === TeacherVerificationStatus.VERIFIED ? now : null,
          verifiedById: targetStatus === TeacherVerificationStatus.VERIFIED ? actor.id : null,
          rejectionReason: dto.action === 'REJECT' ? dto.notes!.trim() : null,
          reviewNotes: dto.notes?.trim() || null,
          reviewedAt: now,
          informationRequestedAt: dto.action === 'REQUEST_INFORMATION' ? now : null,
          verificationSubmittedAt:
            dto.action === 'REQUEST_INFORMATION' ? null : profile.verificationSubmittedAt,
        },
        select: {
          id: true,
          userId: true,
          verificationStatus: true,
          verifiedAt: true,
          verifiedById: true,
          reviewNotes: true,
        },
      });
      if (dto.action === 'APPROVE' || dto.action === 'REJECT') {
        await tx.teacherVerificationDocument.updateMany({
          where: { teacherProfileId: profileId },
          data: {
            status:
              dto.action === 'APPROVE'
                ? VerificationDocumentStatus.APPROVED
                : VerificationDocumentStatus.REJECTED,
            reviewedById: actor.id,
            reviewedAt: now,
            reviewNotes: dto.notes ?? null,
          },
        });
      }
      if (dto.action === 'REJECT') {
        await tx.refreshToken.updateMany({
          where: { userId: profile.userId, revokedAt: null },
          data: { revokedAt: now, revokedReason: 'TEACHER_VERIFICATION_REJECTED' },
        });
      }
      await this.audit.record(
        {
          actorId: actor.id,
          action: `teacher.verification_${dto.action.toLowerCase()}`,
          entityType: 'TeacherProfile',
          entityId: profileId,
          metadata: { status: targetStatus },
          request,
        },
        tx,
      );
      return result;
    });
    return updated;
  }

  async documentDownload(profileId: string, documentId: string, actor: AuthenticatedUser) {
    const document = await this.prisma.teacherVerificationDocument.findFirst({
      where: { id: documentId, teacherProfileId: profileId },
      select: { mediaAssetId: true, teacherProfile: { select: { userId: true } } },
    });
    if (!document) throw new NotFoundException('Verification document not found');
    if (actor.role !== UserRole.ADMIN && actor.id !== document.teacherProfile.userId) {
      throw new ForbiddenException('You do not have access to this verification document');
    }
    return this.media.resolveForDownload(document.mediaAssetId, actor);
  }

  private async ensureProfile(userId: string) {
    await this.assertTeacherAccount(userId);
    return this.prisma.teacherProfile.upsert({
      where: { userId },
      create: { userId, verificationStatus: TeacherVerificationStatus.PENDING },
      update: {},
      select: { id: true, verificationStatus: true },
    });
  }

  private async assertTeacherAccount(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, role: UserRole.TEACHER, deletedAt: null },
      select: { id: true },
    });
    if (!user) throw new ForbiddenException('A teacher account is required');
    return user;
  }

  private async validateTaxonomies(subjectIds?: string[], examinationTypeIds?: string[]) {
    if (subjectIds?.length) {
      const count = await this.prisma.subject.count({
        where: { id: { in: subjectIds }, isActive: true },
      });
      if (count !== subjectIds.length)
        throw new BadRequestException('One or more subjects are unavailable');
    }
    if (examinationTypeIds?.length) {
      const count = await this.prisma.examinationType.count({
        where: { id: { in: examinationTypeIds }, isActive: true },
      });
      if (count !== examinationTypeIds.length)
        throw new BadRequestException('One or more examination types are unavailable');
    }
  }

  private validateAvailability(availability?: UpdateTeacherProfileDto['availability']) {
    if (!availability) return;
    for (const slot of availability) {
      if (slot.endMinute <= slot.startMinute) {
        throw new BadRequestException('Availability end time must be later than start time');
      }
    }
    const keys = availability.map(
      (slot) => `${slot.dayOfWeek}:${slot.startMinute}:${slot.endMinute}`,
    );
    if (new Set(keys).size !== keys.length)
      throw new BadRequestException('Availability entries must be unique');
  }

  private teacherFilter(
    query: ListTeachersDto,
    publicOnly: boolean,
  ): Prisma.TeacherProfileWhereInput {
    return {
      ...(publicOnly
        ? { verificationStatus: TeacherVerificationStatus.VERIFIED }
        : query.verificationStatus
          ? { verificationStatus: query.verificationStatus }
          : {}),
      ...(query.subjectId ? { subjects: { some: { subjectId: query.subjectId } } } : {}),
      ...(query.examinationTypeId
        ? { examinationTypes: { some: { examinationTypeId: query.examinationTypeId } } }
        : {}),
      ...(query.qualification ? { qualifications: { has: query.qualification } } : {}),
      ...(query.language ? { teachingLanguages: { has: query.language } } : {}),
    };
  }

  private toPublicProfile(
    profile: Prisma.TeacherProfileGetPayload<{ select: typeof publicTeacherSelect }>,
  ) {
    return {
      id: profile.id,
      fullName: `${profile.user.firstName} ${profile.user.lastName}`.trim(),
      headline: profile.headline,
      bio: profile.bio,
      yearsOfExperience: profile.yearsOfExperience,
      qualifications: profile.qualifications,
      qualificationSummary: profile.qualificationSummary,
      teachingLanguages: profile.teachingLanguages,
      publicEmail: profile.publicEmail,
      publicPhone: profile.publicPhone,
      hourlyRate: profile.hourlyRate === null ? null : Number(profile.hourlyRate),
      currency: profile.currency,
      verifiedAt: profile.verifiedAt,
      profilePhotoUrl: profile.profilePhotoMediaId
        ? `/api/v1/media/${profile.profilePhotoMediaId}`
        : null,
      subjects: profile.subjects.map((item) => item.subject),
      examinationTypes: profile.examinationTypes.map((item) => item.examinationType),
      availability: profile.availability,
    };
  }

  private cleanStringArray(values: string[]) {
    return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
  }
}
