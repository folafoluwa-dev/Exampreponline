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
import { subtopicSelect } from '../topics/topics.service';
import { CreateSubtopicDto, ListSubtopicsQueryDto, UpdateSubtopicDto } from './dto/subtopic.dto';

@Injectable()
export class SubtopicsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  listPublic(query: ListSubtopicsQueryDto) {
    return this.prisma.subtopic.findMany({
      where: {
        isActive: true,
        topic: { isActive: true, subject: { isActive: true } },
        ...(query.topicId ? { topicId: query.topicId } : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: subtopicSelect,
    });
  }

  async getPublic(id: string) {
    const subtopic = await this.prisma.subtopic.findFirst({
      where: {
        id,
        isActive: true,
        topic: { isActive: true, subject: { isActive: true } },
      },
      select: subtopicSelect,
    });
    if (!subtopic) {
      throw new NotFoundException('Subtopic not found');
    }
    return subtopic;
  }

  listAdmin(query: ListSubtopicsQueryDto) {
    return this.prisma.subtopic.findMany({
      where: query.topicId ? { topicId: query.topicId } : undefined,
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: subtopicSelect,
    });
  }

  async getAdmin(id: string) {
    const subtopic = await this.prisma.subtopic.findUnique({
      where: { id },
      select: subtopicSelect,
    });
    if (!subtopic) {
      throw new NotFoundException('Subtopic not found');
    }
    return subtopic;
  }

  async create(actorId: string, dto: CreateSubtopicDto, request?: Request) {
    const topic = await this.prisma.topic.findUnique({
      where: { id: dto.topicId },
      select: { id: true },
    });
    if (!topic) {
      throw new BadRequestException('Topic does not exist');
    }
    const slug = resolveSlug(dto.name, dto.slug);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const subtopic = await tx.subtopic.create({
          data: {
            topicId: dto.topicId,
            name: dto.name,
            slug,
            description: dto.description ?? null,
            sortOrder: dto.sortOrder ?? 0,
            isActive: dto.isActive ?? true,
          },
          select: subtopicSelect,
        });
        await this.audit.record(
          {
            actorId,
            action: 'subtopic.created',
            entityType: 'Subtopic',
            entityId: subtopic.id,
            metadata: { topicId: subtopic.topicId, slug: subtopic.slug },
            request,
          },
          tx,
        );
        return subtopic;
      });
    } catch (error) {
      return this.rethrowWriteError(error);
    }
  }

  async update(actorId: string, id: string, dto: UpdateSubtopicDto, request?: Request) {
    const existing = await this.prisma.subtopic.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Subtopic not found');
    }

    const data: Prisma.SubtopicUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.slug !== undefined) data.slug = dto.slug;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const subtopic = await tx.subtopic.update({
          where: { id },
          data,
          select: subtopicSelect,
        });
        await this.audit.record(
          {
            actorId,
            action: 'subtopic.updated',
            entityType: 'Subtopic',
            entityId: subtopic.id,
            metadata: { fields: Object.keys(data) },
            request,
          },
          tx,
        );
        return subtopic;
      });
    } catch (error) {
      return this.rethrowWriteError(error);
    }
  }

  async remove(actorId: string, id: string, request?: Request): Promise<void> {
    const existing = await this.prisma.subtopic.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Subtopic not found');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.subtopic.update({ where: { id }, data: { isActive: false } });
      await this.audit.record(
        {
          actorId,
          action: 'subtopic.deactivated',
          entityType: 'Subtopic',
          entityId: id,
          request,
        },
        tx,
      );
    });
  }

  private rethrowWriteError(error: unknown): never {
    if (isPrismaUniqueConstraintError(error)) {
      throw new ConflictException('A subtopic with this slug already exists in the topic');
    }
    throw error;
  }
}
