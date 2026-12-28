import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BookingStatus,
  DayOfWeek,
  LessonFormat,
  LessonStatus,
  PaymentPurpose,
  PaymentStatus,
  PaymentVerificationStatus,
  Prisma,
  TeacherVerificationStatus,
} from '@prisma/client';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Request } from 'express';
import { buildPaginationMeta, getPaginationSkip } from '../../common/utils/pagination';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CancelBookingDto,
  CreateBookingDto,
  CreateLessonDto,
  CreateLessonReviewDto,
  ListAdminLessonsDto,
  ListBookingsDto,
  ListLessonsDto,
  MeetingDetailsDto,
  ModerateLessonReviewDto,
  RescheduleBookingDto,
  TeacherBookingDecisionDto,
  UpdateLessonDto,
} from './dto/lesson.dto';

const publicLessonSelect = {
  id: true,
  title: true,
  slug: true,
  description: true,
  learningObjectives: true,
  deliveryMode: true,
  format: true,
  price: true,
  currency: true,
  durationMinutes: true,
  maxStudents: true,
  minimumNoticeMinutes: true,
  cancellationDeadlineHours: true,
  reschedulingDeadlineHours: true,
  requiresTeacherApproval: true,
  allowRescheduling: true,
  createdAt: true,
  subject: { select: { id: true, name: true, slug: true } },
  examinationTypes: {
    select: { examinationType: { select: { id: true, name: true, slug: true } } },
  },
  topics: { select: { topic: { select: { id: true, name: true, slug: true, subjectId: true } } } },
  teacherProfile: {
    select: {
      id: true,
      headline: true,
      bio: true,
      yearsOfExperience: true,
      qualifications: true,
      teachingLanguages: true,
      profilePhotoMediaId: true,
      user: { select: { firstName: true, lastName: true } },
    },
  },
  _count: { select: { reviews: { where: { isPublished: true } } } },
} satisfies Prisma.LessonSelect;

const teacherLessonSelect = {
  ...publicLessonSelect,
  status: true,
  updatedAt: true,
} satisfies Prisma.LessonSelect;

const bookingInclude = {
  lesson: {
    select: {
      id: true,
      title: true,
      format: true,
      deliveryMode: true,
      teacherProfileId: true,
      teacherProfile: {
        select: {
          id: true,
          userId: true,
          user: { select: { firstName: true, lastName: true } },
        },
      },
    },
  },
  student: { select: { id: true, firstName: true, lastName: true } },
  payment: {
    select: {
      id: true,
      reference: true,
      provider: true,
      providerReference: true,
      status: true,
      verificationStatus: true,
      amount: true,
      currency: true,
      initiatedAt: true,
      paidAt: true,
    },
  },
} satisfies Prisma.LessonBookingInclude;

const ACTIVE_BOOKING_STATUSES: BookingStatus[] = [BookingStatus.PENDING, BookingStatus.CONFIRMED];

@Injectable()
export class LessonsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listPublic(query: ListLessonsDto) {
    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      throw new BadRequestException('Minimum price cannot exceed maximum price');
    }
    const where: Prisma.LessonWhereInput = {
      status: LessonStatus.PUBLISHED,
      deletedAt: null,
      teacherProfile: { verificationStatus: TeacherVerificationStatus.VERIFIED },
      ...(query.subjectId ? { subjectId: query.subjectId } : {}),
      ...(query.examinationTypeId
        ? { examinationTypes: { some: { examinationTypeId: query.examinationTypeId } } }
        : {}),
      ...(query.topicId ? { topics: { some: { topicId: query.topicId } } } : {}),
      ...(query.teacherId ? { teacherProfileId: query.teacherId } : {}),
      ...(query.format ? { format: query.format } : {}),
      ...(query.minPrice !== undefined || query.maxPrice !== undefined
        ? {
            price: {
              ...(query.minPrice !== undefined ? { gte: new Prisma.Decimal(query.minPrice) } : {}),
              ...(query.maxPrice !== undefined ? { lte: new Prisma.Decimal(query.maxPrice) } : {}),
            },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(query.availabilityDay
        ? {
            teacherProfile: {
              verificationStatus: TeacherVerificationStatus.VERIFIED,
              availability: {
                some: {
                  isActive: true,
                  dayOfWeek: query.availabilityDay,
                  ...(query.availabilityStartMinute !== undefined
                    ? {
                        startMinute: { lte: query.availabilityStartMinute },
                        endMinute: { gte: query.availabilityStartMinute + 1 },
                      }
                    : {}),
                },
              },
            },
          }
        : {}),
    };
    const [total, data] = await Promise.all([
      this.prisma.lesson.count({ where }),
      this.prisma.lesson.findMany({
        where,
        select: publicLessonSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: getPaginationSkip(query.page, query.limit),
        take: query.limit,
      }),
    ]);
    return { data, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async getPublic(id: string) {
    const lesson = await this.prisma.lesson.findFirst({
      where: {
        id,
        status: LessonStatus.PUBLISHED,
        deletedAt: null,
        teacherProfile: { verificationStatus: TeacherVerificationStatus.VERIFIED },
      },
      select: publicLessonSelect,
    });
    if (!lesson) throw new NotFoundException('Published lesson not found');
    return lesson;
  }

  async createMine(userId: string, dto: CreateLessonDto, request: Request) {
    const teacher = await this.requireTeacherProfile(userId);
    await this.validateLessonTaxonomies(
      teacher.id,
      dto.subjectId,
      dto.examinationTypeIds,
      dto.topicIds,
    );
    this.validateFormat(dto.format, dto.maxStudents);
    const lesson = await this.prisma.$transaction(async (tx) => {
      const created = await tx.lesson.create({
        data: {
          teacherProfileId: teacher.id,
          subjectId: dto.subjectId,
          title: dto.title,
          slug: await this.uniqueSlug(dto.title, tx),
          description: dto.description,
          learningObjectives: dto.learningObjectives,
          deliveryMode: dto.deliveryMode,
          format: dto.format,
          price: new Prisma.Decimal(dto.price),
          currency: dto.currency,
          durationMinutes: dto.durationMinutes,
          maxStudents: dto.format === LessonFormat.GROUP ? (dto.maxStudents ?? 2) : 1,
          minimumNoticeMinutes: dto.minimumNoticeMinutes ?? 60,
          cancellationDeadlineHours: dto.cancellationDeadlineHours ?? 24,
          reschedulingDeadlineHours: dto.reschedulingDeadlineHours ?? 24,
          requiresTeacherApproval: dto.requiresTeacherApproval ?? true,
          allowRescheduling: dto.allowRescheduling ?? true,
        },
      });
      await this.replaceLessonAssociations(
        tx,
        created.id,
        dto.examinationTypeIds ?? [],
        dto.topicIds ?? [],
      );
      await this.audit.record(
        {
          actorId: userId,
          action: 'lesson.created',
          entityType: 'Lesson',
          entityId: created.id,
          request,
        },
        tx,
      );
      return created;
    });
    return this.getTeacherLesson(teacher.id, lesson.id);
  }

  async listMine(userId: string, query: ListLessonsDto) {
    const teacher = await this.requireTeacherProfile(userId);
    const where: Prisma.LessonWhereInput = { teacherProfileId: teacher.id, deletedAt: null };
    const [total, data] = await Promise.all([
      this.prisma.lesson.count({ where }),
      this.prisma.lesson.findMany({
        where,
        select: teacherLessonSelect,
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        skip: getPaginationSkip(query.page, query.limit),
        take: query.limit,
      }),
    ]);
    return { data, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async getTeacherLessonForUser(userId: string, lessonId: string) {
    const teacher = await this.requireTeacherProfile(userId);
    return this.getTeacherLesson(teacher.id, lessonId);
  }

  async updateMine(userId: string, lessonId: string, dto: UpdateLessonDto, request: Request) {
    const teacher = await this.requireTeacherProfile(userId);
    const existing = await this.requireOwnedLesson(teacher.id, lessonId);
    const subjectId = dto.subjectId ?? existing.subjectId;
    const examinationTypeIds = dto.examinationTypeIds ?? (await this.examinationTypeIds(lessonId));
    const topicIds = dto.topicIds ?? (await this.topicIds(lessonId));
    await this.validateLessonTaxonomies(teacher.id, subjectId, examinationTypeIds, topicIds);
    const nextFormat = dto.format ?? existing.format;
    const nextCapacity =
      dto.maxStudents ??
      (dto.format && dto.format !== existing.format
        ? nextFormat === LessonFormat.GROUP
          ? 2
          : 1
        : (existing.maxStudents ?? undefined));
    this.validateFormat(nextFormat, nextCapacity);
    if (await this.hasActiveBookings(lessonId)) {
      throw new ConflictException('Lesson details cannot change while active bookings exist');
    }
    const data: Prisma.LessonUpdateInput = {
      ...(dto.title !== undefined
        ? { title: dto.title, slug: await this.uniqueSlug(dto.title, this.prisma, lessonId) }
        : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.learningObjectives !== undefined
        ? { learningObjectives: dto.learningObjectives }
        : {}),
      ...(dto.subjectId !== undefined ? { subject: { connect: { id: dto.subjectId } } } : {}),
      ...(dto.deliveryMode !== undefined ? { deliveryMode: dto.deliveryMode } : {}),
      ...(dto.format !== undefined ? { format: dto.format } : {}),
      ...(dto.price !== undefined ? { price: new Prisma.Decimal(dto.price) } : {}),
      ...(dto.currency !== undefined ? { currency: dto.currency } : {}),
      ...(dto.durationMinutes !== undefined ? { durationMinutes: dto.durationMinutes } : {}),
      ...(dto.format !== undefined || dto.maxStudents !== undefined
        ? {
            maxStudents:
              (dto.format ?? existing.format) === LessonFormat.GROUP
                ? (dto.maxStudents ?? existing.maxStudents ?? 2)
                : 1,
          }
        : {}),
      ...(dto.minimumNoticeMinutes !== undefined
        ? { minimumNoticeMinutes: dto.minimumNoticeMinutes }
        : {}),
      ...(dto.cancellationDeadlineHours !== undefined
        ? { cancellationDeadlineHours: dto.cancellationDeadlineHours }
        : {}),
      ...(dto.reschedulingDeadlineHours !== undefined
        ? { reschedulingDeadlineHours: dto.reschedulingDeadlineHours }
        : {}),
      ...(dto.requiresTeacherApproval !== undefined
        ? { requiresTeacherApproval: dto.requiresTeacherApproval }
        : {}),
      ...(dto.allowRescheduling !== undefined ? { allowRescheduling: dto.allowRescheduling } : {}),
    };
    await this.prisma.$transaction(async (tx) => {
      await tx.lesson.update({ where: { id: lessonId }, data });
      if (dto.examinationTypeIds !== undefined || dto.topicIds !== undefined) {
        await this.replaceLessonAssociations(tx, lessonId, examinationTypeIds, topicIds);
      }
      await this.audit.record(
        {
          actorId: userId,
          action: 'lesson.updated',
          entityType: 'Lesson',
          entityId: lessonId,
          request,
        },
        tx,
      );
    });
    return this.getTeacherLesson(teacher.id, lessonId);
  }

  async publishMine(userId: string, lessonId: string, request: Request, publish: boolean) {
    const teacher = await this.requireTeacherProfile(userId);
    const lesson = await this.requireOwnedLesson(teacher.id, lessonId);
    if (publish) {
      if (teacher.verificationStatus !== TeacherVerificationStatus.VERIFIED) {
        throw new ForbiddenException('Only verified teachers can publish lesson offerings');
      }
      if (
        !(await this.prisma.teacherAvailability.count({
          where: { teacherProfileId: teacher.id, isActive: true },
        }))
      ) {
        throw new BadRequestException(
          'Add at least one active availability slot before publishing',
        );
      }
      if (lesson.deliveryMode !== 'ONLINE') {
        throw new BadRequestException(
          'This booking system currently supports online lesson bookings only',
        );
      }
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.lesson.update({
        where: { id: lessonId },
        data: { status: publish ? LessonStatus.PUBLISHED : LessonStatus.DRAFT },
      });
      await this.audit.record(
        {
          actorId: userId,
          action: publish ? 'lesson.published' : 'lesson.unpublished',
          entityType: 'Lesson',
          entityId: lessonId,
          request,
        },
        tx,
      );
    });
    return this.getTeacherLesson(teacher.id, lessonId);
  }

  async deleteMine(userId: string, lessonId: string, request: Request) {
    const teacher = await this.requireTeacherProfile(userId);
    await this.requireOwnedLesson(teacher.id, lessonId);
    if (await this.hasActiveBookings(lessonId))
      throw new ConflictException('Cancel or complete active bookings before deleting this lesson');
    await this.prisma.$transaction(async (tx) => {
      await tx.lesson.update({
        where: { id: lessonId },
        data: { status: LessonStatus.ARCHIVED, deletedAt: new Date() },
      });
      await this.audit.record(
        {
          actorId: userId,
          action: 'lesson.archived',
          entityType: 'Lesson',
          entityId: lessonId,
          request,
        },
        tx,
      );
    });
    return { id: lessonId, status: LessonStatus.ARCHIVED };
  }

  async listAdmin(query: ListAdminLessonsDto) {
    const where: Prisma.LessonWhereInput = {
      ...(query.status === LessonStatus.ARCHIVED
        ? { deletedAt: { not: null } }
        : query.status
          ? { deletedAt: null }
          : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.subjectId ? { subjectId: query.subjectId } : {}),
      ...(query.teacherId ? { teacherProfileId: query.teacherId } : {}),
      ...(query.format ? { format: query.format } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [total, data] = await Promise.all([
      this.prisma.lesson.count({ where }),
      this.prisma.lesson.findMany({
        where,
        select: teacherLessonSelect,
        orderBy: { updatedAt: 'desc' },
        skip: getPaginationSkip(query.page, query.limit),
        take: query.limit,
      }),
    ]);
    return { data, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async adminSetStatus(adminId: string, lessonId: string, status: LessonStatus, request: Request) {
    const lesson = await this.prisma.lesson.findFirst({ where: { id: lessonId, deletedAt: null } });
    if (!lesson) throw new NotFoundException('Lesson not found');
    if (status === LessonStatus.PUBLISHED) {
      const teacher = await this.prisma.teacherProfile.findUnique({
        where: { id: lesson.teacherProfileId },
        select: { verificationStatus: true },
      });
      if (teacher?.verificationStatus !== TeacherVerificationStatus.VERIFIED)
        throw new ConflictException('Unverified teachers cannot have published lessons');
      if (
        !(await this.prisma.teacherAvailability.count({
          where: { teacherProfileId: lesson.teacherProfileId, isActive: true },
        }))
      )
        throw new ConflictException('A published lesson requires active teacher availability');
      if (lesson.deliveryMode !== 'ONLINE')
        throw new ConflictException('Only online lessons can be published for booking');
      if (
        !(await this.prisma.teacherAvailability.count({
          where: { teacherProfileId: lesson.teacherProfileId, isActive: true },
        }))
      )
        throw new ConflictException('A published lesson requires active teacher availability');
      if (lesson.deliveryMode !== 'ONLINE')
        throw new ConflictException('Only online lessons can be published for booking');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.lesson.update({
        where: { id: lessonId },
        data: {
          status,
          deletedAt: status === LessonStatus.ARCHIVED ? new Date() : null,
        },
      });
      await this.audit.record(
        {
          actorId: adminId,
          action: 'lesson.admin_status_changed',
          entityType: 'Lesson',
          entityId: lessonId,
          metadata: { status },
          request,
        },
        tx,
      );
    });
    return { id: lessonId, status };
  }

  async createBooking(
    studentId: string,
    dto: CreateBookingDto,
    key: string | undefined,
    request: Request,
  ) {
    if (!key?.trim() || key.length > 200)
      throw new BadRequestException('A valid Idempotency-Key header is required');
    const idempotencyKey = createHash('sha256').update(`${studentId}:${key.trim()}`).digest('hex');
    const existingByKey = await this.prisma.lessonBooking.findUnique({
      where: { idempotencyKey },
      include: bookingInclude,
    });
    if (existingByKey) {
      if (existingByKey.studentId !== studentId)
        throw new ConflictException('Idempotency key has already been used');
      return this.toBooking(existingByKey, 'student');
    }
    const offer = await this.prisma.lesson.findFirst({
      where: {
        id: dto.lessonId,
        status: LessonStatus.PUBLISHED,
        deletedAt: null,
        teacherProfile: { verificationStatus: TeacherVerificationStatus.VERIFIED },
      },
      select: {
        id: true,
        teacherProfileId: true,
        format: true,
        price: true,
        currency: true,
        durationMinutes: true,
        maxStudents: true,
        minimumNoticeMinutes: true,
        requiresTeacherApproval: true,
      },
    });
    if (!offer) throw new NotFoundException('Published lesson not found');
    const requestedStart = new Date(dto.scheduledStartAt);
    if (Number.isNaN(requestedStart.getTime()))
      throw new BadRequestException('Invalid lesson start time');
    const requestedEnd = new Date(requestedStart.getTime() + offer.durationMinutes * 60_000);
    const now = new Date();
    if (requestedStart.getTime() < now.getTime() + offer.minimumNoticeMinutes * 60_000)
      throw new BadRequestException('Booking does not meet the minimum notice period');
    let createdId: string;
    try {
      createdId = await this.prisma.$transaction(async (tx) => {
        await this.lockTeacherSchedule(tx, offer.teacherProfileId);
        const sameRequest = await tx.lessonBooking.findUnique({
          where: { idempotencyKey },
          select: { id: true, studentId: true },
        });
        if (sameRequest) {
          if (sameRequest.studentId !== studentId)
            throw new ConflictException('Idempotency key has already been used');
          return sameRequest.id;
        }
        const dup = await tx.lessonBooking.findFirst({
          where: {
            lessonId: offer.id,
            studentId,
            scheduledStartAt: requestedStart,
            OR: [
              { status: { in: ACTIVE_BOOKING_STATUSES } },
              { status: BookingStatus.PENDING_PAYMENT, paymentExpiresAt: { gt: new Date() } },
            ],
          },
          select: { id: true },
        });
        if (dup) throw new ConflictException('You already have a booking for this lesson time');
        await this.assertAvailable(
          tx,
          offer.teacherProfileId,
          offer.id,
          offer.durationMinutes,
          requestedStart,
          requestedEnd,
          offer.format,
          offer.maxStudents,
        );
        const isPaid = Number(offer.price) > 0;
        const booking = await tx.lessonBooking.create({
          data: {
            lessonId: offer.id,
            studentId,
            scheduledStartAt: requestedStart,
            scheduledEndAt: requestedEnd,
            status: isPaid
              ? BookingStatus.PENDING_PAYMENT
              : offer.requiresTeacherApproval
                ? BookingStatus.PENDING
                : BookingStatus.CONFIRMED,
            paymentStatus: isPaid ? PaymentStatus.PENDING : PaymentStatus.NOT_REQUIRED,
            idempotencyKey,
            ...(isPaid ? { paymentExpiresAt: new Date(now.getTime() + 20 * 60_000) } : {}),
            priceSnapshot: offer.price,
            currency: offer.currency,
            studentNotes: dto.studentNotes,
          },
        });
        if (isPaid) {
          await tx.payment.create({
            data: {
              reference: `LESSON-${randomBytes(12).toString('hex').toUpperCase()}`,
              userId: studentId,
              lessonBookingId: booking.id,
              provider: 'MANUAL',
              purpose: PaymentPurpose.LESSON_BOOKING,
              amount: offer.price,
              currency: offer.currency,
              status: PaymentStatus.PENDING,
              verificationStatus: PaymentVerificationStatus.PENDING,
              idempotencyKey: `lesson-booking:${idempotencyKey}`,
              metadata: { integrationState: 'awaiting_provider_configuration' },
            },
          });
        }
        await this.audit.record(
          {
            actorId: studentId,
            action: 'lesson.booking_created',
            entityType: 'LessonBooking',
            entityId: booking.id,
            metadata: { lessonId: offer.id, paid: isPaid },
            request,
          },
          tx,
        );
        return booking.id;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const replay = await this.prisma.lessonBooking.findUnique({
          where: { idempotencyKey },
          select: { id: true, studentId: true },
        });
        if (replay?.studentId === studentId) return this.getBookingForStudent(studentId, replay.id);
        throw new ConflictException('This booking request conflicts with an existing booking');
      }
      throw error;
    }
    return this.getBookingForStudent(studentId, createdId);
  }

  async listStudentBookings(studentId: string, query: ListBookingsDto) {
    const now = new Date();
    const where: Prisma.LessonBookingWhereInput = {
      studentId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.period === 'UPCOMING' ? { scheduledEndAt: { gte: now } } : {}),
      ...(query.period === 'PREVIOUS' ? { scheduledEndAt: { lt: now } } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.lessonBooking.count({ where }),
      this.prisma.lessonBooking.findMany({
        where,
        include: bookingInclude,
        orderBy: { scheduledStartAt: 'desc' },
        skip: getPaginationSkip(query.page, query.limit),
        take: query.limit,
      }),
    ]);
    return {
      data: rows.map((row) => this.toBooking(row, 'student')),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async listTeacherBookings(userId: string, query: ListBookingsDto) {
    const teacher = await this.requireTeacherProfile(userId);
    const where: Prisma.LessonBookingWhereInput = {
      lesson: { teacherProfileId: teacher.id },
      ...(query.status ? { status: query.status } : {}),
      ...(query.period === 'UPCOMING' ? { scheduledEndAt: { gte: new Date() } } : {}),
      ...(query.period === 'PREVIOUS' ? { scheduledEndAt: { lt: new Date() } } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.lessonBooking.count({ where }),
      this.prisma.lessonBooking.findMany({
        where,
        include: bookingInclude,
        orderBy: { scheduledStartAt: 'asc' },
        skip: getPaginationSkip(query.page, query.limit),
        take: query.limit,
      }),
    ]);
    return {
      data: rows.map((row) => this.toBooking(row, 'teacher')),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getBookingForStudent(studentId: string, bookingId: string) {
    const booking = await this.prisma.lessonBooking.findFirst({
      where: { id: bookingId, studentId },
      include: bookingInclude,
    });
    if (!booking) throw new NotFoundException('Booking not found');
    return this.toBooking(booking, 'student');
  }

  async cancelStudentBooking(
    studentId: string,
    bookingId: string,
    dto: CancelBookingDto,
    request: Request,
  ) {
    const booking = await this.prisma.lessonBooking.findFirst({
      where: { id: bookingId, studentId },
      include: { lesson: true },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (
      !(
        [
          BookingStatus.PENDING,
          BookingStatus.CONFIRMED,
          BookingStatus.PENDING_PAYMENT,
        ] as BookingStatus[]
      ).includes(booking.status)
    )
      throw new ConflictException('This booking can no longer be cancelled');
    if (
      booking.scheduledStartAt.getTime() <= Date.now() ||
      booking.scheduledStartAt.getTime() - Date.now() <
        booking.lesson.cancellationDeadlineHours * 3_600_000
    )
      throw new ConflictException('The cancellation deadline has passed');
    await this.prisma.$transaction(async (tx) => {
      await tx.lessonBooking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.CANCELLED,
          cancelledAt: new Date(),
          cancellationReason: dto.reason ?? null,
        },
      });
      if (booking.status === BookingStatus.PENDING_PAYMENT) {
        await tx.payment.updateMany({
          where: { lessonBookingId: bookingId, status: PaymentStatus.PENDING },
          data: {
            status: PaymentStatus.CANCELLED,
            failedAt: new Date(),
            failureReason: 'Booking cancelled before payment verification',
          },
        });
      }
      await this.audit.record(
        {
          actorId: studentId,
          action: 'lesson.booking_cancelled_by_student',
          entityType: 'LessonBooking',
          entityId: bookingId,
          metadata: { reason: dto.reason ?? null },
          request,
        },
        tx,
      );
    });
    return this.getBookingForStudent(studentId, bookingId);
  }

  async rescheduleStudentBooking(
    studentId: string,
    bookingId: string,
    dto: RescheduleBookingDto,
    request: Request,
  ) {
    const booking = await this.prisma.lessonBooking.findFirst({
      where: { id: bookingId, studentId },
      include: { lesson: true },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.status !== BookingStatus.CONFIRMED || !booking.lesson.allowRescheduling)
      throw new ConflictException('This booking cannot be rescheduled');
    if (
      booking.scheduledStartAt.getTime() - Date.now() <
      booking.lesson.reschedulingDeadlineHours * 3_600_000
    )
      throw new ConflictException('The rescheduling deadline has passed');
    const start = new Date(dto.scheduledStartAt);
    if (
      Number.isNaN(start.getTime()) ||
      start.getTime() <= Date.now() + booking.lesson.minimumNoticeMinutes * 60_000
    )
      throw new BadRequestException('The new time does not meet minimum booking notice');
    const end = new Date(start.getTime() + booking.lesson.durationMinutes * 60_000);
    await this.prisma.$transaction(async (tx) => {
      await this.lockTeacherSchedule(tx, booking.lesson.teacherProfileId);
      const current = await tx.lessonBooking.findFirst({
        where: { id: bookingId, studentId },
        select: { status: true, scheduledStartAt: true },
      });
      if (!current || current.status !== BookingStatus.CONFIRMED)
        throw new ConflictException('Booking state changed; refresh before rescheduling');
      if (
        current.scheduledStartAt.getTime() <= Date.now() ||
        current.scheduledStartAt.getTime() - Date.now() <
          booking.lesson.reschedulingDeadlineHours * 3_600_000
      )
        throw new ConflictException('The rescheduling deadline has passed');
      await this.assertAvailable(
        tx,
        booking.lesson.teacherProfileId,
        booking.lessonId,
        booking.lesson.durationMinutes,
        start,
        end,
        booking.lesson.format,
        booking.lesson.maxStudents,
        bookingId,
      );
      await tx.lessonBooking.update({
        where: { id: bookingId },
        data: {
          rescheduledFromAt: current.scheduledStartAt,
          scheduledStartAt: start,
          scheduledEndAt: end,
        },
      });
      await this.audit.record(
        {
          actorId: studentId,
          action: 'lesson.booking_rescheduled',
          entityType: 'LessonBooking',
          entityId: bookingId,
          metadata: {
            oldStartAt: current.scheduledStartAt.toISOString(),
            newStartAt: start.toISOString(),
          },
          request,
        },
        tx,
      );
    });
    return this.getBookingForStudent(studentId, bookingId);
  }

  async teacherDecision(
    userId: string,
    bookingId: string,
    dto: TeacherBookingDecisionDto,
    request: Request,
  ) {
    const teacher = await this.requireTeacherProfile(userId);
    const booking = await this.prisma.lessonBooking.findFirst({
      where: { id: bookingId, lesson: { teacherProfileId: teacher.id } },
      include: { lesson: true },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.status !== BookingStatus.PENDING)
      throw new ConflictException('Only pending bookings can be accepted or rejected');
    if (dto.action === 'ACCEPT' && booking.paymentStatus === PaymentStatus.PENDING)
      throw new ConflictException('Payment must be verified before confirming a paid booking');
    const status = dto.action === 'ACCEPT' ? BookingStatus.CONFIRMED : BookingStatus.REJECTED;
    await this.prisma.$transaction(async (tx) => {
      await this.lockTeacherSchedule(tx, teacher.id);
      const current = await tx.lessonBooking.findFirst({
        where: { id: bookingId, lesson: { teacherProfileId: teacher.id } },
        select: { status: true, paymentStatus: true, scheduledStartAt: true, scheduledEndAt: true },
      });
      if (!current || current.status !== BookingStatus.PENDING)
        throw new ConflictException('Booking state changed; refresh before deciding');
      if (status === BookingStatus.CONFIRMED && current.paymentStatus === PaymentStatus.PENDING)
        throw new ConflictException('Payment must be verified before confirming a paid booking');
      if (status === BookingStatus.CONFIRMED)
        await this.assertAvailable(
          tx,
          teacher.id,
          booking.lessonId,
          booking.lesson.durationMinutes,
          current.scheduledStartAt,
          current.scheduledEndAt,
          booking.lesson.format,
          booking.lesson.maxStudents,
          bookingId,
        );
      await tx.lessonBooking.update({
        where: { id: bookingId },
        data: {
          status,
          ...(status === BookingStatus.REJECTED
            ? { cancellationReason: dto.reason ?? 'Rejected by teacher' }
            : {}),
        },
      });
      await this.audit.record(
        {
          actorId: userId,
          action:
            status === BookingStatus.CONFIRMED
              ? 'lesson.booking_accepted'
              : 'lesson.booking_rejected',
          entityType: 'LessonBooking',
          entityId: bookingId,
          metadata: { reason: dto.reason ?? null },
          request,
        },
        tx,
      );
    });
    return this.getTeacherBooking(userId, bookingId);
  }

  async completeBooking(userId: string, bookingId: string, request: Request) {
    const teacher = await this.requireTeacherProfile(userId);
    const booking = await this.prisma.lessonBooking.findFirst({
      where: { id: bookingId, lesson: { teacherProfileId: teacher.id } },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.status !== BookingStatus.CONFIRMED || booking.scheduledEndAt > new Date())
      throw new ConflictException('Only finished confirmed lessons can be marked completed');
    await this.prisma.$transaction(async (tx) => {
      await tx.lessonBooking.update({
        where: { id: bookingId },
        data: { status: BookingStatus.COMPLETED, completedAt: new Date() },
      });
      await this.audit.record(
        {
          actorId: userId,
          action: 'lesson.booking_completed',
          entityType: 'LessonBooking',
          entityId: bookingId,
          request,
        },
        tx,
      );
    });
    return this.getTeacherBooking(userId, bookingId);
  }

  async cancelTeacherBooking(
    userId: string,
    bookingId: string,
    dto: CancelBookingDto,
    request: Request,
  ) {
    const teacher = await this.requireTeacherProfile(userId);
    const booking = await this.prisma.lessonBooking.findFirst({
      where: { id: bookingId, lesson: { teacherProfileId: teacher.id } },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (
      !(
        [
          BookingStatus.PENDING,
          BookingStatus.CONFIRMED,
          BookingStatus.PENDING_PAYMENT,
        ] as BookingStatus[]
      ).includes(booking.status)
    )
      throw new ConflictException('This booking can no longer be cancelled');
    await this.prisma.$transaction(async (tx) => {
      await tx.lessonBooking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.CANCELLED,
          cancelledAt: new Date(),
          cancellationReason: dto.reason ?? 'Cancelled by teacher',
        },
      });
      if (booking.status === BookingStatus.PENDING_PAYMENT)
        await tx.payment.updateMany({
          where: { lessonBookingId: bookingId, status: PaymentStatus.PENDING },
          data: {
            status: PaymentStatus.CANCELLED,
            failedAt: new Date(),
            failureReason: 'Booking cancelled before payment verification',
          },
        });
      await this.audit.record(
        {
          actorId: userId,
          action: 'lesson.booking_cancelled_by_teacher',
          entityType: 'LessonBooking',
          entityId: bookingId,
          metadata: { reason: dto.reason ?? null },
          request,
        },
        tx,
      );
    });
    return this.getTeacherBooking(userId, bookingId);
  }

  async setMeetingDetails(
    userId: string,
    bookingId: string,
    dto: MeetingDetailsDto,
    request: Request,
  ) {
    const teacher = await this.requireTeacherProfile(userId);
    const booking = await this.prisma.lessonBooking.findFirst({
      where: { id: bookingId, lesson: { teacherProfileId: teacher.id } },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (
      !([BookingStatus.PENDING, BookingStatus.CONFIRMED] as BookingStatus[]).includes(
        booking.status,
      )
    )
      throw new ConflictException('Meeting details can only be set for active bookings');
    let parsed: URL;
    try {
      parsed = new URL(dto.meetingUrl);
    } catch {
      throw new BadRequestException('Meeting URL must be valid');
    }
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password)
      throw new BadRequestException(
        'Meeting URL must be a secure HTTPS URL without embedded credentials',
      );
    await this.prisma.$transaction(async (tx) => {
      await tx.lessonBooking.update({
        where: { id: bookingId },
        data: { meetingUrl: dto.meetingUrl, meetingPasscode: dto.meetingPasscode ?? null },
      });
      await this.audit.record(
        {
          actorId: userId,
          action: 'lesson.booking_meeting_updated',
          entityType: 'LessonBooking',
          entityId: bookingId,
          request,
        },
        tx,
      );
    });
    return this.getTeacherBooking(userId, bookingId);
  }

  async getTeacherBooking(userId: string, bookingId: string) {
    const teacher = await this.requireTeacherProfile(userId);
    const booking = await this.prisma.lessonBooking.findFirst({
      where: { id: bookingId, lesson: { teacherProfileId: teacher.id } },
      include: bookingInclude,
    });
    if (!booking) throw new NotFoundException('Booking not found');
    return this.toBooking(booking, 'teacher');
  }

  async listReviews(lessonId: string, page = 1, limit = 20) {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, status: LessonStatus.PUBLISHED, deletedAt: null },
      select: { id: true },
    });
    if (!lesson) throw new NotFoundException('Published lesson not found');
    const where = { lessonId, isPublished: true };
    const [total, data] = await Promise.all([
      this.prisma.lessonReview.count({ where }),
      this.prisma.lessonReview.findMany({
        where,
        select: {
          id: true,
          rating: true,
          comment: true,
          teacherReply: true,
          repliedAt: true,
          createdAt: true,
          student: { select: { firstName: true, lastName: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: getPaginationSkip(page, limit),
        take: limit,
      }),
    ]);
    return { data, meta: buildPaginationMeta(page, limit, total) };
  }

  async createReview(
    studentId: string,
    lessonId: string,
    dto: CreateLessonReviewDto,
    request: Request,
  ) {
    const booking = await this.prisma.lessonBooking.findFirst({
      where: { id: dto.bookingId, lessonId, studentId, status: BookingStatus.COMPLETED },
      select: { id: true },
    });
    if (!booking)
      throw new ForbiddenException('A completed booking for this lesson is required to review it');
    try {
      const review = await this.prisma.$transaction(async (tx) => {
        const created = await tx.lessonReview.create({
          data: {
            bookingId: booking.id,
            lessonId,
            studentId,
            rating: dto.rating,
            comment: dto.comment ?? null,
          },
        });
        await this.audit.record(
          {
            actorId: studentId,
            action: 'lesson.review_submitted',
            entityType: 'LessonReview',
            entityId: created.id,
            request,
          },
          tx,
        );
        return created;
      });
      return review;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        throw new ConflictException('This booking already has a review');
      throw error;
    }
  }

  async moderateReview(
    adminId: string,
    lessonId: string,
    reviewId: string,
    dto: ModerateLessonReviewDto,
    request: Request,
  ) {
    const existing = await this.prisma.lessonReview.findFirst({
      where: { id: reviewId, lessonId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Review not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.lessonReview.update({
        where: { id: reviewId },
        data: {
          isPublished: dto.isPublished,
          moderatedById: adminId,
          moderatedAt: new Date(),
          moderationNotes: dto.notes ?? null,
        },
      });
      await this.audit.record(
        {
          actorId: adminId,
          action: dto.isPublished ? 'lesson.review_published' : 'lesson.review_hidden',
          entityType: 'LessonReview',
          entityId: reviewId,
          request,
        },
        tx,
      );
    });
    return this.prisma.lessonReview.findUnique({ where: { id: reviewId } });
  }

  /** Called only by a trusted server-side payment adapter after provider verification. */
  async recordVerifiedLessonPayment(
    paymentId: string,
    amount: string | number,
    currency: string,
    providerReference: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findFirst({
        where: { id: paymentId, purpose: PaymentPurpose.LESSON_BOOKING },
        include: { lessonBooking: { include: { lesson: true } } },
      });
      if (!payment?.lessonBooking) throw new NotFoundException('Lesson payment not found');
      if (payment.status === PaymentStatus.REFUNDED)
        return { verified: true, bookingId: payment.lessonBookingId, refunded: true };
      if (
        payment.status === PaymentStatus.SUCCESSFUL &&
        payment.verificationStatus === PaymentVerificationStatus.VERIFIED
      )
        return {
          verified: true,
          bookingId: payment.lessonBookingId,
          ...(payment.lessonBooking.status === BookingStatus.CANCELLED
            ? { needsRefund: true }
            : { status: payment.lessonBooking.status }),
        };
      const matches =
        new Prisma.Decimal(amount).equals(payment.amount) &&
        currency.toUpperCase() === payment.currency.toUpperCase();
      if (!matches) {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentStatus.FAILED,
            verificationStatus: PaymentVerificationStatus.MISMATCH,
            failedAt: new Date(),
            failureReason: 'Verified amount or currency did not match booking',
          },
        });
        await tx.lessonBooking.updateMany({
          where: { id: payment.lessonBooking.id, status: BookingStatus.PENDING_PAYMENT },
          data: {
            status: BookingStatus.CANCELLED,
            paymentStatus: PaymentStatus.FAILED,
            cancelledAt: new Date(),
            cancellationReason: 'Payment verification failed',
          },
        });
        return { verified: false, bookingId: payment.lessonBookingId };
      }
      const booking = payment.lessonBooking;
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.SUCCESSFUL,
          verificationStatus: PaymentVerificationStatus.VERIFIED,
          verifiedAt: new Date(),
          verifiedAmount: new Prisma.Decimal(amount),
          verifiedCurrency: currency.toUpperCase(),
          providerReference,
          paidAt: new Date(),
        },
      });
      if (
        booking.status !== BookingStatus.PENDING_PAYMENT ||
        (booking.paymentExpiresAt && booking.paymentExpiresAt <= new Date())
      ) {
        if (booking.status === BookingStatus.PENDING_PAYMENT) {
          await tx.lessonBooking.update({
            where: { id: booking.id },
            data: {
              status: BookingStatus.CANCELLED,
              paymentStatus: PaymentStatus.SUCCESSFUL,
              cancelledAt: new Date(),
              cancellationReason: 'Payment was verified after its booking hold expired',
            },
          });
        }
        return { verified: true, bookingId: booking.id, needsRefund: true };
      }
      const status = booking.lesson.requiresTeacherApproval
        ? BookingStatus.PENDING
        : BookingStatus.CONFIRMED;
      await tx.lessonBooking.update({
        where: { id: booking.id },
        data: { paymentStatus: PaymentStatus.SUCCESSFUL, status, paymentExpiresAt: null },
      });
      return { verified: true, bookingId: booking.id, status };
    });
  }

  /** Trusted payment adapter hook for terminal payment failure or expiry. */
  async recordFailedLessonPayment(paymentId: string, reason: string) {
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findFirst({
        where: { id: paymentId, purpose: PaymentPurpose.LESSON_BOOKING },
        select: { id: true, lessonBookingId: true, status: true },
      });
      if (!payment) throw new NotFoundException('Lesson payment not found');
      if (payment.status === PaymentStatus.SUCCESSFUL)
        throw new ConflictException('A successful payment cannot be marked failed');
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.FAILED,
          verificationStatus: PaymentVerificationStatus.FAILED,
          failedAt: new Date(),
          failureReason: reason.slice(0, 500),
        },
      });
      if (payment.lessonBookingId)
        await tx.lessonBooking.updateMany({
          where: { id: payment.lessonBookingId, status: BookingStatus.PENDING_PAYMENT },
          data: {
            status: BookingStatus.CANCELLED,
            paymentStatus: PaymentStatus.FAILED,
            cancelledAt: new Date(),
            cancellationReason: 'Payment was not completed',
          },
        });
      return { paymentId, status: PaymentStatus.FAILED };
    });
  }

  /** Called only after a trusted payment provider confirms that a lesson refund settled. */
  async recordRefundedLessonPayment(paymentId: string, providerReference: string) {
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findFirst({
        where: { id: paymentId, purpose: PaymentPurpose.LESSON_BOOKING },
        select: { id: true, lessonBookingId: true, status: true, metadata: true },
      });
      if (!payment) throw new NotFoundException('Lesson payment not found');
      if (payment.status === PaymentStatus.REFUNDED)
        return { paymentId, status: PaymentStatus.REFUNDED };
      if (payment.status !== PaymentStatus.SUCCESSFUL)
        throw new ConflictException('Only a successful lesson payment can be refunded');
      const priorMetadata =
        payment.metadata && typeof payment.metadata === 'object' && !Array.isArray(payment.metadata)
          ? payment.metadata
          : {};
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.REFUNDED,
          metadata: {
            ...priorMetadata,
            refundReference: providerReference,
            refundConfirmedAt: new Date().toISOString(),
          },
        },
      });
      if (payment.lessonBookingId)
        await tx.lessonBooking.update({
          where: { id: payment.lessonBookingId },
          data: { status: BookingStatus.REFUNDED, paymentStatus: PaymentStatus.REFUNDED },
        });
      return { paymentId, status: PaymentStatus.REFUNDED };
    });
  }

  private async assertAvailable(
    tx: Prisma.TransactionClient,
    teacherProfileId: string,
    lessonId: string,
    durationMinutes: number,
    start: Date,
    end: Date,
    format: LessonFormat,
    maxStudents: number | null,
    excludeBookingId?: string,
  ) {
    if (end.getTime() - start.getTime() !== durationMinutes * 60_000)
      throw new BadRequestException('Booking duration does not match the lesson');
    const availability = await tx.teacherAvailability.findMany({
      where: { teacherProfileId, isActive: true },
    });
    if (
      !availability.some((slot) =>
        this.fitsWeeklyAvailability(
          start,
          end,
          slot.dayOfWeek,
          slot.startMinute,
          slot.endMinute,
          slot.timezone,
        ),
      )
    ) {
      throw new BadRequestException(
        'Requested time is outside the teacher availability in the teacher timezone',
      );
    }
    const sharedSlots = await tx.lessonBooking.count({
      where: {
        lessonId,
        scheduledStartAt: start,
        ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
        OR: [
          { status: { in: ACTIVE_BOOKING_STATUSES } },
          { status: BookingStatus.PENDING_PAYMENT, paymentExpiresAt: { gt: new Date() } },
        ],
      },
    });
    if (format === LessonFormat.GROUP) {
      if (sharedSlots >= (maxStudents ?? 1))
        throw new ConflictException('This group lesson is full');
    } else if (sharedSlots > 0) {
      throw new ConflictException('This one-to-one lesson slot is already booked');
    }
    const overlap = await tx.lessonBooking.findFirst({
      where: {
        lesson: { teacherProfileId },
        ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
        scheduledStartAt: { lt: end },
        scheduledEndAt: { gt: start },
        OR: [
          { status: { in: ACTIVE_BOOKING_STATUSES } },
          { status: BookingStatus.PENDING_PAYMENT, paymentExpiresAt: { gt: new Date() } },
        ],
        ...(format === LessonFormat.GROUP ? { NOT: { lessonId, scheduledStartAt: start } } : {}),
      },
      select: { id: true },
    });
    if (overlap) throw new ConflictException('Teacher already has an overlapping booking');
  }

  private fitsWeeklyAvailability(
    start: Date,
    end: Date,
    day: DayOfWeek,
    from: number,
    to: number,
    timezone: string,
  ): boolean {
    try {
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        weekday: 'long',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      });
      const getParts = (date: Date) =>
        Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));
      const a = getParts(start);
      const b = getParts(new Date(end.getTime() - 1));
      const weekday = a.weekday?.toUpperCase() as DayOfWeek;
      const startMinute = Number(a.hour) * 60 + Number(a.minute);
      const endMinute = Number(b.hour) * 60 + Number(b.minute) + 1;
      return weekday === day && b.weekday === a.weekday && startMinute >= from && endMinute <= to;
    } catch {
      throw new BadRequestException('Teacher availability contains an invalid timezone');
    }
  }

  private lockTeacherSchedule(tx: Prisma.TransactionClient, teacherProfileId: string) {
    return tx.$executeRaw(
      Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${teacherProfileId}, 0))`,
    );
  }

  private async requireTeacherProfile(userId: string) {
    const profile = await this.prisma.teacherProfile.findUnique({
      where: { userId },
      select: { id: true, userId: true, verificationStatus: true },
    });
    if (!profile) throw new NotFoundException('Teacher profile not found');
    return profile;
  }

  private async requireOwnedLesson(teacherProfileId: string, lessonId: string) {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, teacherProfileId, deletedAt: null },
    });
    if (!lesson) throw new NotFoundException('Lesson not found');
    return lesson;
  }

  private async getTeacherLesson(teacherProfileId: string, lessonId: string) {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, teacherProfileId },
      select: teacherLessonSelect,
    });
    if (!lesson) throw new NotFoundException('Lesson not found');
    return lesson;
  }

  private async validateLessonTaxonomies(
    teacherProfileId: string,
    subjectId: string,
    examinationTypeIds?: string[],
    topicIds?: string[],
  ) {
    const subject = await this.prisma.teacherSubject.findUnique({
      where: { teacherProfileId_subjectId: { teacherProfileId, subjectId } },
      select: { id: true },
    });
    if (!subject)
      throw new BadRequestException('Selected subject is not associated with this teacher');
    if (examinationTypeIds?.length) {
      const count = await this.prisma.teacherExaminationType.count({
        where: { teacherProfileId, examinationTypeId: { in: examinationTypeIds } },
      });
      if (count !== new Set(examinationTypeIds).size)
        throw new BadRequestException(
          'One or more examination types are not associated with this teacher',
        );
      const mappedCount = await this.prisma.examinationTypeSubject.count({
        where: { subjectId, examinationTypeId: { in: examinationTypeIds } },
      });
      if (mappedCount !== new Set(examinationTypeIds).size)
        throw new BadRequestException(
          'One or more examination types are not mapped to the selected subject',
        );
    }
    if (topicIds?.length) {
      const count = await this.prisma.topic.count({ where: { id: { in: topicIds }, subjectId } });
      if (count !== new Set(topicIds).size)
        throw new BadRequestException('One or more topics do not belong to the selected subject');
    }
  }

  private async replaceLessonAssociations(
    tx: Prisma.TransactionClient,
    lessonId: string,
    examinationTypeIds: string[],
    topicIds: string[],
  ) {
    await tx.lessonExaminationType.deleteMany({ where: { lessonId } });
    await tx.lessonTopic.deleteMany({ where: { lessonId } });
    if (examinationTypeIds.length)
      await tx.lessonExaminationType.createMany({
        data: examinationTypeIds.map((examinationTypeId) => ({ lessonId, examinationTypeId })),
      });
    if (topicIds.length)
      await tx.lessonTopic.createMany({ data: topicIds.map((topicId) => ({ lessonId, topicId })) });
  }

  private async examinationTypeIds(lessonId: string) {
    const rows = await this.prisma.lessonExaminationType.findMany({
      where: { lessonId },
      select: { examinationTypeId: true },
    });
    return rows.map((row) => row.examinationTypeId);
  }

  private async topicIds(lessonId: string) {
    const rows = await this.prisma.lessonTopic.findMany({
      where: { lessonId },
      select: { topicId: true },
    });
    return rows.map((row) => row.topicId);
  }

  private async uniqueSlug(
    title: string,
    database: PrismaService | Prisma.TransactionClient,
    exceptId?: string,
  ) {
    const base =
      title
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 110) || 'lesson';
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const slug = `${base}-${randomBytes(4).toString('hex')}`;
      const found = await database.lesson.findFirst({
        where: { slug, ...(exceptId ? { id: { not: exceptId } } : {}) },
        select: { id: true },
      });
      if (!found) return slug;
    }
    return `${base}-${randomUUID()}`;
  }

  private validateFormat(format: LessonFormat, maxStudents?: number | null) {
    if (format === LessonFormat.GROUP && (maxStudents == null || maxStudents < 2))
      throw new BadRequestException('Group lessons require a capacity of at least two students');
    if (
      format === LessonFormat.ONE_TO_ONE &&
      maxStudents !== undefined &&
      maxStudents !== null &&
      maxStudents !== 1
    )
      throw new BadRequestException('One-to-one lessons have a capacity of one');
  }

  private async hasActiveBookings(lessonId: string) {
    return (
      (await this.prisma.lessonBooking.count({
        where: {
          lessonId,
          OR: [
            { status: { in: ACTIVE_BOOKING_STATUSES } },
            { status: BookingStatus.PENDING_PAYMENT, paymentExpiresAt: { gt: new Date() } },
          ],
        },
      })) > 0
    );
  }

  private toBooking<
    T extends {
      id: string;
      studentId: string;
      lesson: { teacherProfile: { userId: string } };
      meetingUrl: string | null;
      meetingPasscode: string | null;
      status: BookingStatus;
      scheduledStartAt: Date;
      scheduledEndAt: Date;
    },
  >(booking: T, viewer: 'student' | 'teacher') {
    const isTeacher = viewer === 'teacher';
    const meetingWindowOpen =
      booking.status === BookingStatus.CONFIRMED &&
      Date.now() >= booking.scheduledStartAt.getTime() - 30 * 60_000 &&
      Date.now() <= booking.scheduledEndAt.getTime() + 4 * 60 * 60_000;
    return {
      ...booking,
      meetingUrl: isTeacher || meetingWindowOpen ? booking.meetingUrl : null,
      meetingPasscode: isTeacher || meetingWindowOpen ? booking.meetingPasscode : null,
    };
  }
}
