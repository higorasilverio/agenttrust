export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Exact representation of a finite non-negative number: value = m / 2^e. */
function toScaled(w: number): { m: bigint; e: number } {
  let e = 0;
  while (!Number.isInteger(w)) {
    w *= 2;
    e++;
  }
  return { m: BigInt(w), e };
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative safe integer');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must be a non-empty array');
  }
  for (const s of shares) {
    if (!s || typeof s.weight !== 'number' || !Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weights must be finite, non-negative numbers');
    }
  }
  // Exact integer arithmetic so remainders compare without float error.
  const scaled = shares.map((s) => toScaled(s.weight));
  const maxE = scaled.reduce((m, x) => Math.max(m, x.e), 0);
  const weights = scaled.map((x) => x.m << BigInt(maxE - x.e));
  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum <= 0n) throw new RangeError('total weight must be greater than zero');

  const total = BigInt(totalCents);
  const base = weights.map((w) => (total * w) / sum);
  const rems = weights.map((w) => (total * w) % sum);
  let left = Number(total - base.reduce((a, b) => a + b, 0n));

  const order = shares
    .map((_, i) => i)
    .sort((a, b) => (rems[a] === rems[b] ? a - b : rems[a] > rems[b] ? -1 : 1));
  const cents = base.map(Number);
  for (const i of order) {
    if (left <= 0) break;
    cents[i] += 1;
    left--;
  }
  return shares.map((s, i) => ({ id: s.id, cents: cents[i] }));
}
