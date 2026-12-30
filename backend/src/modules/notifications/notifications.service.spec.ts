import { NotificationType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  it('creates the notification and scheduled email in one transaction', async () => {
    const tx = {
      notification: { upsert: jest.fn().mockResolvedValue({ id: 'notification-1' }) },
      notificationDelivery: { upsert: jest.fn().mockResolvedValue({ id: 'delivery-1' }) },
    };
    const prisma = { $transaction: jest.fn((fn: (transaction: typeof tx) => unknown) => fn(tx)) };
    const service = new NotificationsService(prisma as unknown as PrismaService);
    const sendAt = new Date('2027-01-01T12:00:00Z');
    await service.create({
      userId: 'user-1',
      eventKey: 'booking:123:confirmed',
      type: NotificationType.BOOKING,
      template: 'bookingConfirmed',
      email: true,
      sendAt,
    });
    expect(tx.notification.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId_eventKey: { userId: 'user-1', eventKey: 'booking:123:confirmed' } },
      }),
    );
    expect(tx.notificationDelivery.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ notificationId: 'notification-1', scheduledAt: sendAt }),
      }),
    );
  });

  it('does not schedule email unless requested', async () => {
    const tx = {
      notification: { upsert: jest.fn().mockResolvedValue({ id: 'notification-1' }) },
      notificationDelivery: { upsert: jest.fn() },
    };
    const prisma = { $transaction: jest.fn((fn: (transaction: typeof tx) => unknown) => fn(tx)) };
    const service = new NotificationsService(prisma as unknown as PrismaService);
    await service.create({
      userId: 'user-1',
      eventKey: 'exam:123:completed',
      type: NotificationType.EXAM_RESULT,
      template: 'examCompleted',
    });
    expect(tx.notificationDelivery.upsert).not.toHaveBeenCalled();
  });
});
