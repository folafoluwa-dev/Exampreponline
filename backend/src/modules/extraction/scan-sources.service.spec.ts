import { ContentLicenseStatus, ScanSourceType } from '@prisma/client';
import { ScanSourcesService } from './scan-sources.service';

describe('ScanSourcesService upload validation', () => {
  const makeService = () => {
    const sourceCreate = jest.fn((input: { data: { sourceType: string } }) => ({
      id: 'source-id',
      status: 'UPLOADED',
      sourceType: input.data.sourceType,
    }));
    const tx = {
      pastQuestionPaper: { create: jest.fn().mockResolvedValue({ id: 'paper-id' }) },
      scanSource: { create: sourceCreate },
    };
    const prisma = {
      scanSource: { findUnique: jest.fn().mockResolvedValue(null) },
      examinationType: { findFirst: jest.fn().mockResolvedValue({ id: 'exam-id' }) },
      subject: { findFirst: jest.fn().mockResolvedValue({ id: 'subject-id' }) },
      sourceAuthorization: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'license-id',
          licenseStatus: ContentLicenseStatus.LICENSED,
          publicationPermission: true,
          verifiedById: 'reviewer-id',
          permissionExpiresAt: null,
        }),
      },
      examinationTypeSubject: { findUnique: jest.fn().mockResolvedValue({ id: 'link' }) },
      $transaction: jest.fn((callback: (client: unknown) => unknown) => callback(tx)),
    };
    const media = {
      upload: jest.fn().mockResolvedValue({ id: 'media-id' }),
      softDelete: jest.fn(),
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    return {
      service: new ScanSourcesService(prisma as never, media as never, audit as never),
      prisma,
      media,
      tx,
      sourceCreate,
    };
  };
  const dto = {
    title: 'Licensed paper',
    examinationTypeId: 'exam-id',
    subjectId: 'subject-id',
    sourceAuthorizationId: 'license-id',
    year: 2024,
  };

  it.each<[string, string, Buffer]>([
    ['PDF', 'application/pdf', Buffer.from('%PDF-1.4\n')],
    ['JPG', 'image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0x00])],
    ['PNG', 'image/png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
  ])('accepts valid %s source content', async (_format, mimetype, buffer) => {
    const { service, media, sourceCreate } = makeService();
    const result = await service.upload(
      'admin-id',
      { originalname: 'source.bin', mimetype, size: buffer.length, buffer },
      dto,
      {} as never,
    );
    expect(media.upload).toHaveBeenCalledTimes(1);
    expect(sourceCreate).toHaveBeenCalledTimes(1);
    expect(result.sourceType).toBe(
      mimetype === 'application/pdf' ? ScanSourceType.PDF : ScanSourceType.IMAGES,
    );
  });

  it('rejects extension and MIME spoofing before storing a file', async () => {
    const { service, media } = makeService();
    await expect(
      service.upload(
        'admin-id',
        {
          originalname: 'fake.pdf',
          mimetype: 'application/pdf',
          size: 4,
          buffer: Buffer.from('nope'),
        },
        dto,
        {} as never,
      ),
    ).rejects.toThrow('File content does not match');
    expect(media.upload).not.toHaveBeenCalled();
  });

  it('rejects a duplicate source hash before storing a second copy', async () => {
    const { service, prisma, media } = makeService();
    prisma.scanSource.findUnique.mockResolvedValue({ id: 'already-uploaded' });
    const buffer = Buffer.from('%PDF-1.4\n');
    await expect(
      service.upload(
        'admin-id',
        { originalname: 'paper.pdf', mimetype: 'application/pdf', size: buffer.length, buffer },
        dto,
        {} as never,
      ),
    ).rejects.toThrow('already been uploaded');
    expect(media.upload).not.toHaveBeenCalled();
  });
});
