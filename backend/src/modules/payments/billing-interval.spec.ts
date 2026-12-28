import { BillingInterval } from '@prisma/client';
import { addBillingInterval } from './payment.utils';

describe('billing intervals', () => {
  const cases: [string, BillingInterval, number, string][] = [
    ['2025-01-31T12:34:56.000Z', BillingInterval.MONTHLY, 1, '2025-02-28T12:34:56.000Z'],
    ['2024-01-31T12:34:56.000Z', BillingInterval.MONTHLY, 1, '2024-02-29T12:34:56.000Z'],
    ['2025-01-31T12:34:56.000Z', BillingInterval.QUARTERLY, 1, '2025-04-30T12:34:56.000Z'],
    ['2024-02-29T12:34:56.000Z', BillingInterval.ANNUAL, 1, '2025-02-28T12:34:56.000Z'],
    ['2025-11-30T12:34:56.000Z', BillingInterval.MONTHLY, 2, '2026-01-30T12:34:56.000Z'],
  ];
  it.each(cases)('calculates the end of a calendar period', (start, interval, count, expected) => {
    const date = new Date(start);
    expect(addBillingInterval(date, interval, count).toISOString()).toBe(expected);
    expect(date.toISOString()).toBe(start);
  });
});
