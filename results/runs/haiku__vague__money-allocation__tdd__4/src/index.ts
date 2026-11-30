export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative safe integer');
  }
  if (shares.length === 0) {
    throw new RangeError('shares must not be empty');
  }
  for (const s of shares) {
    if (!Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weights must be finite and non-negative');
    }
  }

  const weightSum = shares.reduce((sum, s) => sum + s.weight, 0);
  if (weightSum <= 0) {
    throw new RangeError('at least one weight must be positive');
  }
  // Ideal (unrounded) share of each party, then rounded down.
  const exact = shares.map((s) => (totalCents * s.weight) / weightSum);
  const parts = exact.map((x) => Math.floor(x));
  // The fractional part is how much each party lost to rounding down.
  const lost = exact.map((x, i) => x - parts[i]);

  // Hand out the leftover cents, most-lost first; ties go to the earlier party.
  let leftover = totalCents - parts.reduce((sum, c) => sum + c, 0);
  const byLoss = shares.map((_, i) => i).sort((i, j) => lost[j] - lost[i] || i - j);
  for (const i of byLoss) {
    if (leftover === 0) break;
    parts[i] += 1;
    leftover -= 1;
  }

  return shares.map((s, i) => ({ id: s.id, cents: parts[i] }));
}
