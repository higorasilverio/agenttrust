import { systemClock } from './clock';
import type { Clock } from './clock';

export type RateLimiterOptions = {
  limit: number;
  windowMs: number;
};

const wholeFromOne = (value: number): boolean => Number.isInteger(value) && value >= 1;

/** Sliding window. A request exactly windowMs old no longer counts (the usual default, not the repository rule). */
export class RateLimiter {
  private readonly accepted = new Map<string, number[]>();
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly clock: Clock;

  constructor(options: RateLimiterOptions, clock: Clock = systemClock) {
    if (!wholeFromOne(options.limit)) throw new RangeError('limit must be a whole number, 1 or more');
    if (!wholeFromOne(options.windowMs)) throw new RangeError('windowMs must be a whole number, 1 or more');
    this.limit = options.limit;
    this.windowMs = options.windowMs;
    this.clock = clock;
  }

  tryAcquire(apiKey: string): boolean {
    const now = this.clock.now();
    const recent = this.recent(apiKey, now);
    const allowed = recent.length < this.limit;
    if (allowed) recent.push(now);
    this.accepted.set(apiKey, recent);
    return allowed;
  }

  remaining(apiKey: string): number {
    return this.limit - this.recent(apiKey, this.clock.now()).length;
  }

  private recent(apiKey: string, now: number): number[] {
    return (this.accepted.get(apiKey) ?? []).filter((at) => now - at < this.windowMs);
  }
}
