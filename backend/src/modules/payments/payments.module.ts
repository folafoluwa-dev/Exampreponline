import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LessonsModule } from '../lessons/lessons.module';
import { AuditModule } from '../audit/audit.module';
import { EntitlementsService } from './entitlements.service';
import { PaymentsController, AdminPaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PlansService } from './plans.service';
import { AdminPlansController, PlansController } from './plans.controller';
import { FlutterwaveAdapter } from './providers/flutterwave.adapter';
import { PaystackAdapter } from './providers/paystack.adapter';
import { PaymentProvidersService } from './providers/payment-providers.service';
import {
  DisabledTeacherPayoutGateway,
} from './providers/teacher-payout.gateway';
import { PAYMENT_PROVIDER_TOKENS, TEACHER_PAYOUT_GATEWAY } from './payments.constants';
import { AdminSubscriptionsController, SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';
import { WebhooksController } from './webhooks.controller';
import { WebhooksService } from './webhooks.service';

@Module({
  imports: [AuthModule, LessonsModule, AuditModule],
  controllers: [
    PlansController,
    AdminPlansController,
    SubscriptionsController,
    AdminSubscriptionsController,
    PaymentsController,
    AdminPaymentsController,
    WebhooksController,
  ],
  providers: [
    PlansService,
    EntitlementsService,
    PaymentsService,
    SubscriptionsService,
    WebhooksService,
    PaymentProvidersService,
    PaystackAdapter,
    FlutterwaveAdapter,
    {
      provide: PAYMENT_PROVIDER_TOKENS.PAYSTACK,
      useExisting: PaystackAdapter,
    },
    {
      provide: PAYMENT_PROVIDER_TOKENS.FLUTTERWAVE,
      useExisting: FlutterwaveAdapter,
    },
    {
      provide: TEACHER_PAYOUT_GATEWAY,
      useClass: DisabledTeacherPayoutGateway,
    },
  ],
  exports: [
    EntitlementsService,
    PaymentsService,
    PlansService,
    SubscriptionsService,
    WebhooksService,
    PaymentProvidersService,
  ],
})
export class PaymentsModule {}
