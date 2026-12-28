import { Injectable, Logger } from '@nestjs/common';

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

  sendVerificationEmail(input: VerificationEmailInput): Promise<void> {
    this.logger.log(`Verification email requested for ${input.to}`);
    return Promise.resolve();
  }

  sendPasswordResetEmail(input: PasswordResetEmailInput): Promise<void> {
    this.logger.log(`Password reset email requested for ${input.to}`);
    return Promise.resolve();
  }
}
