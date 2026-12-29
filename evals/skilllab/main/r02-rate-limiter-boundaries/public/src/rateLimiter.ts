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
  constructor(options: RateLimiterOptions, clock: Clock = systemClock) {
    throw new Error('not implemented');
  }

  /** True when the request is allowed (and counted). False when the key is at its limit. */
  tryAcquire(apiKey: string): boolean {
    throw new Error('not implemented');
  }

  /** How many more requests the key can make right now. */
  remaining(apiKey: string): number {
    throw new Error('not implemented');
  }
}
