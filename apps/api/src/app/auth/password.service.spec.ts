import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const service = new PasswordService();

  it('hashes and verifies passwords', async () => {
    const hash = await service.hashPassword('S3cure!Passw0rd');
    expect(hash).toContain('$argon2id$');
    await expect(service.verifyPassword(hash, 'S3cure!Passw0rd')).resolves.toBe(
      true,
    );
    await expect(service.verifyPassword(hash, 'wrong')).resolves.toBe(false);
  });
});
