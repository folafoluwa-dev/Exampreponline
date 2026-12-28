import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  BookingStatus,
  LessonStatus,
  PaymentPurpose,
  PaymentStatus,
  PaymentVerificationStatus,
  Prisma,
  TeacherVerificationStatus,
} from '@prisma/client';
import { Request } from 'express';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { LessonsService } from './lessons.service';

describe('LessonsService', () => {
  const audit = { record: jest.fn() } as unknown as AuditService;

  it('does not publish an offering for an unverified teacher', async () => {
    const availabilityCount = jest.fn();
    const prisma = {
      teacherProfile: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'teacher-profile',
          userId: 'teacher-user',
          verificationStatus: TeacherVerificationStatus.PENDING,
        }),
      },
      lesson: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'lesson-id',
          teacherProfileId: 'teacher-profile',
          status: LessonStatus.DRAFT,
        }),
      },
      teacherAvailability: { count: availabilityCount },
    } as unknown as PrismaService;
    const service = new LessonsService(prisma, audit);

    await expect(
      service.publishMine('teacher-user', 'lesson-id', {} as Request, true),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(availabilityCount).not.toHaveBeenCalled();
  });

  it('does not allow a teacher to confirm a paid booking before server verification', async () => {
    const transaction = jest.fn();
    const prisma = {
      teacherProfile: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'teacher-profile',
          userId: 'teacher-user',
          verificationStatus: TeacherVerificationStatus.VERIFIED,
        }),
      },
      lessonBooking: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'booking-id',
          status: BookingStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
          lesson: { id: 'lesson-id', teacherProfileId: 'teacher-profile' },
        }),
      },
      $transaction: transaction,
    } as unknown as PrismaService;
    const service = new LessonsService(prisma, audit);

    await expect(
      service.teacherDecision('teacher-user', 'booking-id', { action: 'ACCEPT' }, {} as Request),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('returns the existing booking for an idempotent retry without rechecking the current lesson listing', async () => {
    const studentId = 'student-id';
    const key = 'request-123';
    const idempotencyKey = (await import('node:crypto'))
      .createHash('sha256')
      .update(`${studentId}:${key}`)
      .digest('hex');
    const booking = {
      id: 'booking-id',
      studentId,
      lesson: { teacherProfile: { userId: 'teacher-id' } },
      meetingUrl: null,
      meetingPasscode: null,
      status: BookingStatus.CONFIRMED,
      scheduledStartAt: new Date(Date.now() + 60_000),
      scheduledEndAt: new Date(Date.now() + 3_660_000),
    };
    const findByKey = jest.fn().mockResolvedValue(booking);
    const findLesson = jest.fn();
    const prisma = {
      lessonBooking: { findUnique: findByKey },
      lesson: { findFirst: findLesson },
    } as unknown as PrismaService;
    const service = new LessonsService(prisma, audit);

    const result = await service.createBooking(
      studentId,
      { lessonId: 'lesson-id', scheduledStartAt: new Date(Date.now() + 60_000).toISOString() },
      key,
      {} as Request,
    );

    expect(result.id).toBe('booking-id');
    expect(findByKey).toHaveBeenCalledWith(expect.objectContaining({ where: { idempotencyKey } }));
    expect(findLesson).not.toHaveBeenCalled();
  });

  it('keeps paid bookings pending until a trusted payment verification hook runs', async () => {
    const { startAt, dayOfWeek } = nextUtcSlot();
    const booking = {
      id: 'booking-id',
      studentId: 'student-id',
      lesson: { teacherProfile: { userId: 'teacher-id' } },
      meetingUrl: null,
      meetingPasscode: null,
      status: BookingStatus.PENDING_PAYMENT,
      scheduledStartAt: startAt,
      scheduledEndAt: new Date(startAt.getTime() + 60 * 60_000),
    };
    const bookingCreate = jest.fn().mockResolvedValue({ id: booking.id });
    let paymentCreateData: { status?: PaymentStatus; purpose?: PaymentPurpose } | undefined;
    const paymentCreate = jest.fn(
      (input: {
        data: { status?: PaymentStatus; purpose?: PaymentPurpose };
      }): Promise<{ id: string }> => {
        paymentCreateData = input.data;
        return Promise.resolve({ id: 'payment-id' });
      },
    );
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      lessonBooking: {
        findUnique: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
        findFirst: jest.fn().mockResolvedValue(null),
        create: bookingCreate,
      },
      teacherAvailability: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { dayOfWeek, startMinute: 0, endMinute: 1440, timezone: 'UTC', isActive: true },
          ]),
      },
      payment: { create: paymentCreate },
    };
    const prisma = {
      lesson: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'lesson-id',
          teacherProfileId: 'teacher-profile',
          format: 'ONE_TO_ONE',
          price: new Prisma.Decimal('5000.00'),
          currency: 'NGN',
          durationMinutes: 60,
          maxStudents: 1,
          minimumNoticeMinutes: 0,
          requiresTeacherApproval: false,
        }),
      },
      lessonBooking: {
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn().mockResolvedValue(booking),
      },
      $transaction: jest
        .fn()
        .mockImplementation((run: (client: typeof tx) => Promise<unknown>) => run(tx)),
    } as unknown as PrismaService;
    const service = new LessonsService(prisma, audit);

    const result = await service.createBooking(
      'student-id',
      { lessonId: 'lesson-id', scheduledStartAt: startAt.toISOString() },
      'paid-booking-request',
      {} as Request,
    );

    expect(result.status).toBe(BookingStatus.PENDING_PAYMENT);
    expect(bookingCreate).toHaveBeenCalled();
    expect(paymentCreateData?.status).toBe(PaymentStatus.PENDING);
    expect(paymentCreateData?.purpose).toBe(PaymentPurpose.LESSON_BOOKING);
  });

  it('rejects a group booking when the slot has reached its configured capacity', async () => {
    const { startAt, dayOfWeek } = nextUtcSlot();
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      lessonBooking: {
        findUnique: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(2),
        findFirst: jest.fn(),
        create: jest.fn(),
      },
      teacherAvailability: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { dayOfWeek, startMinute: 0, endMinute: 1440, timezone: 'UTC', isActive: true },
          ]),
      },
    };
    const prisma = {
      lesson: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'lesson-id',
          teacherProfileId: 'teacher-profile',
          format: 'GROUP',
          price: new Prisma.Decimal('0.00'),
          currency: 'NGN',
          durationMinutes: 60,
          maxStudents: 2,
          minimumNoticeMinutes: 0,
          requiresTeacherApproval: true,
        }),
      },
      lessonBooking: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest
        .fn()
        .mockImplementation((run: (client: typeof tx) => Promise<unknown>) => run(tx)),
    } as unknown as PrismaService;
    const service = new LessonsService(prisma, audit);

    await expect(
      service.createBooking(
        'student-id',
        { lessonId: 'lesson-id', scheduledStartAt: startAt.toISOString() },
        'full-slot-request',
        {} as Request,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.lessonBooking.create).not.toHaveBeenCalled();
  });

  it('records a payment amount or currency mismatch without confirming its booking', async () => {
    const payment = {
      id: 'payment-id',
      purpose: PaymentPurpose.LESSON_BOOKING,
      status: PaymentStatus.PENDING,
      amount: new Prisma.Decimal('2500.00'),
      currency: 'NGN',
      lessonBookingId: 'booking-id',
      lessonBooking: { id: 'booking-id', lesson: { requiresTeacherApproval: true } },
    };
    let paymentUpdateData:
      { status?: PaymentStatus; verificationStatus?: PaymentVerificationStatus } | undefined;
    const paymentUpdate = jest.fn(
      (input: {
        data: { status?: PaymentStatus; verificationStatus?: PaymentVerificationStatus };
      }): Promise<void> => {
        paymentUpdateData = input.data;
        return Promise.resolve();
      },
    );
    const bookingUpdate = jest.fn();
    const bookingUpdateMany = jest.fn().mockResolvedValue({ count: 1 });
    const tx = {
      payment: {
        findFirst: jest.fn().mockResolvedValue(payment),
        update: paymentUpdate,
      },
      lessonBooking: {
        update: bookingUpdate,
        updateMany: bookingUpdateMany,
      },
    };
    const prisma = {
      $transaction: jest
        .fn()
        .mockImplementation((run: (client: typeof tx) => Promise<unknown>) => run(tx)),
    } as unknown as PrismaService;
    const service = new LessonsService(prisma, audit);

    const result = await service.recordVerifiedLessonPayment(
      'payment-id',
      '2400.00',
      'NGN',
      'provider-ref',
    );

    expect(result).toEqual({ verified: false, bookingId: 'booking-id' });
    expect(paymentUpdateData?.status).toBe(PaymentStatus.FAILED);
    expect(paymentUpdateData?.verificationStatus).toBe(PaymentVerificationStatus.MISMATCH);
    expect(bookingUpdate).not.toHaveBeenCalled();
    expect(bookingUpdateMany).toHaveBeenCalled();
  });

  it('confirms only after trusted payment verification and preserves teacher approval requirements', async () => {
    const payment = {
      id: 'payment-id',
      purpose: PaymentPurpose.LESSON_BOOKING,
      status: PaymentStatus.PENDING,
      amount: new Prisma.Decimal('2500.00'),
      currency: 'NGN',
      lessonBookingId: 'booking-id',
      lessonBooking: {
        id: 'booking-id',
        status: BookingStatus.PENDING_PAYMENT,
        lesson: { requiresTeacherApproval: true },
      },
    };
    let bookingUpdateData: { status?: BookingStatus; paymentStatus?: PaymentStatus } | undefined;
    const bookingUpdate = jest.fn(
      (input: {
        data: { status?: BookingStatus; paymentStatus?: PaymentStatus };
      }): Promise<void> => {
        bookingUpdateData = input.data;
        return Promise.resolve();
      },
    );
    const tx = {
      payment: {
        findFirst: jest.fn().mockResolvedValue(payment),
        update: jest.fn().mockResolvedValue(undefined),
      },
      lessonBooking: { update: bookingUpdate },
    };
    const prisma = {
      $transaction: jest
        .fn()
        .mockImplementation((run: (client: typeof tx) => Promise<unknown>) => run(tx)),
    } as unknown as PrismaService;
    const service = new LessonsService(prisma, audit);

    const result = await service.recordVerifiedLessonPayment(
      'payment-id',
      '2500.00',
      'NGN',
      'provider-ref',
    );

    expect(result).toEqual({
      verified: true,
      bookingId: 'booking-id',
      status: BookingStatus.PENDING,
    });
    expect(bookingUpdateData?.status).toBe(BookingStatus.PENDING);
    expect(bookingUpdateData?.paymentStatus).toBe(PaymentStatus.SUCCESSFUL);
  });

  it("does not expose another student's booking", async () => {
    const prisma = {
      lessonBooking: { findFirst: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const service = new LessonsService(prisma, audit);
    await expect(service.getBookingForStudent('student-a', 'booking-b')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

function nextUtcSlot(): {
  startAt: Date;
  dayOfWeek: 'SUNDAY' | 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY';
} {
  const startAt = new Date();
  startAt.setUTCDate(startAt.getUTCDate() + 2);
  startAt.setUTCHours(13, 0, 0, 0);
  const days = [
    'SUNDAY',
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
    'SATURDAY',
  ] as const;
  return { startAt, dayOfWeek: days[startAt.getUTCDay()] };
}
