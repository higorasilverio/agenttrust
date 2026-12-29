import { systemClock } from './clock';
import type { Clock } from './clock';

export type PasswordResetQuotaOptions = {
  /** Reset mails one address may get inside the window. */
  maxMails: number;
  /** Length of the window in milliseconds. */
  windowMs: number;
};

/** Stops us from sending too many password reset mails to one address. */
export class PasswordResetQuota {
  private readonly sent = new Map<string, number[]>();
  private readonly options: PasswordResetQuotaOptions;
  private readonly clock: Clock;

  constructor(options: PasswordResetQuotaOptions, clock: Clock = systemClock) {
    this.options = options;
    this.clock = clock;
  }

  canSend(email: string): boolean {
    return this.sentInWindow(email).length < this.options.maxMails;
  }

  recordSent(email: string): void {
    this.sent.set(email, [...this.sentInWindow(email), this.clock.now()]);
  }

  /** Same window rules as the login throttle: see docs/time-windows.md. */
  private sentInWindow(email: string): number[] {
    const now = this.clock.now();
    return (this.sent.get(email) ?? []).filter((at) => now - at <= this.options.windowMs);
  }
}
