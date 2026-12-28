import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  PaymentStatus,
  Prisma,
  SubscriptionStatus,
} from '@prisma/client';
import { Request } from 'express';
import { buildPaginationMeta, getPaginationSkip } from '../../common/utils/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  CancelSubscriptionDto,
  CreateSubscriptionDto,
  ListSubscriptionsQueryDto,
  UpdateSubscriptionStatusDto,
} from './dto/subscription.dto';
import { EntitlementsService } from './entitlements.service';
import { addBillingInterval, majorToMinor } from './payment.utils';
import { PaymentProvidersService } from './providers/payment-providers.service';
import { PaymentsService } from './payments.service';
import { ConfigService } from '@nestjs/config';

const subscriptionInclude = {
  plan: {
    include: {
      features: { orderBy: { featureKey: 'asc' as const } },
    },
  },
  user: {
    select: { id: true, email: true, firstName: true, lastName: true, role: true },
  },
  payments: {
    orderBy: { createdAt: 'desc' as const },
    take: 20,
    select: {
      id: true,
      reference: true,
      provider: true,
      amount: true,
      currency: true,
      status: true,
      verificationStatus: true,
      paidAt: true,
      createdAt: true,
    },
  },
  _count: { select: { payments: true } },
} satisfies Prisma.SubscriptionInclude;

type SubscriptionRow = Prisma.SubscriptionGetPayload<{ include: typeof subscriptionInclude }>;

@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly entitlements: EntitlementsService,
    private readonly payments: PaymentsService,
    private readonly providers: PaymentProvidersService,
    private readonly config: ConfigService,
  ) {}

  private toSubscriptionView(
    subscription: SubscriptionRow,
    options: { includeUser?: boolean; includePayments?: boolean } = {},
  ) {
    const { user, payments, _count, plan, ...base } = subscription;
    const now = new Date();
    return {
      ...base,
      priceSnapshot: Number(base.priceSnapshot),
      priceSnapshotMinor: majorToMinor(base.priceSnapshot),
      isCurrent:
        (base.status === SubscriptionStatus.ACTIVE ||
          base.status === SubscriptionStatus.PAST_DUE) &&
        base.currentPeriodEnd > now,
      plan: {
        id: plan.id,
        name: plan.name,
        slug: plan.slug,
        description: plan.description,
        price: Number(plan.price),
        currency: plan.currency,
        billingInterval: plan.billingInterval,
        intervalCount: plan.intervalCount,
        isActive: plan.isActive,
        features: plan.features.map((feature) => ({
          featureKey: feature.featureKey,
          isEnabled: feature.isEnabled,
          limitValue: feature.limitValue,
          isUnlimited: feature.isUnlimited,
          config: feature.config,
        })),
      },
      ...(options.includeUser ? { user } : {}),
      ...(options.includePayments
        ? {
            payments: payments.map((payment) => ({
              ...payment,
              amount: Number(payment.amount),
            })),
            paymentCount: _count.payments,
          }
        : {}),
    };
  }

  async subscribe(
    userId: string,
    dto: CreateSubscriptionDto,
    idempotencyKey: string | undefined,
    request: Request,
  ) {
    return this.payments.initializeSubscriptionPayment(
      userId,
      dto.planId,
      dto.provider,
      idempotencyKey,
      request,
    );
  }

  async changePlan(
    userId: string,
    subscriptionId: string,
    dto: CreateSubscriptionDto,
    idempotencyKey: string | undefined,
    request: Request,
  ) {
    const existing = await this.prisma.subscription.findFirst({
      where: { id: subscriptionId, userId },
      select: { id: true, planId: true, status: true },
    });
    if (!existing) throw new NotFoundException('Subscription not found');
    if (existing.planId === dto.planId) {
      throw new BadRequestException('The selected plan is already the current plan');
    }
    if (
      existing.status !== SubscriptionStatus.ACTIVE &&
      existing.status !== SubscriptionStatus.PAST_DUE
    ) {
      throw new BadRequestException('Only an active subscription can change plans');
    }
    const result = await this.payments.initializeSubscriptionPayment(
      userId,
      dto.planId,
      dto.provider,
      idempotencyKey,
      request,
    );
    return { ...result, replacedSubscriptionId: existing.id };
  }

  async getCurrent(userId: string) {
    const entitlements = await this.entitlements.getEntitlements(userId);
    const current = entitlements.subscriptionId
      ? await this.prisma.subscription.findUnique({
          where: { id: entitlements.subscriptionId },
          include: subscriptionInclude,
        })
      : await this.prisma.subscription.findFirst({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          include: subscriptionInclude,
        });
    return {
      current: current ? this.toSubscriptionView(current, { includePayments: true }) : null,
      entitlements,
      renewalDate: current?.currentPeriodEnd ?? null,
      expiresAt: current?.currentPeriodEnd ?? null,
    };
  }

  async getEntitlements(userId: string) {
    return this.entitlements.getEntitlements(userId);
  }

  async listHistory(userId: string, query: ListSubscriptionsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.SubscriptionWhereInput = {
      userId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.planId ? { planId: query.planId } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.subscription.count({ where }),
      this.prisma.subscription.findMany({
        where,
        include: subscriptionInclude,
        orderBy: { createdAt: 'desc' },
        skip: getPaginationSkip(page, limit),
        take: limit,
      }),
    ]);
    return {
      data: rows.map((row) => this.toSubscriptionView(row, { includePayments: false })),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getOwn(userId: string, id: string) {
    const subscription = await this.prisma.subscription.findFirst({
      where: { id, userId },
      include: subscriptionInclude,
    });
    if (!subscription) throw new NotFoundException('Subscription not found');
    return this.toSubscriptionView(subscription, { includePayments: true });
  }

  private async cancelProviderSubscriptionIfNeeded(subscription: {
    providerSubscriptionCode: string | null;
    metadata: Prisma.JsonValue | null;
  }): Promise<void> {
    if (!subscription.providerSubscriptionCode) return;
    const metadata =
      subscription.metadata &&
      typeof subscription.metadata === 'object' &&
      !Array.isArray(subscription.metadata)
        ? (subscription.metadata as Record<string, unknown>)
        : {};
    const providerName =
      typeof metadata.provider === 'string' ? metadata.provider : undefined;
    if (!providerName) return;
    let provider;
    try {
      provider = this.providers.resolveProvider(providerName);
    } catch {
      return;
    }
    const adapter = this.providers.getAdapter(provider);
    if (!adapter.cancelSubscription) return;
    if (!adapter.isConfigured()) {
      throw new ServiceUnavailableException(
        'Payment provider is not configured to cancel this subscription',
      );
    }
    try {
      await adapter.cancelSubscription(subscription.providerSubscriptionCode);
    } catch {
      throw new ServiceUnavailableException(
        'Payment provider could not cancel the recurring subscription; please try again',
      );
    }
  }

  async cancelOwn(
    userId: string,
    id: string,
    dto: CancelSubscriptionDto,
    request: Request,
  ) {
    const subscription = await this.prisma.subscription.findFirst({
      where: { id, userId },
      include: { plan: true, payments: { where: { status: PaymentStatus.PENDING } } },
    });
    if (!subscription) throw new NotFoundException('Subscription not found');
    return this.performCancel(subscription, userId, dto, request, true);
  }

  async adminCancel(
    id: string,
    dto: CancelSubscriptionDto,
    actorId: string,
    request: Request,
  ) {
    const subscription = await this.prisma.subscription.findFirst({
      where: { id },
      include: { plan: true, payments: { where: { status: PaymentStatus.PENDING } } },
    });
    if (!subscription) throw new NotFoundException('Subscription not found');
    return this.performCancel(subscription, actorId, dto, request, false);
  }

  private async performCancel(
    subscription: Prisma.SubscriptionGetPayload<{
      include: { plan: true; payments: true };
    }>,
    actorId: string,
    dto: CancelSubscriptionDto,
    request: Request,
    enforceOwnership: boolean,
  ) {
    if (
      subscription.status === SubscriptionStatus.CANCELLED ||
      subscription.status === SubscriptionStatus.EXPIRED ||
      subscription.status === SubscriptionStatus.FAILED
    ) {
      const replay = await this.prisma.subscription.findUniqueOrThrow({
        where: { id: subscription.id },
        include: subscriptionInclude,
      });
      return this.toSubscriptionView(replay, {
        includeUser: !enforceOwnership,
        includePayments: true,
      });
    }
    const now = new Date();
    const cancelAtPeriodEnd = dto.cancelAtPeriodEnd === true;
    if (cancelAtPeriodEnd && subscription.status !== SubscriptionStatus.ACTIVE) {
      throw new BadRequestException('Only active subscriptions can be cancelled at period end');
    }

    if (subscription.providerSubscriptionCode) {
      await this.cancelProviderSubscriptionIfNeeded({
        providerSubscriptionCode: subscription.providerSubscriptionCode,
        metadata: subscription.metadata,
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const data: Prisma.SubscriptionUpdateInput = cancelAtPeriodEnd
        ? {
            cancelAtPeriodEnd: true,
            autoRenew: false,
            nextBillingAt: null,
            cancellationReason: dto.reason ?? 'Cancelled by request at period end',
          }
        : {
            status: SubscriptionStatus.CANCELLED,
            cancelledAt: now,
            endedAt: now,
            autoRenew: false,
            nextBillingAt: null,
            cancelAtPeriodEnd: false,
            cancellationReason: dto.reason ?? 'Cancelled by request',
          };
      const result = await tx.subscription.update({
        where: { id: subscription.id },
        data,
        include: subscriptionInclude,
      });
      if (!cancelAtPeriodEnd) {
        await tx.payment.updateMany({
          where: {
            subscriptionId: subscription.id,
            status: { in: [PaymentStatus.PENDING, PaymentStatus.PROCESSING] },
          },
          data: {
            status: PaymentStatus.CANCELLED,
            failureReason: 'Subscription cancelled before payment completion',
          },
        });
      }
      await this.audit.record(
        {
          actorId,
          action: cancelAtPeriodEnd
            ? 'subscription.cancel_scheduled'
            : 'subscription.cancelled',
          entityType: 'Subscription',
          entityId: subscription.id,
          metadata: {
            reason: dto.reason,
            cancelAtPeriodEnd,
            ...(enforceOwnership ? { selfService: true } : {}),
          },
          request,
        },
        tx,
      );
      return result;
    });
    return this.toSubscriptionView(updated, {
      includeUser: !enforceOwnership,
      includePayments: true,
    });
  }

  async adminList(query: ListSubscriptionsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.SubscriptionWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.planId ? { planId: query.planId } : {}),
      ...(query.userId ? { userId: query.userId } : {}),
      ...(query.search
        ? {
            OR: [
              { user: { email: { contains: query.search, mode: 'insensitive' } } },
              { user: { firstName: { contains: query.search, mode: 'insensitive' } } },
              { user: { lastName: { contains: query.search, mode: 'insensitive' } } },
              { plan: { name: { contains: query.search, mode: 'insensitive' } } },
              { plan: { slug: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.subscription.count({ where }),
      this.prisma.subscription.findMany({
        where,
        include: subscriptionInclude,
        orderBy: { createdAt: 'desc' },
        skip: getPaginationSkip(page, limit),
        take: limit,
      }),
    ]);
    return {
      data: rows.map((row) =>
        this.toSubscriptionView(row, { includeUser: true, includePayments: false }),
      ),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async adminGet(id: string) {
    const subscription = await this.prisma.subscription.findUnique({
      where: { id },
      include: subscriptionInclude,
    });
    if (!subscription) throw new NotFoundException('Subscription not found');
    return this.toSubscriptionView(subscription, {
      includeUser: true,
      includePayments: true,
    });
  }

  async adminUpdateStatus(
    id: string,
    dto: UpdateSubscriptionStatusDto,
    actorId: string,
    request: Request,
  ) {
    const existing = await this.prisma.subscription.findUnique({
      where: { id },
      include: { plan: true },
    });
    if (!existing) throw new NotFoundException('Subscription not found');
    const now = new Date();
    const graceDays = Math.max(0, this.config.get<number>('payments.gracePeriodDays', 0) || 0);
    const data: Prisma.SubscriptionUpdateInput = { status: dto.status };
    if (dto.status === SubscriptionStatus.ACTIVE) {
      data.endedAt = null;
      data.cancelledAt = null;
      data.cancelAtPeriodEnd = false;
      data.cancellationReason = null;
      data.gracePeriodEndsAt = null;
      if (existing.currentPeriodEnd <= now) {
        data.currentPeriodStart = now;
        data.currentPeriodEnd = addBillingInterval(
          now,
          existing.plan.billingInterval,
          existing.plan.intervalCount,
        );
        data.lastRenewedAt = now;
      }
    } else if (dto.status === SubscriptionStatus.CANCELLED) {
      data.cancelledAt = now;
      data.endedAt = now;
      data.autoRenew = false;
      data.cancelAtPeriodEnd = false;
      data.nextBillingAt = null;
      data.cancellationReason = dto.reason ?? 'Cancelled by administrator';
    } else if (dto.status === SubscriptionStatus.EXPIRED) {
      data.endedAt = now;
      data.autoRenew = false;
      data.nextBillingAt = null;
      data.cancelAtPeriodEnd = false;
    } else if (dto.status === SubscriptionStatus.SUSPENDED) {
      data.autoRenew = false;
      data.nextBillingAt = null;
      data.metadata = {
        ...(existing.metadata && typeof existing.metadata === 'object' && !Array.isArray(existing.metadata)
          ? (existing.metadata as Record<string, unknown>)
          : {}),
        suspendedReason: dto.reason ?? null,
        suspendedAt: now.toISOString(),
      };
    } else if (dto.status === SubscriptionStatus.PAST_DUE) {
      data.gracePeriodEndsAt = new Date(now.getTime() + graceDays * 86_400_000);
    } else if (dto.status === SubscriptionStatus.FAILED) {
      data.autoRenew = false;
      data.nextBillingAt = null;
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.subscription.update({
        where: { id },
        data,
        include: subscriptionInclude,
      });
      if (dto.status === SubscriptionStatus.CANCELLED || dto.status === SubscriptionStatus.FAILED) {
        await tx.payment.updateMany({
          where: {
            subscriptionId: id,
            status: { in: [PaymentStatus.PENDING, PaymentStatus.PROCESSING] },
          },
          data: {
            status: PaymentStatus.CANCELLED,
            failureReason: dto.reason ?? `Subscription marked ${dto.status}`,
          },
        });
      }
      await this.audit.record(
        {
          actorId,
          action: 'subscription.status_updated',
          entityType: 'Subscription',
          entityId: id,
          metadata: { from: existing.status, to: dto.status, reason: dto.reason },
          request,
        },
        tx,
      );
      return result;
    });
    return this.toSubscriptionView(updated, { includeUser: true, includePayments: true });
  }

  async expireDue(actorId?: string, request?: Request) {
    const now = new Date();
    const candidates = await this.prisma.subscription.findMany({
      where: {
        status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.PAST_DUE] },
        OR: [
          { currentPeriodEnd: { lte: now }, gracePeriodEndsAt: null },
          { currentPeriodEnd: { lte: now }, gracePeriodEndsAt: { lte: now } },
          { status: SubscriptionStatus.PAST_DUE, gracePeriodEndsAt: { lte: now } },
        ],
      },
      select: { id: true },
      take: 1000,
    });
    if (candidates.length === 0) return { expired: 0 };
    const ids = candidates.map((row) => row.id);
    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.subscription.updateMany({
        where: {
          id: { in: ids },
          status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.PAST_DUE] },
        },
        data: {
          status: SubscriptionStatus.EXPIRED,
          endedAt: now,
          autoRenew: false,
          nextBillingAt: null,
          cancelAtPeriodEnd: false,
        },
      });
      await this.audit.record(
        {
          actorId: actorId ?? null,
          action: 'subscription.expired_due',
          entityType: 'Subscription',
          entityId: null,
          metadata: { expired: updated.count },
          request,
        },
        tx,
      );
      return updated;
    });
    return { expired: result.count };
  }

  async stats() {
    const [byStatus, activeByPlan, revenueByCurrency, refunds] = await Promise.all([
      this.prisma.subscription.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.subscription.groupBy({
        by: ['planId'],
        where: { status: SubscriptionStatus.ACTIVE, currentPeriodEnd: { gt: new Date() } },
        _count: { _all: true },
      }),
      this.prisma.payment.groupBy({
        by: ['currency'],
        where: {
          purpose: 'SUBSCRIPTION',
          status: PaymentStatus.SUCCESSFUL,
          verificationStatus: 'VERIFIED',
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.paymentRefund.aggregate({
        where: { payment: { purpose: 'SUBSCRIPTION' }, status: 'SUCCESSFUL' },
        _sum: { amount: true },
        _count: { _all: true },
      }),
    ]);
    const statusCounts: Record<string, number> = {};
    for (const row of byStatus) statusCounts[row.status] = row._count._all;
    const plans = activeByPlan.length
      ? await this.prisma.plan.findMany({
          where: { id: { in: activeByPlan.map((row) => row.planId) } },
          select: { id: true, name: true, slug: true, price: true, currency: true },
        })
      : [];
    return {
      totalSubscriptions: Object.values(statusCounts).reduce((sum, count) => sum + count, 0),
      byStatus: statusCounts,
      activeSubscriptions:
        (statusCounts[SubscriptionStatus.ACTIVE] ?? 0) +
        (statusCounts[SubscriptionStatus.PAST_DUE] ?? 0),
      activeByPlan: activeByPlan.map((row) => {
        const plan = plans.find((item) => item.id === row.planId);
        return {
          planId: row.planId,
          name: plan?.name ?? null,
          slug: plan?.slug ?? null,
          price: plan ? Number(plan.price) : null,
          currency: plan?.currency ?? null,
          activeCount: row._count._all,
        };
      }),
      subscriptionRevenue: revenueByCurrency.map((row) => ({
        currency: row.currency,
        successfulPayments: row._count._all,
        grossAmount: row._sum.amount ? Number(row._sum.amount) : 0,
      })),
      refunds: {
        count: refunds._count._all,
        amount: refunds._sum.amount ? Number(refunds._sum.amount) : 0,
      },
    };
  }
}


