/**
 * One shared spending limit for a whole invocation: every initial call, resume call and retry.
 *
 * The CLI reports cost only after a call ends, so this is best effort, not a hard ceiling:
 * before a call starts, its per-call cap is reserved. A call starts only if the reservation fits.
 * The worst case overshoot is what calls already in flight spend above their own cap
 * (the CLI checks its cap between turns, not inside one).
 */
export class BudgetManager {
  readonly capUsd: number;
  private spent = 0;
  private reserved = 0;
  private unmetered = 0;

  constructor(capUsd: number) {
    if (!Number.isFinite(capUsd) || capUsd < 0) throw new RangeError('budget cap must be 0 or more');
    this.capUsd = capUsd;
  }

  /** Reserves `amount` for one call. false = it does not fit, the call must not start. */
  reserve(amount: number): boolean {
    if (!(amount > 0) || this.spent + this.reserved + amount > this.capUsd + 1e-9) return false;
    this.reserved += amount;
    return true;
  }

  /** Ends a reservation. A call with no reported cost is charged its full reservation, to stay on the safe side. */
  settle(reservedAmount: number, actualUsd: number | null): void {
    this.reserved = Math.max(0, this.reserved - reservedAmount);
    if (actualUsd === null) {
      this.unmetered++;
      this.spent += reservedAmount;
    } else this.spent += actualUsd;
  }

  get spentUsd(): number {
    return this.spent;
  }

  get remainingUsd(): number {
    return Math.max(0, this.capUsd - this.spent - this.reserved);
  }

  get unmeteredCalls(): number {
    return this.unmetered;
  }
}
