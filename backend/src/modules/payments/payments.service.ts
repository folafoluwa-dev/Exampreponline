import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BillingInterval,
  NotificationType,
  PaymentProvider,
  PaymentPurpose,
  PaymentRefundStatus,
  PaymentStatus,
  PaymentVerificationStatus,
  Prisma,
  SubscriptionStatus,
  TeacherEarningStatus,
} from '@prisma/client';
import { Request } from 'express';
import { buildPaginationMeta, getPaginationSkip } from '../../common/utils/pagination';
import { isUuid } from '../../common/utils/uuid';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { LessonsService } from '../lessons/lessons.service';
import {
  InitializePaymentDto,
  ListPaymentsQueryDto,
  ListRefundsQueryDto,
  RefundPaymentDto,
} from './dto/payment.dto';
import {
  addBillingInterval,
  commissionRateFromEnv,
  generatePaymentReference,
  hashIdempotencyKey,
  majorToMinor,
  minorToDecimal,
  normalizeCurrency,
  safeJson,
} from './payment.utils';
import { TEACHER_PAYOUT_GATEWAY } from './payments.constants';
import { PlansService } from './plans.service';
import { PaymentProvidersService } from './providers/payment-providers.service';
import { TeacherPayoutGateway } from './providers/teacher-payout.gateway';
import {
  ProviderRefundResult,
  ProviderVerifyResult,
} from './provider-adapters.interface';

const paymentUserSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
} satisfies Prisma.UserSelect;

const paymentOwnInclude = {
  plan: true,
  subscription: {
    select: { id: true, status: true, currentPeriodEnd: true, cancelAtPeriodEnd: true },
  },
  lessonBooking: {
    include: { lesson: { select: { id: true, title: true, slug: true } } },
  },
  refunds: {
    orderBy: { createdAt: 'desc' as const },
    select: {
      id: true,
      amount: true,
      currency: true,
      status: true,
      reason: true,
      providerRefundReference: true,
      requestedAt: true,
      processedAt: true,
      createdAt: true,
    },
  },
} satisfies Prisma.PaymentInclude;

const paymentAdminInclude = {
  user: { select: paymentUserSelect },
  plan: true,
  subscription: true,
  lessonBooking: {
    include: {
      lesson: {
        select: { id: true, title: true, slug: true, teacherProfileId: true, price: true, currency: true },
      },
    },
  },
  refunds: {
    orderBy: { createdAt: 'desc' as const },
    include: { requestedBy: { select: { id: true, email: true, firstName: true, lastName: true } } },
  },
  webhookEvents: {
    orderBy: { createdAt: 'desc' as const },
    take: 20,
    select: {
      id: true,
      provider: true,
      eventId: true,
      eventType: true,
      status: true,
      attempts: true,
      processedAt: true,
      errorMessage: true,
      result: true,
      createdAt: true,
    },
  },
  teacherEarning: true,
} satisfies Prisma.PaymentInclude;

const refundAdminInclude = {
  payment: {
    select: {
      id: true,
      reference: true,
      amount: true,
      currency: true,
      provider: true,
      purpose: true,
      status: true,
      providerReference: true,
      userId: true,
      user: { select: paymentUserSelect },
    },
  },
  requestedBy: { select: { id: true, email: true, firstName: true, lastName: true } },
} satisfies Prisma.PaymentRefundInclude;

type PaymentOwnRow = Prisma.PaymentGetPayload<{ include: typeof paymentOwnInclude }>;
type PaymentAdminRow = Prisma.PaymentGetPayload<{ include: typeof paymentAdminInclude }>;
type RefundAdminRow = Prisma.PaymentRefundGetPayload<{ include: typeof refundAdminInclude }>;

function metadataObject(
  value: Prisma.JsonValue | Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function lessonNeedsRefund(result: unknown): boolean {
  return Boolean((result as { needsRefund?: unknown } | null)?.needsRefund === true);
}

function getRecurringCode(plan: { metadata: Prisma.JsonValue | null }, provider: PaymentProvider): string | null {
  const meta = metadataObject(plan.metadata);
  if (mergeRecurringDisabled(meta)) return null;
  const code =
    provider === PaymentProvider.PAYSTACK
      ? (meta.paystackPlanCode ?? meta.recurringCode ?? meta.providerPlanCode)
      : (meta.flutterwavePaymentPlanId ?? meta.recurringCode ?? meta.providerPlanCode);
  return typeof code === 'string' && code.trim() ? code.trim() : null;
}

function mergeRecurringDisabled(meta: Record<string, unknown>): boolean {
  return meta.recurring === false;
}

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
    private readonly plans: PlansService,
    private readonly providers: PaymentProvidersService,
    private readonly lessons: LessonsService,
    @Inject(TEACHER_PAYOUT_GATEWAY) private readonly payoutGateway: TeacherPayoutGateway,
  ) {}

  private toRefundView(refund: any) {
    if (refund && typeof refund === 'object' && 'payment' in refund) {
      return {
        ...refund,
        amount: Number(refund.amount),
        amountMinor: majorToMinor(refund.amount),
        payment: {
          ...refund.payment,
          amount: Number(refund.payment.amount),
        },
      };
    }
    return { ...refund, amount: Number(refund.amount), amountMinor: majorToMinor(refund.amount) };
  }

  private toPaymentView(payment: PaymentOwnRow | PaymentAdminRow, admin = false) {
    const base = {
      id: payment.id,
      reference: payment.reference,
      userId: payment.userId,
      planId: payment.planId,
      subscriptionId: payment.subscriptionId,
      lessonBookingId: payment.lessonBookingId,
      provider: payment.provider,
      providerReference: payment.providerReference,
      purpose: payment.purpose,
      amount: Number(payment.amount),
      amountMinor: majorToMinor(payment.amount),
      currency: payment.currency,
      status: payment.status,
      verificationStatus: payment.verificationStatus,
      verifiedAt: payment.verifiedAt,
      verifiedAmount: payment.verifiedAmount ? Number(payment.verifiedAmount) : null,
      verifiedCurrency: payment.verifiedCurrency,
      initiatedAt: payment.initiatedAt,
      paidAt: payment.paidAt,
      failedAt: payment.failedAt,
      failureReason: payment.failureReason,
      metadata: payment.metadata,
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt,
      plan: 'plan' in payment ? payment.plan : undefined,
      subscription: 'subscription' in payment ? payment.subscription : undefined,
      lessonBooking: 'lessonBooking' in payment ? payment.lessonBooking : undefined,
      refunds: payment.refunds.map((refund) => ({
        ...refund,
        amount: Number(refund.amount),
        amountMinor: majorToMinor(refund.amount),
      })),
      receiptAvailable: payment.status === PaymentStatus.SUCCESSFUL,
    };
    if (!admin) return base;
    const adminRow = payment as PaymentAdminRow;
    return {
      ...base,
      user: adminRow.user,
      webhookEvents: adminRow.webhookEvents,
      teacherEarning: adminRow.teacherEarning
        ? {
            ...adminRow.teacherEarning,
            grossAmount: Number(adminRow.teacherEarning.grossAmount),
            platformCommissionAmount: Number(adminRow.teacherEarning.platformCommissionAmount),
            netAmount: Number(adminRow.teacherEarning.netAmount),
            commissionRate: Number(adminRow.teacherEarning.commissionRate),
          }
        : null,
    };
  }

  private initResponse(payment: any, subscription: any, extra: Record<string, unknown> = {}) {
    const meta = metadataObject(payment.metadata);
    return {
      reference: payment.reference as string,
      provider: payment.provider as PaymentProvider,
      providerReference: payment.providerReference as string | null,
      authorizationUrl:
        typeof meta.authorizationUrl === 'string' ? meta.authorizationUrl : null,
      accessCode: typeof meta.accessCode === 'string' ? meta.accessCode : null,
      payment: this.toPaymentView(payment, false),
      ...(subscription ? { subscription } : {}),
      ...extra,
    };
  }

  private async auditRecord(
    tx: Prisma.TransactionClient | PrismaService,
    input: {
      actorId?: string | null;
      action: string;
      entityType: string;
      entityId?: string | null;
      metadata?: Prisma.InputJsonValue;
      request?: Request;
    },
  ) {
    await this.audit.record(input, tx === this.prisma ? undefined : (tx as Prisma.TransactionClient));
  }

  async initializePayment(
    userId: string,
    dto: InitializePaymentDto,
    idempotencyKey: string | undefined,
    request: Request,
  ) {
    const hasPlan = Boolean(dto.planId);
    const hasLesson = Boolean(dto.lessonBookingId);
    if (hasPlan === hasLesson) {
      throw new BadRequestException('Provide exactly one of planId or lessonBookingId');
    }
    if (dto.planId) {
      return this.initializeSubscriptionPayment(
        userId,
        dto.planId,
        dto.provider,
        idempotencyKey,
        request,
      );
    }
    return this.initializeLessonPayment(
      userId,
      dto.lessonBookingId!,
      dto.provider,
      dto.description,
      idempotencyKey,
      request,
    );
  }

  async initializeSubscriptionPayment(
    userId: string,
    planId: string,
    providerInput: string | undefined,
    idempotencyKey: string | undefined,
    request: Request,
  ) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, email: true, firstName: true, lastName: true },
    });
    if (!user) throw new NotFoundException('User not found');
    const plan = await this.plans.requireActivePlan(planId);
    if (!plan.isPublic) throw new NotFoundException('Plan not available');
    const provider = this.providers.resolveProvider(providerInput);
    const providerAdapter = this.providers.getAdapter(provider);
    const now = new Date();

    if (idempotencyKey) {
      const key = hashIdempotencyKey(`subscription:${userId}`, idempotencyKey);
      const existing = await this.prisma.payment.findUnique({
        where: { idempotencyKey: key },
        include: paymentOwnInclude,
      });
      if (existing) {
        if (existing.planId !== plan.id) {
          throw new ConflictException('Idempotency key was already used for a different plan');
        }
        const subscription = existing.subscriptionId
          ? await this.prisma.subscription.findUnique({ where: { id: existing.subscriptionId } })
          : null;
        return this.initResponse(existing, subscription, { idempotentReplay: true });
      }
    }

    const activeSamePlan = await this.prisma.subscription.findFirst({
      where: {
        userId,
        planId,
        status: SubscriptionStatus.ACTIVE,
        currentPeriodEnd: { gt: now },
      },
      select: { id: true },
    });
    if (activeSamePlan) {
      throw new ConflictException('You already have an active subscription to this plan');
    }

    let subscription: any = await this.prisma.subscription.findFirst({
      where: { userId, planId, status: SubscriptionStatus.PENDING },
      orderBy: { createdAt: 'desc' },
      include: {
        payments: {
          where: { status: { in: [PaymentStatus.PENDING, PaymentStatus.PROCESSING] } },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });
    let payment: any = subscription?.payments[0];

    if (payment) {
      const meta = metadataObject(payment.metadata);
      if (
        meta.authorizationUrl &&
        payment.provider !== provider &&
        payment.provider !== PaymentProvider.MANUAL
      ) {
        throw new ConflictException(
          'A pending payment for this plan already exists with another provider; complete or cancel it first',
        );
      }
    }

    const isFree = new Prisma.Decimal(plan.price).lte(0);
    const customerName = `${user.firstName} ${user.lastName}`.trim();

    if (isFree) {
      const result = await this.prisma.$transaction(async (tx) => {
        if (!subscription) {
          subscription = await tx.subscription.create({
            data: {
              userId,
              planId: plan.id,
              status: SubscriptionStatus.ACTIVE,
              priceSnapshot: plan.price,
              currency: plan.currency,
              currentPeriodStart: now,
              currentPeriodEnd: addBillingInterval(now, plan.billingInterval, plan.intervalCount),
              autoRenew: false,
              nextBillingAt: null,
              metadata: safeJson({ source: 'free_plan' }),
            },
            include: {
              payments: {
                where: { status: { in: [PaymentStatus.PENDING, PaymentStatus.PROCESSING] } },
                take: 1,
              },
            },
          });
        } else {
          subscription = await tx.subscription.update({
            where: { id: subscription.id },
            data: {
              status: SubscriptionStatus.ACTIVE,
              priceSnapshot: plan.price,
              currency: plan.currency,
              currentPeriodStart: now,
              currentPeriodEnd: addBillingInterval(now, plan.billingInterval, plan.intervalCount),
              endedAt: null,
              cancelledAt: null,
              autoRenew: false,
              nextBillingAt: null,
            },
            include: {
              payments: {
                where: { status: { in: [PaymentStatus.PENDING, PaymentStatus.PROCESSING] } },
                take: 1,
              },
            },
          });
        }
        const existingPaymentId = subscription.payments[0]?.id;
        if (existingPaymentId) {
          payment = await tx.payment.update({
            where: { id: existingPaymentId },
            data: {
              provider: PaymentProvider.MANUAL,
              status: PaymentStatus.NOT_REQUIRED,
              verificationStatus: PaymentVerificationStatus.VERIFIED,
              verifiedAt: now,
              verifiedAmount: plan.price,
              verifiedCurrency: plan.currency,
              paidAt: now,
              failureReason: null,
              metadata: safeJson({ freePlan: true, planId: plan.id }),
            },
            include: paymentOwnInclude,
          });
        } else {
          payment = await tx.payment.create({
            data: {
              reference: generatePaymentReference('FREE'),
              userId,
              planId: plan.id,
              subscriptionId: subscription.id,
              provider: PaymentProvider.MANUAL,
              purpose: PaymentPurpose.SUBSCRIPTION,
              amount: plan.price,
              currency: plan.currency,
              status: PaymentStatus.NOT_REQUIRED,
              verificationStatus: PaymentVerificationStatus.VERIFIED,
              verifiedAt: now,
              verifiedAmount: plan.price,
              verifiedCurrency: plan.currency,
              paidAt: now,
              ...(idempotencyKey
                ? { idempotencyKey: hashIdempotencyKey(`subscription:${userId}`, idempotencyKey) }
                : {}),
              metadata: safeJson({ freePlan: true, planId: plan.id }),
            },
            include: paymentOwnInclude,
          });
        }
        const otherActive = await tx.subscription.findMany({
          where: {
            userId,
            id: { not: subscription.id },
            status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.PAST_DUE] },
          },
          select: { id: true },
        });
        if (otherActive.length) {
          const ids = otherActive.map((row) => row.id);
          await tx.subscription.updateMany({
            where: { id: { in: ids } },
            data: {
              status: SubscriptionStatus.CANCELLED,
              cancelledAt: now,
              endedAt: now,
              cancelAtPeriodEnd: false,
              autoRenew: false,
              nextBillingAt: null,
              cancellationReason: `Replaced by subscription ${subscription.id}`,
            },
          });
          await tx.payment.updateMany({
            where: {
              subscriptionId: { in: ids },
              status: { in: [PaymentStatus.PENDING, PaymentStatus.PROCESSING] },
            },
            data: {
              status: PaymentStatus.CANCELLED,
              failureReason: 'Superseded by a new subscription',
            },
          });
        }
        await this.auditRecord(tx, {
          actorId: userId,
          action: 'subscription.activated_free',
          entityType: 'Subscription',
          entityId: subscription.id,
          metadata: { planId: plan.id, paymentId: payment.id },
          request,
        });
        return { subscription, payment };
      });
      return this.initResponse(result.payment, result.subscription, {
        requiresPayment: false,
        subscription: result.subscription,
      });
    }

    if (!providerAdapter.isConfigured()) {
      this.providers.getConfiguredAdapter(provider);
    }

    const created = await this.prisma.$transaction(async (tx) => {
      if (!subscription) {
        subscription = await tx.subscription.create({
          data: {
            userId,
            planId: plan.id,
            status: SubscriptionStatus.PENDING,
            priceSnapshot: plan.price,
            currency: plan.currency,
            currentPeriodStart: now,
            currentPeriodEnd: addBillingInterval(now, plan.billingInterval, plan.intervalCount),
            autoRenew: false,
            nextBillingAt: null,
            metadata: safeJson({ provider, planSlug: plan.slug }),
          },
        });
      }
      if (!payment) {
        payment = await tx.payment.create({
          data: {
            reference: generatePaymentReference('SUB'),
            userId,
            planId: plan.id,
            subscriptionId: subscription.id,
            provider,
            purpose: PaymentPurpose.SUBSCRIPTION,
            amount: plan.price,
            currency: plan.currency,
            status: PaymentStatus.PENDING,
            verificationStatus: PaymentVerificationStatus.UNVERIFIED,
            ...(idempotencyKey
              ? { idempotencyKey: hashIdempotencyKey(`subscription:${userId}`, idempotencyKey) }
              : {}),
            metadata: safeJson({
              planId: plan.id,
              planSlug: plan.slug,
              subscriptionId: subscription.id,
              description: `Subscription to ${plan.name}`,
            }),
          },
          include: paymentOwnInclude,
        });
      } else {
        payment = await tx.payment.update({
          where: { id: payment.id },
          data: {
            provider,
            status: PaymentStatus.PENDING,
            verificationStatus: PaymentVerificationStatus.UNVERIFIED,
            failureReason: null,
            amount: plan.price,
            currency: plan.currency,
            ...(idempotencyKey
              ? { idempotencyKey: hashIdempotencyKey(`subscription:${userId}`, idempotencyKey) }
              : {}),
          },
          include: paymentOwnInclude,
        });
      }
      return { subscription: subscription!, payment: payment! };
    });

    if (subscription) {
      await this.prisma.subscription.update({
        where: { id: subscription.id },
        data: { status: SubscriptionStatus.PENDING },
      });
    }

    const recurringCode = getRecurringCode(plan, provider);
    let initResult;
    try {
      initResult = await providerAdapter.initializeTransaction({
        reference: created.payment.reference,
        email: user.email,
        customerName,
        amountMinor: majorToMinor(plan.price),
        currency: plan.currency,
        callbackUrl: this.config.get<string>('payments.callbackUrl') || 'http://localhost:3000/payments/callback',
        metadata: {
          paymentReference: created.payment.reference,
          userId,
          planId: plan.id,
          subscriptionId: created.subscription.id,
          purpose: PaymentPurpose.SUBSCRIPTION,
          description: `Subscription to ${plan.name}`,
        },
        recurringCode,
      });
    } catch (error) {
      const reason = (error as Error).message || 'Payment provider initialization failed';
      await this.markInitializationFailed(created.payment.id, created.subscription.id, reason, request);
      throw new BadGatewayException('Could not initialize payment with the selected provider');
    }

    const meta = {
      ...metadataObject(created.payment.metadata),
      authorizationUrl: initResult.authorizationUrl,
      ...(initResult.accessCode ? { accessCode: initResult.accessCode } : {}),
      providerReference: initResult.providerReference,
      providerMessage: null,
    };
    const updatedPayment = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.payment.update({
        where: { id: created.payment.id },
        data: {
          providerReference: initResult.providerReference,
          verificationStatus: PaymentVerificationStatus.PENDING,
          metadata: safeJson(meta),
        },
        include: paymentOwnInclude,
      });
      await this.auditRecord(tx, {
        actorId: userId,
        action: 'payment.initialized',
        entityType: 'Payment',
        entityId: updated.id,
        metadata: {
          reference: updated.reference,
          purpose: updated.purpose,
          provider,
          amountMinor: majorToMinor(updated.amount),
          currency: updated.currency,
        },
        request,
      });
      return updated;
    });
    const refreshedSubscription = await this.prisma.subscription.findUniqueOrThrow({
      where: { id: created.subscription.id },
    });
    return this.initResponse(updatedPayment, refreshedSubscription, {
      requiresPayment: true,
      subscription: refreshedSubscription,
    });
  }

  private async markInitializationFailed(
    paymentId: string,
    subscriptionId: string | null,
    reason: string,
    request: Request,
  ) {
    await this.prisma.$transaction(async (tx) => {
      await tx.payment.updateMany({
        where: { id: paymentId, status: { not: PaymentStatus.SUCCESSFUL } },
        data: {
          status: PaymentStatus.FAILED,
          verificationStatus: PaymentVerificationStatus.FAILED,
          failedAt: new Date(),
          failureReason: reason.slice(0, 500),
        },
      });
      if (subscriptionId) {
        await tx.subscription.updateMany({
          where: { id: subscriptionId, status: SubscriptionStatus.PENDING },
          data: {
            status: SubscriptionStatus.FAILED,
            endedAt: new Date(),
            autoRenew: false,
            nextBillingAt: null,
          },
        });
      }
      await this.auditRecord(tx, {
        action: 'payment.initialization_failed',
        entityType: 'Payment',
        entityId: paymentId,
        metadata: { reason: reason.slice(0, 300) },
        request,
      });
    });
  }

  async initializeLessonPayment(
    userId: string,
    lessonBookingId: string,
    providerInput: string | undefined,
    description: string | undefined,
    idempotencyKey: string | undefined,
    request: Request,
  ) {
    const booking = await this.prisma.lessonBooking.findFirst({
      where: { id: lessonBookingId, studentId: userId },
      include: { lesson: true, payment: true },
    });
    if (!booking) throw new NotFoundException('Lesson booking not found');
    if (booking.paymentStatus === PaymentStatus.SUCCESSFUL) {
      throw new ConflictException('This booking has already been paid');
    }
    if (booking.status !== 'PENDING_PAYMENT') {
      throw new ConflictException('This booking is not awaiting payment');
    }
    const now = new Date();
    if (booking.paymentExpiresAt && booking.paymentExpiresAt <= now) {
      throw new ConflictException('The payment hold for this booking has expired');
    }
    const payment = booking.payment;
    if (!payment) throw new NotFoundException('Lesson payment record not found');
    if (payment.status === PaymentStatus.SUCCESSFUL) {
      throw new ConflictException('This lesson payment is already complete');
    }
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, email: true, firstName: true, lastName: true },
    });
    if (!user) throw new NotFoundException('User not found');

    if (idempotencyKey) {
      const key = hashIdempotencyKey(`lesson:${userId}`, idempotencyKey);
      const existing = await this.prisma.payment.findUnique({
        where: { idempotencyKey: key },
        include: paymentOwnInclude,
      });
      if (existing) {
        if (existing.lessonBookingId !== booking.id) {
          throw new ConflictException('Idempotency key was already used for another payment');
        }
        return this.initResponse(existing, null, { idempotentReplay: true });
      }
    }

    const provider = this.providers.resolveProvider(providerInput);
    const adapter = this.providers.getAdapter(provider);
    if (!adapter.isConfigured()) this.providers.getConfiguredAdapter(provider);
    const meta = metadataObject(payment.metadata);
    if (meta.authorizationUrl) {
      if (payment.provider !== provider) {
        throw new ConflictException(
          'This lesson payment is already initialized with another provider; complete it or let the hold expire',
        );
      }
      const current = await this.prisma.payment.findUniqueOrThrow({
        where: { id: payment.id },
        include: paymentOwnInclude,
      });
      return this.initResponse(current, null, { requiresPayment: true });
    }

    const amountMinor = majorToMinor(payment.amount);
    let initResult;
    try {
      initResult = await adapter.initializeTransaction({
        reference: payment.reference,
        email: user.email,
        customerName: `${user.firstName} ${user.lastName}`.trim(),
        amountMinor,
        currency: payment.currency,
        callbackUrl:
          this.config.get<string>('payments.callbackUrl') ||
          'http://localhost:3000/payments/callback',
        metadata: {
          paymentReference: payment.reference,
          userId,
          lessonBookingId: booking.id,
          lessonId: booking.lessonId,
          purpose: PaymentPurpose.LESSON_BOOKING,
          description: description ?? booking.lesson.title,
        },
      });
    } catch (error) {
      const reason = (error as Error).message || 'Payment provider initialization failed';
      await this.prisma.$transaction(async (tx) => {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            provider,
            status: PaymentStatus.FAILED,
            verificationStatus: PaymentVerificationStatus.FAILED,
            failedAt: new Date(),
            failureReason: reason.slice(0, 500),
          },
        });
        await this.auditRecord(tx, {
          actorId: userId,
          action: 'payment.lesson_initialization_failed',
          entityType: 'Payment',
          entityId: payment.id,
          metadata: { reason: reason.slice(0, 300) },
          request,
        });
      });
      throw new BadGatewayException('Could not initialize payment with the selected provider');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.payment.update({
        where: { id: payment.id },
        data: {
          provider,
          providerReference: initResult.providerReference,
          status: PaymentStatus.PENDING,
          verificationStatus: PaymentVerificationStatus.PENDING,
          failureReason: null,
          ...(idempotencyKey
            ? { idempotencyKey: hashIdempotencyKey(`lesson:${userId}`, idempotencyKey) }
            : {}),
          metadata: safeJson({
            ...meta,
            description: description ?? booking.lesson.title,
            authorizationUrl: initResult.authorizationUrl,
            ...(initResult.accessCode ? { accessCode: initResult.accessCode } : {}),
            providerReference: initResult.providerReference,
          }),
        },
        include: paymentOwnInclude,
      });
      await this.auditRecord(tx, {
        actorId: userId,
        action: 'payment.lesson_initialized',
        entityType: 'Payment',
        entityId: result.id,
        metadata: {
          reference: result.reference,
          bookingId: booking.id,
          provider,
          amountMinor,
          currency: result.currency,
        },
        request,
      });
      return result;
    });
    return this.initResponse(updated, null, { requiresPayment: true });
  }

  private async findOwnedPayment(userId: string, idOrReference: string) {
    return this.prisma.payment.findFirst({
      where: {
        userId,
        ...(isUuid(idOrReference)
          ? { OR: [{ id: idOrReference }, { reference: idOrReference }] }
          : { reference: idOrReference }),
      },
      include: paymentOwnInclude,
    });
  }

  private async findAdminPayment(idOrReference: string) {
    return this.prisma.payment.findFirst({
      where: isUuid(idOrReference)
        ? { OR: [{ id: idOrReference }, { reference: idOrReference }] }
        : { reference: idOrReference },
      include: paymentAdminInclude,
    });
  }

  async verifyOwnPayment(userId: string, reference: string, request: Request) {
    const payment = await this.prisma.payment.findFirst({
      where: { userId, reference: reference.trim() },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    return this.verifyPaymentRecord(payment.id, request, userId);
  }

  async verifyPaymentByReference(reference: string, request: Request) {
    const payment = await this.prisma.payment.findFirst({
      where: { reference: reference.trim() },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    return this.verifyPaymentRecord(payment.id, request);
  }

  async adminVerifyPayment(idOrReference: string, actorId: string, request: Request) {
    const payment = await this.findAdminPayment(idOrReference);
    if (!payment) throw new NotFoundException('Payment not found');
    return this.verifyPaymentRecord(payment.id, request, actorId);
  }

  async verifyPaymentRecord(paymentId: string, request?: Request, actorId?: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: paymentOwnInclude,
    });
    if (!payment) throw new NotFoundException('Payment not found');
    if (
      (payment.status === PaymentStatus.SUCCESSFUL ||
        payment.status === PaymentStatus.REFUNDED ||
        payment.status === PaymentStatus.PARTIALLY_REFUNDED) &&
      payment.verificationStatus === PaymentVerificationStatus.VERIFIED
    ) {
      return {
        verified: true,
        alreadyVerified: true,
        providerStatus: 'SUCCESS',
        payment: this.toPaymentView(payment, false),
      };
    }
    if (payment.provider !== PaymentProvider.PAYSTACK && payment.provider !== PaymentProvider.FLUTTERWAVE) {
      throw new BadRequestException('This payment cannot be verified with a payment provider');
    }
    const adapter = this.providers.getConfiguredAdapter(payment.provider);
    let result: ProviderVerifyResult;
    try {
      result = await adapter.verifyTransaction(payment.reference);
    } catch (error) {
      if (error instanceof BadRequestException || (error as any)?.status === 503) throw error;
      throw new BadGatewayException('Could not verify payment status with the payment provider');
    }
    return this.applyProviderVerification(payment.id, result, {
      request,
      actorId,
      source: 'server_verification',
    });
  }

  async applyProviderVerification(
    paymentId: string,
    result: ProviderVerifyResult,
    context: { request?: Request; actorId?: string; source?: string } = {},
  ) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: paymentOwnInclude,
    });
    if (!payment) throw new NotFoundException('Payment not found');

    if (
      (payment.status === PaymentStatus.SUCCESSFUL ||
        payment.status === PaymentStatus.REFUNDED ||
        payment.status === PaymentStatus.PARTIALLY_REFUNDED) &&
      payment.verificationStatus === PaymentVerificationStatus.VERIFIED
    ) {
      const fresh = await this.prisma.payment.findUniqueOrThrow({
        where: { id: payment.id },
        include: paymentOwnInclude,
      });
      return {
        verified: true,
        alreadyVerified: true,
        providerStatus: result.status,
        payment: this.toPaymentView(fresh, false),
      };
    }

    const expectedCurrency = normalizeCurrency(payment.currency);
    const receivedCurrency = normalizeCurrency(result.currency || '');
    const expectedMinor = majorToMinor(payment.amount);
    const referenceMatches = !result.reference || result.reference === payment.reference;
    const amountMatches = Number.isInteger(result.amountMinor) && result.amountMinor === expectedMinor;
    const currencyMatches = receivedCurrency === expectedCurrency;

    if (result.status === 'SUCCESS') {
      if (!referenceMatches || !amountMatches || !currencyMatches) {
        const reason = !referenceMatches
          ? 'Verified payment reference did not match the server-created transaction'
          : 'Verified amount or currency did not match the server-created transaction';
        return this.recordFailedPayment(payment.id, PaymentStatus.FAILED, reason, {
          verificationStatus: PaymentVerificationStatus.MISMATCH,
          request: context.request,
          actorId: context.actorId,
          source: context.source,
          verifiedAmount: result.amountMinor,
          verifiedCurrency: receivedCurrency,
        });
      }
      return this.applySuccessfulPayment(payment, result, context);
    }

    if (result.status === 'FAILED' || result.status === 'CANCELLED') {
      return this.recordFailedPayment(
        payment.id,
        result.status === 'CANCELLED' ? PaymentStatus.CANCELLED : PaymentStatus.FAILED,
        result.status === 'CANCELLED'
          ? 'Payment was cancelled at the provider'
          : 'Payment failed at the provider',
        {
          verificationStatus: PaymentVerificationStatus.FAILED,
          request: context.request,
          actorId: context.actorId,
          source: context.source,
        },
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.payment.findUniqueOrThrow({
        where: { id: payment.id },
        include: paymentOwnInclude,
      });
      if (
        changed.status === PaymentStatus.SUCCESSFUL ||
        changed.status === PaymentStatus.REFUNDED ||
        changed.status === PaymentStatus.PARTIALLY_REFUNDED
      ) {
        return changed;
      }
      return tx.payment.update({
        where: { id: payment.id },
        data: {
          verificationStatus: PaymentVerificationStatus.PENDING,
          status: changed.status === PaymentStatus.PROCESSING ? PaymentStatus.PROCESSING : PaymentStatus.PENDING,
        },
        include: paymentOwnInclude,
      });
    });
    return {
      verified: false,
      providerStatus: 'PENDING',
      payment: this.toPaymentView(updated, false),
    };
  }

  private async applySuccessfulPayment(
    payment: PaymentOwnRow,
    result: ProviderVerifyResult,
    context: { request?: Request; actorId?: string; source?: string },
  ) {
    const paidAt = result.paidAt && !Number.isNaN(result.paidAt.getTime()) ? result.paidAt : new Date();
    if (payment.purpose === PaymentPurpose.LESSON_BOOKING) {
      const lessonResult = await this.lessons.recordVerifiedLessonPayment(
        payment.id,
        minorToDecimal(result.amountMinor).toFixed(2),
        normalizeCurrency(result.currency),
        result.providerReference,
      );
      if (!lessonResult.verified) {
        const failed = await this.prisma.payment.findUniqueOrThrow({
          where: { id: payment.id },
          include: paymentOwnInclude,
        });
        await this.auditRecord(this.prisma, {
          actorId: context.actorId ?? null,
          action: 'payment.verification_mismatch',
          entityType: 'Payment',
          entityId: payment.id,
          metadata: { source: context.source ?? 'verification' },
          request: context.request,
        });
        return {
          verified: false,
          providerStatus: 'SUCCESS',
          reason: 'Verified amount or currency did not match the lesson booking',
          payment: this.toPaymentView(failed, false),
        };
      }
      const needsRefund = lessonNeedsRefund(lessonResult);
      if (!needsRefund) {
        await this.ensureTeacherEarning(payment.id);
      }
      const fresh = await this.prisma.payment.findUniqueOrThrow({
        where: { id: payment.id },
        include: paymentOwnInclude,
      });
      await this.auditRecord(this.prisma, {
        actorId: context.actorId ?? null,
        action: 'payment.verified',
        entityType: 'Payment',
        entityId: payment.id,
        metadata: {
          source: context.source ?? 'verification',
          purpose: payment.purpose,
          reference: payment.reference,
          bookingId: lessonResult.bookingId,
          needsRefund,
        },
        request: context.request,
      });
      return {
        verified: true,
        providerStatus: 'SUCCESS',
        needsRefund,
        bookingId: lessonResult.bookingId,
        payment: this.toPaymentView(fresh, false),
      };
    }

    if (payment.purpose === PaymentPurpose.SUBSCRIPTION) {
      if (!payment.subscriptionId) {
        throw new BadRequestException('Subscription payment is missing its subscription record');
      }
      const now = new Date();
      await this.prisma.$transaction(async (tx) => {
        const currentSubscription = await tx.subscription.findUnique({
          where: { id: payment.subscriptionId! },
          include: { plan: true },
        });
        if (!currentSubscription) throw new NotFoundException('Subscription not found');
        const plan = currentSubscription.plan;
        let periodEnd = addBillingInterval(now, plan.billingInterval, plan.intervalCount);
        let trialEndsAt = currentSubscription.trialEndsAt;
        if (plan.trialDays > 0 && !currentSubscription.startedAt) {
          trialEndsAt = new Date(now.getTime() + plan.trialDays * 86_400_000);
          periodEnd = new Date(periodEnd.getTime() + plan.trialDays * 86_400_000);
        } else if (plan.trialDays > 0 && currentSubscription.status !== SubscriptionStatus.ACTIVE) {
          trialEndsAt = new Date(now.getTime() + plan.trialDays * 86_400_000);
          periodEnd = new Date(periodEnd.getTime() + plan.trialDays * 86_400_000);
        }
        const recurringCode = getRecurringCode(plan, payment.provider);
        const adapterSupportsRecurring = this.providers.getAdapter(payment.provider).supportsRecurring;
        const autoRenew =
          plan.billingInterval !== BillingInterval.ONE_TIME &&
          adapterSupportsRecurring &&
          Boolean(recurringCode);
        const parsedMeta = metadataObject(result.metadata);
        const authorizationMeta = metadataObject(parsedMeta.authorization as Prisma.JsonValue);
        const providerSubscriptionCode =
          (typeof parsedMeta.subscription_code === 'string' && parsedMeta.subscription_code) ||
          (typeof parsedMeta.subscriptionCode === 'string' && parsedMeta.subscriptionCode) ||
          undefined;
        const providerCustomerCode =
          (typeof parsedMeta.customer_code === 'string' && parsedMeta.customer_code) ||
          (typeof authorizationMeta.customer_code === 'string' && authorizationMeta.customer_code) ||
          undefined;

        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentStatus.SUCCESSFUL,
            verificationStatus: PaymentVerificationStatus.VERIFIED,
            verifiedAt: now,
            verifiedAmount: minorToDecimal(result.amountMinor),
            verifiedCurrency: normalizeCurrency(result.currency),
            providerReference: result.providerReference || payment.providerReference,
            paidAt,
            failureReason: null,
            metadata: safeJson({
              ...metadataObject(payment.metadata),
              providerVerificationStatus: 'SUCCESS',
              verifiedAt: now.toISOString(),
              ...(providerSubscriptionCode ? { providerSubscriptionCode } : {}),
              ...(providerCustomerCode ? { providerCustomerCode } : {}),
            }),
          },
        });
        await tx.subscription.update({
          where: { id: currentSubscription.id },
          data: {
            status: SubscriptionStatus.ACTIVE,
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
            trialEndsAt,
            endedAt: null,
            cancelledAt: null,
            cancelAtPeriodEnd: false,
            cancellationReason: null,
            autoRenew,
            nextBillingAt: autoRenew ? periodEnd : null,
            lastRenewedAt: now,
            gracePeriodEndsAt: null,
            ...(providerSubscriptionCode ? { providerSubscriptionCode } : {}),
            ...(providerCustomerCode ? { providerCustomerCode } : {}),
            ...(result.metadata
              ? {
                  metadata: safeJson({
                    ...metadataObject(currentSubscription.metadata),
                    provider: payment.provider,
                    ...(providerSubscriptionCode ? { providerSubscriptionCode } : {}),
                    ...(providerCustomerCode ? { providerCustomerCode } : {}),
                  }),
                }
              : {}),
          },
        });
        const superseded = await tx.subscription.findMany({
          where: {
            userId: currentSubscription.userId,
            id: { not: currentSubscription.id },
            status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.PAST_DUE] },
          },
          select: { id: true },
        });
        if (superseded.length) {
          const ids = superseded.map((row) => row.id);
          await tx.subscription.updateMany({
            where: { id: { in: ids } },
            data: {
              status: SubscriptionStatus.CANCELLED,
              cancelledAt: now,
              endedAt: now,
              cancelAtPeriodEnd: false,
              autoRenew: false,
              nextBillingAt: null,
              cancellationReason: `Replaced by subscription ${currentSubscription.id}`,
            },
          });
          await tx.payment.updateMany({
            where: {
              subscriptionId: { in: ids },
              status: { in: [PaymentStatus.PENDING, PaymentStatus.PROCESSING] },
            },
            data: {
              status: PaymentStatus.CANCELLED,
              failureReason: 'Superseded by a new subscription',
            },
          });
        }
        await tx.notification.create({
          data: {
            userId: currentSubscription.userId,
            type: NotificationType.SUBSCRIPTION,
            title: 'Subscription activated',
            message: `Your ${plan.name} subscription is now active.`,
            data: safeJson({ subscriptionId: currentSubscription.id, planId: plan.id }),
            actionUrl: '/subscriptions/current',
          },
        });
        await this.auditRecord(tx, {
          actorId: context.actorId ?? payment.userId,
          action: 'payment.verified',
          entityType: 'Payment',
          entityId: payment.id,
          metadata: {
            source: context.source ?? 'verification',
            purpose: PaymentPurpose.SUBSCRIPTION,
            reference: payment.reference,
            subscriptionId: currentSubscription.id,
          },
          request: context.request,
        });
        await this.auditRecord(tx, {
          actorId: context.actorId ?? payment.userId,
          action: 'subscription.activated',
          entityType: 'Subscription',
          entityId: currentSubscription.id,
          metadata: {
            planId: plan.id,
            paymentId: payment.id,
            amountMinor: result.amountMinor,
            currency: normalizeCurrency(result.currency),
            autoRenew,
          },
          request: context.request,
        });
      });
      const fresh = await this.prisma.payment.findUniqueOrThrow({
        where: { id: payment.id },
        include: paymentOwnInclude,
      });
      return {
        verified: true,
        providerStatus: 'SUCCESS',
        payment: this.toPaymentView(fresh, false),
        subscription: fresh.subscription,
      };
    }

    await this.prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.SUCCESSFUL,
        verificationStatus: PaymentVerificationStatus.VERIFIED,
        verifiedAt: paidAt,
        verifiedAmount: minorToDecimal(result.amountMinor),
        verifiedCurrency: normalizeCurrency(result.currency),
        providerReference: result.providerReference || payment.providerReference,
        paidAt,
        failureReason: null,
      },
    });
    const fresh = await this.prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
      include: paymentOwnInclude,
    });
    return { verified: true, providerStatus: 'SUCCESS', payment: this.toPaymentView(fresh, false) };
  }

  private async ensureTeacherEarning(paymentId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        lessonBooking: { include: { lesson: true } },
      },
    });
    if (!payment?.lessonBooking?.lesson) return;
    if (
      payment.purpose !== PaymentPurpose.LESSON_BOOKING ||
      payment.status !== PaymentStatus.SUCCESSFUL ||
      payment.lessonBooking.status === 'CANCELLED' ||
      payment.lessonBooking.status === 'REFUNDED'
    ) {
      return;
    }
    const existing = await this.prisma.teacherEarning.findUnique({ where: { paymentId } });
    if (existing) return;
    const rate = commissionRateFromEnv(
      String(this.config.get<number>('payments.commissionRate', 0.15)),
    );
    const gross = new Prisma.Decimal(payment.amount);
    const commission = gross.mul(rate).toDecimalPlaces(2);
    const net = gross.minus(commission);
    const now = new Date();
    const availableAt =
      payment.lessonBooking.scheduledEndAt && payment.lessonBooking.scheduledEndAt > now
        ? payment.lessonBooking.scheduledEndAt
        : now;
    try {
      await this.prisma.teacherEarning.create({
        data: {
          paymentId: payment.id,
          teacherProfileId: payment.lessonBooking.lesson.teacherProfileId,
          lessonBookingId: payment.lessonBookingId,
          grossAmount: gross,
          platformCommissionAmount: commission,
          netAmount: net,
          currency: payment.currency,
          commissionRate: new Prisma.Decimal(rate.toFixed(4)),
          status: TeacherEarningStatus.PENDING,
          availableAt,
          metadata: safeJson({
            paymentReference: payment.reference,
            bookingId: payment.lessonBookingId,
            payoutGateway: this.payoutGateway.providerName,
            payoutConfigured: this.payoutGateway.isConfigured(),
          }),
        },
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) {
        throw error;
      }
    }
  }

  async recordFailedPayment(
    paymentId: string,
    status: PaymentStatus,
    reason: string,
    options: {
      verificationStatus?: PaymentVerificationStatus;
      request?: Request;
      actorId?: string;
      source?: string;
      verifiedAmount?: number;
      verifiedCurrency?: string;
    } = {},
  ) {
    const outcome = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { id: paymentId },
        include: { lessonBooking: true, subscription: true },
      });
      if (!payment) throw new NotFoundException('Payment not found');
      if (
        payment.status === PaymentStatus.SUCCESSFUL ||
        payment.status === PaymentStatus.REFUNDED ||
        payment.status === PaymentStatus.PARTIALLY_REFUNDED
      ) {
        const fresh = await tx.payment.findUniqueOrThrow({
          where: { id: payment.id },
          include: paymentOwnInclude,
        });
        return { payment: fresh, ignored: true };
      }
      const now = new Date();
      const updated = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status,
          verificationStatus: options.verificationStatus ?? PaymentVerificationStatus.FAILED,
          failedAt: now,
          failureReason: reason.slice(0, 500),
          ...(options.verifiedAmount !== undefined
            ? { verifiedAmount: minorToDecimal(options.verifiedAmount) }
            : {}),
          ...(options.verifiedCurrency !== undefined
            ? { verifiedCurrency: normalizeCurrency(options.verifiedCurrency) }
            : {}),
        },
        include: paymentOwnInclude,
      });
      if (payment.lessonBookingId) {
        await tx.lessonBooking.updateMany({
          where: { id: payment.lessonBookingId, status: 'PENDING_PAYMENT' },
          data: {
            status: 'CANCELLED',
            paymentStatus: PaymentStatus.FAILED,
            cancelledAt: now,
            cancellationReason: 'Payment was not completed',
          },
        });
      }
      if (payment.subscriptionId) {
        await tx.subscription.updateMany({
          where: { id: payment.subscriptionId, status: SubscriptionStatus.PENDING },
          data: {
            status: SubscriptionStatus.FAILED,
            endedAt: now,
            autoRenew: false,
            nextBillingAt: null,
            cancellationReason: reason.slice(0, 500),
          },
        });
      }
      await this.auditRecord(tx, {
        actorId: options.actorId ?? null,
        action: 'payment.failed',
        entityType: 'Payment',
        entityId: payment.id,
        metadata: {
          source: options.source ?? 'verification',
          status,
          reason: reason.slice(0, 300),
        },
        request: options.request,
      });
      return { payment: updated, ignored: false };
    });
    const view = this.toPaymentView(outcome.payment as PaymentOwnRow, false);
    return {
      verified: false,
      ignored: outcome.ignored,
      providerStatus: status,
      payment: view,
    };
  }

  async listOwnPayments(userId: string, query: ListPaymentsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.PaymentWhereInput = {
      userId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.verificationStatus ? { verificationStatus: query.verificationStatus } : {}),
      ...(query.provider ? { provider: query.provider } : {}),
      ...(query.purpose ? { purpose: query.purpose } : {}),
      ...(query.currency ? { currency: query.currency } : {}),
      ...(query.search
        ? {
            OR: [
              { reference: { contains: query.search, mode: 'insensitive' } },
              { providerReference: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({
        where,
        include: paymentOwnInclude,
        orderBy: { createdAt: 'desc' },
        skip: getPaginationSkip(page, limit),
        take: limit,
      }),
    ]);
    return {
      data: rows.map((row) => this.toPaymentView(row, false)),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getOwnPayment(userId: string, idOrReference: string) {
    const payment = await this.findOwnedPayment(userId, idOrReference);
    if (!payment) throw new NotFoundException('Payment not found');
    return this.toPaymentView(payment, false);
  }

  async getOwnReceipt(userId: string, idOrReference: string) {
    const payment = await this.findOwnedPayment(userId, idOrReference);
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.status !== PaymentStatus.SUCCESSFUL && payment.status !== PaymentStatus.NOT_REQUIRED) {
      throw new ConflictException('Receipts are only available for paid transactions');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, firstName: true, lastName: true },
    });
    const lineItems =
      payment.purpose === PaymentPurpose.SUBSCRIPTION && payment.plan
        ? [
            {
              description: `${payment.plan.name} subscription`,
              quantity: 1,
              unitAmount: Number(payment.amount),
              total: Number(payment.amount),
            },
          ]
        : payment.lessonBooking
          ? [
              {
                description: payment.lessonBooking.lesson.title,
                quantity: 1,
                unitAmount: Number(payment.amount),
                total: Number(payment.amount),
              },
            ]
          : [
              {
                description: 'ExamPrepOnline payment',
                quantity: 1,
                unitAmount: Number(payment.amount),
                total: Number(payment.amount),
              },
            ];
    return {
      receiptNumber: `RCPT-${payment.reference}`,
      issuedAt: payment.paidAt ?? payment.verifiedAt ?? payment.createdAt,
      reference: payment.reference,
      provider: payment.provider,
      providerReference: payment.providerReference,
      status: payment.status,
      verificationStatus: payment.verificationStatus,
      currency: payment.currency,
      amount: Number(payment.amount),
      amountMinor: majorToMinor(payment.amount),
      purpose: payment.purpose,
      customer: user,
      lineItems,
      refunds: payment.refunds,
      subscriptionId: payment.subscriptionId,
      lessonBookingId: payment.lessonBookingId,
    };
  }

  async listAdminPayments(query: ListPaymentsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.PaymentWhereInput = {
      ...(query.userId ? { userId: query.userId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.verificationStatus ? { verificationStatus: query.verificationStatus } : {}),
      ...(query.provider ? { provider: query.provider } : {}),
      ...(query.purpose ? { purpose: query.purpose } : {}),
      ...(query.currency ? { currency: query.currency } : {}),
      ...(query.search
        ? {
            OR: [
              { reference: { contains: query.search, mode: 'insensitive' } },
              { providerReference: { contains: query.search, mode: 'insensitive' } },
              { user: { email: { contains: query.search, mode: 'insensitive' } } },
              { user: { firstName: { contains: query.search, mode: 'insensitive' } } },
              { user: { lastName: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({
        where,
        include: paymentAdminInclude,
        orderBy: { createdAt: 'desc' },
        skip: getPaginationSkip(page, limit),
        take: limit,
      }),
    ]);
    return {
      data: rows.map((row) => this.toPaymentView(row, true)),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getAdminPayment(idOrReference: string) {
    const payment = await this.findAdminPayment(idOrReference);
    if (!payment) throw new NotFoundException('Payment not found');
    return this.toPaymentView(payment, true);
  }

  async initiateRefund(
    paymentId: string,
    dto: RefundPaymentDto,
    actorId: string,
    idempotencyKey: string | undefined,
    request: Request,
  ) {
    const payment = await this.prisma.payment.findFirst({
      where: isUuid(paymentId)
        ? { OR: [{ id: paymentId }, { reference: paymentId }] }
        : { reference: paymentId },
      include: { refunds: true },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    if (
      payment.status !== PaymentStatus.SUCCESSFUL &&
      payment.status !== PaymentStatus.PARTIALLY_REFUNDED
    ) {
      throw new ConflictException('Only a successful payment can be refunded');
    }
    if (payment.provider !== PaymentProvider.PAYSTACK && payment.provider !== PaymentProvider.FLUTTERWAVE) {
      throw new BadRequestException('This payment provider does not support automated refunds');
    }
    const adapter = this.providers.getConfiguredAdapter(payment.provider);

    if (idempotencyKey) {
      const key = hashIdempotencyKey(`refund:${payment.id}`, idempotencyKey);
      const existing = await this.prisma.paymentRefund.findUnique({
        where: { idempotencyKey: key },
        include: refundAdminInclude,
      });
      if (existing) {
        if (existing.paymentId !== payment.id) {
          throw new ConflictException('Idempotency key was already used for another refund');
        }
        return { ...this.toRefundView(existing), idempotentReplay: true };
      }
    }

    const committedStatuses: string[] = [
      PaymentRefundStatus.SUCCESSFUL,
      PaymentRefundStatus.PENDING,
      PaymentRefundStatus.PROCESSING,
    ];
    const committedMinor = payment.refunds
      .filter((refund) => committedStatuses.includes(refund.status))
      .reduce((sum, refund) => sum + majorToMinor(refund.amount), 0);
    const totalMinor = majorToMinor(payment.amount);
    const remainingMinor = totalMinor - committedMinor;
    if (remainingMinor <= 0) {
      throw new ConflictException('This payment is already fully refunded or has a pending refund');
    }
    const requestedMinor =
      dto.amount !== undefined ? majorToMinor(dto.amount) : remainingMinor;
    if (requestedMinor <= 0 || requestedMinor > remainingMinor) {
      throw new BadRequestException(
        `Refund amount exceeds the remaining refundable balance of ${(remainingMinor / 100).toFixed(2)} ${payment.currency}`,
      );
    }

    const refund = await this.prisma.$transaction(async (tx) => {
      const created = await tx.paymentRefund.create({
        data: {
          paymentId: payment.id,
          requestedById: actorId,
          provider: payment.provider,
          amount: minorToDecimal(requestedMinor),
          currency: payment.currency,
          status: PaymentRefundStatus.PENDING,
          reason: dto.reason ?? null,
          ...(idempotencyKey
            ? { idempotencyKey: hashIdempotencyKey(`refund:${payment.id}`, idempotencyKey) }
            : {}),
          metadata: safeJson({ paymentReference: payment.reference }),
        },
        include: refundAdminInclude,
      });
      await this.auditRecord(tx, {
        actorId,
        action: 'refund.requested',
        entityType: 'PaymentRefund',
        entityId: created.id,
        metadata: {
          paymentId: payment.id,
          amountMinor: requestedMinor,
          currency: payment.currency,
          reason: dto.reason ?? null,
        },
        request,
      });
      return created;
    });

    let providerResult: ProviderRefundResult;
    try {
      providerResult = await adapter.createRefund({
        paymentReference: payment.reference,
        providerTransactionReference: payment.providerReference ?? payment.reference,
        amountMinor: requestedMinor,
        currency: payment.currency,
        reason: dto.reason,
      });
    } catch (error) {
      const reason = (error as Error).message || 'Payment provider refund failed';
      await this.prisma.$transaction(async (tx) => {
        await tx.paymentRefund.update({
          where: { id: refund.id },
          data: {
            status: PaymentRefundStatus.FAILED,
            failureReason: reason.slice(0, 500),
            processedAt: new Date(),
          },
        });
        await this.auditRecord(tx, {
          actorId,
          action: 'refund.failed',
          entityType: 'PaymentRefund',
          entityId: refund.id,
          metadata: { paymentId: payment.id, reason: reason.slice(0, 300) },
          request,
        });
      });
      throw new BadGatewayException('Payment provider could not process the refund');
    }

    const updated = await this.prisma.paymentRefund.update({
      where: { id: refund.id },
      data: {
        providerRefundReference: providerResult.providerRefundReference,
        status: providerResult.status as PaymentRefundStatus,
        ...(providerResult.status === 'SUCCESSFUL' || providerResult.status === 'FAILED'
          ? { processedAt: new Date() }
          : {}),
        metadata: safeJson({
          ...metadataObject(refund.metadata),
          providerResultStatus: providerResult.status,
        }),
      },
      include: refundAdminInclude,
    });
    if (providerResult.status === 'SUCCESSFUL' || providerResult.status === 'FAILED') {
      const applied = await this.applyRefundStatus(updated.id, providerResult.status, {
        actorId,
        request,
        source: 'provider_create_response',
      });
      return applied;
    }
    return this.toRefundView(updated);
  }

  async verifyRefund(refundId: string, actorId: string, request: Request) {
    const refund = await this.prisma.paymentRefund.findUnique({
      where: { id: refundId },
      include: { payment: true },
    });
    if (!refund) throw new NotFoundException('Refund not found');
    if (
      refund.status === PaymentRefundStatus.SUCCESSFUL ||
      refund.status === PaymentRefundStatus.FAILED ||
      refund.status === PaymentRefundStatus.CANCELLED
    ) {
      const fresh = await this.prisma.paymentRefund.findUniqueOrThrow({
        where: { id: refund.id },
        include: refundAdminInclude,
      });
      return this.toRefundView(fresh);
    }
    if (
      refund.payment.provider !== PaymentProvider.PAYSTACK &&
      refund.payment.provider !== PaymentProvider.FLUTTERWAVE
    ) {
      throw new BadRequestException('This payment provider does not support automated refund verification');
    }
    const adapter = this.providers.getConfiguredAdapter(refund.payment.provider);
    let result;
    try {
      result = await adapter.verifyRefund({
        providerRefundReference: refund.providerRefundReference ?? '',
        providerTransactionReference:
          refund.payment.providerReference ?? refund.payment.reference,
      });
    } catch {
      throw new BadGatewayException('Could not verify refund status with the payment provider');
    }
    return this.applyRefundStatus(refund.id, result.status, {
      actorId,
      request,
      source: 'manual_verification',
    });
  }

  async applyRefundStatus(
    refundId: string,
    status: ProviderRefundResult['status'] | PaymentRefundStatus,
    options: {
      actorId?: string | null;
      request?: Request;
      source?: string;
      providerRefundReference?: string;
    } = {},
  ) {
    const normalized = String(status).toUpperCase() as PaymentRefundStatus;
    const outcome = await this.prisma.$transaction(async (tx) => {
      const refund = await tx.paymentRefund.findUnique({
        where: { id: refundId },
        include: { payment: true },
      });
      if (!refund) throw new NotFoundException('Refund not found');
      if (
        refund.status === PaymentRefundStatus.SUCCESSFUL ||
        refund.status === PaymentRefundStatus.CANCELLED
      ) {
        return { refundId: refund.id, payment: refund.payment, changed: false };
      }
      const now = new Date();
      await tx.paymentRefund.update({
        where: { id: refund.id },
        data: {
          status: normalized,
          ...(options.providerRefundReference
            ? { providerRefundReference: options.providerRefundReference }
            : {}),
          ...(normalized === PaymentRefundStatus.SUCCESSFUL
            ? { processedAt: refund.processedAt ?? now, verifiedAt: now, failureReason: null }
            : {}),
          ...(normalized === PaymentRefundStatus.FAILED
            ? { processedAt: now, failureReason: 'Refund failed at payment provider' }
            : {}),
          metadata: safeJson({
            ...metadataObject(refund.metadata),
            lastStatusSource: options.source ?? 'refund_verification',
            lastStatusAt: now.toISOString(),
          }),
        },
      });
      let payment = refund.payment;
      if (normalized === PaymentRefundStatus.SUCCESSFUL) {
        const aggregate = await tx.paymentRefund.aggregate({
          where: { paymentId: refund.paymentId, status: PaymentRefundStatus.SUCCESSFUL },
          _sum: { amount: true },
        });
        const refundedTotal = new Prisma.Decimal(aggregate._sum.amount ?? 0);
        const fullRefund = refundedTotal.gte(refund.payment.amount);
        payment = await tx.payment.update({
          where: { id: refund.paymentId },
          data: {
            status: fullRefund ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED,
            metadata: safeJson({
              ...metadataObject(refund.payment.metadata),
              refundedAmount: refundedTotal.toNumber(),
              lastRefundReference: options.providerRefundReference ?? refund.providerRefundReference,
              refundConfirmedAt: now.toISOString(),
            }),
          },
        });
        if (refund.payment.purpose === PaymentPurpose.LESSON_BOOKING) {
          const earning = await tx.teacherEarning.findUnique({
            where: { paymentId: refund.paymentId },
          });
          if (earning) {
            await tx.teacherEarning.update({
              where: { id: earning.id },
              data: {
                status: fullRefund ? TeacherEarningStatus.CANCELLED : TeacherEarningStatus.HELD,
                metadata: safeJson({
                  ...metadataObject(earning.metadata),
                  refundedAmount: refundedTotal.toNumber(),
                  fullRefund,
                }),
              },
            });
          }
          if (fullRefund && refund.payment.lessonBookingId) {
            await tx.lessonBooking.updateMany({
              where: { id: refund.payment.lessonBookingId },
              data: { status: 'REFUNDED', paymentStatus: PaymentStatus.REFUNDED },
            });
          }
        }
      }
      await this.auditRecord(tx, {
        actorId: options.actorId ?? null,
        action:
          normalized === PaymentRefundStatus.SUCCESSFUL
            ? 'refund.succeeded'
            : normalized === PaymentRefundStatus.FAILED
              ? 'refund.failed'
              : 'refund.status_updated',
        entityType: 'PaymentRefund',
        entityId: refund.id,
        metadata: {
          paymentId: refund.paymentId,
          status: normalized,
          source: options.source ?? 'refund_verification',
        },
        request: options.request,
      });
      return { refundId: refund.id, payment, changed: true };
    });
    const fresh = await this.prisma.paymentRefund.findUniqueOrThrow({
      where: { id: refundId },
      include: refundAdminInclude,
    });
    return {
      ...this.toRefundView(fresh),
      ...(outcome.changed ? {} : { alreadyFinal: true }),
    };
  }

  async listRefunds(query: ListRefundsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.PaymentRefundWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.provider ? { provider: query.provider } : {}),
      ...(query.paymentId ? { paymentId: query.paymentId } : {}),
      ...(query.search
        ? {
            OR: [
              { providerRefundReference: { contains: query.search, mode: 'insensitive' } },
              { payment: { reference: { contains: query.search, mode: 'insensitive' } } },
              { payment: { user: { email: { contains: query.search, mode: 'insensitive' } } } },
            ],
          }
        : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.paymentRefund.count({ where }),
      this.prisma.paymentRefund.findMany({
        where,
        include: refundAdminInclude,
        orderBy: { createdAt: 'desc' },
        skip: getPaginationSkip(page, limit),
        take: limit,
      }),
    ]);
    return {
      data: rows.map((row) => this.toRefundView(row)),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getRefund(id: string) {
    const refund = await this.prisma.paymentRefund.findUnique({
      where: { id },
      include: refundAdminInclude,
    });
    if (!refund) throw new NotFoundException('Refund not found');
    return this.toRefundView(refund);
  }

  async stats() {
    const [byStatus, byPurposeCurrency, refundsByStatus, refundsByCurrency, earningsByStatus] =
      await Promise.all([
        this.prisma.payment.groupBy({
          by: ['status'],
          _count: { _all: true },
          _sum: { amount: true },
        }),
        this.prisma.payment.groupBy({
          by: ['purpose', 'currency'],
          where: { status: PaymentStatus.SUCCESSFUL },
          _count: { _all: true },
          _sum: { amount: true },
        }),
        this.prisma.paymentRefund.groupBy({
          by: ['status'],
          _count: { _all: true },
          _sum: { amount: true },
        }),
        this.prisma.paymentRefund.groupBy({
          by: ['currency'],
          where: { status: PaymentRefundStatus.SUCCESSFUL },
          _count: { _all: true },
          _sum: { amount: true },
        }),
        this.prisma.teacherEarning.groupBy({
          by: ['status', 'currency'],
          _count: { _all: true },
          _sum: { grossAmount: true, platformCommissionAmount: true, netAmount: true },
        }),
      ]);
    const statusCounts: Record<string, { count: number; amount: number }> = {};
    for (const row of byStatus) {
      statusCounts[row.status] = {
        count: row._count._all,
        amount: row._sum.amount ? Number(row._sum.amount) : 0,
      };
    }
    return {
      payments: {
        total: Object.values(statusCounts).reduce((sum, row) => sum + row.count, 0),
        byStatus: statusCounts,
        failedCount: statusCounts[PaymentStatus.FAILED]?.count ?? 0,
        successfulVolume: byPurposeCurrency.map((row) => ({
          purpose: row.purpose,
          currency: row.currency,
          count: row._count._all,
          amount: row._sum.amount ? Number(row._sum.amount) : 0,
        })),
      },
      refunds: {
        total: refundsByStatus.reduce((sum, row) => sum + row._count._all, 0),
        byStatus: refundsByStatus.map((row) => ({
          status: row.status,
          count: row._count._all,
          amount: row._sum.amount ? Number(row._sum.amount) : 0,
        })),
        successfulVolume: refundsByCurrency.map((row) => ({
          currency: row.currency,
          count: row._count._all,
          amount: row._sum.amount ? Number(row._sum.amount) : 0,
        })),
      },
      teacherEarnings: earningsByStatus.map((row) => ({
        status: row.status,
        currency: row.currency,
        count: row._count._all,
        grossAmount: row._sum.grossAmount ? Number(row._sum.grossAmount) : 0,
        platformCommissionAmount: row._sum.platformCommissionAmount
          ? Number(row._sum.platformCommissionAmount)
          : 0,
        netAmount: row._sum.netAmount ? Number(row._sum.netAmount) : 0,
      })),
    };
  }
}
