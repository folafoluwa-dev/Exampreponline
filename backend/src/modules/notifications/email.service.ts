import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationTemplate, renderNotificationEmail } from './notification-templates';

export interface EmailRequest {
  to: string;
  template: NotificationTemplate;
  deliveryId: string;
}

export interface EmailAcceptance {
  messageId: string;
  simulated?: boolean;
}

export abstract class EmailProvider {
  abstract send(request: EmailRequest): Promise<EmailAcceptance>;
}

// Development sink deliberately performs no external delivery.
@Injectable()
export class DevelopmentEmailProvider extends EmailProvider {
  send(request: EmailRequest): Promise<EmailAcceptance> {
    return Promise.resolve({ messageId: `development-${request.deliveryId}`, simulated: true });
  }
}

@Injectable()
export class ResendEmailProvider extends EmailProvider {
  constructor(private readonly config: ConfigService) {
    super();
  }

  async send(request: EmailRequest): Promise<EmailAcceptance> {
    const apiKey = this.config.get<string>('RESEND_API_KEY');
    const from = this.config.get<string>('EMAIL_FROM');
    if (!apiKey || !from) throw new Error('Email provider is not configured');
    const content = renderNotificationEmail(request.template);
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  NotificationTemplate,
  NotificationEmailVariables,
  renderNotificationEmail,
} from './notification-templates';

export interface EmailRequest {
  to: string;
  template: NotificationTemplate;
  deliveryId: string;
  variables?: NotificationEmailVariables;
}

export interface EmailAcceptance {
  messageId: string;
  simulated?: boolean;
}

export abstract class EmailProvider {
  abstract send(request: EmailRequest): Promise<EmailAcceptance>;
}

// Development sink deliberately performs no external delivery.
@Injectable()
export class DevelopmentEmailProvider extends EmailProvider {
  send(request: EmailRequest): Promise<EmailAcceptance> {
    return Promise.resolve({
      messageId: `development-${request.deliveryId}`,
      simulated: true,
    });
  }
}

@Injectable()
export class ResendEmailProvider extends EmailProvider {
  constructor(private readonly config: ConfigService) {
    super();
  }

  async send(request: EmailRequest): Promise<EmailAcceptance> {
    const apiKey = this.config.get<string>('RESEND_API_KEY');
    const from = this.config.get<string>('EMAIL_FROM');

    if (!apiKey || !from) {
      throw new Error('Email provider is not configured');
    }

    const content = renderNotificationEmail(
      request.template,
      request.variables,
    );

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `notification/${request.deliveryId}`,
      },
      body: JSON.stringify({
        from,
        to: [request.to],
        ...content,
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      throw new Error(`Email provider returned HTTP ${response.status}`);
    }

    const result = (await response.json()) as { id?: string };

    if (!result.id) {
      throw new Error('Email provider did not return a message ID');
    }

    return { messageId: result.id };
  }
}

        'Content-Type': 'application/json',
        'Idempotency-Key': `notification/${request.deliveryId}`,
      },
      body: JSON.stringify({ from, to: [request.to], ...content }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`Email provider returned HTTP ${response.status}`);
    const result = (await response.json()) as { id?: string };
    if (!result.id) throw new Error('Email provider did not return a message ID');
    return { messageId: result.id };
  }
}
