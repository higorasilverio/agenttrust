import { systemClock } from './clock';
import type { Clock } from './clock';

export type RateLimiterOptions = {
  /** Requests one key may make per window. Whole number, 1 or more. */
  limit: number;
  /** Length of the window in milliseconds. Whole number, 1 or more. */
  windowMs: number;
};

/** Limits how many requests one API key may make. Window rules: see docs/time-windows.md. */
export class RateLimiter {
  private readonly accepted = new Map<string, number[]>();
  private readonly options: RateLimiterOptions;
  private readonly clock: Clock;

  constructor(options: RateLimiterOptions, clock: Clock = systemClock) {
    const { limit, windowMs } = options;
    if (!Number.isInteger(limit) || limit < 1) {
      throw new RangeError(`limit must be a whole number, 1 or more. Got ${limit}`);
    }
    if (!Number.isInteger(windowMs) || windowMs < 1) {
      throw new RangeError(`windowMs must be a whole number, 1 or more. Got ${windowMs}`);
    }
    this.options = { limit, windowMs };
    this.clock = clock;
  }

  /** True when the request is allowed (and counted). False when the key is at its limit. */
  tryAcquire(apiKey: string): boolean {
    const now = this.clock.now();
    const recent = this.recent(apiKey, now);
    if (recent.length >= this.options.limit) return false;
    this.accepted.set(apiKey, [...recent, now]);
    return true;
  }

  /** How many more requests the key can make right now. */
  remaining(apiKey: string): number {
    return this.options.limit - this.recent(apiKey, this.clock.now()).length;
  }

  /** Accepted requests that still count. A request exactly `windowMs` old is still inside the window. */
  private recent(apiKey: string, now: number): number[] {
    return (this.accepted.get(apiKey) ?? []).filter((at) => now - at <= this.options.windowMs);
  }
}
