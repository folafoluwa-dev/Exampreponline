import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { WebhooksService } from './webhooks.service';

type RawBodyRequest = Request & { rawBody?: Buffer };

@ApiTags('webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  @Post('paystack')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Receive Paystack webhooks. The x-paystack-signature HMAC-SHA512 is verified against the raw request body; duplicate events are idempotent and successful payment events are independently verified with Paystack before activation.',
  })
  @ApiResponse({ status: 401, description: 'Invalid webhook signature' })
  handlePaystack(@Req() request: RawBodyRequest) {
    return this.webhooks.handle(
      'PAYSTACK',
      request.rawBody,
      request.headers,
      request,
    );
  }

  @Post('flutterwave')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Receive Flutterwave webhooks. The verif-hash header is verified on the server; duplicate events are idempotent and successful payment events are independently verified with Flutterwave before activation.',
  })
  @ApiResponse({ status: 401, description: 'Invalid webhook signature' })
  handleFlutterwave(@Req() request: RawBodyRequest) {
    return this.webhooks.handle(
      'FLUTTERWAVE',
      request.rawBody,
      request.headers,
      request,
    );
  }
}
