import { BadRequestException, Injectable } from '@nestjs/common';

export interface TeacherPayoutInput {
  earningId: string;
  teacherProfileId: string;
  amountMinor: number;
  currency: string;
  reference: string;
}

export interface TeacherPayoutResult {
  providerReference: string;
  status: 'PENDING' | 'PROCESSING' | 'SUCCESSFUL' | 'FAILED';
  raw?: unknown;
}

/**
 * Secure payout integration point. Teacher earnings are recorded separately from
 * payment transactions and are never paid out automatically unless a concrete,
 * verified payout provider is configured for the deployment.
 */
export interface TeacherPayoutGateway {
  readonly providerName: string;
  isConfigured(): boolean;
  createPayout(input: TeacherPayoutInput): Promise<TeacherPayoutResult>;
}

@Injectable()
export class DisabledTeacherPayoutGateway implements TeacherPayoutGateway {
  readonly providerName = 'DISABLED';

  isConfigured(): boolean {
    return false;
  }

  async createPayout(): Promise<TeacherPayoutResult> {
    throw new BadRequestException(
      'Automated teacher payouts are not configured for this deployment; settle eligible earnings through an approved payout integration',
    );
  }
}
