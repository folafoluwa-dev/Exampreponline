import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { TeacherVerificationStatus } from '@prisma/client';
import { TeachersService } from './teachers.service';

describe('TeachersService', () => {
  function createService() {
    const prisma = {
      user: { findFirst: jest.fn(), update: jest.fn() },
      teacherProfile: {
        count: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        upsert: jest.fn(),
        update: jest.fn(),
      },
      teacherSubject: { deleteMany: jest.fn(), createMany: jest.fn() },
      teacherExaminationType: { deleteMany: jest.fn(), createMany: jest.fn() },
      teacherAvailability: { deleteMany: jest.fn(), createMany: jest.fn() },
      teacherVerificationDocument: {
        count: jest.fn(),
        create: jest.fn(),
        findFirst: jest.fn(),
        delete: jest.fn(),
        updateMany: jest.fn(),
      },
      subject: { count: jest.fn() },
      examinationType: { count: jest.fn() },
      refreshToken: { updateMany: jest.fn() },
      $transaction: jest.fn(),
    };
    const media = { upload: jest.fn(), softDelete: jest.fn(), resolveForDownload: jest.fn() };
    const audit = { record: jest.fn() };
    const service = new TeachersService(prisma as never, media as never, audit as never, {} as never);
    return { prisma, media, audit, service };
  }

  it('lists only verified profiles and never selects private identity fields', async () => {
    const { prisma, service } = createService();
    prisma.teacherProfile.count.mockResolvedValue(0);
    prisma.teacherProfile.findMany.mockResolvedValue([]);

    await service.listPublic({ page: 1, limit: 20 });

    expect(prisma.teacherProfile.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { verificationStatus: TeacherVerificationStatus.VERIFIED },
      }),
    );
    const calls = prisma.teacherProfile.findMany.mock as unknown as { calls: unknown[][] };
    const query = calls.calls[0]?.[0] as { select: Record<string, unknown> };
    expect(query.select).not.toHaveProperty('identityLegalName');
    expect(query.select).not.toHaveProperty('verificationDocuments');
  });

  it('does not expose an unverified profile publicly', async () => {
    const { prisma, service } = createService();
    prisma.teacherProfile.findFirst.mockResolvedValue(null);

    await expect(service.getPublic('teacher-profile')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.teacherProfile.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'teacher-profile', verificationStatus: TeacherVerificationStatus.VERIFIED },
      }),
    );
  });

  it('prevents an unverified teacher from setting a paid lesson rate', async () => {
    const { prisma, service } = createService();
    prisma.user.findFirst.mockResolvedValue({ id: 'teacher-user' });
    prisma.teacherProfile.upsert.mockResolvedValue({
      id: 'profile',
      verificationStatus: TeacherVerificationStatus.PENDING,
    });

    await expect(
      service.updateMine('teacher-user', { hourlyRate: 5000 }, {} as never),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.teacherProfile.update).not.toHaveBeenCalled();
  });

  it('requires an identity document before verification submission', async () => {
    const { prisma, service } = createService();
    prisma.user.findFirst.mockResolvedValue({ id: 'teacher-user' });
    prisma.teacherProfile.upsert.mockResolvedValue({
      id: 'profile',
      verificationStatus: TeacherVerificationStatus.PENDING,
    });
    prisma.teacherVerificationDocument.count.mockResolvedValue(0);

    await expect(
      service.submitVerification(
        'teacher-user',
        {
          legalName: 'Teacher Example',
          identityDocumentType: 'NATIONAL_ID',
          identityCountry: 'Nigeria',
        },
        {} as never,
      ),
    ).rejects.toThrow('Upload an identity document');
  });

  it('records an admin approval, updates document state and writes an audit decision', async () => {
    const { prisma, audit, service } = createService();
    prisma.teacherProfile.findUnique.mockResolvedValue({
      id: 'profile',
      userId: 'teacher-user',
      verificationStatus: TeacherVerificationStatus.UNDER_REVIEW,
      identityLegalName: 'Teacher Example',
      identityDocumentType: 'NATIONAL_ID',
      verificationSubmittedAt: new Date('2026-12-27T20:00:00.000Z'),
    });
    prisma.teacherVerificationDocument.count.mockResolvedValue(1);
    const tx = {
      teacherProfile: {
        update: jest.fn().mockResolvedValue({
          id: 'profile',
          verificationStatus: TeacherVerificationStatus.VERIFIED,
        }),
      },
      teacherVerificationDocument: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      refreshToken: { updateMany: jest.fn() },
      auditLog: { create: jest.fn() },
    };
    prisma.$transaction.mockImplementation((callback: (client: unknown) => unknown) =>
      callback(tx),
    );

    const outcome = await service.review(
      { id: 'admin-user' } as never,
      'profile',
      { action: 'APPROVE' },
      {} as never,
    );

    expect(outcome).toMatchObject({ verificationStatus: TeacherVerificationStatus.VERIFIED });
    expect(tx.teacherVerificationDocument.updateMany).toHaveBeenCalledTimes(1);
    const documentUpdateCalls = tx.teacherVerificationDocument.updateMany.mock as unknown as {
      calls: unknown[][];
    };
    const documentUpdate = documentUpdateCalls.calls[0]?.[0] as {
      data: { status: string; reviewedById: string };
    };
    expect(documentUpdate.data).toMatchObject({ status: 'APPROVED', reviewedById: 'admin-user' });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'teacher.verification_approve', actorId: 'admin-user' }),
      tx,
    );
  });

  it('requires rejection notes and enforces document ownership', async () => {
    const { prisma, service, media } = createService();
    prisma.teacherProfile.findUnique.mockResolvedValue({
      id: 'profile',
      userId: 'teacher-owner',
      verificationStatus: TeacherVerificationStatus.PENDING,
    });
    await expect(
      service.review({ id: 'admin-user' } as never, 'profile', { action: 'REJECT' }, {} as never),
    ).rejects.toThrow('Review notes are required');

    prisma.teacherVerificationDocument.findFirst.mockResolvedValue({
      mediaAssetId: 'private-media',
      teacherProfile: { userId: 'teacher-owner' },
    });
    await expect(
      service.documentDownload('profile', 'document', {
        id: 'another-teacher',
        role: 'TEACHER',
        permissions: [],
      } as never),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(media.resolveForDownload).not.toHaveBeenCalled();
  });
});
