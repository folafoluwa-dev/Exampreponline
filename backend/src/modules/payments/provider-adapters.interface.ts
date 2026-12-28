import { PaymentProvider } from '@prisma/client';

export type ProviderTransactionStatus = 'SUCCESS' | 'FAILED' | 'PENDING' | 'CANCELLED';

export interface ProviderInitializeInput {
  reference: string;
  email: string;
  customerName?: string;
  amountMinor: number;
  currency: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
  recurringCode?: string | null;
}

export interface ProviderInitializeResult {
  authorizationUrl: string;
  accessCode?: string;
  providerReference: string;
  raw?: unknown;
}

export interface ProviderVerifyResult {
  providerReference: string;
  reference: string;
  status: ProviderTransactionStatus;
  amountMinor: number;
  currency: string;
  paidAt?: Date | null;
  channel?: string | null;
  metadata?: Record<string, unknown>;
  raw?: unknown;
}

export interface ProviderRefundResult {
  providerRefundReference: string;
  status: 'PENDING' | 'PROCESSING' | 'SUCCESSFUL' | 'FAILED';
  raw?: unknown;
}

export interface ProviderRefundVerifyResult {
  providerRefundReference: string;
  status: 'PENDING' | 'PROCESSING' | 'SUCCESSFUL' | 'FAILED';
  raw?: unknown;
}

export type WebhookEventCategory = 'PAYMENT' | 'REFUND' | 'UNKNOWN';

export interface NormalizedWebhookEvent {
  provider: PaymentProvider;
  eventId: string;
  eventType: string;
  category: WebhookEventCategory;
  reference?: string;
  providerReference?: string;
  providerRefundReference?: string;
  subscriptionCode?: string;
  planCode?: string;
  status?: ProviderTransactionStatus | ProviderRefundResult['status'];
  amountMinor?: number;
  currency?: string;
  metadata?: Record<string, unknown>;
  payload: Record<string, unknown>;
}

export interface WebhookVerificationResult {
  valid: boolean;
  event?: NormalizedWebhookEvent;
}

export interface PaymentProviderAdapter {
  readonly provider: PaymentProvider;
  readonly supportsRecurring: boolean;
  isConfigured(): boolean;
  initializeTransaction(input: ProviderInitializeInput): Promise<ProviderInitializeResult>;
  verifyTransaction(reference: string): Promise<ProviderVerifyResult>;
  verifyWebhookSignature(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): WebhookVerificationResult;
  createRefund(input: {
    paymentReference: string;
    providerTransactionReference: string;
    amountMinor: number | null;
    currency: string;
    reason?: string;
  }): Promise<ProviderRefundResult>;
  verifyRefund(input: {
    providerRefundReference: string;
    providerTransactionReference: string;
  }): Promise<ProviderRefundVerifyResult>;
  cancelSubscription?(providerSubscriptionCode: string): Promise<void>;
}
