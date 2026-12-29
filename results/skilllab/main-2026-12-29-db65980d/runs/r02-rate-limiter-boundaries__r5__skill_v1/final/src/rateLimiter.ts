import { systemClock } from './clock';
import type { Clock } from './clock';

export type RateLimiterOptions = {
  /** Requests one key may make per window. Whole number, 1 or more. */
  limit: number;
  /** Length of the window in milliseconds. Whole number, 1 or more. */
  windowMs: number;
};

/** Limits how many requests one API key may make. */
export class RateLimiter {
  private readonly accepted = new Map<string, number[]>();
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly clock: Clock;

  constructor(options: RateLimiterOptions, clock: Clock = systemClock) {
    const { limit, windowMs } = options;
    assertPositiveInteger('limit', limit);
    assertPositiveInteger('windowMs', windowMs);
    this.limit = limit;
    this.windowMs = windowMs;
    this.clock = clock;
  }

  /** True when the request is allowed (and counted). False when the key is at its limit. */
  tryAcquire(apiKey: string): boolean {
    const now = this.clock.now();
    const recent = this.recent(apiKey, now);
    const allowed = recent.length < this.limit;
    if (allowed) recent.push(now);
    this.accepted.set(apiKey, recent);
    return allowed;
  }

  /** How many more requests the key can make right now. */
  remaining(apiKey: string): number {
    return this.limit - this.recent(apiKey, this.clock.now()).length;
  }

  /** Same window rules as the rest of the service: see docs/time-windows.md. */
  private recent(apiKey: string, now: number): number[] {
    return (this.accepted.get(apiKey) ?? []).filter((at) => now - at <= this.windowMs);
  }
}

function assertPositiveInteger(name: string, value: number): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError(`${name} must be a whole number, 1 or more, got ${value}`);
  }
}
