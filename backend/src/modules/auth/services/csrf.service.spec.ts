import { ConfigService } from '@nestjs/config';
import { CsrfService } from './csrf.service';

describe('CsrfService', () => {
  const configService = {
    getOrThrow: () => 'test-csrf-secret-that-is-at-least-32-chars',
  } as unknown as ConfigService;
  const service = new CsrfService(configService);

  it('creates verifiable signed tokens', () => {
    const token = service.createToken();

    expect(service.verifyToken(token)).toBe(true);
    expect(service.verifyToken(`${token}tampered`)).toBe(false);
    expect(service.verifyToken('not-a-token')).toBe(false);
  });

  it('matches only identical verified header and cookie tokens', () => {
    const token = service.createToken();
    const other = service.createToken();

    expect(service.matches(token, token)).toBe(true);
    expect(service.matches(other, token)).toBe(false);
    expect(service.matches(undefined, token)).toBe(false);
    expect(service.matches('forged.token', 'forged.token')).toBe(false);
  });
});
