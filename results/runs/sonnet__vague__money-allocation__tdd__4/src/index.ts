export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Exact integer value of a finite non-negative double, scaled by 2^1074. */
function exactWeight(w: number): bigint {
  let x = w;
  let shift = 1074;
  while (!Number.isInteger(x)) {
    x *= 2; // exact: only changes the exponent
    shift--;
  }
  return BigInt(x) << BigInt(shift);
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative safe integer');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must not be empty');
  }
  for (const s of shares) {
    if (!Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weight must be a finite non-negative number');
    }
  }
  const weights = shares.map((s) => exactWeight(s.weight));
  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum === 0n) throw new RangeError('at least one weight must be positive');

  const total = BigInt(totalCents);
  const parts = weights.map((w) => ({ cents: (total * w) / sum, rem: (total * w) % sum }));
  let left = Number(total - parts.reduce((a, p) => a + p.cents, 0n));

  const order = parts
    .map((_, i) => i)
    .sort((a, b) => (parts[a].rem === parts[b].rem ? a - b : parts[a].rem > parts[b].rem ? -1 : 1));
  for (const i of order) {
    if (left-- <= 0) break;
    parts[i].cents += 1n;
  }
  return shares.map((s, i) => ({ id: s.id, cents: Number(parts[i].cents) }));
}
