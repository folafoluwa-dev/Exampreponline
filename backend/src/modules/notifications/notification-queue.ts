import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailProvider } from './email.service';
import { NotificationTemplate, notificationTemplates } from './notification-templates';

export const NOTIFICATION_QUEUE = 'notification-email';

// Only include schema identifiers from Prisma metadata. Other metadata may contain data values.
function metadataObject(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function diagnosticStack(error: unknown): string {
  if (!(error instanceof Error)) return 'Non-Error exception';
  const name = /^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(error.name) ? error.name : 'Error';
  const code =
    'code' in error && typeof error.code === 'string' && /^[A-Z0-9_]{1,30}$/.test(error.code)
      ? ' [' + error.code + ']'
      : '';
  const meta = metadataObject('meta' in error ? error.meta : undefined);
  const adapter = metadataObject(meta.driverAdapterError);
  const cause = metadataObject(adapter.cause);
  const identifiers = [
    ['model', meta.modelName],
    ['column', meta.column ?? meta.field_name ?? cause.column],
    ['kind', cause.kind],
  ].filter(
    (entry): entry is [string, string] =>
      typeof entry[1] === 'string' && /^[A-Za-z_][A-Za-z0-9_.]{0,99}$/.test(entry[1]),
  );
  const details = identifiers.map(([key, value]) => key + '=' + value).join(' ');
  const frames = error.stack?.split('\n').filter((line) => /^\s+at /.test(line)) ?? [];
  return [name + code + (details ? ' ' + details : ''), ...frames].join('\n');
}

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
        await this.queue.addBulk(
          rows.map(({ id }) => ({
            name: 'deliver',
            data: { deliveryId: id },
            opts: {
              jobId: id,
              attempts: 5,
              backoff: { type: 'exponential', delay: 5000 },
              removeOnComplete: true,
              removeOnFail: true,
            },
          })),
        );
      }
    } catch (error) {
      this.logger.error('Notification outbox dispatch failed; will retry', diagnosticStack(error));
    } finally {
      this.running = false;
    }
  }
}

@Processor(NOTIFICATION_QUEUE)
export class NotificationEmailProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationEmailProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailProvider,
  ) {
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
        data: result.simulated
          ? { status: 'FAILED', failureReason: 'Development sink: no email sent' }
          : { status: 'SENT', sentAt: new Date(), providerMessageId: result.messageId },
      });
    } catch (error) {
      this.logger.error('Notification email processing failed', diagnosticStack(error));
      if (job.attemptsMade + 1 >= Number(job.opts.attempts ?? 1)) {
        await this.prisma.notificationDelivery.update({
          where: { id },
          data: { status: 'FAILED', failureReason: 'Email delivery attempts exhausted' },
        });
      }
      throw new Error('Email delivery failed', { cause: error });
    }
  }
}
