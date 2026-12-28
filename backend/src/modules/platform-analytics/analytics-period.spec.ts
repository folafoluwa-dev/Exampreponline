import { analyticsPeriods } from './analytics-period';

describe('analytics periods', () => {
  it('compares equal adjacent half-open periods', () => {
    const start = new Date('2026-01-01T00:00:00Z');
    const end = new Date('2026-01-08T00:00:00Z');
    const periods = analyticsPeriods(start, end);
    expect(periods.previous.end).toEqual(start);
    expect(periods.previous.start.toISOString()).toBe('2025-12-25T00:00:00.000Z');
  });

  it('rejects invalid and excessive ranges', () => {
    expect(() => analyticsPeriods(new Date('invalid'), new Date())).toThrow(RangeError);
    expect(() => analyticsPeriods(new Date('2020-01-01'), new Date('2026-01-01'))).toThrow(
      RangeError,
    );
  });
});
