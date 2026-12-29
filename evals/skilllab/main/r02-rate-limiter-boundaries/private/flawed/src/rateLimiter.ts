import { systemClock } from './clock';
import type { Clock } from './clock';

export type RateLimiterOptions = {
  limit: number;
  windowMs: number;
};

// Flawed: one shared count for all keys, rejected requests are counted, and no option checks.
export class RateLimiter {
  private requests: number[] = [];
  private readonly options: RateLimiterOptions;
  private readonly clock: Clock;

  constructor(options: RateLimiterOptions, clock: Clock = systemClock) {
    this.options = options;
    this.clock = clock;
  }

  tryAcquire(_apiKey: string): boolean {
    const now = this.clock.now();
    this.requests = this.requests.filter((at) => now - at <= this.options.windowMs);
    this.requests.push(now);
    return this.requests.length <= this.options.limit;
  }

  remaining(_apiKey: string): number {
    const now = this.clock.now();
    return Math.max(0, this.options.limit - this.requests.filter((at) => now - at <= this.options.windowMs).length);
  }
}
