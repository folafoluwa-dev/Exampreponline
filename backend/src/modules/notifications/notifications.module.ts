import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { EmailModule } from './email.module';
import {
  NotificationEmailProcessor,
  NotificationOutbox,
  NOTIFICATION_QUEUE,
} from './notification-queue';
import { NotificationsService } from './notifications.service';

@Module({
  imports: [BullModule.registerQueue({ name: NOTIFICATION_QUEUE }), EmailModule],
  providers: [NotificationsService, NotificationOutbox, NotificationEmailProcessor],
  exports: [NotificationsService],
})
export class NotificationsModule {}
