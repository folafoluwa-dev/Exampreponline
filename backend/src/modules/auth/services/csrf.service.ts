import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

@Injectable()
export class CsrfService {
  private readonly secret: string;

  constructor(configService: ConfigService) {
    this.secret = configService.getOrThrow<string>('auth.csrfSecret');
  }

  createToken(): string {
    const nonce = randomBytes(32).toString('hex');
    const signature = this.sign(nonce);
    return `${nonce}.${signature}`;
  }

  verifyToken(token: string | null | undefined): boolean {
    if (!token) {
      return false;
    }

    const parts = token.split('.');
    if (parts.length !== 2) {
      return false;
    }

    const [nonce, signature] = parts;
    if (!/^[0-9a-f]{64}$/.test(nonce) || !/^[0-9a-f]{64}$/.test(signature)) {
      return false;
    }

    const expected = Buffer.from(this.sign(nonce), 'hex');
    const actual = Buffer.from(signature, 'hex');
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }

  matches(headerToken: string | null | undefined, cookieToken: string | null | undefined): boolean {
    if (!headerToken || !cookieToken || !this.verifyToken(cookieToken)) {
      return false;
    }

    const header = Buffer.from(headerToken);
    const cookie = Buffer.from(cookieToken);
    return header.length === cookie.length && timingSafeEqual(header, cookie);
  }

  private sign(nonce: string): string {
    return createHmac('sha256', this.secret).update(nonce).digest('hex');
  }
}
