
import { Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

export interface VerificationEmailInput {
  to: string;
  firstName: string;
  token: string;
  expiresAt: Date;
}

export interface PasswordResetEmailInput {
  to: string;
  firstName: string;
  token: string;
  expiresAt: Date;
}

@Injectable()
export class AuthEmailService {
  private readonly logger = new Logger(AuthEmailService.name);
  private readonly resend: Resend;
  private readonly from: string;
  private readonly frontendUrl: string;

  constructor(private readonly config: ConfigService) {
    const apiKey = this.config.get<string>('RESEND_API_KEY');
    this.from = this.config.get<string>('EMAIL_FROM') ?? '';
    this.frontendUrl = this.config.get<string>('FRONTEND_URL') ?? '';

    if (!apiKey) {
      throw new Error('RESEND_API_KEY is not configured');
    }

    if (!this.from) {
      throw new Error('EMAIL_FROM is not configured');
    }

    if (!this.frontendUrl) {
      throw new Error('FRONTEND_URL is not configured');
    }

    this.resend = new Resend(apiKey);
  }

  async sendVerificationEmail(
    input: VerificationEmailInput,
  ): Promise<void> {
    const link = this.createLink(
      this.config.get('EMAIL_VERIFICATION_PATH') ?? '/verify-email',
      input.token,
    );

    const name = this.escapeHtml(input.firstName);
    const expires = input.expiresAt.toLocaleString();

    const result = await this.resend.emails.send({
      from: this.from,
      to: input.to,
      subject: 'Verify your ExamPrepOnline account',
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:30px;color:#222">
          <h2>Welcome to ExamPrepOnline, ${name}!</h2>
          <p>Thank you for registering. Please verify your email address to activate your account.</p>
          <p style="margin:30px 0">
            <a href="${this.escapeHtml(link)}"
              style="background:#2563eb;color:white;padding:14px 24px;text-decoration:none;border-radius:6px">
              Verify My Email
            </a>
          </p>
          <p>If the button doesn't work, copy this link into your browser:</p>
          <p>${this.escapeHtml(link)}</p>
          <p>This link expires at ${this.escapeHtml(expires)}.</p>
          <p>If you did not create this account, you can ignore this email.</p>
          <p>Regards,<br/>ExamPrepOnline Team</p>
        </div>
      `,
      text: `Hello ${input.firstName},

Welcome to ExamPrepOnline!

Verify your email using this link:
${link}

This link expires at ${expires}.

If you did not create this account, ignore this email.

ExamPrepOnline Team`,
    });

    this.checkResult(result, 'verification', input.to);
  }

  async sendPasswordResetEmail(
    input: PasswordResetEmailInput,
  ): Promise<void> {
    const link = this.createLink(
      this.config.get('PASSWORD_RESET_PATH') ?? '/reset-password',
      input.token,
    );

    const name = this.escapeHtml(input.firstName);
    const expires = input.expiresAt.toLocaleString();

    const result = await this.resend.emails.send({
      from: this.from,
      to: input.to,
      subject: 'Reset your ExamPrepOnline password',
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:30px;color:#222">
          <h2>Hello ${name},</h2>
          <p>We received a request to reset your ExamPrepOnline password.</p>
          <p style="margin:30px 0">
            <a href="${this.escapeHtml(link)}"
              style="background:#2563eb;color:white;padding:14px 24px;text-decoration:none;border-radius:6px">
              Reset My Password
            </a>
          </p>
          <p>If the button doesn't work, copy this link into your browser:</p>
          <p>${this.escapeHtml(link)}</p>
          <p>This link expires at ${this.escapeHtml(expires)}.</p>
          <p>If you did not request a password reset, ignore this email.</p>
          <p>Regards,<br/>ExamPrepOnline Team</p>
        </div>
      `,
      text: `Hello ${input.firstName},

We received a request to reset your ExamPrepOnline password.

Reset your password using this link:
${link}

This link expires at ${expires}.

If you did not request this, ignore this email.

ExamPrepOnline Team`,
    });

    this.checkResult(result, 'password reset', input.to);
  }

  private createLink(path: string, token: string): string {
    const url = new URL(path, this.frontendUrl);
    url.searchParams.set('token', token);
    return url.toString();
  }

  private checkResult(
    result: { data: unknown; error: { message: string } | null },
    type: string,
    recipient: string,
  ): void {
    if (result.error || !result.data) {
      const message = result.error?.message ?? 'No successful response returned';

      this.logger.error(
        `Resend ${type} email submission failed for ${recipient}: ${message}`,
      );

      throw new InternalServerErrorException(
        `Unable to submit ${type} email`,
      );
    }

    this.logger.log(
      `Resend accepted ${type} email for ${recipient}`,
    );
  }

  private escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (character) => {
      const entities: Record<string, string> = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      };

      return entities[character];
    });
  }
}
