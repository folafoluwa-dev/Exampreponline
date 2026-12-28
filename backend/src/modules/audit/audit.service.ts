import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request } from 'express';
import { getRequestMetadata } from '../../common/utils/request';
import { PrismaService } from '../../prisma/prisma.service';

export interface AuditLogInput {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  description?: string;
  metadata?: Prisma.InputJsonValue;
  request?: Request;
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: AuditLogInput, tx?: Prisma.TransactionClient): Promise<void> {
    const database = tx ?? this.prisma;
    const metadata = input.request ? getRequestMetadata(input.request) : undefined;
    const ipAddress = input.ipAddress ?? metadata?.ipAddress;
    const userAgent = input.userAgent ?? metadata?.userAgent;

    await database.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        description: input.description ?? null,
        metadata: input.metadata,
        ipAddress: ipAddress ?? null,
        userAgent: userAgent ?? null,
      },
    });
  }
}
