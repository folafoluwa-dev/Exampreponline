import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const service = new PasswordService();

  it('hashes passwords with Argon2id and verifies them', async () => {
    const hash = await service.hash('StrongPass!2026');

    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(hash).not.toContain('StrongPass!2026');
    await expect(service.verify(hash, 'StrongPass!2026')).resolves.toBe(true);
    await expect(service.verify(hash, 'WrongPass!2026')).resolves.toBe(false);
  });

  it('returns false for missing or invalid hashes', async () => {
    await expect(service.verify(null, 'StrongPass!2026')).resolves.toBe(false);
    await expect(service.verify('not-a-hash', 'StrongPass!2026')).resolves.toBe(false);
  });
});
