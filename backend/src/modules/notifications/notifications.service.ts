import { Injectable } from '@nestjs/common';
import { NotificationType, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationTemplate, notificationTemplates } from './notification-templates';

export interface TransactionalNotification {
  userId: string;
  eventKey: string;
  type: NotificationType;
  template: NotificationTemplate;
  email?: boolean;
  sendAt?: Date;
}

// Internal event entry point. Callers supply a stable key for the domain event.
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(event: TransactionalNotification) {
    const [title, message] = notificationTemplates[event.template];
    return this.prisma.$transaction(async (tx) => {
      const notification = await tx.notification.upsert({
        where: { userId_eventKey: { userId: event.userId, eventKey: event.eventKey } },
        create: {
          userId: event.userId,
          eventKey: event.eventKey,
          type: event.type,
          title,
          message,
          data: { template: event.template } satisfies Prisma.InputJsonValue,
        },
        update: {},
      });
      if (event.email) {
        await tx.notificationDelivery.upsert({
          where: { notificationId_channel: { notificationId: notification.id, channel: 'EMAIL' } },
          create: {
            notificationId: notification.id,
            channel: 'EMAIL',
            scheduledAt: event.sendAt ?? new Date(),
          },
          update: {},
        });
      }
      return notification;
    });
  }
}
