import {
  BillingInterval,
  PaymentProvider,
  Prisma,
  SubscriptionStatus,
} from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import {
  DEFAULT_COMMISSION_RATE,
  DEFAULT_GRACE_PERIOD_DAYS,
  FEATURE_KEY_ALIASES,
} from './payments.constants';

export const MINOR_UNIT_FACTOR = 100;

export function majorToMinor(value: string | number | Prisma.Decimal): number {
  return new Prisma.Decimal(value).mul(MINOR_UNIT_FACTOR).toDecimalPlaces(0).toNumber();
}

export function minorToMajor(value: number): number {
  return Math.round(value) / MINOR_UNIT_FACTOR;
}

export function minorToDecimal(value: number): Prisma.Decimal {
  return new Prisma.Decimal(Math.round(value)).div(MINOR_UNIT_FACTOR);
}

export function normalizeCurrency(value: string): string {
  return value.trim().toUpperCase();
}

export function canonicalFeatureKey(key: string): string {
  const normalized = key.trim().toLowerCase();
  return FEATURE_KEY_ALIASES[normalized] ?? normalized;
}

export function normalizeProvider(value?: string | null): PaymentProvider | undefined {
  if (!value) return undefined;
  const upper = value.trim().toUpperCase();
  if (upper === PaymentProvider.PAYSTACK || upper === PaymentProvider.FLUTTERWAVE) {
    return upper;
  }
  return undefined;
}

export function generatePaymentReference(prefix = 'PAY'): string {
  return `${prefix}-${Date.now()}-${randomBytes(8).toString('hex').toUpperCase()}`;
}

export function hashIdempotencyKey(scope: string, key: string): string {
  return createHash('sha256').update(`${scope}:${key.trim()}`).digest('hex');
}

export function addBillingInterval(
  start: Date,
  interval: BillingInterval | string,
  intervalCount = 1,
): Date {
  const date = new Date(start.getTime());
  const normalized = String(interval).toUpperCase();
  const count = Math.max(intervalCount || 1, 1);
  let months = count;
  if (normalized === 'QUARTERLY') months = 3 * count;
  else if (normalized === 'SEMI_ANNUAL') months = 6 * count;
  else if (normalized === 'YEARLY' || normalized === 'ANNUAL') months = 12 * count;
  else if (normalized === 'ONE_TIME' || normalized === 'FREE') months = 1200;
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const lastDay = new Date(date.getTime());
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  date.setUTCDate(Math.min(day, lastDay.getUTCDate()));
  return date;
}

export function subscriptionIsActive(
  subscription: {
    status: SubscriptionStatus;
    currentPeriodEnd: Date;
    gracePeriodEndsAt?: Date | null;
  },
  now = new Date(),
): boolean {
  if (subscription.status !== SubscriptionStatus.ACTIVE) return false;
  if (subscription.currentPeriodEnd > now) return true;
  return Boolean(subscription.gracePeriodEndsAt && subscription.gracePeriodEndsAt > now);
}

export function assertMinorAmount(amountMinor: number): number {
  if (!Number.isInteger(amountMinor) || amountMinor < 0) {
    throw new Error('Payment amount must be a non-negative integer in minor currency units');
  }
  return amountMinor;
}

export function commissionRateFromEnv(raw: string | undefined): number {
  if (!raw) return DEFAULT_COMMISSION_RATE;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) return DEFAULT_COMMISSION_RATE;
  return parsed;
}

export function gracePeriodDaysFromEnv(raw: string | undefined): number {
  if (!raw) return DEFAULT_GRACE_PERIOD_DAYS;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_GRACE_PERIOD_DAYS;
  return Math.floor(parsed);
}

export function safeJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}
