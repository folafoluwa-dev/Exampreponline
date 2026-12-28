import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request } from 'express';
import { resolveSlug } from '../../common/utils/slug';
import { PrismaService } from '../../prisma/prisma.service';
import { isPrismaUniqueConstraintError } from '../auth/rbac.constants';
import { AuditService } from '../audit/audit.service';
import { CreateExaminationTypeDto, UpdateExaminationTypeDto } from './dto/examination-type.dto';

const examinationTypeSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  isActive: true,
  sortOrder: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ExaminationTypeSelect;

export type ExaminationTypeView = Prisma.ExaminationTypeGetPayload<{
  select: typeof examinationTypeSelect;
}>;

@Injectable()
export class ExaminationTypesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  listPublic(): Promise<ExaminationTypeView[]> {
    return this.prisma.examinationType.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: examinationTypeSelect,
    });
  }

  async getPublic(id: string): Promise<ExaminationTypeView> {
    const examinationType = await this.prisma.examinationType.findFirst({
      where: { id, isActive: true },
      select: examinationTypeSelect,
    });
    if (!examinationType) {
      throw new NotFoundException('Examination type not found');
    }
    return examinationType;
  }

  listAdmin(): Promise<ExaminationTypeView[]> {
    return this.prisma.examinationType.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: examinationTypeSelect,
    });
  }

  async getAdmin(id: string): Promise<ExaminationTypeView> {
    const examinationType = await this.prisma.examinationType.findUnique({
      where: { id },
      select: examinationTypeSelect,
    });
    if (!examinationType) {
      throw new NotFoundException('Examination type not found');
    }
    return examinationType;
  }

  async create(
    actorId: string,
    dto: CreateExaminationTypeDto,
    request?: Request,
  ): Promise<ExaminationTypeView> {
    const slug = resolveSlug(dto.name, dto.slug);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const created = await tx.examinationType.create({
          data: {
            name: dto.name,
            slug,
            description: dto.description ?? null,
            isActive: dto.isActive ?? true,
            sortOrder: dto.sortOrder ?? 0,
          },
          select: examinationTypeSelect,
        });
        await this.audit.record(
          {
            actorId,
            action: 'examination_type.created',
            entityType: 'ExaminationType',
            entityId: created.id,
            metadata: { slug: created.slug },
            request,
          },
          tx,
        );
        return created;
      });
    } catch (error) {
      return this.rethrowWriteError(error);
    }
  }

  async update(
    actorId: string,
    id: string,
    dto: UpdateExaminationTypeDto,
    request?: Request,
  ): Promise<ExaminationTypeView> {
    const existing = await this.prisma.examinationType.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Examination type not found');
    }

    const data: Prisma.ExaminationTypeUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.slug !== undefined) data.slug = dto.slug;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const updated = await tx.examinationType.update({
          where: { id },
          data,
          select: examinationTypeSelect,
        });
        await this.audit.record(
          {
            actorId,
            action: 'examination_type.updated',
            entityType: 'ExaminationType',
            entityId: updated.id,
            metadata: { slug: updated.slug, fields: Object.keys(data) },
            request,
          },
          tx,
        );
        return updated;
      });
    } catch (error) {
      return this.rethrowWriteError(error);
    }
  }

  async remove(actorId: string, id: string, request?: Request): Promise<void> {
    const existing = await this.prisma.examinationType.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Examination type not found');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.examinationType.update({
        where: { id },
        data: { isActive: false },
      });
      await this.audit.record(
        {
          actorId,
          action: 'examination_type.deactivated',
          entityType: 'ExaminationType',
          entityId: id,
          request,
        },
        tx,
      );
    });
  }

  private rethrowWriteError(error: unknown): never {
    if (isPrismaUniqueConstraintError(error)) {
      throw new ConflictException('An examination type with this slug already exists');
    }
    throw error;
  }
}
