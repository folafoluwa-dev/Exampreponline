import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DevelopmentEmailProvider, EmailProvider, ResendEmailProvider } from './email.service';

@Module({
  providers: [
    DevelopmentEmailProvider,
    ResendEmailProvider,
    {
      provide: EmailProvider,
      inject: [ConfigService, DevelopmentEmailProvider, ResendEmailProvider],
      useFactory: (
        config: ConfigService,
        development: DevelopmentEmailProvider,
        resend: ResendEmailProvider,
      ) => {
        const provider = config.get<string>('EMAIL_PROVIDER') ?? 'development';
        if (provider === 'resend') return resend;
        if (provider === 'development' && config.get<string>('NODE_ENV') !== 'production')
          return development;
        throw new Error('Configure EMAIL_PROVIDER for this environment');
      },
    },
  ],
  exports: [EmailProvider],
})
export class EmailModule {}
