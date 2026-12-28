import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BillingInterval, Prisma, PrismaClient } from '@prisma/client';
import { Request } from 'express';
import { buildPaginationMeta, getPaginationSkip } from '../../common/utils/pagination';
import { isUuid } from '../../common/utils/uuid';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  CreatePlanDto,
  ListPlansQueryDto,
  PlanFeatureDto,
  UpdatePlanDto,
  UpdatePlanStatusDto,
} from './dto/plan.dto';
import { canonicalFeatureKey, majorToMinor, safeJson } from './payment.utils';

const planFeatureSelect = {
  id: true,
  planId: true,
  featureKey: true,
  isEnabled: true,
  limitValue: true,
  isUnlimited: true,
  config: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.PlanFeatureSelect;

const planInclude = {
  features: { orderBy: { featureKey: 'asc' as const }, select: planFeatureSelect },
  _count: { select: { subscriptions: true } },
} satisfies Prisma.PlanInclude;

type PlanRow = Prisma.PlanGetPayload<{ include: typeof planInclude }>;

@Injectable()
export class PlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private toPlanView(plan: PlanRow, includePrivateFields: boolean) {
    return {
      id: plan.id,
      name: plan.name,
      slug: plan.slug,
      description: plan.description,
      price: Number(plan.price),
      priceMinor: majorToMinor(plan.price),
      currency: plan.currency,
      billingInterval: plan.billingInterval,
      intervalCount: plan.intervalCount,
      trialDays: plan.trialDays,
      isActive: plan.isActive,
      isPublic: plan.isPublic,
      isFree: new Prisma.Decimal(plan.price).equals(0),
      sortOrder: plan.sortOrder,
      ...(includePrivateFields
        ? {
            metadata: plan.metadata,
            subscriptionCount: plan._count.subscriptions,
            createdAt: plan.createdAt,
            updatedAt: plan.updatedAt,
            deletedAt: plan.deletedAt,
          }
        : {}),
      benefits: plan.features
        .filter((feature) => feature.isEnabled)
        .map((feature) => ({
          featureKey: feature.featureKey,
          isEnabled: feature.isEnabled,
          limitValue: feature.limitValue,
          isUnlimited: feature.isUnlimited,
          config: feature.config,
        })),
      features: plan.features.map((feature) => ({
        id: feature.id,
        planId: feature.planId,
        featureKey: feature.featureKey,
        isEnabled: feature.isEnabled,
        limitValue: feature.limitValue,
        isUnlimited: feature.isUnlimited,
        config: feature.config,
      })),
    };
  }

  private normalizeFeatures(features: PlanFeatureDto[] | undefined) {
    if (!features) return undefined;
    const map = new Map<string, PlanFeatureDto>();
    for (const feature of features) {
      const key = canonicalFeatureKey(feature.featureKey);
      if (!key) throw new BadRequestException('Plan feature key cannot be empty');
      if (map.has(key)) {
        throw new BadRequestException(`Duplicate plan feature key: ${key}`);
      }
      map.set(key, { ...feature, featureKey: key });
    }
    return Array.from(map.values());
  }

  private featuresCreateData(features: PlanFeatureDto[]) {
    return features.map((feature) => ({
      featureKey: feature.featureKey,
      isEnabled: feature.isEnabled ?? true,
      limitValue: feature.limitValue ?? null,
      isUnlimited: feature.isUnlimited ?? false,
      ...(feature.config !== undefined ? { config: safeJson(feature.config) } : {}),
    }));
  }

  async listPublic(query: ListPlansQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.PlanWhereInput = {
      deletedAt: null,
      isActive: true,
      isPublic: true,
      ...(query.currency ? { currency: query.currency } : {}),
      ...(query.billingInterval ? { billingInterval: query.billingInterval } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { slug: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.plan.count({ where }),
      this.prisma.plan.findMany({
        where,
        include: planInclude,
        orderBy: [{ sortOrder: 'asc' }, { price: 'asc' }, { createdAt: 'asc' }],
        skip: getPaginationSkip(page, limit),
        take: limit,
      }),
    ]);
    return {
      data: rows.map((plan) => this.toPlanView(plan, false)),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getPublic(idOrSlug: string) {
    const plan = await this.prisma.plan.findFirst({
      where: {
        deletedAt: null,
        isActive: true,
        isPublic: true,
        ...(isUuid(idOrSlug)
          ? { OR: [{ id: idOrSlug }, { slug: idOrSlug }] }
          : { slug: idOrSlug }),
      },
      include: planInclude,
    });
    if (!plan) throw new NotFoundException('Plan not found');
    return this.toPlanView(plan, false);
  }

  async listAdmin(query: ListPlansQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.PlanWhereInput = {
      deletedAt: null,
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.isPublic !== undefined ? { isPublic: query.isPublic } : {}),
      ...(query.currency ? { currency: query.currency } : {}),
      ...(query.billingInterval ? { billingInterval: query.billingInterval } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { slug: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.plan.count({ where }),
      this.prisma.plan.findMany({
        where,
        include: planInclude,
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
        skip: getPaginationSkip(page, limit),
        take: limit,
      }),
    ]);
    return {
      data: rows.map((plan) => this.toPlanView(plan, true)),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getAdmin(id: string) {
    const plan = await this.prisma.plan.findFirst({
      where: { id, deletedAt: null },
      include: planInclude,
    });
    if (!plan) throw new NotFoundException('Plan not found');
    return this.toPlanView(plan, true);
  }

  async create(dto: CreatePlanDto, actorId: string, request?: Request) {
    const features = this.normalizeFeatures(dto.features) ?? [];
    try {
      const plan = await this.prisma.$transaction(async (tx) => {
        const created = await tx.plan.create({
          data: {
            name: dto.name,
            slug: dto.slug,
            description: dto.description ?? null,
            price: new Prisma.Decimal(dto.price).toDecimalPlaces(2),
            currency: dto.currency,
            billingInterval: dto.billingInterval,
            intervalCount: dto.intervalCount ?? 1,
            trialDays: dto.trialDays ?? 0,
            isActive: dto.isActive ?? true,
            isPublic: dto.isPublic ?? true,
            sortOrder: dto.sortOrder ?? 0,
            ...(dto.metadata !== undefined ? { metadata: safeJson(dto.metadata) } : {}),
            ...(features.length ? { features: { create: this.featuresCreateData(features) } } : {}),
          },
          include: planInclude,
        });
        await this.audit.record(
          {
            actorId,
            action: 'plan.created',
            entityType: 'Plan',
            entityId: created.id,
            metadata: { slug: created.slug, price: dto.price, currency: created.currency },
            request,
          },
          tx,
        );
        return created;
      });
      return this.toPlanView(plan, true);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A plan with this slug already exists');
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdatePlanDto, actorId: string, request?: Request) {
    const existing = await this.prisma.plan.findFirst({
      where: { id, deletedAt: null },
      include: { features: true },
    });
    if (!existing) throw new NotFoundException('Plan not found');
    const features = this.normalizeFeatures(dto.features);
    try {
      const plan = await this.prisma.$transaction(async (tx) => {
        await tx.plan.update({
          where: { id },
          data: {
            ...(dto.name !== undefined ? { name: dto.name } : {}),
            ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
            ...(dto.description !== undefined ? { description: dto.description } : {}),
            ...(dto.price !== undefined
              ? { price: new Prisma.Decimal(dto.price).toDecimalPlaces(2) }
              : {}),
            ...(dto.currency !== undefined ? { currency: dto.currency } : {}),
            ...(dto.billingInterval !== undefined
              ? { billingInterval: dto.billingInterval }
              : {}),
            ...(dto.intervalCount !== undefined ? { intervalCount: dto.intervalCount } : {}),
            ...(dto.trialDays !== undefined ? { trialDays: dto.trialDays } : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
            ...(dto.isPublic !== undefined ? { isPublic: dto.isPublic } : {}),
            ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
            ...(dto.metadata !== undefined ? { metadata: safeJson(dto.metadata) } : {}),
          },
        });
        if (features !== undefined) {
          await tx.planFeature.deleteMany({ where: { planId: id } });
          if (features.length) {
            await tx.planFeature.createMany({
              data: this.featuresCreateData(features).map((feature) => ({
                ...feature,
                planId: id,
              })),
            });
          }
        }
        await this.audit.record(
          {
            actorId,
            action: 'plan.updated',
            entityType: 'Plan',
            entityId: id,
            metadata: { fields: Object.keys(dto) },
            request,
          },
          tx,
        );
        return tx.plan.findUniqueOrThrow({ where: { id }, include: planInclude });
      });
      return this.toPlanView(plan, true);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A plan with this slug already exists');
      }
      throw error;
    }
  }

  async setStatus(
    id: string,
    dto: UpdatePlanStatusDto,
    actorId: string,
    request?: Request,
  ) {
    const existing = await this.prisma.plan.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Plan not found');
    const plan = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.plan.update({
        where: { id },
        data: {
          isActive: dto.isActive,
          ...(dto.isPublic !== undefined ? { isPublic: dto.isPublic } : {}),
        },
        include: planInclude,
      });
      await this.audit.record(
        {
          actorId,
          action: dto.isActive ? 'plan.activated' : 'plan.deactivated',
          entityType: 'Plan',
          entityId: id,
          metadata: { isActive: dto.isActive, isPublic: dto.isPublic },
          request,
        },
        tx,
      );
      return updated;
    });
    return this.toPlanView(plan, true);
  }

  async remove(id: string, actorId: string, request?: Request) {
    const existing = await this.prisma.plan.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Plan not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.plan.update({
        where: { id },
        data: { isActive: false, isPublic: false, deletedAt: new Date() },
      });
      await this.audit.record(
        {
          actorId,
          action: 'plan.deleted',
          entityType: 'Plan',
          entityId: id,
          request,
        },
        tx,
      );
    });
    return { id, deleted: true };
  }

  async requireActivePlan(planId: string, database: PrismaClient | Prisma.TransactionClient = this.prisma) {
    const plan = await database.plan.findFirst({
      where: { id: planId, deletedAt: null, isActive: true },
      include: planInclude,
    });
    if (!plan) throw new NotFoundException('Active plan not found');
    return plan;
  }

  isRecurringInterval(interval: BillingInterval): boolean {
    return interval !== BillingInterval.ONE_TIME;
  }
}
