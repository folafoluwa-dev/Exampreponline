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
import { CreateTopicDto, ListTopicsQueryDto, UpdateTopicDto } from './dto/topic.dto';

export const topicSelect = {
  id: true,
  subjectId: true,
  name: true,
  slug: true,
  description: true,
  sortOrder: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  subject: {
    select: { id: true, name: true, slug: true, isActive: true },
  },
} satisfies Prisma.TopicSelect;

export const subtopicSelect = {
  id: true,
  topicId: true,
  name: true,
  slug: true,
  description: true,
  sortOrder: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  topic: {
    select: { id: true, name: true, slug: true, isActive: true },
  },
} satisfies Prisma.SubtopicSelect;

@Injectable()
export class TopicsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  listPublic(query: ListTopicsQueryDto) {
    return this.prisma.topic.findMany({
      where: {
        isActive: true,
        subject: { isActive: true },
        ...(query.subjectId ? { subjectId: query.subjectId } : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: topicSelect,
    });
  }

  async getPublic(id: string) {
    const topic = await this.prisma.topic.findFirst({
      where: { id, isActive: true, subject: { isActive: true } },
      select: topicSelect,
    });
    if (!topic) {
      throw new NotFoundException('Topic not found');
    }
    return topic;
  }

  async listSubtopicsPublic(topicId: string) {
    await this.ensureActiveTopic(topicId);
    return this.prisma.subtopic.findMany({
      where: {
        topicId,
        isActive: true,
        topic: { isActive: true, subject: { isActive: true } },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: subtopicSelect,
    });
  }

  listAdmin(query: ListTopicsQueryDto) {
    return this.prisma.topic.findMany({
      where: query.subjectId ? { subjectId: query.subjectId } : undefined,
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: topicSelect,
    });
  }

  async getAdmin(id: string) {
    const topic = await this.prisma.topic.findUnique({
      where: { id },
      select: topicSelect,
    });
    if (!topic) {
      throw new NotFoundException('Topic not found');
    }
    return topic;
  }

  async create(actorId: string, dto: CreateTopicDto, request?: Request) {
    const subject = await this.prisma.subject.findUnique({
      where: { id: dto.subjectId },
      select: { id: true },
    });
    if (!subject) {
      throw new BadRequestException('Subject does not exist');
    }
    const slug = resolveSlug(dto.name, dto.slug);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const topic = await tx.topic.create({
          data: {
            subjectId: dto.subjectId,
            name: dto.name,
            slug,
            description: dto.description ?? null,
            sortOrder: dto.sortOrder ?? 0,
            isActive: dto.isActive ?? true,
          },
          select: topicSelect,
        });
        await this.audit.record(
          {
            actorId,
            action: 'topic.created',
            entityType: 'Topic',
            entityId: topic.id,
            metadata: { subjectId: topic.subjectId, slug: topic.slug },
            request,
          },
          tx,
        );
        return topic;
      });
    } catch (error) {
      return this.rethrowWriteError(error);
    }
  }

  async update(actorId: string, id: string, dto: UpdateTopicDto, request?: Request) {
    const existing = await this.prisma.topic.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Topic not found');
    }

    const data: Prisma.TopicUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.slug !== undefined) data.slug = dto.slug;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const topic = await tx.topic.update({
          where: { id },
          data,
          select: topicSelect,
        });
        await this.audit.record(
          {
            actorId,
            action: 'topic.updated',
            entityType: 'Topic',
            entityId: topic.id,
            metadata: { fields: Object.keys(data) },
            request,
          },
          tx,
        );
        return topic;
      });
    } catch (error) {
      return this.rethrowWriteError(error);
    }
  }

  async remove(actorId: string, id: string, request?: Request): Promise<void> {
    const existing = await this.prisma.topic.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Topic not found');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.topic.update({ where: { id }, data: { isActive: false } });
      await this.audit.record(
        {
          actorId,
          action: 'topic.deactivated',
          entityType: 'Topic',
          entityId: id,
          request,
        },
        tx,
      );
    });
  }

  private async ensureActiveTopic(topicId: string): Promise<void> {
    const topic = await this.prisma.topic.findFirst({
      where: { id: topicId, isActive: true, subject: { isActive: true } },
      select: { id: true },
    });
    if (!topic) {
      throw new NotFoundException('Topic not found');
    }
  }

  private rethrowWriteError(error: unknown): never {
    if (isPrismaUniqueConstraintError(error)) {
      throw new ConflictException('A topic with this slug already exists in the subject');
    }
    throw error;
  }
}
