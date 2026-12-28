import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailProvider } from './email.service';
import { NotificationTemplate, notificationTemplates } from './notification-templates';

export const NOTIFICATION_QUEUE = 'notification-email';

@Injectable()
export class NotificationOutbox implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private readonly logger = new Logger(NotificationOutbox.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(NOTIFICATION_QUEUE) private readonly queue: Queue,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.dispatch(), 30000);
    this.timer.unref();
    void this.dispatch();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async dispatch() {
    if (this.running) return;
    this.running = true;
    try {
      const rows = await this.prisma.notificationDelivery.findMany({
        where: { channel: 'EMAIL', status: 'PENDING', scheduledAt: { lte: new Date() } },
        select: { id: true },
        take: 200,
        orderBy: { scheduledAt: 'asc' },
      });
      if (rows.length) {
        await this.queue.addBulk(rows.map(({ id }) => ({
          name: 'deliver',
          data: { deliveryId: id },
          opts: {
            jobId: id,
            attempts: 5,
            backoff: { type: 'exponential', delay: 5000 },
            removeOnComplete: true,
            removeOnFail: true,
          },
        })));
      }
    } catch {
      this.logger.warn('Notification outbox dispatch failed; will retry');
    } finally {
      this.running = false;
    }
  }
}

@Processor(NOTIFICATION_QUEUE)
export class NotificationEmailProcessor extends WorkerHost {
  constructor(private readonly prisma: PrismaService, private readonly email: EmailProvider) {
    super();
  }

  async process(job: Job<{ deliveryId: string }>) {
    const id = job.data.deliveryId;
    const delivery = await this.prisma.notificationDelivery.findUnique({
      where: { id },
      include: { notification: { include: { user: { select: { email: true } } } } },
    });
    if (!delivery || delivery.status !== 'PENDING' || delivery.channel !== 'EMAIL') return;
    await this.prisma.notificationDelivery.update({
      where: { id },
      data: { attempts: { increment: 1 }, lastAttemptAt: new Date() },
    });
    try {
      const data = delivery.notification.data as { template?: string } | null;
      if (!data?.template || !Object.hasOwn(notificationTemplates, data.template)) {
        throw new Error('Unknown notification template');
      }
      const result = await this.email.send({
        to: delivery.notification.user.email,
        template: data.template as NotificationTemplate,
        deliveryId: id,
      });
      await this.prisma.notificationDelivery.update({
        where: { id },
        data: { status: 'SENT', sentAt: new Date(), providerMessageId: result.messageId },
      });
    } catch {
      if (job.attemptsMade + 1 >= Number(job.opts.attempts ?? 1)) {
        await this.prisma.notificationDelivery.update({
          where: { id },
          data: { status: 'FAILED', failureReason: 'Email delivery attempts exhausted' },
        });
      }
      throw new Error('Email delivery failed');
    }
  }
}
