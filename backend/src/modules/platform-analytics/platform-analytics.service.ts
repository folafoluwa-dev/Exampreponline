import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AnalyticsPeriod, analyticsPeriods } from './analytics-period';

const range = ({ start, end }: AnalyticsPeriod) => ({ gte: start, lt: end });

@Injectable()
export class PlatformAnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  private async periodSummary(period: AnalyticsPeriod) {
    const dates = range(period);
    const [registrations, attempts, results, bookings, payments, refunds, subscriptions, commissions] =
      await Promise.all([
        this.prisma.user.count({ where: { createdAt: dates, deletedAt: null } }),
        this.prisma.examAttempt.count({ where: { createdAt: dates } }),
        this.prisma.examResult.aggregate({
          where: { submittedAt: dates },
          _avg: { percentage: true },
          _count: { _all: true },
        }),
        this.prisma.lessonBooking.groupBy({
          by: ['status'],
          where: { createdAt: dates },
          _count: { _all: true },
        }),
        this.prisma.payment.groupBy({
          by: ['currency'],
          where: {
            paidAt: dates,
            verificationStatus: 'VERIFIED',
            status: { in: ['SUCCESSFUL', 'PARTIALLY_REFUNDED', 'REFUNDED'] },
          },
          _sum: { amount: true },
          _count: { _all: true },
        }),
        this.prisma.paymentRefund.groupBy({
          by: ['currency'],
          where: { processedAt: dates, status: 'SUCCESSFUL' },
          _sum: { amount: true },
          _count: { _all: true },
        }),
        this.prisma.subscription.groupBy({
          by: ['status'],
          where: { createdAt: dates },
          _count: { _all: true },
        }),
        this.prisma.teacherEarning.groupBy({
          by: ['currency'],
          where: { createdAt: dates, status: { not: 'CANCELLED' } },
          _sum: { platformCommissionAmount: true },
        }),
      ]);
    return {
      registrations,
      attempts,
      gradedResults: results._count._all,
      averagePercentage: results._avg.percentage?.toString() ?? null,
      bookings: bookings.map((row) => ({ status: row.status, count: row._count._all })),
      grossPayments: payments.map((row) => ({
        currency: row.currency,
        amount: row._sum.amount?.toString() ?? '0',
        count: row._count._all,
      })),
      accruedCommissions: commissions.map((row) => ({
        currency: row.currency,
        amount: row._sum.platformCommissionAmount?.toString() ?? '0',
      })),
      refunds: refunds.map((row) => ({
        currency: row.currency,
        amount: row._sum.amount?.toString() ?? '0',
        count: row._count._all,
      })),
      subscriptions: subscriptions.map((row) => ({ status: row.status, count: row._count._all })),
    };
  }

  async overview(start?: Date, end?: Date) {
    const periods = analyticsPeriods(start, end);
    const [current, previous, usersByRole, usersByStatus, questions, lessons, teachers, payments, subscriptions, attempts, results] =
      await Promise.all([
        this.periodSummary(periods.current),
        this.periodSummary(periods.previous),
        this.prisma.user.groupBy({
          by: ['role'],
          where: { deletedAt: null },
          _count: { _all: true },
        }),
        this.prisma.user.groupBy({
          by: ['status'],
          where: { deletedAt: null },
          _count: { _all: true },
        }),
        this.prisma.question.groupBy({
          by: ['publicationStatus'],
          where: { deletedAt: null },
          _count: { _all: true },
        }),
        this.prisma.lessonBooking.groupBy({ by: ['status'], _count: { _all: true } }),
        this.prisma.teacherProfile.groupBy({ by: ['verificationStatus'], _count: { _all: true } }),
        this.prisma.payment.groupBy({ by: ['status'], _count: { _all: true } }),
        this.prisma.subscription.groupBy({ by: ['status'], _count: { _all: true } }),
        this.prisma.examAttempt.count(),
        this.prisma.examResult.aggregate({ _avg: { percentage: true }, _count: { _all: true } }),
      ]);
    return {
      periods,
      current,
      previous,
      snapshot: {
        totalAttempts: attempts,
        gradedResults: results._count._all,
        averagePercentage: results._avg.percentage?.toString() ?? null,
        totalUsers: usersByRole.reduce((sum, row) => sum + row._count._all, 0),
        usersByRole: usersByRole.map((row) => ({ role: row.role, count: row._count._all })),
        usersByStatus: usersByStatus.map((row) => ({ status: row.status, count: row._count._all })),
        questions: questions.map((row) => ({ status: row.publicationStatus, count: row._count._all })),
        bookings: lessons.map((row) => ({ status: row.status, count: row._count._all })),
        teachers: teachers.map((row) => ({ status: row.verificationStatus, count: row._count._all })),
        payments: payments.map((row) => ({ status: row.status, count: row._count._all })),
        subscriptions: subscriptions.map((row) => ({ status: row.status, count: row._count._all })),
      },
    };
  }

  async registrationTrend(start?: Date, end?: Date, page = 1, limit = 30) {
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new RangeError('Invalid pagination');
    }
    const period = analyticsPeriods(start, end).current;
    const rows = await this.prisma.$queryRaw<Array<{ day: Date; count: bigint }>>(Prisma.sql`
      SELECT date_trunc('day', "createdAt" AT TIME ZONE 'UTC') AS day, count(*) AS count
      FROM "User"
      WHERE "deletedAt" IS NULL AND "createdAt" >= ${period.start} AND "createdAt" < ${period.end}
      GROUP BY 1 ORDER BY 1 LIMIT ${limit} OFFSET ${(page - 1) * limit}
    `);
    const totals = await this.prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
      SELECT count(DISTINCT date_trunc('day', "createdAt" AT TIME ZONE 'UTC')) AS count
      FROM "User"
      WHERE "deletedAt" IS NULL AND "createdAt" >= ${period.start} AND "createdAt" < ${period.end}
    `);
    return {
      period,
      page,
      limit,
      total: Number(totals[0]?.count ?? 0n),
      data: rows.map((row) => ({ day: row.day.toISOString().slice(0, 10), count: Number(row.count) })),
    };
  }
}
