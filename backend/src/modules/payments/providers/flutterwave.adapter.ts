import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentProvider } from '@prisma/client';
import { createHash, timingSafeEqual } from 'node:crypto';
import {
  NormalizedWebhookEvent,
  PaymentProviderAdapter,
  ProviderInitializeInput,
  ProviderInitializeResult,
  ProviderRefundResult,
  ProviderRefundVerifyResult,
  ProviderTransactionStatus,
  ProviderVerifyResult,
  WebhookEventCategory,
  WebhookVerificationResult,
} from '../provider-adapters.interface';
import {
  majorToMinor,
  minorToMajor,
  normalizeCurrency,
} from '../payment.utils';
import { providerRequest } from './provider-http-client';

interface FlutterwaveResponse<T> {
  status: string;
  message?: string;
  data?: T;
}

interface FlutterwaveInitializeData {
  link: string;
  id?: number | string;
  tx_ref?: string;
}

interface FlutterwaveVerifyData {
  id?: number | string;
  tx_ref?: string;
  status?: string;
  amount?: number;
  currency?: string;
  created_at?: string;
  payment_type?: string;
  meta?: Record<string, unknown> | null;
}

interface FlutterwaveRefundData {
  id?: number | string;
  flw_ref?: string;
  status?: string;
  tx_ref?: string;
}

function mapFlutterwaveStatus(status?: string | null): ProviderTransactionStatus {
  const normalized = String(status ?? '').toLowerCase();
  if (normalized === 'successful' || normalized === 'success' || normalized === 'completed')
    return 'SUCCESS';
  if (normalized === 'failed' || normalized === 'error') return 'FAILED';
  if (normalized === 'cancelled' || normalized === 'canceled') return 'CANCELLED';
  return 'PENDING';
}

function mapRefundStatus(status?: string | null): ProviderRefundResult['status'] {
  const normalized = String(status ?? '').toLowerCase();
  if (normalized === 'successful' || normalized === 'success' || normalized === 'completed')
    return 'SUCCESSFUL';
  if (normalized === 'failed' || normalized === 'error') return 'FAILED';
  if (normalized === 'processing') return 'PROCESSING';
  return 'PENDING';
}

function hashPayload(rawBody: Buffer): string {
  return createHash('sha256').update(rawBody).digest('hex');
}

@Injectable()
export class FlutterwaveAdapter implements PaymentProviderAdapter {
  readonly provider = PaymentProvider.FLUTTERWAVE;
  readonly supportsRecurring = true;
  private readonly secretKey?: string;
  private readonly webhookHash?: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(config: ConfigService) {
    this.secretKey = config.get<string>('payments.flutterwave.secretKey') || undefined;
    this.webhookHash = config.get<string>('payments.flutterwave.webhookHash') || undefined;
    this.baseUrl =
      config.get<string>('payments.flutterwave.baseUrl') || 'https://api.flutterwave.com/v3';
    this.timeoutMs = config.get<number>('payments.requestTimeoutMs', 15_000);
  }

  isConfigured(): boolean {
    return Boolean(this.secretKey);
  }

  private headers(): Record<string, string> {
    if (!this.secretKey) throw new Error('Flutterwave is not configured');
    return {
      Authorization: `Bearer ${this.secretKey}`,
      'Content-Type': 'application/json',
    };
  }

  async initializeTransaction(input: ProviderInitializeInput): Promise<ProviderInitializeResult> {
    const response = await providerRequest<FlutterwaveResponse<FlutterwaveInitializeData>>(
      `${this.baseUrl}/payments`,
      {
        method: 'POST',
        headers: this.headers(),
        timeoutMs: this.timeoutMs,
        body: JSON.stringify({
          tx_ref: input.reference,
          amount: minorToMajor(input.amountMinor),
          currency: normalizeCurrency(input.currency),
          redirect_url: input.callbackUrl,
          customer: {
            email: input.email,
            ...(input.customerName ? { name: input.customerName } : {}),
          },
          customizations: {
            title: 'ExamPrepOnline',
            description: String(input.metadata.description ?? 'ExamPrepOnline payment'),
          },
          meta: input.metadata,
          ...(input.recurringCode ? { payment_plan: input.recurringCode } : {}),
        }),
      },
    );
    if (response.status !== 'success' || !response.data?.link) {
      throw new Error(response.message || 'Flutterwave could not initialize the transaction');
    }
    return {
      authorizationUrl: response.data.link,
      providerReference: String(response.data.id ?? response.data.tx_ref ?? input.reference),
      raw: response.data,
    };
  }

  async verifyTransaction(reference: string): Promise<ProviderVerifyResult> {
    const response = await providerRequest<FlutterwaveResponse<FlutterwaveVerifyData>>(
      `${this.baseUrl}/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference)}`,
      {
        method: 'GET',
        headers: this.headers(),
        timeoutMs: this.timeoutMs,
      },
    );
    const data = response.data;
    if (response.status !== 'success' || !data) {
      throw new Error(response.message || 'Flutterwave could not verify the transaction');
    }
    return {
      providerReference: String(data.id ?? data.tx_ref ?? reference),
      reference: data.tx_ref ?? reference,
      status: mapFlutterwaveStatus(data.status),
      amountMinor: majorToMinor(Number(data.amount ?? 0)),
      currency: normalizeCurrency(data.currency ?? ''),
      paidAt: data.created_at ? new Date(data.created_at) : null,
      channel: data.payment_type ?? null,
      metadata:
        data.meta && typeof data.meta === 'object' && !Array.isArray(data.meta) ? data.meta : {},
      raw: data,
    };
  }

  verifyWebhookSignature(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): WebhookVerificationResult {
    if (!this.webhookHash) return { valid: false };
    const headerValue = headers['verif-hash'];
    const provided = Array.isArray(headerValue) ? headerValue[0] : headerValue;
    if (!provided) return { valid: false };
    const providedBuffer = Buffer.from(provided.trim());
    const expectedBuffer = Buffer.from(this.webhookHash);
    if (
      providedBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(providedBuffer, expectedBuffer)
    ) {
      return { valid: false };
    }

    let payload: Record<string, unknown>;
    try {
      const parsed = JSON.parse(rawBody.toString('utf8')) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { valid: false };
      payload = parsed as Record<string, unknown>;
    } catch {
      return { valid: false };
    }

    const event = String(payload.event ?? payload['event.type'] ?? payload.type ?? 'unknown');
    const data =
      payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
        ? (payload.data as Record<string, unknown>)
        : {};
    const eventLower = event.toLowerCase();
    const category: WebhookEventCategory = eventLower.includes('refund')
      ? 'REFUND'
      : eventLower.includes('charge') ||
          eventLower.includes('payment') ||
          eventLower.includes('transfer') ||
          eventLower.includes('subscription')
        ? 'PAYMENT'
        : 'UNKNOWN';
    const eventId = `${event}:${String(data.id ?? data.tx_ref ?? hashPayload(rawBody))}`;
    const referenceValue = data.tx_ref ?? data.reference ?? undefined;
    const amount = typeof data.amount === 'number' ? majorToMinor(data.amount) : undefined;
    const meta =
      data.meta && typeof data.meta === 'object' && !Array.isArray(data.meta)
        ? (data.meta as Record<string, unknown>)
        : undefined;

    const normalized: NormalizedWebhookEvent = {
      provider: this.provider,
      eventId,
      eventType: event,
      category,
      reference: referenceValue !== undefined ? String(referenceValue) : undefined,
      providerReference: data.id !== undefined ? String(data.id) : undefined,
      providerRefundReference:
        category === 'REFUND'
          ? String(data.id ?? data.flw_ref ?? data.tx_ref ?? '')
          : undefined,
      subscriptionCode:
        data.subscription_id !== undefined ? String(data.subscription_id) : undefined,
      planCode:
        data.payment_plan !== undefined
          ? typeof data.payment_plan === 'object' && data.payment_plan !== null
            ? String((data.payment_plan as { id?: unknown }).id ?? '')
            : String(data.payment_plan)
          : undefined,
      status:
        category === 'REFUND'
          ? mapRefundStatus(typeof data.status === 'string' ? data.status : undefined)
          : mapFlutterwaveStatus(
              typeof data.status === 'string' ? data.status : undefined,
            ),
      amountMinor: amount,
      currency: typeof data.currency === 'string' ? normalizeCurrency(data.currency) : undefined,
      metadata: meta,
      payload,
    };
    return { valid: true, event: normalized };
  }

  async createRefund(input: {
    paymentReference: string;
    providerTransactionReference: string;
    amountMinor: number | null;
    currency: string;
    reason?: string;
  }): Promise<ProviderRefundResult> {
    const response = await providerRequest<FlutterwaveResponse<FlutterwaveRefundData>>(
      `${this.baseUrl}/transactions/${encodeURIComponent(input.providerTransactionReference)}/refund`,
      {
        method: 'POST',
        headers: this.headers(),
        timeoutMs: this.timeoutMs,
        body: JSON.stringify({
          ...(input.amountMinor !== null ? { amount: minorToMajor(input.amountMinor) } : {}),
          comments: input.reason,
        }),
      },
    );
    if (response.status !== 'success' || !response.data) {
      throw new Error(response.message || 'Flutterwave could not create the refund');
    }
    return {
      providerRefundReference: String(
        response.data.id ??
          response.data.flw_ref ??
          response.data.tx_ref ??
          input.providerTransactionReference,
      ),
      status: mapRefundStatus(response.data.status),
      raw: response.data,
    };
  }

  async verifyRefund(input: {
    providerRefundReference: string;
    providerTransactionReference: string;
  }): Promise<ProviderRefundVerifyResult> {
    const response = await providerRequest<FlutterwaveResponse<FlutterwaveRefundData>>(
      `${this.baseUrl}/transactions/${encodeURIComponent(input.providerTransactionReference)}/refund`,
      {
        method: 'GET',
        headers: this.headers(),
        timeoutMs: this.timeoutMs,
      },
    );
    if (response.status !== 'success' || !response.data) {
      throw new Error(response.message || 'Flutterwave could not verify the refund');
    }
    return {
      providerRefundReference: String(response.data.id ?? input.providerRefundReference),
      status: mapRefundStatus(response.data.status),
      raw: response.data,
    };
  }

  async cancelSubscription(providerSubscriptionCode: string): Promise<void> {
    await providerRequest<FlutterwaveResponse<unknown>>(
      `${this.baseUrl}/subscriptions/${encodeURIComponent(providerSubscriptionCode)}/cancel`,
      {
        method: 'PUT',
        headers: this.headers(),
        timeoutMs: this.timeoutMs,
      },
    );
  }
}
