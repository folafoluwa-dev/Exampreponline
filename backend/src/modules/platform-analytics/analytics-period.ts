export interface AnalyticsPeriod {
  start: Date;
  end: Date;
}

export function analyticsPeriods(start?: Date, end?: Date, now = new Date()) {
  const tomorrow = new Date(now);
  tomorrow.setUTCHours(0, 0, 0, 0);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const currentEnd = end ?? tomorrow;
  const currentStart = start ?? new Date(currentEnd.getTime() - 30 * 86400000);
  const duration = currentEnd.getTime() - currentStart.getTime();
  if (!Number.isFinite(duration) || duration <= 0 || duration > 366 * 86400000) {
    throw new RangeError('Date range must be positive and at most 366 days');
  }
  return {
    current: { start: currentStart, end: currentEnd },
    previous: { start: new Date(currentStart.getTime() - duration), end: currentStart },
  };
}
