import { Injectable } from '@nestjs/common';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 20;
const MAX_KEYS = 5000;

/**
 * In-memory sliding-window limiter for unauthenticated login routes.
 * Suitable for a single local/hybrid instance; SaaS deployments should swap
 * this for a shared store before scaling horizontally.
 */
@Injectable()
export class LoginThrottleService {
  private readonly attempts = new Map<string, number[]>();

  check(key: string, now = Date.now()): number | null {
    const cutoff = now - WINDOW_MS;
    const existing = this.attempts.get(key) ?? [];
    const recent = existing.filter((timestamp) => timestamp > cutoff);

    if (recent.length >= MAX_ATTEMPTS) {
      const retryAfter = Math.ceil((recent[0] + WINDOW_MS - now) / 1000);
      this.attempts.set(key, recent);
      return Math.max(retryAfter, 1);
    }

    recent.push(now);
    this.attempts.set(key, recent);
    this.evictIfNeeded();
    return null;
  }

  private evictIfNeeded(): void {
    while (this.attempts.size > MAX_KEYS) {
      const oldest = this.attempts.keys().next().value as string | undefined;
      if (!oldest) return;
      this.attempts.delete(oldest);
    }
  }
}
