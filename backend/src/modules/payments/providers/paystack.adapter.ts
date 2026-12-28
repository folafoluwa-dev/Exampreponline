import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentProvider } from '@prisma/client';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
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
import { normalizeCurrency } from '../payment.utils';
import { providerRequest } from './provider-http-client';

interface PaystackResponse<T> {
  status: boolean;
  message?: string;
  data?: T;
}

interface PaystackInitializeData {
  authorization_url: string;
  access_code?: string;
  reference: string;
}

interface PaystackVerifyData {
  id?: number | string;
  reference?: string;
  status?: string;
  amount?: number;
  currency?: string;
  paid_at?: string | null;
  channel?: string | null;
  metadata?: Record<string, unknown> | null;
}

interface PaystackRefundData {
  id?: number | string;
  status?: string;
  reference?: string;
  amount?: number;
  currency?: string;
}

function mapPaystackStatus(status?: string | null): ProviderTransactionStatus {
  const normalized = String(status ?? '').toLowerCase();
  if (normalized === 'success' || normalized === 'successful' || normalized === 'processed')
    return 'SUCCESS';
  if (normalized === 'failed' || normalized === 'reversed') return 'FAILED';
  if (normalized === 'abandoned' || normalized === 'cancelled' || normalized === 'canceled')
    return 'CANCELLED';
  return 'PENDING';
}

function mapRefundStatus(status?: string | null): ProviderRefundResult['status'] {
  const normalized = String(status ?? '').toLowerCase();
  if (normalized === 'processed' || normalized === 'success' || normalized === 'successful')
    return 'SUCCESSFUL';
  if (normalized === 'failed' || normalized === 'rejected') return 'FAILED';
  if (normalized === 'processing') return 'PROCESSING';
  return 'PENDING';
}

function hashPayload(rawBody: Buffer): string {
  return createHash('sha256').update(rawBody).digest('hex');
}

@Injectable()
export class PaystackAdapter implements PaymentProviderAdapter {
  readonly provider = PaymentProvider.PAYSTACK;
  readonly supportsRecurring = true;
  private readonly secretKey?: string;
  private readonly webhookSecret?: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(config: ConfigService) {
    this.secretKey = config.get<string>('payments.paystack.secretKey') || undefined;
    this.webhookSecret =
      config.get<string>('payments.paystack.webhookSecret') || this.secretKey;
    this.baseUrl = config.get<string>('payments.paystack.baseUrl') || 'https://api.paystack.co';
    this.timeoutMs = config.get<number>('payments.requestTimeoutMs', 15_000);
  }

  isConfigured(): boolean {
    return Boolean(this.secretKey);
  }

  private headers(): Record<string, string> {
    if (!this.secretKey) throw new Error('Paystack is not configured');
    return {
      Authorization: `Bearer ${this.secretKey}`,
      'Content-Type': 'application/json',
    };
  }

  async initializeTransaction(input: ProviderInitializeInput): Promise<ProviderInitializeResult> {
    const response = await providerRequest<PaystackResponse<PaystackInitializeData>>(
      `${this.baseUrl}/transaction/initialize`,
      {
        method: 'POST',
        headers: this.headers(),
        timeoutMs: this.timeoutMs,
        body: JSON.stringify({
          email: input.email,
          amount: input.amountMinor,
          currency: normalizeCurrency(input.currency),
          reference: input.reference,
          callback_url: input.callbackUrl,
          metadata: input.metadata,
          ...(input.recurringCode ? { plan: input.recurringCode } : {}),
        }),
      },
    );
    if (!response.status || !response.data?.authorization_url) {
      throw new Error(response.message || 'Paystack could not initialize the transaction');
    }
    return {
      authorizationUrl: response.data.authorization_url,
      accessCode: response.data.access_code,
      providerReference: response.data.reference || input.reference,
      raw: response.data,
    };
  }

  async verifyTransaction(reference: string): Promise<ProviderVerifyResult> {
    const response = await providerRequest<PaystackResponse<PaystackVerifyData>>(
      `${this.baseUrl}/transaction/verify/${encodeURIComponent(reference)}`,
      {
        method: 'GET',
        headers: this.headers(),
        timeoutMs: this.timeoutMs,
      },
    );
    const data = response.data;
    if (!response.status || !data) {
      throw new Error(response.message || 'Paystack could not verify the transaction');
    }
    return {
      providerReference: String(data.id ?? data.reference ?? reference),
      reference: data.reference ?? reference,
      status: mapPaystackStatus(data.status),
      amountMinor: Number(data.amount ?? 0),
      currency: normalizeCurrency(data.currency ?? ''),
      paidAt: data.paid_at ? new Date(data.paid_at) : null,
      channel: data.channel ?? null,
      metadata:
        data.metadata && typeof data.metadata === 'object' && !Array.isArray(data.metadata)
          ? data.metadata
          : {},
      raw: data,
    };
  }

  verifyWebhookSignature(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): WebhookVerificationResult {
    if (!this.webhookSecret) return { valid: false };
    const headerValue = headers['x-paystack-signature'];
    const signature = Array.isArray(headerValue) ? headerValue[0] : headerValue;
    if (!signature) return { valid: false };
    const expected = createHmac('sha512', this.webhookSecret).update(rawBody).digest('hex');
    const providedBuffer = Buffer.from(signature.trim().toLowerCase());
    const expectedBuffer = Buffer.from(expected);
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

    const event = String(payload.event ?? 'unknown');
    const data =
      payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
        ? (payload.data as Record<string, unknown>)
        : {};
    const eventLower = event.toLowerCase();
    const category: WebhookEventCategory = eventLower.includes('refund')
      ? 'REFUND'
      : eventLower.startsWith('charge.') ||
          eventLower.startsWith('subscription.') ||
          eventLower.startsWith('invoice.') ||
          eventLower.startsWith('transfer.')
        ? 'PAYMENT'
        : 'UNKNOWN';
    const dataId = data.id ?? data.reference ?? data.transaction_reference;
    const eventId = `${event}:${String(dataId ?? payload.id ?? hashPayload(rawBody))}`;
    const referenceValue = data.reference ?? data.transaction_reference ?? undefined;
    const metadata =
      data.metadata && typeof data.metadata === 'object' && !Array.isArray(data.metadata)
        ? (data.metadata as Record<string, unknown>)
        : undefined;

    const normalized: NormalizedWebhookEvent = {
      provider: this.provider,
      eventId,
      eventType: event,
      category,
      reference: referenceValue !== undefined ? String(referenceValue) : undefined,
      providerReference: data.id !== undefined ? String(data.id) : undefined,
      providerRefundReference:
        category === 'REFUND' && data.id !== undefined ? String(data.id) : undefined,
      subscriptionCode:
        data.subscription_code !== undefined ? String(data.subscription_code) : undefined,
      planCode:
        data.plan !== undefined
          ? typeof data.plan === 'object' && data.plan !== null && 'plan_code' in data.plan
            ? String((data.plan as { plan_code?: unknown }).plan_code ?? '')
            : String(data.plan)
          : undefined,
      status:
        category === 'REFUND'
          ? mapRefundStatus(typeof data.status === 'string' ? data.status : undefined)
          : mapPaystackStatus(typeof data.status === 'string' ? data.status : undefined),
      amountMinor: typeof data.amount === 'number' ? data.amount : undefined,
      currency: typeof data.currency === 'string' ? normalizeCurrency(data.currency) : undefined,
      metadata,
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
    const response = await providerRequest<PaystackResponse<PaystackRefundData>>(
      `${this.baseUrl}/refund`,
      {
        method: 'POST',
        headers: this.headers(),
        timeoutMs: this.timeoutMs,
        body: JSON.stringify({
          transaction: input.providerTransactionReference,
          ...(input.amountMinor !== null ? { amount: input.amountMinor } : {}),
          merchant_note: input.reason,
          currency: normalizeCurrency(input.currency),
        }),
      },
    );
    if (!response.status || !response.data) {
      throw new Error(response.message || 'Paystack could not create the refund');
    }
    return {
      providerRefundReference: String(
        response.data.id ?? response.data.reference ?? input.providerTransactionReference,
      ),
      status: mapRefundStatus(response.data.status),
      raw: response.data,
    };
  }

  async verifyRefund(input: {
    providerRefundReference: string;
    providerTransactionReference: string;
  }): Promise<ProviderRefundVerifyResult> {
    const response = await providerRequest<PaystackResponse<PaystackRefundData>>(
      `${this.baseUrl}/refund/${encodeURIComponent(input.providerRefundReference)}`,
      {
        method: 'GET',
        headers: this.headers(),
        timeoutMs: this.timeoutMs,
      },
    );
    if (!response.status || !response.data) {
      throw new Error(response.message || 'Paystack could not verify the refund');
    }
    return {
      providerRefundReference: String(response.data.id ?? input.providerRefundReference),
      status: mapRefundStatus(response.data.status),
      raw: response.data,
    };
  }
}
