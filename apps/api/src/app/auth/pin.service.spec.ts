import { PinService } from './pin.service';

describe('PinService', () => {
  const service = new PinService();

  it('hashes and verifies PINs', async () => {
    const hash = await service.hashPin('4821');
    expect(hash).toContain('$argon2id$');
    await expect(service.verifyPin(hash, '4821')).resolves.toBe(true);
    await expect(service.verifyPin(hash, '0000')).resolves.toBe(false);
  });

  it('rejects malformed stored hashes without throwing', async () => {
    await expect(service.verifyPin('not-a-hash', '4821')).resolves.toBe(false);
  });
});
