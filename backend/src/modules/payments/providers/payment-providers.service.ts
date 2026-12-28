import {
  BadRequestException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentProvider } from '@prisma/client';
import { PAYMENT_PROVIDER_TOKENS } from '../payments.constants';
import { normalizeProvider } from '../payment.utils';
import { PaymentProviderAdapter } from '../provider-adapters.interface';

@Injectable()
export class PaymentProvidersService {
  private readonly adapters: Map<PaymentProvider, PaymentProviderAdapter>;
  private readonly defaultProvider: PaymentProvider;

  constructor(
    config: ConfigService,
    @Inject(PAYMENT_PROVIDER_TOKENS.PAYSTACK) paystack: PaymentProviderAdapter,
    @Inject(PAYMENT_PROVIDER_TOKENS.FLUTTERWAVE) flutterwave: PaymentProviderAdapter,
  ) {
    this.adapters = new Map([
      [PaymentProvider.PAYSTACK, paystack],
      [PaymentProvider.FLUTTERWAVE, flutterwave],
    ]);
    const configuredDefault = normalizeProvider(
      config.get<string>('payments.defaultProvider', 'PAYSTACK'),
    );
    this.defaultProvider = configuredDefault ?? PaymentProvider.PAYSTACK;
  }

  getDefaultProvider(): PaymentProvider {
    return this.defaultProvider;
  }

  resolveProvider(value?: string | PaymentProvider | null): PaymentProvider {
    if (!value) return this.defaultProvider;
    const normalized = normalizeProvider(String(value));
    if (!normalized) {
      throw new BadRequestException('Unsupported payment provider');
    }
    return normalized;
  }

  getAdapter(provider: PaymentProvider): PaymentProviderAdapter {
    const adapter = this.adapters.get(provider);
    if (!adapter) throw new BadRequestException('Unsupported payment provider');
    return adapter;
  }

  getConfiguredAdapter(provider: PaymentProvider): PaymentProviderAdapter {
    const adapter = this.getAdapter(provider);
    if (!adapter.isConfigured()) {
      throw new ServiceUnavailableException(
        `${provider} payments are not configured on this server`,
      );
    }
    return adapter;
  }

  isConfigured(provider: PaymentProvider): boolean {
    return Boolean(this.adapters.get(provider)?.isConfigured());
  }

  configuredProviders(): PaymentProvider[] {
    return Array.from(this.adapters.values())
      .filter((adapter) => adapter.isConfigured())
      .map((adapter) => adapter.provider);
  }
}
