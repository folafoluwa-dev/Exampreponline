import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request } from 'express';
import { resolveSlug } from '../../common/utils/slug';
import { PrismaService } from '../../prisma/prisma.service';
import { isPrismaUniqueConstraintError } from '../auth/rbac.constants';
import { AuditService } from '../audit/audit.service';
import {
  CreateSubjectDto,
  LinkExaminationTypeDto,
  ListSubjectsQueryDto,
  UpdateSubjectDto,
} from './dto/subject.dto';

const examinationTypeSummarySelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  isActive: true,
  sortOrder: true,
} satisfies Prisma.ExaminationTypeSelect;

const subjectBaseSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  isActive: true,
  sortOrder: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.SubjectSelect;

const subjectWithExaminationTypesSelect = {
  ...subjectBaseSelect,
  examinationTypes: {
    select: {
      examinationType: { select: examinationTypeSummarySelect },
    },
  },
} satisfies Prisma.SubjectSelect;

const topicSelect = {
  id: true,
  subjectId: true,
  name: true,
  slug: true,
  description: true,
  sortOrder: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.TopicSelect;

type SubjectWithExaminationTypes = Prisma.SubjectGetPayload<{
  select: typeof subjectWithExaminationTypesSelect;
}>;

function sortByOrderAndName<T extends { sortOrder: number; name: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

function toSubjectView(subject: SubjectWithExaminationTypes) {
  const { examinationTypes, ...rest } = subject;
  return {
    ...rest,
    examinationTypes: sortByOrderAndName(examinationTypes.map((link) => link.examinationType)),
  };
}

@Injectable()
export class SubjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listPublic(query: ListSubjectsQueryDto) {
    const subjects = await this.prisma.subject.findMany({
      where: {
        isActive: true,
        ...(query.examinationTypeId
          ? {
              examinationTypes: {
                some: {
                  examinationTypeId: query.examinationTypeId,
                  examinationType: { isActive: true },
                },
              },
            }
          : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        ...subjectBaseSelect,
        examinationTypes: {
          where: { examinationType: { isActive: true } },
          select: { examinationType: { select: examinationTypeSummarySelect } },
        },
      },
    });
    return subjects.map(toSubjectView);
  }

  async getPublic(id: string) {
    const subject = await this.prisma.subject.findFirst({
      where: { id, isActive: true },
      select: {
        ...subjectBaseSelect,
        examinationTypes: {
          where: { examinationType: { isActive: true } },
          select: { examinationType: { select: examinationTypeSummarySelect } },
        },
      },
    });
    if (!subject) {
      throw new NotFoundException('Subject not found');
    }
    return toSubjectView(subject);
  }

  async listTopicsPublic(subjectId: string) {
    await this.ensureActiveSubject(subjectId);
    return this.prisma.topic.findMany({
      where: { subjectId, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: topicSelect,
    });
  }

  async listExaminationTypesPublic(subjectId: string) {
    await this.ensureActiveSubject(subjectId);
    const examinationTypes = await this.prisma.examinationType.findMany({
      where: {
        isActive: true,
        subjects: { some: { subjectId } },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: examinationTypeSummarySelect,
    });
    return examinationTypes;
  }

  async listAdmin(query: ListSubjectsQueryDto) {
    const subjects = await this.prisma.subject.findMany({
      where: query.examinationTypeId
        ? { examinationTypes: { some: { examinationTypeId: query.examinationTypeId } } }
        : undefined,
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: subjectWithExaminationTypesSelect,
    });
    return subjects.map(toSubjectView);
  }

  async getAdmin(id: string) {
    const subject = await this.getSubjectOrThrow(this.prisma, id);
    return toSubjectView(subject);
  }

  async create(actorId: string, dto: CreateSubjectDto, request?: Request) {
    const slug = resolveSlug(dto.name, dto.slug);
    const examinationTypeIds = dto.examinationTypeIds ?? [];
    await this.assertExaminationTypesExist(this.prisma, examinationTypeIds);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const created = await tx.subject.create({
          data: {
            name: dto.name,
            slug,
            description: dto.description ?? null,
            isActive: dto.isActive ?? true,
            sortOrder: dto.sortOrder ?? 0,
          },
          select: { id: true, slug: true },
        });

        if (examinationTypeIds.length > 0) {
          await tx.examinationTypeSubject.createMany({
            data: examinationTypeIds.map((examinationTypeId) => ({
              examinationTypeId,
              subjectId: created.id,
            })),
            skipDuplicates: true,
          });
        }

        await this.audit.record(
          {
            actorId,
            action: 'subject.created',
            entityType: 'Subject',
            entityId: created.id,
            metadata: { slug: created.slug, examinationTypeIds },
            request,
          },
          tx,
        );

        const subject = await this.getSubjectOrThrow(tx, created.id);
        return toSubjectView(subject);
      });
    } catch (error) {
      return this.rethrowWriteError(error);
    }
  }

  async update(actorId: string, id: string, dto: UpdateSubjectDto, request?: Request) {
    const existing = await this.prisma.subject.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Subject not found');
    }

    const data: Prisma.SubjectUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.slug !== undefined) data.slug = dto.slug;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;

    const examinationTypeIds = dto.examinationTypeIds;
    if (examinationTypeIds !== undefined) {
      await this.assertExaminationTypesExist(this.prisma, examinationTypeIds);
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.subject.update({ where: { id }, data });

        if (examinationTypeIds !== undefined) {
          if (examinationTypeIds.length === 0) {
            await tx.examinationTypeSubject.deleteMany({ where: { subjectId: id } });
          } else {
            await tx.examinationTypeSubject.deleteMany({
              where: {
                subjectId: id,
                examinationTypeId: { notIn: examinationTypeIds },
              },
            });
            await tx.examinationTypeSubject.createMany({
              data: examinationTypeIds.map((examinationTypeId) => ({
                examinationTypeId,
                subjectId: id,
              })),
              skipDuplicates: true,
            });
          }
        }

        await this.audit.record(
          {
            actorId,
            action: 'subject.updated',
            entityType: 'Subject',
            entityId: id,
            metadata: {
              fields: Object.keys(data),
              ...(examinationTypeIds !== undefined ? { examinationTypeIds } : {}),
            },
            request,
          },
          tx,
        );

        const subject = await this.getSubjectOrThrow(tx, id);
        return toSubjectView(subject);
      });
    } catch (error) {
      return this.rethrowWriteError(error);
    }
  }

  async remove(actorId: string, id: string, request?: Request): Promise<void> {
    const existing = await this.prisma.subject.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Subject not found');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.subject.update({ where: { id }, data: { isActive: false } });
      await this.audit.record(
        {
          actorId,
          action: 'subject.deactivated',
          entityType: 'Subject',
          entityId: id,
          request,
        },
        tx,
      );
    });
  }

  async linkExaminationType(
    actorId: string,
    subjectId: string,
    dto: LinkExaminationTypeDto,
    request?: Request,
  ) {
    const [subject, examinationType] = await Promise.all([
      this.prisma.subject.findUnique({ where: { id: subjectId }, select: { id: true } }),
      this.prisma.examinationType.findUnique({
        where: { id: dto.examinationTypeId },
        select: { id: true },
      }),
    ]);
    if (!subject) {
      throw new NotFoundException('Subject not found');
    }
    if (!examinationType) {
      throw new BadRequestException('Examination type does not exist');
    }

    const existingLink = await this.prisma.examinationTypeSubject.findUnique({
      where: {
        examinationTypeId_subjectId: {
          examinationTypeId: dto.examinationTypeId,
          subjectId,
        },
      },
      select: { id: true },
    });
    if (existingLink) {
      throw new ConflictException('Subject is already associated with this examination type');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.examinationTypeSubject.create({
          data: { subjectId, examinationTypeId: dto.examinationTypeId },
        });
        await this.audit.record(
          {
            actorId,
            action: 'subject.examination_type_linked',
            entityType: 'Subject',
            entityId: subjectId,
            metadata: { examinationTypeId: dto.examinationTypeId },
            request,
          },
          tx,
        );
        const subjectView = await this.getSubjectOrThrow(tx, subjectId);
        return toSubjectView(subjectView);
      });
    } catch (error) {
      return this.rethrowWriteError(error);
    }
  }

  async unlinkExaminationType(
    actorId: string,
    subjectId: string,
    examinationTypeId: string,
    request?: Request,
  ): Promise<void> {
    const link = await this.prisma.examinationTypeSubject.findUnique({
      where: { examinationTypeId_subjectId: { examinationTypeId, subjectId } },
      select: { id: true },
    });
    if (!link) {
      throw new NotFoundException('Subject examination type association not found');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.examinationTypeSubject.delete({ where: { id: link.id } });
      await this.audit.record(
        {
          actorId,
          action: 'subject.examination_type_unlinked',
          entityType: 'Subject',
          entityId: subjectId,
          metadata: { examinationTypeId },
          request,
        },
        tx,
      );
    });
  }

  private async ensureActiveSubject(subjectId: string): Promise<void> {
    const subject = await this.prisma.subject.findFirst({
      where: { id: subjectId, isActive: true },
      select: { id: true },
    });
    if (!subject) {
      throw new NotFoundException('Subject not found');
    }
  }

  private async getSubjectOrThrow(
    database: Prisma.TransactionClient | PrismaService,
    id: string,
  ): Promise<SubjectWithExaminationTypes> {
    const subject = await database.subject.findUnique({
      where: { id },
      select: subjectWithExaminationTypesSelect,
    });
    if (!subject) {
      throw new NotFoundException('Subject not found');
    }
    return subject;
  }

  private async assertExaminationTypesExist(
    database: Prisma.TransactionClient | PrismaService,
    examinationTypeIds: string[],
  ): Promise<void> {
    if (new Set(examinationTypeIds).size !== examinationTypeIds.length) {
      throw new BadRequestException('Duplicate examination type ids are not allowed');
    }
    if (examinationTypeIds.length === 0) {
      return;
    }
    const found = await database.examinationType.findMany({
      where: { id: { in: examinationTypeIds } },
      select: { id: true },
    });
    if (found.length !== examinationTypeIds.length) {
      throw new BadRequestException('One or more examination types do not exist');
    }
  }

  private rethrowWriteError(error: unknown): never {
    if (isPrismaUniqueConstraintError(error)) {
      throw new ConflictException(
        'A subject with this slug already exists or the examination type is already linked',
      );
    }
    throw error;
  }
}
