import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PaymentProvider, PaymentRefundStatus, Prisma, WebhookEventStatus } from '@prisma/client';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { normalizeProvider, safeJson } from './payment.utils';
import { PaymentsService } from './payments.service';
import { PaymentProvidersService } from './providers/payment-providers.service';
import { NormalizedWebhookEvent } from './provider-adapters.interface';

export interface WebhookHandleResult {
  received: boolean;
  duplicate: boolean;
  status: WebhookEventStatus;
  eventId: string;
  provider: PaymentProvider;
  result?: unknown;
}

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const value = headers[name] ?? headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}

function normalizeRefundStatus(value: string | undefined): PaymentRefundStatus | null {
  switch (String(value ?? '').toUpperCase()) {
    case 'SUCCESS':
    case 'SUCCESSFUL':
    case 'COMPLETED':
    case 'APPROVED':
      return PaymentRefundStatus.SUCCESSFUL;
    case 'PENDING':
      return PaymentRefundStatus.PENDING;
    case 'PROCESSING':
      return PaymentRefundStatus.PROCESSING;
    case 'FAILED':
    case 'DECLINED':
      return PaymentRefundStatus.FAILED;
    case 'CANCELLED':
      return PaymentRefundStatus.CANCELLED;
    default:
      return null;
  }
}

@Injectable()
export class WebhooksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly providers: PaymentProvidersService,
    private readonly payments: PaymentsService,
    private readonly audit: AuditService,
  ) {}

  async handle(
    providerInput: string,
    rawBody: Buffer | undefined,
    headers: Record<string, string | string[] | undefined>,
    request?: Request,
  ): Promise<WebhookHandleResult> {
    const provider = normalizeProvider(providerInput);
    if (!provider) throw new BadRequestException('Unsupported webhook provider');
    if (!rawBody || rawBody.length === 0) {
      throw new BadRequestException('Raw webhook request body is required');
    }
    const adapter = this.providers.getAdapter(provider);
    const verification = adapter.verifyWebhookSignature(rawBody, headers);
    if (!verification.valid || !verification.event) {
      throw new UnauthorizedException('Invalid webhook signature');
    }
    const event = verification.event;
    const signature =
      provider === PaymentProvider.PAYSTACK
        ? headerValue(headers, 'x-paystack-signature')
        : headerValue(headers, 'verif-hash');

    let record;
    try {
      record = await this.prisma.webhookEvent.create({
        data: {
          provider,
          eventId: event.eventId,
          eventType: event.eventType,
          payload: safeJson(event.payload),
          signature: signature ? signature.slice(0, 500) : null,
          signatureVerified: true,
          signatureVerifiedAt: new Date(),
          status: WebhookEventStatus.RECEIVED,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        record = await this.prisma.webhookEvent.findUnique({
          where: { provider_eventId: { provider, eventId: event.eventId } },
        });
      } else {
        throw error;
      }
    }
    if (!record) {
      throw new BadRequestException('Could not record webhook event');
    }

    if (
      record.status === WebhookEventStatus.PROCESSED ||
      record.status === WebhookEventStatus.IGNORED ||
      record.status === WebhookEventStatus.PROCESSING
    ) {
      if (
        record.status === WebhookEventStatus.PROCESSING &&
        record.processingStartedAt &&
        Date.now() - record.processingStartedAt.getTime() > 5 * 60_000
      ) {
        // Stale in-flight processing attempt; retry it below.
      } else {
        return {
          received: true,
          duplicate: true,
          status: record.status,
          eventId: record.eventId,
          provider,
          result: record.result,
        };
      }
    }

    const now = new Date();
    const staleBefore = new Date(now.getTime() - 5 * 60_000);
    const claimed = await this.prisma.webhookEvent.updateMany({
      where: {
        id: record.id,
        OR: [
          {
            status: {
              in: [WebhookEventStatus.RECEIVED, WebhookEventStatus.FAILED],
            },
          },
          {
            status: WebhookEventStatus.PROCESSING,
            processingStartedAt: { lt: staleBefore },
          },
        ],
      },
      data: {
        status: WebhookEventStatus.PROCESSING,
        signatureVerified: true,
        signatureVerifiedAt: record.signatureVerifiedAt ?? now,
        attempts: { increment: 1 },
        lastAttemptAt: now,
        processingStartedAt: now,
        errorMessage: null,
      },
    });
    if (claimed.count === 0) {
      const current = await this.prisma.webhookEvent.findUniqueOrThrow({
        where: { id: record.id },
      });
      return {
        received: true,
        duplicate: true,
        status: current.status,
        eventId: current.eventId,
        provider,
        result: current.result,
      };
    }

    try {
      const outcome = await this.processEvent(event, request);
      const finalStatus =
        outcome.outcome === 'ignored'
          ? WebhookEventStatus.IGNORED
          : WebhookEventStatus.PROCESSED;
      await this.prisma.webhookEvent.update({
        where: { id: record.id },
        data: {
          status: finalStatus,
          processedAt: new Date(),
          paymentId: outcome.paymentId ?? null,
          result: safeJson(outcome.result),
          errorMessage: null,
        },
      });
      await this.audit.record({
        actorId: null,
        action:
          finalStatus === WebhookEventStatus.IGNORED
            ? 'webhook.ignored'
            : 'webhook.processed',
        entityType: 'WebhookEvent',
        entityId: record.id,
        metadata: {
          provider,
          eventId: event.eventId,
          eventType: event.eventType,
          outcome: outcome.outcome,
          paymentId: outcome.paymentId ?? null,
        },
      });
      return {
        received: true,
        duplicate: false,
        status: finalStatus,
        eventId: event.eventId,
        provider,
        result: outcome.result,
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Webhook processing failed';
      await this.prisma.webhookEvent.update({
        where: { id: record.id },
        data: {
          status: WebhookEventStatus.FAILED,
          errorMessage: message.slice(0, 1000),
          result: safeJson({ outcome: 'error', message: message.slice(0, 500) }),
        },
      });
      throw error;
    }
  }

  private async processEvent(
    event: NormalizedWebhookEvent,
    request?: Request,
  ): Promise<{ outcome: 'processed' | 'ignored'; paymentId?: string; result: unknown }> {
    if (event.category === 'UNKNOWN') {
      return {
        outcome: 'ignored',
        result: { outcome: 'ignored', reason: 'Unsupported or unknown event type' },
      };
    }
    if (event.category === 'REFUND') {
      return this.processRefundEvent(event, request);
    }
    return this.processPaymentEvent(event, request);
  }

  private async findPaymentForEvent(event: NormalizedWebhookEvent) {
    if (event.reference) {
      const byReference = await this.prisma.payment.findUnique({
        where: { reference: event.reference },
      });
      if (byReference) return byReference;
    }
    if (event.providerReference) {
      const byProviderReference = await this.prisma.payment.findFirst({
        where: { provider: event.provider, providerReference: event.providerReference },
      });
      if (byProviderReference) return byProviderReference;
    }
    return null;
  }

  private async processPaymentEvent(
    event: NormalizedWebhookEvent,
    request?: Request,
  ): Promise<{ outcome: 'processed' | 'ignored'; paymentId?: string; result: unknown }> {
    const payment = await this.findPaymentForEvent(event);
    if (!payment) {
      if (event.subscriptionCode) {
        const subscription = await this.prisma.subscription.findFirst({
          where: { providerSubscriptionCode: event.subscriptionCode },
        });
        if (subscription) {
          const lowerEvent = event.eventType.toLowerCase();
          if (
            lowerEvent.includes('disable') ||
            lowerEvent.includes('cancel') ||
            lowerEvent.includes('expire')
          ) {
            if (
              subscription.status === 'ACTIVE' ||
              subscription.status === 'PAST_DUE' ||
              subscription.status === 'PENDING'
            ) {
              await this.prisma.subscription.update({
                where: { id: subscription.id },
                data: {
                  status: 'CANCELLED',
                  cancelledAt: new Date(),
                  endedAt: new Date(),
                  autoRenew: false,
                  nextBillingAt: null,
                  cancellationReason: 'Subscription cancelled by payment provider webhook',
                },
              });
            }
            return {
              outcome: 'processed',
              result: {
                outcome: 'subscription_cancelled',
                subscriptionId: subscription.id,
              },
            };
          }
        }
      }
      return {
        outcome: 'ignored',
        result: { outcome: 'ignored', reason: 'No matching server payment found' },
      };
    }

    if (
      payment.status === 'SUCCESSFUL' ||
      payment.status === 'PARTIALLY_REFUNDED' ||
      payment.status === 'REFUNDED'
    ) {
      if (event.status === 'SUCCESS') {
        return {
          outcome: 'processed',
          paymentId: payment.id,
          result: {
            outcome: 'already_processed',
            providerStatus: 'SUCCESS',
            paymentStatus: payment.status,
          },
        };
      }
      return {
        outcome: 'processed',
        paymentId: payment.id,
        result: {
          outcome: 'ignored_out_of_order',
          eventStatus: event.status ?? null,
          paymentStatus: payment.status,
        },
      };
    }

    if (event.status === 'SUCCESS') {
      if (
        payment.provider !== PaymentProvider.PAYSTACK &&
        payment.provider !== PaymentProvider.FLUTTERWAVE
      ) {
        return {
          outcome: 'ignored',
          paymentId: payment.id,
          result: { outcome: 'ignored', reason: 'Provider cannot be verified' },
        };
      }
      const adapter = this.providers.getConfiguredAdapter(payment.provider);
      const verified = await adapter.verifyTransaction(payment.reference);
      const applied = await this.payments.applyProviderVerification(
        payment.id,
        verified,
        { request, source: 'webhook_independent_verification' },
      );
      return {
        outcome: 'processed',
        paymentId: payment.id,
        result: {
          outcome: 'verified',
          verified: applied.verified,
          providerStatus: applied.providerStatus,
          eventStatus: event.status,
          paymentStatus: applied.payment.status,
        },
      };
    }

    if (event.status === 'FAILED' || event.status === 'CANCELLED') {
      const result = await this.payments.recordFailedPayment(
        payment.id,
        event.status === 'CANCELLED' ? 'CANCELLED' : 'FAILED',
        event.status === 'CANCELLED'
          ? 'Payment was cancelled at the payment provider'
          : 'Payment failed at the payment provider',
        {
          request,
          source: 'webhook',
        },
      );
      return {
        outcome: 'processed',
        paymentId: payment.id,
        result: {
          outcome: result.ignored ? 'ignored_out_of_order' : 'failed',
          providerStatus: event.status,
          paymentStatus: result.payment.status,
        },
      };
    }

    return {
      outcome: 'processed',
      paymentId: payment.id,
      result: {
        outcome: 'pending_notification',
        providerStatus: event.status ?? null,
        paymentStatus: payment.status,
      },
    };
  }

  private async processRefundEvent(
    event: NormalizedWebhookEvent,
    request?: Request,
  ): Promise<{ outcome: 'processed' | 'ignored'; paymentId?: string; result: unknown }> {
    const refund = await this.prisma.paymentRefund.findFirst({
      where: {
        provider: event.provider,
        OR: [
          ...(event.providerRefundReference
            ? [{ providerRefundReference: event.providerRefundReference }]
            : []),
          ...(event.reference
            ? [{ payment: { reference: event.reference } }]
            : []),
        ],
      },
      include: { payment: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!refund) {
      return {
        outcome: 'ignored',
        result: { outcome: 'ignored', reason: 'No matching refund record found' },
      };
    }
    if (refund.status === 'SUCCESSFUL' || refund.status === 'CANCELLED') {
      return {
        outcome: 'processed',
        paymentId: refund.paymentId,
        result: {
          outcome: 'already_processed',
          refundStatus: refund.status,
        },
      };
    }

    let appliedStatus: PaymentRefundStatus | undefined;
    let providerRefundReference = refund.providerRefundReference ?? event.providerRefundReference;
    let source = 'signed_webhook_event';
    if (
      refund.payment.provider === PaymentProvider.PAYSTACK ||
      refund.payment.provider === PaymentProvider.FLUTTERWAVE
    ) {
      const adapter = this.providers.getAdapter(refund.payment.provider);
      if (adapter.isConfigured()) {
        try {
          const verified = await adapter.verifyRefund({
            providerRefundReference:
              refund.providerRefundReference ?? event.providerRefundReference ?? '',
            providerTransactionReference:
              refund.payment.providerReference ?? refund.payment.reference,
          });
          appliedStatus = verified.status;
          providerRefundReference =
            verified.providerRefundReference || providerRefundReference;
          source = 'webhook_independent_refund_verification';
        } catch {
          // Fall back to the signed webhook payload status; retries remain safe.
        }
      }
    }
    if (!appliedStatus) {
      const normalizedStatus = normalizeRefundStatus(event.status);
      if (!normalizedStatus) {
        return {
          outcome: 'processed',
          paymentId: refund.paymentId,
          result: { outcome: 'no_status', refundStatus: refund.status },
        };
      }
      appliedStatus = normalizedStatus;
    }
    const updated = await this.payments.applyRefundStatus(refund.id, appliedStatus, {
      source,
      request,
      providerRefundReference,
    });
    return {
      outcome: 'processed',
      paymentId: refund.paymentId,
      result: {
        outcome: 'refund_updated',
        refundId: refund.id,
        refundStatus: updated.status,
        paymentStatus: updated.payment.status,
        source,
      },
    };
  }
}
