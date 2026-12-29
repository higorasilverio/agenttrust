import { systemClock } from './clock';
import type { Clock } from './clock';

export type LoginThrottleOptions = {
  /** Failed logins inside the window that lock the account. */
  maxFailures: number;
  /** Length of the window in milliseconds. */
  windowMs: number;
};

/** Locks an account for a while after too many failed logins. */
export class LoginThrottle {
  private readonly failures = new Map<string, number[]>();
  private readonly options: LoginThrottleOptions;
  private readonly clock: Clock;

  constructor(options: LoginThrottleOptions, clock: Clock = systemClock) {
    this.options = options;
    this.clock = clock;
  }

  recordFailure(userId: string): void {
    const now = this.clock.now();
    this.failures.set(userId, [...this.recent(userId, now), now]);
  }

  recordSuccess(userId: string): void {
    this.failures.delete(userId);
  }

  isLocked(userId: string): boolean {
    return this.recent(userId, this.clock.now()).length >= this.options.maxFailures;
  }

  /** Failures that still count. A failure exactly `windowMs` old is still inside the window. */
  private recent(userId: string, now: number): number[] {
    return (this.failures.get(userId) ?? []).filter((at) => now - at <= this.options.windowMs);
  }
}
