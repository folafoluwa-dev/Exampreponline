import { Logger } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { DevelopmentEmailProvider } from './email.service';
import { NotificationEmailProcessor, NotificationOutbox } from './notification-queue';

describe('notification delivery diagnostics', () => {
  afterEach(() => jest.restoreAllMocks());

  it('reports development delivery as simulated', async () => {
    const provider = new DevelopmentEmailProvider();
    await expect(
      provider.send({
        to: 'student@example.com',
        template: 'bookingConfirmed',
        deliveryId: 'delivery-1',
      }),
    ).resolves.toEqual({ messageId: 'development-delivery-1', simulated: true });
  });

  it('records a simulated delivery without marking it sent', async () => {
    const update = jest.fn().mockResolvedValue({});
    const prisma = {
      notificationDelivery: {
        findUnique: jest.fn().mockResolvedValue({
          status: 'PENDING',
          channel: 'EMAIL',
          notification: {
            data: { template: 'bookingConfirmed' },
            user: { email: 'student@example.com' },
          },
        }),
        update,
      },
    };
    const worker = new NotificationEmailProcessor(
      prisma as unknown as PrismaService,
      new DevelopmentEmailProvider(),
    );
    await worker.process({ data: { deliveryId: 'delivery-1' } } as Job<{ deliveryId: string }>);
    expect(update).toHaveBeenLastCalledWith({
      where: { id: 'delivery-1' },
      data: { status: 'FAILED', failureReason: 'Development sink: no email sent' },
    });
  });

  it('logs a dispatch failure and permits a later retry', async () => {
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const findMany = jest
      .fn()
      .mockRejectedValueOnce(new Error('private connection details'))
      .mockResolvedValueOnce([]);
    const prisma = { notificationDelivery: { findMany } };
    const outbox = new NotificationOutbox(prisma as unknown as PrismaService, {} as Queue);
    await outbox.dispatch();
    await outbox.dispatch();
    expect(findMany).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledWith(
      'Notification outbox dispatch failed; will retry',
      expect.stringContaining('Error'),
    );
    expect(JSON.stringify(log.mock.calls)).not.toContain('private connection details');
  });

  it('logs Prisma schema identifiers without arbitrary metadata', async () => {
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const error = Object.assign(new Error('private data'), {
      code: 'P2022',
      meta: { modelName: 'NotificationDelivery', column: 'scheduledAt', secret: 'private data' },
    });
    const prisma = { notificationDelivery: { findMany: jest.fn().mockRejectedValue(error) } };
    const outbox = new NotificationOutbox(prisma as unknown as PrismaService, {} as Queue);
    await outbox.dispatch();
    const diagnostic = JSON.stringify(log.mock.calls);
    expect(diagnostic).toContain('P2022');
    expect(diagnostic).toContain('NotificationDelivery');
    expect(diagnostic).toContain('scheduledAt');
    expect(diagnostic).not.toContain('private data');
  });

  it('marks a failed provider attempt after retries are exhausted', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const update = jest.fn().mockResolvedValue({});
    const prisma = {
      notificationDelivery: {
        findUnique: jest.fn().mockResolvedValue({
          status: 'PENDING',
          channel: 'EMAIL',
          notification: {
            data: { template: 'bookingConfirmed' },
            user: { email: 'student@example.com' },
          },
        }),
        update,
      },
    };
    const provider = { send: jest.fn().mockRejectedValue(new Error('provider unavailable')) };
    const worker = new NotificationEmailProcessor(prisma as unknown as PrismaService, provider);
    const job = {
      data: { deliveryId: 'delivery-1' },
      attemptsMade: 4,
      opts: { attempts: 5 },
    } as Job<{ deliveryId: string }>;
    await expect(worker.process(job)).rejects.toThrow('Email delivery failed');
    expect(update).toHaveBeenLastCalledWith({
      where: { id: 'delivery-1' },
      data: { status: 'FAILED', failureReason: 'Email delivery attempts exhausted' },
    });
  });
});
