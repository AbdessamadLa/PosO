import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';

/** Hashes cashier PINs with the same Argon2id parameters as passwords. */
@Injectable()
export class PinService {
  async hashPin(pin: string): Promise<string> {
    return hash(pin, {
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
  }

  async verifyPin(hashValue: string, pin: string): Promise<boolean> {
    try {
      return await verify(hashValue, pin);
    } catch {
      return false;
    }
  }
}
