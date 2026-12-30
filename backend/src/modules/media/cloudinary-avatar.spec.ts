import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { CloudinaryImageService } from './cloudinary-image.service';
import { AvatarService } from './avatar.service';

describe('Cloudinary image validation', () => {
  const images = new CloudinaryImageService({ get: () => undefined } as never);
  it('rejects unsupported formats before contacting Cloudinary', async () => {
    await expect(
      images.uploadPublicImage(
        {
          originalname: 'file.pdf',
          mimetype: 'application/pdf',
          size: 5,
          buffer: Buffer.from('%PDF-'),
        },
        'avatars',
        100,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
  it('rejects oversized files', async () => {
    await expect(
      images.uploadPublicImage(
        {
          originalname: 'file.jpg',
          mimetype: 'image/jpeg',
          size: 200,
          buffer: Buffer.from([255, 216, 255]),
        },
        'avatars',
        100,
      ),
    ).rejects.toBeInstanceOf(PayloadTooLargeException);
  });
  it('rejects mismatched content types', async () => {
    await expect(
      images.uploadPublicImage(
        {
          originalname: 'file.png',
          mimetype: 'image/png',
          size: 3,
          buffer: Buffer.from([255, 216, 255]),
        },
        'avatars',
        100,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('AvatarService', () => {
  it('stores the Cloudinary identifiers and updates the profile', async () => {
    const tx = {
      user: {
        findFirst: jest.fn().mockResolvedValue({ avatarMediaId: null }),
        update: jest.fn().mockResolvedValue({}),
      },
      mediaAsset: { create: jest.fn().mockResolvedValue({ id: 'asset-1' }) },
      teacherProfile: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    };
    const prisma = {
      $transaction: jest.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
      mediaAsset: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const images = {
      uploadPublicImage: jest.fn().mockResolvedValue({
        public_id: 'avatars/one',
        secure_url: 'https://example.com/one.jpg',
        width: 10,
        height: 10,
      }),
      destroy: jest.fn().mockResolvedValue(undefined),
    };
    const service = new AvatarService(prisma as never, images as never);
    const result = await service.upload('user-1', {
      originalname: 'one.jpg',
      mimetype: 'image/jpeg',
      size: 3,
      buffer: Buffer.from([255, 216, 255]),
    });
    expect(result).toEqual({ avatarMediaId: 'asset-1', avatarUrl: 'https://example.com/one.jpg' });
    const calls = tx.mediaAsset.create.mock.calls as unknown as Array<
      [{ data: { objectKey: string; publicUrl: string } }]
    >;
    expect(calls[0][0].data).toMatchObject({
      objectKey: 'avatars/one',
      publicUrl: 'https://example.com/one.jpg',
    });
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { avatarMediaId: 'asset-1' },
    });
  });

  it('removes the uploaded image when persistence fails', async () => {
    const prisma = { $transaction: jest.fn().mockRejectedValue(new Error('database unavailable')) };
    const images = {
      uploadPublicImage: jest.fn().mockResolvedValue({ public_id: 'avatars/two' }),
      destroy: jest.fn().mockResolvedValue(undefined),
    };
    const service = new AvatarService(prisma as never, images as never);
    await expect(
      service.upload('user-1', {
        originalname: 'two.jpg',
        mimetype: 'image/jpeg',
        size: 3,
        buffer: Buffer.from([255, 216, 255]),
      }),
    ).rejects.toThrow('database unavailable');
    expect(images.destroy).toHaveBeenCalledWith('avatars/two');
  });
});
